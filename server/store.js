import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { User, DocFile } from './models.js';

const fileMeta = (f) => ({ id: String(f._id ?? f.id), label: f.label, filename: f.filename, mime: f.mime, size: f.size });

const userOut = (u) =>
  u && {
    id: String(u._id ?? u.id),
    name: u.name,
    pinHash: u.pinHash,
    failedAttempts: u.failedAttempts || 0,
    lockedUntil: u.lockedUntil ? new Date(u.lockedUntil) : null,
    profile: u.profile || {},
    setupDone: Boolean(u.setupDone),
  };

export async function mongoStore(uri) {
  await mongoose.connect(uri);
  const ok = (id) => mongoose.isValidObjectId(id);
  return {
    async listUsers() {
      return (await User.find().sort({ createdAt: 1 }).select('name').lean()).map((u) => ({ id: String(u._id), name: u.name }));
    },
    async getUser(id) {
      return ok(id) ? userOut(await User.findById(id).lean()) : null;
    },
    async createUser(data) {
      return userOut((await User.create(data)).toObject());
    },
    async updateUser(id, patch) {
      return userOut(await User.findByIdAndUpdate(id, { $set: patch }, { returnDocument: 'after' }).lean());
    },
    async incFailures(id) {
      const u = await User.findByIdAndUpdate(id, { $inc: { failedAttempts: 1 } }, { returnDocument: 'after' }).lean();
      return u.failedAttempts;
    },
    async listFiles(owner) {
      return (await DocFile.find({ owner }).sort({ createdAt: 1 }).lean()).map(fileMeta);
    },
    async countFiles(owner) {
      return DocFile.countDocuments({ owner });
    },
    async addFile(owner, data) {
      return fileMeta(await DocFile.create({ owner, ...data }));
    },
    async getFile(owner, id) {
      if (!ok(id)) return null;
      const f = await DocFile.findOne({ _id: id, owner }).select('+data');
      return f && { ...fileMeta(f), data: f.data };
    },
    async deleteFile(owner, id) {
      if (!ok(id)) return false;
      return (await DocFile.deleteOne({ _id: id, owner })).deletedCount > 0;
    },
  };
}

// Local development only: keeps everything in a folder on disk.
export async function fileStore(dir) {
  const blobs = path.join(dir, 'files');
  const dbPath = path.join(dir, 'db.json');
  await fs.mkdir(blobs, { recursive: true });
  let db = { users: [], files: [] };
  try {
    db = JSON.parse(await fs.readFile(dbPath, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  let queue = Promise.resolve();
  const persist = () => {
    const snapshot = JSON.stringify(db, null, 2);
    queue = queue.then(async () => {
      await fs.writeFile(`${dbPath}.tmp`, snapshot);
      await fs.rename(`${dbPath}.tmp`, dbPath);
    });
    return queue;
  };
  const newId = () => crypto.randomBytes(12).toString('hex');
  const findUser = (id) => db.users.find((u) => u.id === id);
  const findFile = (owner, id) => db.files.find((f) => f.id === id && f.owner === owner);

  return {
    async listUsers() {
      return db.users.map(({ id, name }) => ({ id, name }));
    },
    async getUser(id) {
      return userOut(findUser(id)) || null;
    },
    async createUser(data) {
      const u = { id: newId(), failedAttempts: 0, lockedUntil: null, setupDone: false, ...data };
      db.users.push(u);
      await persist();
      return userOut(u);
    },
    async updateUser(id, patch) {
      const u = Object.assign(findUser(id), patch);
      await persist();
      return userOut(u);
    },
    async incFailures(id) {
      const u = findUser(id);
      u.failedAttempts = (u.failedAttempts || 0) + 1;
      await persist();
      return u.failedAttempts;
    },
    async listFiles(owner) {
      return db.files.filter((f) => f.owner === owner).map(fileMeta);
    },
    async countFiles(owner) {
      return db.files.filter((f) => f.owner === owner).length;
    },
    async addFile(owner, { data, ...meta }) {
      const f = { id: newId(), owner, ...meta };
      await fs.writeFile(path.join(blobs, f.id), data);
      db.files.push(f);
      await persist();
      return fileMeta(f);
    },
    async getFile(owner, id) {
      const f = findFile(owner, id);
      return f ? { ...fileMeta(f), data: await fs.readFile(path.join(blobs, f.id)) } : null;
    },
    async deleteFile(owner, id) {
      const f = findFile(owner, id);
      if (!f) return false;
      db.files = db.files.filter((x) => x !== f);
      await persist();
      await fs.rm(path.join(blobs, f.id), { force: true });
      return true;
    },
  };
}

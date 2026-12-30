import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { User, DocFile, Company, Announcement } from './models.js';
import { COMPANY_FIELDS, MAX_LOG } from '../shared/schema.js';

const fileMeta = (f) => ({ id: String(f._id ?? f.id), label: f.label, filename: f.filename, mime: f.mime, size: f.size });

const companyOut = (c) =>
  c && {
    id: String(c._id ?? c.id),
    ...Object.fromEntries(COMPANY_FIELDS.map((f) => [f.key, c[f.key] || ''])),
    log: (c.log || []).map(({ at, text }) => ({ at: new Date(at).toISOString(), text })),
  };

const announcementOut = (a) =>
  a && {
    id: String(a._id ?? a.id),
    author: String(a.author),
    authorName: a.authorName,
    kind: a.kind,
    text: a.text || '',
    items: (a.items || []).map(({ company, link, other }) => ({ company, link, other })),
    createdAt: new Date(a.createdAt),
  };

const userOut = (u) =>
  u && {
    id: String(u._id ?? u.id),
    name: u.name,
    pinHash: u.pinHash,
    failedAttempts: u.failedAttempts || 0,
    lockedUntil: u.lockedUntil ? new Date(u.lockedUntil) : null,
    profile: u.profile || {},
    setupDone: Boolean(u.setupDone),
    announcementsSeenAt: u.announcementsSeenAt ? new Date(u.announcementsSeenAt) : null,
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
    // Newest first.
    async listCompanies(owner) {
      return (await Company.find({ owner }).sort({ createdAt: -1 }).lean()).map(companyOut);
    },
    async countCompanies(owner) {
      return Company.countDocuments({ owner });
    },
    async getCompany(owner, id) {
      return ok(id) ? companyOut(await Company.findOne({ _id: id, owner }).lean()) : null;
    },
    async addCompany(owner, data) {
      return companyOut((await Company.create({ owner, ...data })).toObject());
    },
    async updateCompany(owner, id, data, entries) {
      if (!ok(id)) return null;
      const patch = { $set: data, $push: { log: { $each: entries, $slice: -MAX_LOG } } };
      return companyOut(await Company.findOneAndUpdate({ _id: id, owner }, patch, { returnDocument: 'after' }).lean());
    },
    async deleteCompany(owner, id) {
      if (!ok(id)) return false;
      return (await Company.deleteOne({ _id: id, owner })).deletedCount > 0;
    },
    async listCompanySources(owner) {
      return (await Company.find({ owner, source: { $gt: '' } }).select('source').lean()).map((c) => c.source);
    },
    // Announcements are shared by all profiles. Newest first.
    async listAnnouncements() {
      return (await Announcement.find().sort({ createdAt: -1 }).lean()).map(announcementOut);
    },
    async countAnnouncements() {
      return Announcement.countDocuments();
    },
    async hasNewAnnouncement(userId, since) {
      return Boolean(await Announcement.exists({ author: { $ne: userId }, createdAt: { $gt: since || new Date(0) } }));
    },
    async getAnnouncement(id) {
      return ok(id) ? announcementOut(await Announcement.findById(id).lean()) : null;
    },
    async addAnnouncement(data) {
      return announcementOut((await Announcement.create(data)).toObject());
    },
    async deleteAnnouncement(author, id) {
      if (!ok(id)) return false;
      return (await Announcement.deleteOne({ _id: id, author })).deletedCount > 0;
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
  db.companies ??= [];
  db.announcements ??= [];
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
  const findCompany = (owner, id) => db.companies.find((c) => c.id === id && c.owner === owner);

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
    async listCompanies(owner) {
      return db.companies.filter((c) => c.owner === owner).map(companyOut).reverse();
    },
    async countCompanies(owner) {
      return db.companies.filter((c) => c.owner === owner).length;
    },
    async getCompany(owner, id) {
      return companyOut(findCompany(owner, id)) || null;
    },
    async addCompany(owner, data) {
      const c = { id: newId(), owner, ...data };
      db.companies.push(c);
      await persist();
      return companyOut(c);
    },
    async updateCompany(owner, id, data, entries) {
      const c = findCompany(owner, id);
      if (!c) return null;
      Object.assign(c, data, { log: [...(c.log || []), ...entries].slice(-MAX_LOG) });
      await persist();
      return companyOut(c);
    },
    async deleteCompany(owner, id) {
      const c = findCompany(owner, id);
      if (!c) return false;
      db.companies = db.companies.filter((x) => x !== c);
      await persist();
      return true;
    },
    async listCompanySources(owner) {
      return db.companies.filter((c) => c.owner === owner && c.source).map((c) => c.source);
    },
    async listAnnouncements() {
      return db.announcements.map(announcementOut).reverse();
    },
    async countAnnouncements() {
      return db.announcements.length;
    },
    async hasNewAnnouncement(userId, since) {
      return db.announcements.some((a) => a.author !== userId && new Date(a.createdAt) > (since || 0));
    },
    async getAnnouncement(id) {
      return announcementOut(db.announcements.find((a) => a.id === id)) || null;
    },
    async addAnnouncement(data) {
      const a = { id: newId(), ...data, createdAt: new Date().toISOString() };
      db.announcements.push(a);
      await persist();
      return announcementOut(a);
    },
    async deleteAnnouncement(author, id) {
      const a = db.announcements.find((x) => x.id === id && x.author === author);
      if (!a) return false;
      db.announcements = db.announcements.filter((x) => x !== a);
      await persist();
      return true;
    },
  };
}

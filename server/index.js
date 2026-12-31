import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mongoStore, fileStore } from './store.js';
import {
  normalizeProfile, normalizeCompany, normalizeAnnouncement, describeCompanyChanges,
  MAX_COMPANIES, MAX_ANNOUNCEMENTS, MAX_FILE_BYTES, MAX_FILES, ALLOWED_EXT,
} from '../shared/schema.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);

const { MONGODB_URI, INVITE_CODE } = process.env;
const PORT = Number(process.env.PORT) || 4000;
const isProd = process.env.NODE_ENV === 'production';
let { JWT_SECRET } = process.env;

if (isProd && !MONGODB_URI) throw new Error('MONGODB_URI is required in production.');
if (!JWT_SECRET && !isProd) {
  JWT_SECRET = crypto.randomBytes(32).toString('hex');
  console.warn('JWT_SECRET not set; using a temporary one for this run.');
}
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET must be at least 32 characters. See .env.example');

const store = MONGODB_URI ? await mongoStore(MONGODB_URI) : await fileStore(process.env.DATA_DIR || path.join(root, '.data'));
if (!MONGODB_URI) console.warn('MONGODB_URI not set; saving data locally in the .data folder.');

const app = express();
app.set('trust proxy', 1);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'blob:'],
        'upgrade-insecure-requests': isProd ? [] : null,
      },
    },
    strictTransportSecurity: isProd,
  }),
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

// ---------- auth ----------
const COOKIE = 'applykit_session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_USERS = 4;
const PIN_RE = /^\d{6}$/;
const MAX_FAILS = 5;
const LOCK_MS = 5 * 60 * 1000;
const str = (v) => (typeof v === 'string' ? v : '');

function setSession(res, user) {
  const token = jwt.sign({ sub: user.id }, JWT_SECRET, { expiresIn: SESSION_MS / 1000 });
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: isProd, path: '/', maxAge: SESSION_MS });
}

const publicUser = (u) => ({ id: u.id, name: u.name, setupDone: u.setupDone });

async function requireAuth(req, res, next) {
  let payload;
  try {
    payload = jwt.verify(req.cookies[COOKIE] || '', JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return res.status(401).json({ error: 'Please log in.' });
  }
  const user = await store.getUser(payload.sub);
  if (!user) return res.status(401).json({ error: 'Please log in.' });
  req.user = user;
  next();
}

function sameSecret(a, b) {
  const h = (s) => crypto.createHash('sha256').update(s).digest();
  return crypto.timingSafeEqual(h(a), h(b));
}

app.get('/api/users', async (req, res) => {
  res.json({ users: await store.listUsers(), maxUsers: MAX_USERS, inviteRequired: Boolean(INVITE_CODE) });
});

app.post('/api/auth/signup', async (req, res) => {
  const name = str(req.body?.name).trim();
  const pin = str(req.body?.pin);
  if (INVITE_CODE && !sameSecret(str(req.body?.inviteCode), INVITE_CODE)) {
    return res.status(403).json({ error: 'Invalid invite code.' });
  }
  if (!name || name.length > 40) return res.status(400).json({ error: 'Enter a name (up to 40 characters).' });
  if (!PIN_RE.test(pin)) return res.status(400).json({ error: 'PIN must be exactly 6 digits.' });
  const pinHash = await bcrypt.hash(pin, 10);
  const existing = await store.listUsers();
  if (existing.length >= MAX_USERS) return res.status(403).json({ error: `Only ${MAX_USERS} profiles are allowed.` });
  if (existing.some((u) => u.name.toLowerCase() === name.toLowerCase())) {
    return res.status(409).json({ error: 'A profile with this name already exists.' });
  }
  const [firstName, ...rest] = name.split(/\s+/);
  const user = await store.createUser({
    name,
    pinHash,
    profile: normalizeProfile({ personal: { firstName, lastName: rest.join(' ') } }),
  });
  setSession(res, user);
  res.status(201).json({ user: publicUser(user) });
});

app.post('/api/auth/login', async (req, res) => {
  const pin = str(req.body?.pin);
  const user = await store.getUser(str(req.body?.id));
  if (!user) return res.status(404).json({ error: 'Profile not found.' });
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil - Date.now()) / 60000);
    return res.status(429).json({ error: `Too many wrong tries. Try again in ${mins} min.` });
  }
  if (!PIN_RE.test(pin) || !(await bcrypt.compare(pin, user.pinHash))) {
    if ((await store.incFailures(user.id)) >= MAX_FAILS) {
      await store.updateUser(user.id, { failedAttempts: 0, lockedUntil: new Date(Date.now() + LOCK_MS) });
      return res.status(429).json({ error: 'Too many wrong tries. Try again in 5 min.' });
    }
    return res.status(401).json({ error: 'Wrong PIN.' });
  }
  if (user.failedAttempts || user.lockedUntil) {
    await store.updateUser(user.id, { failedAttempts: 0, lockedUntil: null });
  }
  setSession(res, user);
  res.json({ user: publicUser(user) });
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(COOKIE, { path: '/' });
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

// ---------- profile ----------
app.get('/api/profile', requireAuth, (req, res) => res.json({ profile: normalizeProfile(req.user.profile) }));

app.put('/api/profile', requireAuth, async (req, res) => {
  const profile = normalizeProfile(req.body?.profile);
  const user = await store.updateUser(req.user.id, { profile, setupDone: true });
  res.json({ profile, user: publicUser(user) });
});

// ---------- documents ----------
const MIME = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  txt: 'text/plain',
};

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES, files: 1 } });

function cleanFilename(name) {
  // multer decodes multipart filenames as latin1
  const decoded = Buffer.from(name, 'latin1').toString('utf8');
  return path.basename(decoded).replace(/[\u0000-\u001f"\\/:*?<>|]/g, '_').slice(-150) || 'document';
}

app.get('/api/files', requireAuth, async (req, res) => {
  res.json({ files: await store.listFiles(req.user.id) });
});

app.post('/api/files', requireAuth, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Choose a file.' });
  const filename = cleanFilename(req.file.originalname);
  const ext = filename.split('.').pop().toLowerCase();
  if (!filename.includes('.') || !ALLOWED_EXT.includes(ext)) {
    return res.status(400).json({ error: `Allowed file types: ${ALLOWED_EXT.join(', ')}.` });
  }
  if ((await store.countFiles(req.user.id)) >= MAX_FILES) {
    return res.status(400).json({ error: `You can store up to ${MAX_FILES} documents.` });
  }
  const file = await store.addFile(req.user.id, {
    label: str(req.body?.label).trim().slice(0, 80) || filename,
    filename,
    mime: MIME[ext],
    size: req.file.size,
    data: req.file.buffer,
  });
  res.status(201).json({ file });
});

app.get('/api/files/:id', requireAuth, async (req, res) => {
  const file = await store.getFile(req.user.id, req.params.id);
  if (!file) return res.status(404).json({ error: 'Document not found.' });
  res.attachment(file.filename);
  res.type(file.mime);
  res.set('Cache-Control', 'private, no-store');
  res.send(file.data);
});

app.delete('/api/files/:id', requireAuth, async (req, res) => {
  if (!(await store.deleteFile(req.user.id, req.params.id))) return res.status(404).json({ error: 'Document not found.' });
  res.json({ ok: true });
});

// ---------- companies ----------
const logEntries = (texts) => texts.map((text) => ({ at: new Date(), text }));

app.get('/api/companies', requireAuth, async (req, res) => {
  res.json({ companies: await store.listCompanies(req.user.id) });
});

app.post('/api/companies', requireAuth, async (req, res) => {
  const data = normalizeCompany(req.body);
  if (!data.company) return res.status(400).json({ error: 'Enter the company name.' });
  if ((await store.countCompanies(req.user.id)) >= MAX_COMPANIES) {
    return res.status(400).json({ error: `You can save up to ${MAX_COMPANIES} companies.` });
  }
  res.status(201).json({ company: await store.addCompany(req.user.id, { ...data, log: logEntries([`Added with status ${data.status}`]) }) });
});

// Fields left out of the request keep their saved value.
app.put('/api/companies/:id', requireAuth, async (req, res) => {
  const existing = await store.getCompany(req.user.id, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Company not found.' });
  const data = normalizeCompany({ ...existing, ...req.body });
  if (!data.company) return res.status(400).json({ error: 'Enter the company name.' });
  const company = await store.updateCompany(req.user.id, req.params.id, data, logEntries(describeCompanyChanges(existing, data)));
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  res.json({ company });
});

// Moves the company to the Bin.
app.delete('/api/companies/:id', requireAuth, async (req, res) => {
  const existing = await store.getCompany(req.user.id, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Company not found.' });
  if (existing.deletedAt) return res.json({ company: existing });
  const company = await store.updateCompany(req.user.id, req.params.id, { deletedAt: new Date() }, logEntries(['Moved to Bin']));
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  res.json({ company });
});

app.post('/api/companies/:id/restore', requireAuth, async (req, res) => {
  const existing = await store.getCompany(req.user.id, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Company not found.' });
  if (!existing.deletedAt) return res.json({ company: existing });
  const company = await store.updateCompany(req.user.id, req.params.id, { deletedAt: null }, logEntries(['Restored from Bin']));
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  res.json({ company });
});

// Only a company that is already in the Bin can be deleted for good.
app.delete('/api/companies/:id/forever', requireAuth, async (req, res) => {
  const existing = await store.getCompany(req.user.id, req.params.id);
  if (!existing) return res.status(404).json({ error: 'Company not found.' });
  if (!existing.deletedAt) return res.status(400).json({ error: 'Move the company to the Bin first.' });
  await store.deleteCompany(req.user.id, req.params.id);
  res.json({ ok: true });
});

// ---------- announcements ----------
app.get('/api/announcements', requireAuth, async (req, res) => {
  const me = req.user;
  const [all, sources] = await Promise.all([store.listAnnouncements(), store.listCompanySources(me.id)]);
  const announcements = all.map(({ author, items, ...a }) => ({
    ...a,
    mine: author === me.id,
    isNew: author !== me.id && a.createdAt > (me.announcementsSeenAt || 0),
    items: items.map((item, i) => ({ ...item, added: sources.includes(`${a.id}:${i}`) })),
  }));
  res.json({ announcements });
});

// The client sends the time of the newest announcement it showed, so one posted meanwhile stays unread.
app.post('/api/announcements/seen', requireAuth, async (req, res) => {
  const at = new Date(str(req.body?.at));
  if (Number.isNaN(at.getTime())) return res.status(400).json({ error: 'Invalid request.' });
  await store.updateUser(req.user.id, { announcementsSeenAt: at });
  res.json({ ok: true });
});

app.post('/api/announcements', requireAuth, async (req, res) => {
  const data = normalizeAnnouncement(req.body);
  if (data.kind === 'rough' && !data.text) return res.status(400).json({ error: 'Write the announcement first.' });
  if (data.kind === 'structured') {
    if (data.items.length === 0) return res.status(400).json({ error: 'Enter at least one company.' });
    if (data.items.some((item) => !item.company)) return res.status(400).json({ error: 'Enter the company name in every filled row.' });
  }
  if ((await store.countAnnouncements()) >= MAX_ANNOUNCEMENTS) {
    return res.status(400).json({ error: 'Too many announcements. Delete some old ones first.' });
  }
  const { id } = await store.addAnnouncement({ ...data, author: req.user.id, authorName: req.user.name });
  res.status(201).json({ id });
});

app.delete('/api/announcements/:id', requireAuth, async (req, res) => {
  if (!(await store.deleteAnnouncement(req.user.id, req.params.id))) return res.status(404).json({ error: 'Announcement not found.' });
  res.json({ ok: true });
});

// Copies one company of a structured announcement into the user's own companies.
app.post('/api/announcements/:id/items/:index/add', requireAuth, async (req, res) => {
  const announcement = await store.getAnnouncement(req.params.id);
  const item = /^\d+$/.test(req.params.index) && announcement?.items[Number(req.params.index)];
  if (!item) return res.status(404).json({ error: 'Announcement not found.' });
  const source = `${announcement.id}:${Number(req.params.index)}`;
  if ((await store.listCompanySources(req.user.id)).includes(source)) return res.json({ ok: true });
  if ((await store.countCompanies(req.user.id)) >= MAX_COMPANIES) {
    return res.status(400).json({ error: `You can save up to ${MAX_COMPANIES} companies.` });
  }
  const data = normalizeCompany({ company: item.company, link: item.link, notes: item.other, appliedDate: req.body?.appliedDate });
  const log = logEntries([`Added from ${announcement.authorName}'s announcement with status ${data.status}`]);
  await store.addCompany(req.user.id, { ...data, source, log });
  res.status(201).json({ ok: true });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---------- client ----------
const dist = path.join(root, 'client', 'dist');
if (fs.existsSync(dist)) {
  // Built files have a hash in their name, so browsers can keep them.
  app.use('/assets', express.static(path.join(dist, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(dist));
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File must be 5 MB or smaller.' : 'Upload failed.';
    return res.status(400).json({ error: msg });
  }
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Invalid request.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong.' });
});

app.listen(PORT, () => console.log(`ApplyKit running on http://localhost:${PORT}`));

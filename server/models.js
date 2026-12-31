import mongoose from 'mongoose';
import { COMPANY_FIELDS } from '../shared/schema.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    pinHash: { type: String, required: true },
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    profile: { type: mongoose.Schema.Types.Mixed, default: {} },
    setupDone: { type: Boolean, default: false },
    announcementsSeenAt: { type: Date, default: null },
  },
  { timestamps: true, minimize: false },
);

const fileSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, required: true, maxlength: 80 },
    filename: { type: String, required: true, maxlength: 200 },
    mime: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true },
);

const companySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    ...Object.fromEntries(COMPANY_FIELDS.map((f) => [f.key, { type: String, default: '' }])),
    // Announcement entry this company was added from, as "<announcement id>:<item index>".
    source: { type: String, default: '' },
    // Set while the company is in the Bin.
    deletedAt: { type: Date, default: null },
    log: [{ _id: false, at: { type: Date, required: true }, text: { type: String, required: true } }],
  },
  { timestamps: true },
);

const announcementSchema = new mongoose.Schema(
  {
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    authorName: { type: String, required: true },
    kind: { type: String, enum: ['structured', 'rough'], required: true },
    text: { type: String, default: '' },
    items: [{ _id: false, company: String, link: String, other: String }],
  },
  { timestamps: true },
);

export const User = mongoose.model('User', userSchema);
export const DocFile = mongoose.model('DocFile', fileSchema);
export const Company = mongoose.model('Company', companySchema);
export const Announcement = mongoose.model('Announcement', announcementSchema);

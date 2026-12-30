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
    log: [{ _id: false, at: { type: Date, required: true }, text: { type: String, required: true } }],
  },
  { timestamps: true },
);

export const User = mongoose.model('User', userSchema);
export const DocFile = mongoose.model('DocFile', fileSchema);
export const Company = mongoose.model('Company', companySchema);

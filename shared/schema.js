// Field definitions shared by the server (validation) and the client (forms and board).

export const GROUPS = [
  {
    key: 'personal',
    title: 'Personal',
    fields: [
      { key: 'firstName', label: 'First name' },
      { key: 'middleName', label: 'Middle name' },
      { key: 'lastName', label: 'Last name' },
      { key: 'email', label: 'Email', type: 'email' },
      { key: 'countryCode', label: 'Country code', placeholder: '+91' },
      { key: 'phone', label: 'Phone', type: 'tel' },
      { key: 'dob', label: 'Date of birth', type: 'date', format: 'DD/MM/YYYY' },
      { key: 'gender', label: 'Gender', type: 'select', options: ['Male', 'Female', 'Other'] },
    ],
  },
  {
    key: 'address',
    title: 'Address',
    fields: [
      { key: 'line1', label: 'Address line 1', wide: true },
      { key: 'line2', label: 'Address line 2', wide: true },
      { key: 'city', label: 'City' },
      { key: 'state', label: 'State' },
      { key: 'pincode', label: 'Pincode' },
      { key: 'country', label: 'Country', placeholder: 'India' },
    ],
  },
  {
    key: 'job',
    title: 'Job details',
    fields: [
      { key: 'currentTitle', label: 'Current job title' },
      { key: 'currentCompany', label: 'Current company' },
      { key: 'totalExperience', label: 'Total experience', placeholder: '3 years' },
      { key: 'noticePeriod', label: 'Notice period', placeholder: '30 days' },
      { key: 'currentCtc', label: 'Current CTC', placeholder: '6 LPA' },
      { key: 'expectedCtc', label: 'Expected CTC', placeholder: '8 LPA' },
      { key: 'currentLocation', label: 'Current location' },
      { key: 'preferredLocation', label: 'Preferred location' },
    ],
  },
  {
    key: 'links',
    title: 'Links',
    fields: [
      { key: 'linkedin', label: 'LinkedIn', type: 'url' },
      { key: 'github', label: 'GitHub', type: 'url' },
      { key: 'portfolio', label: 'Portfolio', type: 'url' },
      { key: 'leetcode', label: 'LeetCode', type: 'url' },
      { key: 'resume', label: 'Resume link', type: 'url' },
    ],
  },
];

export const LISTS = [
  {
    key: 'experience',
    title: 'Experience',
    item: 'Company',
    titleKey: 'company',
    fields: [
      { key: 'company', label: 'Company' },
      { key: 'title', label: 'Job title' },
      { key: 'location', label: 'Location' },
      { key: 'employmentType', label: 'Employment type', placeholder: 'Full time' },
      { key: 'startDate', label: 'Date of joining', type: 'date' },
      { key: 'endDate', label: 'End date', type: 'date' },
      { key: 'current', label: 'I currently work here', type: 'checkbox' },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
    ],
  },
  {
    key: 'education',
    title: 'Education',
    item: 'Education',
    titleKey: 'course',
    fields: [
      { key: 'course', label: 'Course / Degree' },
      { key: 'branch', label: 'Branch / Specialization' },
      { key: 'university', label: 'University / College', wide: true },
      { key: 'location', label: 'Location' },
      { key: 'score', label: 'CGPA / Percentage' },
      { key: 'startDate', label: 'Start of course', type: 'date' },
      { key: 'endDate', label: 'End of course', type: 'date' },
    ],
  },
  {
    key: 'projects',
    title: 'Projects',
    item: 'Project',
    titleKey: 'name',
    fields: [
      { key: 'name', label: 'Project name' },
      { key: 'tech', label: 'Tech stack' },
      { key: 'liveUrl', label: 'Live link', type: 'url' },
      { key: 'repoUrl', label: 'GitHub link', type: 'url' },
      { key: 'description', label: 'Description', type: 'textarea', wide: true },
    ],
  },
  {
    key: 'custom',
    title: 'Custom answers',
    item: 'Answer',
    titleKey: 'label',
    fields: [
      { key: 'label', label: 'Label', wide: true, placeholder: 'Why do you want to join?' },
      { key: 'value', label: 'Answer', type: 'textarea', wide: true },
    ],
  },
];

// Extra links the user adds to the Links section.
export const CUSTOM_LINK_FIELDS = [
  { key: 'title', label: 'Title' },
  { key: 'url', label: 'Link', type: 'url' },
];

export const TEXTS = [
  { key: 'summary', label: 'Summary / About me' },
  { key: 'coverLetter', label: 'Cover letter' },
];

export const COMPANY_STATUSES = ['Applied', 'Interview', 'Offer', 'Rejected'];

export const COMPANY_FIELDS = [
  { key: 'company', label: 'Company name', required: true },
  { key: 'role', label: 'Role' },
  { key: 'link', label: 'Job link', type: 'url' },
  { key: 'salary', label: 'Salary', placeholder: '8 LPA' },
  { key: 'location', label: 'Location' },
  { key: 'appliedDate', label: 'Applied date', type: 'date', format: 'DD/MM/YYYY' },
  { key: 'hrName', label: 'HR name' },
  { key: 'hrPhone', label: 'HR number', type: 'tel' },
  { key: 'status', label: 'Status', type: 'select', options: COMPANY_STATUSES, noEmpty: true },
  { key: 'notes', label: 'Notes', type: 'textarea', wide: true },
];

export const ANNOUNCEMENT_ITEM_FIELDS = [
  { key: 'company', label: 'Company' },
  { key: 'link', label: 'Link', type: 'url' },
  { key: 'other', label: 'Other' },
];

export const MAX_ANNOUNCEMENTS = 500;
export const MAX_ANNOUNCEMENT_ITEMS = 50;
export const MAX_COMPANIES = 1000;
export const MAX_LOG = 200;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES = 10;
export const ALLOWED_EXT = ['pdf', 'doc', 'docx', 'png', 'jpg', 'jpeg', 'txt'];

const SHORT = 300;
const LONG = 8000;
export const MAX_ITEMS = 30;

const EMAIL_DOMAIN = '@gmail.com';

// The part of "@gmail.com" still missing from an email: "name" -> "@gmail.com", "name@gm" -> "ail.com".
// Empty when the domain is already complete or is a different one.
export function emailSuffix(value) {
  const v = value.trim();
  const at = v.indexOf('@');
  if (!v || at === 0) return '';
  if (at === -1) return EMAIL_DOMAIN;
  const typed = v.slice(at).toLowerCase();
  return EMAIL_DOMAIN.startsWith(typed) ? EMAIL_DOMAIN.slice(typed.length) : '';
}

function clean(value, field) {
  if (field.type === 'checkbox') return value === true;
  if (typeof value !== 'string') return '';
  const max = field.type === 'textarea' ? LONG : SHORT;
  const v = value.slice(0, max).trim();
  if (field.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  if (field.type === 'email') return v + emailSuffix(v);
  return v;
}

function cleanObject(src, fields) {
  const out = {};
  for (const f of fields) out[f.key] = clean(src?.[f.key], f);
  return out;
}

// Stored links always start with http(s), so they are safe to open.
const normalizeLink = (link) => (link && !/^https?:\/\//i.test(link) ? `https://${link}` : link);

export function normalizeCompany(input) {
  const out = cleanObject(input, COMPANY_FIELDS);
  if (!COMPANY_STATUSES.includes(out.status)) out.status = COMPANY_STATUSES[0];
  out.link = normalizeLink(out.link);
  return out;
}

// "structured" holds a list of companies, "rough" holds free text.
export function normalizeAnnouncement(input) {
  if (input?.kind !== 'structured') return { kind: 'rough', text: clean(input?.text, { type: 'textarea' }), items: [] };
  const items = (Array.isArray(input.items) ? input.items : [])
    .map((item) => cleanObject(item, ANNOUNCEMENT_ITEM_FIELDS))
    .filter((item) => Object.values(item).some(Boolean))
    .slice(0, MAX_ANNOUNCEMENT_ITEMS)
    .map((item) => ({ ...item, link: normalizeLink(item.link) }));
  return { kind: 'structured', text: '', items };
}

// One line per changed field, for the company's log.
export function describeCompanyChanges(before, after) {
  const show = (f, v) => {
    if (!v) return 'empty';
    const text = f.type === 'date' ? v.split('-').reverse().join('/') : v;
    return text.length > 80 ? `${text.slice(0, 80)}…` : text;
  };
  return COMPANY_FIELDS.filter((f) => before[f.key] !== after[f.key]).map((f) =>
    f.type === 'textarea' ? `${f.label} updated` : `${f.label}: ${show(f, before[f.key])} → ${show(f, after[f.key])}`,
  );
}

export function normalizeProfile(input = {}) {
  const src = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const g of GROUPS) out[g.key] = cleanObject(src[g.key], g.fields);
  for (const l of LISTS) {
    const arr = Array.isArray(src[l.key]) ? src[l.key].slice(0, MAX_ITEMS) : [];
    out[l.key] = arr
      .map((item) => cleanObject(item, l.fields))
      .filter((item) => Object.values(item).some((v) => typeof v === 'string' && v));
  }
  out.customLinks = (Array.isArray(src.customLinks) ? src.customLinks : [])
    .slice(0, MAX_ITEMS)
    .map((link) => cleanObject(link, CUSTOM_LINK_FIELDS))
    .filter((link) => link.url);
  for (const t of TEXTS) out[t.key] = clean(src[t.key], { type: 'textarea' });
  const skills = Array.isArray(src.skills) ? src.skills : [];
  out.skills = [...new Set(skills.filter((s) => typeof s === 'string').map((s) => s.trim().slice(0, 60)).filter(Boolean))].slice(0, 100);
  return out;
}

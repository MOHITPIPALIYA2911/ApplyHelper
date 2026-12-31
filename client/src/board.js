import { GROUPS, LISTS, TEXTS } from '../../shared/schema.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const DATE_FORMATS = {
  'Month YYYY': (y, m) => `${MONTHS[m - 1]} ${y}`,
  'Mon YYYY': (y, m) => `${MONTHS[m - 1].slice(0, 3)} ${y}`,
  'DD/MM/YYYY': (y, m, d) => `${pad(d)}/${pad(m)}/${y}`,
  'MM/DD/YYYY': (y, m, d) => `${pad(m)}/${pad(d)}/${y}`,
  'YYYY-MM-DD': (y, m, d) => `${y}-${pad(m)}-${pad(d)}`,
  'MM/YYYY': (y, m) => `${pad(m)}/${y}`,
  'DD Mon YYYY': (y, m, d) => `${pad(d)} ${MONTHS[m - 1].slice(0, 3)} ${y}`,
  YYYY: (y) => String(y),
};

const pad = (n) => String(n).padStart(2, '0');

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const formatTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

export function formatDate(iso, format) {
  const [y, m, d] = iso.split('-').map(Number);
  return (DATE_FORMATS[format] || DATE_FORMATS['Month YYYY'])(y, m, d);
}

function entries(obj, fields) {
  const out = [];
  for (const f of fields) {
    if (f.type === 'checkbox') continue;
    if (f.key === 'endDate' && obj.current) {
      out.push({ label: f.label, value: 'Present' });
      continue;
    }
    const v = obj[f.key];
    if (!v) continue;
    if (f.type === 'date') {
      const format = f.format || 'DD/MM/YYYY';
      out.push({ label: f.label, value: formatDate(v, format), iso: v, format });
    } else {
      out.push({ label: f.label, value: v, long: f.type === 'textarea' });
    }
  }
  return out;
}

const join = (parts, sep = ', ') => parts.filter(Boolean).join(sep);

export function buildSections(p) {
  const sections = [];
  const push = (key, title, cards) => {
    const filled = cards.filter((c) => c.fields.length);
    if (filled.length) sections.push({ key, title, cards: filled });
  };

  for (const g of GROUPS) {
    const o = p[g.key];
    const fields = entries(o, g.fields);
    if (g.key === 'personal') {
      const full = join([o.firstName, o.middleName, o.lastName], ' ');
      if (full && o.lastName) fields.unshift({ label: 'Full name', value: full });
      if (o.countryCode && o.phone) fields.push({ label: 'Phone with code', value: `${o.countryCode} ${o.phone}` });
    }
    if (g.key === 'address') {
      const full = join([o.line1, o.line2, o.city, o.state, o.pincode, o.country]);
      if (fields.length > 1) fields.unshift({ label: 'Full address', value: full });
    }
    if (g.key === 'links') {
      for (const l of p.customLinks) if (l.url) fields.push({ label: l.title || 'Link', value: l.url });
    }
    push(g.key, g.title, [{ fields }]);
  }

  const list = (key) => {
    const l = LISTS.find((x) => x.key === key);
    push(key, l.title, p[key].map((it, i) => ({ title: it[l.titleKey] || `${l.item} ${i + 1}`, fields: entries(it, l.fields) })));
  };

  list('experience');
  list('education');
  if (p.skills.length) {
    sections.push({ key: 'skills', title: 'Skills', cards: [{ fields: [{ label: 'All skills', value: p.skills.join(', '), long: true }], skills: p.skills }] });
  }
  list('projects');
  push('about', 'About', [{ fields: TEXTS.filter((t) => p[t.key]).map((t) => ({ label: t.label, value: p[t.key], long: true })) }]);
  push('custom', 'Custom answers', [{ fields: p.custom.filter((c) => c.value).map((c) => ({ label: c.label || 'Answer', value: c.value, long: true })) }]);
  return sections;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (!ok) throw new Error('Copy failed');
  }
}

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { drafts, mutate, refresh } from './cache.js';
import { showToast, useLeaveGuard } from './ui.jsx';
import { ANNOUNCEMENT_ITEM_FIELDS, MAX_ANNOUNCEMENT_ITEMS, normalizeAnnouncement } from '../../shared/schema.js';

const isFilled = (row) => Object.values(row).some((v) => v.trim());

const DRAFT = 'announcement';

export default function AnnouncementFormPage({ user }) {
  const navigate = useNavigate();
  const [draft] = useState(() => drafts.get(DRAFT));
  const [kind, setKind] = useState(draft?.kind || 'structured');
  const [rows, setRows] = useState(draft?.rows || [{}]);
  const [text, setText] = useState(draft?.text || '');
  const [error, setError] = useState('');
  useLeaveGuard(rows.some(isFilled) || text.trim() !== '');

  // Typing in the last row opens the next one.
  const setCell = (i, key, value) => setRows((list) => {
    const next = list.map((row, j) => (j === i ? { ...row, [key]: value } : row));
    if (isFilled(next[next.length - 1]) && next.length < MAX_ANNOUNCEMENT_ITEMS) next.push({});
    return next;
  });

  // The page closes at once; the save finishes in the background.
  const save = (e) => {
    e.preventDefault();
    const body = normalizeAnnouncement({ kind, items: rows, text });
    if (kind === 'rough' && !body.text) return setError('Write the announcement first.');
    if (kind === 'structured' && body.items.length === 0) return setError('Enter at least one company.');
    const temp = { ...body, id: `new-${Date.now()}`, authorName: user.name, createdAt: new Date().toISOString(), mine: true, isNew: false, pending: true };
    const add = (d, a) => ({ announcements: [a, ...d.announcements.filter((x) => x.id !== a.id)] });
    drafts.delete(DRAFT);
    mutate('/announcements', {
      optimistic: (d) => add(d, temp),
      send: () => api('/announcements', { method: 'POST', body }),
      done: (d, res) => add(d, { ...temp, id: res.id, pending: false }),
    }).then(() => refresh('/announcements').catch(() => {}), (err) => {
      drafts.set(DRAFT, { kind, rows, text });
      showToast(`Announcement was not posted: ${err.message} Open the form again to retry.`, { error: true });
    });
    navigate('/announcements');
  };

  return (
    <form className="setup" onSubmit={save}>
      <header>
        <h1>Add announcement</h1>
        <p className="muted">Everyone with a profile here can see it.</p>
      </header>
      <div className="tabs">
        {[['structured', 'Structured'], ['rough', 'Unstructured']].map(([k, t]) => (
          <button key={k} type="button" className={`tab ${kind === k ? 'on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>{t}</button>
        ))}
      </div>
      <section className="card section">
        {kind === 'structured' ? rows.map((row, i) => (
          <div className="ann-row" key={i}>
            {ANNOUNCEMENT_ITEM_FIELDS.map((f) => (
              <label className="field" key={f.key}>
                <span>{f.label}</span>
                <input type="text" inputMode={f.type === 'url' ? 'url' : undefined} maxLength={300} value={row[f.key] || ''}
                  required={f.key === 'company' && isFilled(row)} onChange={(e) => setCell(i, f.key, e.target.value)} />
              </label>
            ))}
          </div>
        )) : (
          <textarea rows={10} aria-label="Announcement" placeholder="Write anything here" maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} />
        )}
      </section>
      <div className="savebar">
        {error && <span className="error" role="alert">{error}</span>}
        <Link className="btn" to="/announcements" onClick={() => drafts.delete(DRAFT)}>Cancel</Link>
        <button className="btn primary">Post</button>
      </div>
    </form>
  );
}

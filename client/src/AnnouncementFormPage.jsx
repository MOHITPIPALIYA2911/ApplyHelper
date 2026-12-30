import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { ANNOUNCEMENT_ITEM_FIELDS, MAX_ANNOUNCEMENT_ITEMS } from '../../shared/schema.js';

const isFilled = (row) => Object.values(row).some((v) => v.trim());

export default function AnnouncementFormPage() {
  const navigate = useNavigate();
  const [kind, setKind] = useState('structured');
  const [rows, setRows] = useState([{}]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Typing in the last row opens the next one.
  const setCell = (i, key, value) => setRows((list) => {
    const next = list.map((row, j) => (j === i ? { ...row, [key]: value } : row));
    if (isFilled(next[next.length - 1]) && next.length < MAX_ANNOUNCEMENT_ITEMS) next.push({});
    return next;
  });

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api('/announcements', { method: 'POST', body: kind === 'structured' ? { kind, items: rows } : { kind, text } });
      navigate('/announcements');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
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
        <Link className="btn" to="/announcements">Cancel</Link>
        <button className="btn primary" disabled={saving}>{saving ? 'Posting…' : 'Post'}</button>
      </div>
    </form>
  );
}

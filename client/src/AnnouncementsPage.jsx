import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { formatTime, today } from './board.js';

// The browser extension opens these in a new window; without it they open in a new tab.
function JobLink({ href }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" data-applykit-window="">{href}</a>;
}

// Turns web addresses inside free text into links.
function LinkedText({ text }) {
  return text.split(/(https?:\/\/[^\s<>"]+)/i).map((part, i) =>
    i % 2 ? <JobLink key={i} href={part} /> : part,
  );
}

export default function AnnouncementsPage() {
  const [list, setList] = useState(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/announcements')
      .then(({ announcements }) => {
        setList(announcements);
        if (announcements.some((a) => a.isNew)) {
          api('/announcements/seen', { method: 'POST', body: { at: announcements[0].createdAt } }).catch(() => {});
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  if (!list) return <div className="center muted">{error || 'Loading…'}</div>;

  const run = async (key, action) => {
    setBusy(key);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy('');
    }
  };

  const add = (a, i) => run(`${a.id}:${i}`, async () => {
    await api(`/announcements/${a.id}/items/${i}/add`, { method: 'POST', body: { appliedDate: today() } });
    setList((all) => all.map((x) => (x.id === a.id ? { ...x, items: x.items.map((it, j) => (j === i ? { ...it, added: true } : it)) } : x)));
  });

  const remove = (a) => {
    if (!window.confirm('Delete this announcement for everyone? This cannot be undone.')) return;
    run(a.id, async () => {
      await api(`/announcements/${a.id}`, { method: 'DELETE' });
      setList((all) => all.filter((x) => x.id !== a.id));
    });
  };

  return (
    <div className="companies announcements">
      <header className="companies-head">
        <h1>Announcements</h1>
        <div className="row">
          <Link className="btn" to="/">Back to board</Link>
          <Link className="btn primary" to="/announcements/new">+ Add announcement</Link>
        </div>
      </header>
      {error && <span className="error" role="alert">{error}</span>}
      {list.length === 0 && <p className="card muted empty">No announcements yet.</p>}
      {list.map((a) => (
        <article className="card ann" key={a.id}>
          <div className="row between">
            <div className="row">
              <strong>{a.authorName}</strong>
              <time className="muted small" dateTime={a.createdAt}>{formatTime(a.createdAt)}</time>
              {a.isNew && <span className="badge">New</span>}
            </div>
            {a.mine && <button type="button" className="btn small danger" disabled={busy === a.id} onClick={() => remove(a)}>Delete</button>}
          </div>
          {a.kind === 'rough' ? <p className="ann-text"><LinkedText text={a.text} /></p> : a.items.map((item, i) => (
            <div className="ann-item" key={i}>
              <div className="grow">
                <strong>{item.company}</strong>
                {item.link && <div><JobLink href={item.link} /></div>}
                {item.other && <div className="muted">{item.other}</div>}
              </div>
              <button type="button" className="btn small" disabled={item.added || busy === `${a.id}:${i}`}
                aria-label={item.added ? `${item.company} added` : `Add ${item.company} to companies`} onClick={() => add(a, i)}>
                {item.added ? '✓ Added' : '+ Add to companies'}
              </button>
            </div>
          ))}
        </article>
      ))}
    </div>
  );
}

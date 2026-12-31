import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { formatTime, today } from './board.js';
import { mutate, refresh, useCached } from './cache.js';
import { confirmDialog, showToast } from './ui.jsx';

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
  const { data, error } = useCached('/announcements');
  const list = data?.announcements;
  const [newIds, setNewIds] = useState([]);
  const reported = useRef(new Set());

  // Tell the server these were seen, but keep their "New" label until the page is closed.
  useEffect(() => {
    const fresh = (list || []).filter((a) => a.isNew && !reported.current.has(a.id)).map((a) => a.id);
    if (fresh.length === 0) return;
    fresh.forEach((id) => reported.current.add(id));
    setNewIds((ids) => [...ids, ...fresh]);
    const at = list.find((a) => fresh.includes(a.id)).createdAt;
    mutate('/announcements', {
      optimistic: (d) => ({ announcements: d.announcements.map((a) => (fresh.includes(a.id) ? { ...a, isNew: false } : a)) }),
      send: () => api('/announcements/seen', { method: 'POST', body: { at } }),
    }).catch(() => {});
  }, [list]);

  if (!list) return <div className="center muted">{error || 'Loading…'}</div>;

  const add = (a, i) => {
    const name = a.items[i].company;
    mutate('/announcements', {
      optimistic: (d) => ({
        announcements: d.announcements.map((x) => (x.id === a.id ? { ...x, items: x.items.map((it, j) => (j === i ? { ...it, added: true } : it)) } : x)),
      }),
      send: () => api(`/announcements/${a.id}/items/${i}/add`, { method: 'POST', body: { appliedDate: today() } }),
    }).then(() => refresh('/companies').catch(() => {}), (e) => showToast(`${name} was not added: ${e.message}`, { error: true }));
  };

  const remove = async (a) => {
    if (!(await confirmDialog({ title: 'Delete announcement?', text: 'It is deleted for everyone. This cannot be undone.', action: 'Delete' }))) return;
    mutate('/announcements', {
      optimistic: (d) => ({ announcements: d.announcements.filter((x) => x.id !== a.id) }),
      send: () => api(`/announcements/${a.id}`, { method: 'DELETE' }),
    }).catch((e) => showToast(`Announcement was not deleted: ${e.message}`, { error: true }));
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
      {list.length === 0 && <p className="card muted empty">No announcements yet.</p>}
      {list.map((a) => (
        <article className="card ann" key={a.id}>
          <div className="row between">
            <div className="row">
              <strong>{a.authorName}</strong>
              <time className="muted small" dateTime={a.createdAt}>{formatTime(a.createdAt)}</time>
              {newIds.includes(a.id) && <span className="badge">New</span>}
            </div>
            {a.mine && <button type="button" className="btn small danger" disabled={a.pending} onClick={() => remove(a)}>Delete</button>}
          </div>
          {a.kind === 'rough' ? <p className="ann-text"><LinkedText text={a.text} /></p> : a.items.map((item, i) => (
            <div className="ann-item" key={i}>
              <div className="grow">
                <strong>{item.company}</strong>
                {item.link && <div><JobLink href={item.link} /></div>}
                {item.other && <div className="muted">{item.other}</div>}
              </div>
              <button type="button" className="btn small" disabled={item.added || a.pending}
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

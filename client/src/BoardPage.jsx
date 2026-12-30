import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { mdiBullhorn, mdiDomain, mdiDownload, mdiLogout } from '@mdi/js';
import { api, fileUrl, formatSize } from './api.js';
import { buildSections, copyText, DATE_FORMATS, formatDate } from './board.js';

function Draggable({ value, label, onCopy, className = 'drag', children }) {
  return (
    <button
      type="button"
      className={className}
      draggable
      title="Drag into a form field, or click to copy"
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', value);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => onCopy(value, label)}
    >
      {children}
    </button>
  );
}

function DateField({ field, onCopy }) {
  const [format, setFormat] = useState(field.format);
  const [open, setOpen] = useState(false);
  const value = formatDate(field.iso, format);
  return (
    <div className="date-field">
      <div className="date-row">
        <Draggable value={value} label={field.label} onCopy={onCopy}>
          <span className="drag-label">{field.label}</span>
          <span className="drag-value">{value}</span>
        </Draggable>
        <button type="button" className={`date-toggle ${open ? 'on' : ''}`} aria-expanded={open}
          aria-label={`Change format of ${field.label}`} title="Change date format" onClick={() => setOpen(!open)}>
          ⇄
        </button>
      </div>
      {open && (
        <div className="date-options">
          {Object.keys(DATE_FORMATS).map((k) => (
            <button key={k} type="button" className={`date-opt ${k === format ? 'on' : ''}`} title={k}
              onClick={() => { setFormat(k); setOpen(false); }}>
              {formatDate(field.iso, k)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DocCard({ file }) {
  const [blob, setBlob] = useState(null);

  useEffect(() => {
    let alive = true;
    let url;
    fetch(fileUrl(file.id), { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((b) => {
        if (!alive) return;
        const f = new File([b], file.filename, { type: file.mime });
        url = URL.createObjectURL(f);
        setBlob({ f, url });
      })
      .catch(() => {});
    return () => {
      alive = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file.id, file.filename, file.mime]);

  const onDragStart = (e) => {
    const dt = e.dataTransfer;
    dt.effectAllowed = 'copy';
    const abs = new URL(fileUrl(file.id), window.location.href).href;
    dt.setData('DownloadURL', `${file.mime}:${file.filename}:${blob?.url || abs}`);
    // Marker read by the ApplyKit browser extension.
    dt.setData('application/x-applykit-file', file.id);
  };

  return (
    <div className="doc-card" draggable data-applykit-file={file.id} data-applykit-name={file.filename} data-applykit-mime={file.mime} onDragStart={onDragStart} title={`${file.filename} · ${formatSize(file.size)}`}>
      <span className="doc-icon">{file.filename.split('.').pop().toUpperCase()}</span>
      <div className="grow">
        <strong className="ellipsis block">{file.label}</strong>
        <div className="muted small ellipsis">{file.filename}</div>
      </div>
      <a className="icon-btn" href={fileUrl(file.id)} draggable={false} aria-label={`Download ${file.label}`} title="Download">
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d={mdiDownload} fill="currentColor" /></svg>
      </a>
    </div>
  );
}

export default function BoardPage({ user, onLogout }) {
  const [profile, setProfile] = useState(null);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('all');
  const [toast, setToast] = useState('');
  const [unread, setUnread] = useState(false);
  const timer = useRef();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    Promise.all([api('/profile'), api('/files')])
      .then(([p, f]) => {
        setProfile(p.profile);
        setFiles(f.files);
      })
      .catch((e) => setError(e.message));
    return () => clearTimeout(timer.current);
  }, []);

  // Check for new announcements on opening the board and on coming back to this tab.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible') api('/announcements/unread').then((d) => setUnread(d.unread)).catch(() => {});
    };
    check();
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, []);

  const sections = useMemo(() => (profile ? buildSections(profile) : []), [profile]);

  const showToast = (text, ms = 1400) => {
    setToast(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), ms);
  };

  // Message passed along by the page that sent the user here.
  const message = location.state?.toast;
  useEffect(() => {
    if (!message) return;
    showToast(message, 2500);
    navigate('/', { replace: true, state: null });
  }, [message, navigate]);

  const onCopy = async (value, label) => {
    try {
      await copyText(value);
      showToast(`Copied ${label}`);
    } catch {
      showToast('Could not copy');
    }
  };

  if (!profile) return <div className="center muted">{error || 'Loading…'}</div>;

  const visible = sections.filter((s) => tab === 'all' || tab === s.key);
  const docs = tab === 'all' || tab === 'documents' ? files : [];
  const tabs = [['all', 'All'], ...(files.length ? [['documents', 'Documents']] : []), ...sections.map((s) => [s.key, s.title])];

  return (
    <div className="board">
      <header className="board-head">
        <div className="row between">
          <div className="brand small-brand"><img src="/favicon.svg" alt="" width="22" height="22" /> {user.name}</div>
          <div className="row head-icons">
            <button type="button" className="icon-btn" aria-label="Log out" title="Log out" onClick={onLogout}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={mdiLogout} fill="currentColor" /></svg>
            </button>
            <Link className="icon-btn" to="/announcements" title="Announcements" aria-label={unread ? 'Announcements, new' : 'Announcements'}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d={mdiBullhorn} fill="currentColor" /></svg>
              {unread && <span className="dot" />}
            </Link>
          </div>
        </div>
        <nav className="tabs">
          {tabs.map(([k, t]) => (
            <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => { setTab(k); window.scrollTo(0, 0); }}>
              {t}
            </button>
          ))}
        </nav>
      </header>

      <main className="board-main">
        {docs.length > 0 && (
          <section className="bsec">
            <h2>Documents</h2>
            <div className="doc-grid">
              {docs.map((f) => <DocCard key={f.id} file={f} />)}
            </div>
          </section>
        )}
        {visible.map((s) => (
          <section className="bsec" key={s.key}>
            <h2>{s.title}</h2>
            {s.cards.map((c, i) => (
              <div className="bcard" key={i}>
                {c.title && <h3>{c.title}</h3>}
                {c.fields.map((f, j) => f.iso ? (
                  <DateField key={j} field={f} onCopy={onCopy} />
                ) : (
                  <Draggable key={j} value={f.value} label={f.label} onCopy={onCopy}>
                    <span className="drag-label">{f.label}</span>
                    <span className={`drag-value ${f.long ? 'long' : ''}`}>{f.value}</span>
                  </Draggable>
                ))}
                {c.skills?.length > 0 && (
                  <div className="chips pad">
                    {c.skills.map((sk) => (
                      <Draggable key={sk} className="chip drag-chip" value={sk} label={sk} onCopy={onCopy}>{sk}</Draggable>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </section>
        ))}
        {visible.length === 0 && docs.length === 0 && (
          <p className="muted empty">Nothing here yet. Use Edit details below to add your information.</p>
        )}
      </main>

      {toast && <div className="toast" role="status">{toast}</div>}
      <footer className="board-foot">
        <Link className="btn small" to="/setup">✎ Edit details</Link>
        <div className="row">
          <Link className="btn small primary" to="/companies/new">+ Add company</Link>
          <Link className="btn small" to="/companies" aria-label="Companies" title="Companies">
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d={mdiDomain} fill="currentColor" /></svg>
          </Link>
        </div>
      </footer>
    </div>
  );
}

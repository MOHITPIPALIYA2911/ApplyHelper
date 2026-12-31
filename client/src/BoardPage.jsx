import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { mdiDomain, mdiDownload } from '@mdi/js';
import { fileUrl, formatSize } from './api.js';
import { blobUrl, useCached } from './cache.js';
import { Icon, showToast } from './ui.jsx';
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
  const [localUrl, setLocalUrl] = useState(null);

  useEffect(() => {
    let alive = true;
    blobUrl(file).then((url) => alive && setLocalUrl(url));
    return () => {
      alive = false;
    };
  }, [file]);

  const onDragStart = (e) => {
    const dt = e.dataTransfer;
    dt.effectAllowed = 'copy';
    const abs = new URL(fileUrl(file.id), window.location.href).href;
    dt.setData('DownloadURL', `${file.mime}:${file.filename}:${localUrl || abs}`);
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
        <Icon path={mdiDownload} size={16} />
      </a>
    </div>
  );
}

export default function BoardPage() {
  const { data: profileData, error } = useCached('/profile');
  const { data: filesData } = useCached('/files');
  const [tab, setTab] = useState('all');
  const profile = profileData?.profile;
  const files = filesData?.files || [];

  const sections = useMemo(() => (profile ? buildSections(profile) : []), [profile]);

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
      <div className="board-head">
        <nav className="tabs">
          {tabs.map(([k, t]) => (
            <button key={k} className={`tab ${tab === k ? 'on' : ''}`} onClick={() => { setTab(k); window.scrollTo(0, 0); }}>
              {t}
            </button>
          ))}
        </nav>
      </div>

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

      <footer className="board-foot">
        <Link className="btn small" to="/setup">✎ Edit details</Link>
        <div className="row">
          <Link className="btn small primary" to="/companies/new">+ Add company</Link>
          <Link className="btn small" to="/companies" aria-label="Companies" title="Companies">
            <Icon path={mdiDomain} size={16} />
          </Link>
        </div>
      </footer>
    </div>
  );
}

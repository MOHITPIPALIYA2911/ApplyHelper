import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate } from 'react-router-dom';
import { api, fileUrl, formatSize } from './api.js';
import { GROUPS, LISTS, TEXTS, CUSTOM_LINK_FIELDS, MAX_ITEMS, MAX_FILE_BYTES, MAX_FILES, ALLOWED_EXT, emailSuffix } from '../../shared/schema.js';

function toDisplay(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function toIso(text) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return '';
  const [, d, mo, y] = m;
  const date = new Date(Date.UTC(+y, +mo - 1, +d));
  if (+y < 1900 || date.getUTCMonth() !== +mo - 1 || date.getUTCDate() !== +d) return '';
  return `${y}-${mo}-${d}`;
}

function DayMonthYearInput({ value, onChange }) {
  const [text, setText] = useState(() => toDisplay(value));
  const ref = useRef(null);
  const invalid = text !== '' && !toIso(text);

  useEffect(() => {
    ref.current?.setCustomValidity(invalid ? 'Enter the date as DD/MM/YYYY.' : '');
  }, [invalid]);

  const change = (e) => {
    const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
    const next = [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/');
    setText(next);
    onChange(toIso(next));
  };

  return <input ref={ref} type="text" inputMode="numeric" placeholder="DD/MM/YYYY" maxLength={10} value={text} onChange={change} />;
}

const EMAIL_HINT = 'yourname';

// Shows the domain in light text after what is typed; it is added when the profile is saved.
function EmailInput({ value, onChange }) {
  return (
    <span className="email-input">
      <input type="text" inputMode="email" autoCapitalize="none" spellCheck={false} maxLength={300}
        placeholder={EMAIL_HINT} value={value} onChange={(e) => onChange(e.target.value)} />
      <span className="email-ghost" aria-hidden="true">
        <span>{value || EMAIL_HINT}</span>{value ? emailSuffix(value) : '@gmail.com'}
      </span>
    </span>
  );
}

export function Field({ field, value, onChange }) {
  if (field.type === 'email') {
    return (
      <label className={`field ${field.wide ? 'wide' : ''}`}>
        <span>{field.label}</span>
        <EmailInput value={value || ''} onChange={onChange} />
      </label>
    );
  }
  if (field.format === 'DD/MM/YYYY') {
    return (
      <label className={`field ${field.wide ? 'wide' : ''}`}>
        <span>{field.label}</span>
        <DayMonthYearInput value={value} onChange={onChange} />
      </label>
    );
  }
  if (field.type === 'select') {
    const options = value && !field.options.includes(value) ? [...field.options, value] : field.options;
    return (
      <label className={`field ${field.wide ? 'wide' : ''}`}>
        <span>{field.label}</span>
        <select value={value || ''} onChange={(e) => onChange(e.target.value)}>
          {!field.noEmpty && <option value="">Select</option>}
          {options.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </label>
    );
  }
  if (field.type === 'checkbox') {
    return (
      <label className="check wide">
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} />
        {field.label}
      </label>
    );
  }
  const common = {
    value: value || '',
    placeholder: field.placeholder,
    required: field.required,
    onChange: (e) => onChange(e.target.value),
    maxLength: field.type === 'textarea' ? 8000 : 300,
  };
  // Use text inputs for urls so partial values never block saving.
  const type = field.type === 'date' || field.type === 'tel' ? field.type : 'text';
  return (
    <label className={`field ${field.wide ? 'wide' : ''}`}>
      <span>{field.label}</span>
      {field.type === 'textarea' ? (
        <textarea rows={4} {...common} />
      ) : (
        <input type={type} inputMode={field.type === 'url' ? 'url' : undefined} {...common} />
      )}
    </label>
  );
}

function AddLinkDialog({ onAdd, onClose }) {
  const [link, setLink] = useState({ title: '', url: '' });
  const ref = useRef(null);

  useEffect(() => {
    ref.current.showModal();
  }, []);

  const submit = (e) => {
    e.preventDefault();
    // React events pass through the portal, and this must not submit the page's own form.
    e.stopPropagation();
    onAdd({ title: link.title.trim(), url: link.url.trim() });
    onClose();
  };

  return createPortal(
    <dialog ref={ref} className="card dialog" aria-label="Add link" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <h2>Add link</h2>
        {CUSTOM_LINK_FIELDS.map((f) => (
          <Field key={f.key} field={{ ...f, required: true }} value={link[f.key]} onChange={(v) => setLink((l) => ({ ...l, [f.key]: v }))} />
        ))}
        <div className="row dialog-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary">Add</button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}

function CustomLinks({ links, onChange }) {
  const [adding, setAdding] = useState(false);
  return (
    <>
      {links.map((l, i) => (
        <div className="field" key={i}>
          <span className="row between">
            <span className="ellipsis">{l.title || 'Link'}</span>
            <button type="button" className="link danger" aria-label={`Remove ${l.title || 'link'}`}
              onClick={() => onChange(links.filter((_, j) => j !== i))}>Remove</button>
          </span>
          <input type="text" inputMode="url" maxLength={300} aria-label={l.title || 'Link'} value={l.url}
            onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
        </div>
      ))}
      {links.length < MAX_ITEMS && (
        <button type="button" className="btn dashed add-link" onClick={() => setAdding(true)}>+ Add link</button>
      )}
      {adding && <AddLinkDialog onAdd={(link) => onChange([...links, link])} onClose={() => setAdding(false)} />}
    </>
  );
}

function SkillsInput({ skills, onChange }) {
  const [draft, setDraft] = useState('');
  const add = (raw) => {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    const next = [...skills];
    for (const p of parts) if (!next.some((s) => s.toLowerCase() === p.toLowerCase())) next.push(p);
    onChange(next);
    setDraft('');
  };
  return (
    <div className="stack">
      <div className="chips">
        {skills.map((s) => (
          <span key={s} className="chip">
            {s}
            <button type="button" aria-label={`Remove ${s}`} onClick={() => onChange(skills.filter((x) => x !== s))}>×</button>
          </span>
        ))}
      </div>
      <div className="row">
        <input
          aria-label="Add skill"
          placeholder="Type a skill and press Enter, or paste a comma list"
          value={draft}
          onChange={(e) => (e.target.value.includes(',') ? add(e.target.value) : setDraft(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(draft);
            }
          }}
          onBlur={() => draft.trim() && add(draft)}
        />
        <button type="button" className="btn" onClick={() => add(draft)}>Add</button>
      </div>
    </div>
  );
}

function Documents({ files, setFiles }) {
  const [label, setLabel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);

  const upload = async (file) => {
    if (!file) return;
    setError('');
    if (file.size > MAX_FILE_BYTES) return setError('File must be 5 MB or smaller.');
    const body = new FormData();
    body.append('label', label.trim() || (files.length === 0 ? 'Resume' : file.name));
    body.append('file', file);
    setBusy(true);
    try {
      const res = await api('/files', { method: 'POST', body });
      setFiles((prev) => [...prev, res.file]);
      setLabel('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async (f) => {
    if (!window.confirm(`Delete ${f.label}?`)) return;
    try {
      await api(`/files/${f.id}`, { method: 'DELETE' });
      setFiles((prev) => prev.filter((x) => x.id !== f.id));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="stack">
      {files.map((f) => (
        <div key={f.id} className="doc-row">
          <div className="grow">
            <strong>{f.label}</strong>
            <div className="muted small ellipsis">{f.filename} · {formatSize(f.size)}</div>
          </div>
          <a className="btn small" href={fileUrl(f.id)}>Download</a>
          <button type="button" className="btn small danger" onClick={() => remove(f)}>Delete</button>
        </div>
      ))}
      {files.length < MAX_FILES && (
        <div
          className="dropzone"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            upload(e.dataTransfer.files[0]);
          }}
        >
          <input aria-label="Document name" placeholder={files.length ? 'Document name, e.g. Marksheet' : 'Resume'}
            value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} />
          <input ref={input} type="file" hidden aria-label="Choose document"
            accept={ALLOWED_EXT.map((x) => `.${x}`).join(',')} onChange={(e) => upload(e.target.files[0])} />
          <button type="button" className="btn" disabled={busy} onClick={() => input.current.click()}>
            {busy ? 'Uploading…' : 'Choose file'}
          </button>
          <span className="muted small">or drop a file here. PDF, DOC, DOCX, PNG, JPG, TXT up to 5 MB. Documents save right away.</span>
        </div>
      )}
      {error && <div className="error" role="alert">{error}</div>}
    </div>
  );
}

export default function SetupPage({ user, onUser, onLogout }) {
  const navigate = useNavigate();
  const [profile, setProfile] = useState(null);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    Promise.all([api('/profile'), api('/files')])
      .then(([p, f]) => {
        setProfile(p.profile);
        setFiles(f.files);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!profile) return <div className="center muted">{error || 'Loading…'}</div>;

  const update = (fn) => {
    setProfile((p) => fn(p));
    setDirty(true);
  };
  const setGroup = (g, k, v) => update((p) => ({ ...p, [g]: { ...p[g], [k]: v } }));
  const setItem = (l, i, k, v) => update((p) => ({ ...p, [l]: p[l].map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api('/profile', { method: 'PUT', body: { profile } });
      setDirty(false);
      onUser(res.user);
      navigate('/');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const sections = [
    ...GROUPS.map((g) => [g.key, g.title]),
    ['experience', 'Experience'],
    ['education', 'Education'],
    ['skills', 'Skills'],
    ['projects', 'Projects'],
    ['about', 'About'],
    ['custom', 'Custom answers'],
    ['documents', 'Documents'],
  ];

  const renderList = (key) => {
    const l = LISTS.find((x) => x.key === key);
    return (
      <section className="card section" id={key}>
        <h2>{l.title}</h2>
        {profile[key].map((item, i) => (
          <div className="item" key={i}>
            <div className="item-head">
              <strong>{item[l.titleKey] || `${l.item} ${i + 1}`}</strong>
              <div className="row">
                {i > 0 && (
                  <button type="button" className="btn small" aria-label={`Move ${l.item} up`}
                    onClick={() => update((p) => {
                      const arr = [...p[key]];
                      [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
                      return { ...p, [key]: arr };
                    })}>↑</button>
                )}
                <button type="button" className="btn small danger"
                  onClick={() => update((p) => ({ ...p, [key]: p[key].filter((_, j) => j !== i) }))}>Remove</button>
              </div>
            </div>
            <div className="grid">
              {l.fields
                .filter((f) => !(f.key === 'endDate' && item.current))
                .map((f) => (
                  <Field key={f.key} field={f} value={item[f.key]} onChange={(v) => setItem(key, i, f.key, v)} />
                ))}
            </div>
          </div>
        ))}
        <button type="button" className="btn dashed" onClick={() => update((p) => ({ ...p, [key]: [...p[key], {}] }))}>
          + Add {l.item.toLowerCase()}
        </button>
      </section>
    );
  };

  return (
    <form className="setup" onSubmit={save}
      onKeyDown={(e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && e.preventDefault()}>
      <header className="setup-head">
        <div>
          <h1>{user.setupDone ? 'Edit your details' : `Hi ${user.name}, fill in your details`}</h1>
          <p className="muted">Everything is optional. Only filled fields show up on your board.</p>
        </div>
        {!user.setupDone && <button type="button" className="link" onClick={onLogout}>Switch profile</button>}
      </header>
      <nav className="jump">
        {sections.map(([id, t]) => <a key={id} href={`#${id}`}>{t}</a>)}
      </nav>

      {GROUPS.map((g) => (
        <section className="card section" id={g.key} key={g.key}>
          <h2>{g.title}</h2>
          <div className="grid">
            {g.fields.map((f) => (
              <Field key={f.key} field={f} value={profile[g.key][f.key]} onChange={(v) => setGroup(g.key, f.key, v)} />
            ))}
            {g.key === 'links' && (
              <CustomLinks links={profile.customLinks} onChange={(customLinks) => update((p) => ({ ...p, customLinks }))} />
            )}
          </div>
        </section>
      ))}

      {renderList('experience')}
      {renderList('education')}

      <section className="card section" id="skills">
        <h2>Skills</h2>
        <SkillsInput skills={profile.skills} onChange={(skills) => update((p) => ({ ...p, skills }))} />
      </section>

      {renderList('projects')}

      <section className="card section" id="about">
        <h2>About</h2>
        <div className="grid">
          {TEXTS.map((t) => (
            <Field key={t.key} field={{ ...t, type: 'textarea', wide: true }} value={profile[t.key]}
              onChange={(v) => update((p) => ({ ...p, [t.key]: v }))} />
          ))}
        </div>
      </section>

      {renderList('custom')}

      <section className="card section" id="documents">
        <h2>Documents</h2>
        <Documents files={files} setFiles={setFiles} />
      </section>

      <div className="savebar">
        {error && <span className="error" role="alert">{error}</span>}
        {user.setupDone && (
          <Link className="btn" to="/" onClick={(e) => dirty && !window.confirm('Discard unsaved changes?') && e.preventDefault()}>
            Cancel
          </Link>
        )}
        <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save and open board'}</button>
      </div>
    </form>
  );
}

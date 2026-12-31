import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, fileUrl, formatSize } from './api.js';
import { commit, mutate, peek, useCached } from './cache.js';
import { canLeave, confirmDialog, useLeaveGuard } from './ui.jsx';
import { GROUPS, LISTS, TEXTS, MAX_FILE_BYTES, MAX_FILES, ALLOWED_EXT, emailSuffix } from '../../shared/schema.js';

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

function Documents() {
  const { data, error: loadError } = useCached('/files');
  const files = data?.files;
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
      commit('/files', (d) => ({ files: [...d.files.filter((f) => f.id !== res.file.id), res.file] }));
      setLabel('');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  const remove = async (f) => {
    if (!(await confirmDialog({ title: `Delete ${f.label}?`, text: 'This cannot be undone.', action: 'Delete' }))) return;
    setError('');
    try {
      await mutate('/files', {
        optimistic: (d) => ({ files: d.files.filter((x) => x.id !== f.id) }),
        send: () => api(`/files/${f.id}`, { method: 'DELETE' }),
      });
    } catch (err) {
      setError(err.message);
    }
  };

  if (!files) return <p className="muted">{loadError || 'Loading…'}</p>;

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

export default function SetupPage({ user, onUser }) {
  const navigate = useNavigate();
  const { data, error: loadError } = useCached('/profile');
  const [edits, setEdits] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dirty = edits !== null;
  const profile = edits || data?.profile;

  useLeaveGuard(dirty);

  if (!profile) return <div className="center muted">{loadError || 'Loading…'}</div>;

  const update = (fn) => setEdits((p) => fn(p || peek('/profile').profile));
  const setGroup = (g, k, v) => update((p) => ({ ...p, [g]: { ...p[g], [k]: v } }));
  const setItem = (l, i, k, v) => update((p) => ({ ...p, [l]: p[l].map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api('/profile', { method: 'PUT', body: { profile } });
      commit('/profile', () => ({ profile: res.profile }));
      setEdits(null);
      onUser(res.user);
      navigate('/');
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const cancel = async (e) => {
    e.preventDefault();
    if (await canLeave()) navigate('/');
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

  const renderItems = (key) => {
    const l = LISTS.find((x) => x.key === key);
    return (
      <>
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
      </>
    );
  };

  const renderList = (key) => (
    <section className="card section" id={key}>
      <h2>{LISTS.find((x) => x.key === key).title}</h2>
      {renderItems(key)}
    </section>
  );

  return (
    <form className="setup" onSubmit={save}
      onKeyDown={(e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && e.preventDefault()}>
      <header className="setup-head">
        <div>
          <h1>{user.setupDone ? 'Edit your details' : `Hi ${user.name}, fill in your details`}</h1>
          <p className="muted">Everything is optional. Only filled fields show up on your board.</p>
        </div>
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
          </div>
          {g.key === 'links' && renderItems('customLinks')}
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
        <Documents />
      </section>

      <div className="savebar">
        {error && <span className="error" role="alert">{error}</span>}
        {user.setupDone && (
          <Link className="btn" to="/" onClick={cancel}>
            Cancel
          </Link>
        )}
        <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Save and open board'}</button>
      </div>
    </form>
  );
}

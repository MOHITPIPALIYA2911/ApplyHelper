import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from './api.js';
import { today } from './board.js';
import { drafts, mutate, useCached } from './cache.js';
import { Field } from './SetupPage.jsx';
import { showToast, useLeaveGuard } from './ui.jsx';
import { COMPANY_FIELDS, COMPANY_STATUSES, normalizeCompany } from '../../shared/schema.js';

const mapCompany = (id, fn) => (d) => ({ ...d, companies: d.companies.map((c) => (c.id === id ? fn(c) : c)) });

function saveNew(data) {
  const temp = { ...data, id: `new-${Date.now()}`, log: [], pending: true };
  const add = (d, c) => ({ ...d, companies: [c, ...d.companies.filter((x) => x.id !== c.id)] });
  return mutate('/companies', {
    optimistic: (d) => add(d, temp),
    send: () => api('/companies', { method: 'POST', body: data }),
    done: (d, res) => add(d, res.company),
  });
}

function saveEdit(id, data) {
  return mutate('/companies', {
    optimistic: mapCompany(id, (c) => ({ ...c, ...data })),
    send: () => api(`/companies/${id}`, { method: 'PUT', body: data }),
    done: (d, res) => mapCompany(id, () => res.company)(d),
  });
}

export default function CompanyFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, error: loadError } = useCached('/companies');
  const draftKey = `company:${id || 'new'}`;
  const [edits, setEdits] = useState(() => drafts.get(draftKey) || (id ? null : { status: COMPANY_STATUSES[0], appliedDate: today() }));
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);
  useLeaveGuard(touched);
  const company = edits || data?.companies.find((c) => c.id === id && !c.deletedAt);
  const back = id ? '/companies' : '/';

  if (!company) {
    return (
      <div className="center muted">
        {data || loadError ? (
          <div className="stack"><span>{loadError || 'Company not found.'}</span><Link className="btn" to="/companies">Back to companies</Link></div>
        ) : 'Loading…'}
      </div>
    );
  }

  // The page closes at once; the save finishes in the background.
  const save = (e) => {
    e.preventDefault();
    const clean = normalizeCompany(company);
    if (!clean.company) return setError('Enter the company name.');
    drafts.delete(draftKey);
    (id ? saveEdit(id, clean) : saveNew(clean)).then(
      () => showToast(`Saved ${clean.company}`),
      (err) => {
        drafts.set(draftKey, company);
        showToast(`${clean.company} was not saved: ${err.message} Open the form again to retry.`, { error: true });
      },
    );
    navigate(back);
  };

  return (
    <form className="setup" onSubmit={save}>
      <header>
        <h1>{id ? 'Edit company' : 'Add company'}</h1>
        <p className="muted">Only the company name is required.</p>
      </header>
      <section className="card section">
        <div className="grid">
          {COMPANY_FIELDS.map((f) => (
            <Field key={f.key} field={f.required ? { ...f, label: `${f.label} *` } : f} value={company[f.key]}
              onChange={(v) => {
                setTouched(true);
                setEdits((c) => ({ ...(c || company), [f.key]: v }));
              }} />
          ))}
        </div>
      </section>
      <div className="savebar">
        {error && <span className="error" role="alert">{error}</span>}
        <Link className="btn" to={back} onClick={() => drafts.delete(draftKey)}>Cancel</Link>
        <button className="btn primary">Submit</button>
      </div>
    </form>
  );
}

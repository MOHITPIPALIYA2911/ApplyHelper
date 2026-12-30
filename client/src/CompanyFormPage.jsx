import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from './api.js';
import { Field } from './SetupPage.jsx';
import { COMPANY_FIELDS, COMPANY_STATUSES } from '../../shared/schema.js';

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function CompanyFormPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [company, setCompany] = useState(id ? null : { status: COMPANY_STATUSES[0], appliedDate: today() });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const back = id ? '/companies' : '/';

  useEffect(() => {
    if (!id) return;
    api('/companies')
      .then(({ companies }) => {
        const found = companies.find((c) => c.id === id);
        if (found) setCompany(found);
        else setError('Company not found.');
      })
      .catch((e) => setError(e.message));
  }, [id]);

  if (!company) {
    return (
      <div className="center muted">
        {error ? <div className="stack"><span>{error}</span><Link className="btn" to="/companies">Back to companies</Link></div> : 'Loading…'}
      </div>
    );
  }

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const res = await api(id ? `/companies/${id}` : '/companies', { method: id ? 'PUT' : 'POST', body: company });
      navigate(back, { state: id ? null : { toast: `Saved ${res.company.company}` } });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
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
              onChange={(v) => setCompany((c) => ({ ...c, [f.key]: v }))} />
          ))}
        </div>
      </section>
      <div className="savebar">
        {error && <span className="error" role="alert">{error}</span>}
        <Link className="btn" to={back}>Cancel</Link>
        <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : 'Submit'}</button>
      </div>
    </form>
  );
}

import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';
import { formatDate } from './board.js';
import { COMPANY_STATUSES } from '../../shared/schema.js';

const REJECTED = 'Rejected';

function Cell({ label, show, className = '', children }) {
  return <td data-label={label} className={`${className} ${show ? '' : 'blank'}`}>{show ? children : null}</td>;
}

const formatTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });

function CompanyLog({ log }) {
  if (log.length === 0) return <p className="muted small">No log yet. Changes made from now on will show here.</p>;
  return (
    <ul className="clog">
      {[...log].reverse().map((e, i) => (
        <li key={i}><time className="muted small nowrap" dateTime={e.at}>{formatTime(e.at)}</time><span>{e.text}</span></li>
      ))}
    </ul>
  );
}

function CompanyTable({ companies, busyId, openLogs, onLog, onStatus, onDelete }) {
  return (
    <div className="ctable-wrap">
      <table className="ctable">
        <thead>
          <tr>
            <th>Company</th><th>Role</th><th>Salary</th><th>Location</th><th>Applied</th><th>HR</th><th>Status</th><th aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {companies.map((c) => (
            <Fragment key={c.id}>
              <tr>
                <Cell label="Company" show>
                  <div>
                    <strong>{c.company}</strong>
                    {c.link && <div><a href={c.link} target="_blank" rel="noopener noreferrer">Open job ↗</a></div>}
                    {c.notes && <div className="muted small notes">{c.notes}</div>}
                  </div>
                </Cell>
                <Cell label="Role" show={c.role}>{c.role}</Cell>
                <Cell label="Salary" show={c.salary}>{c.salary}</Cell>
                <Cell label="Location" show={c.location}>{c.location}</Cell>
                <Cell label="Applied" show={c.appliedDate} className="nowrap">{c.appliedDate && formatDate(c.appliedDate, 'DD/MM/YYYY')}</Cell>
                <Cell label="HR" show={c.hrName || c.hrPhone}>
                  <div>
                    {c.hrName && <div>{c.hrName}</div>}
                    {c.hrPhone && <a className="nowrap" href={`tel:${c.hrPhone.replace(/[^\d+]/g, '')}`}>{c.hrPhone}</a>}
                  </div>
                </Cell>
                <Cell label="Status" show>
                  <select className={`status ${c.status.toLowerCase()}`} aria-label={`Status of ${c.company}`} value={c.status}
                    disabled={busyId === c.id} onChange={(e) => onStatus(c, e.target.value)}>
                    {COMPANY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Cell>
                <Cell label="" show>
                  <div className="actions">
                    <button type="button" className="btn small" aria-expanded={openLogs.has(c.id)} aria-label={`Log of ${c.company}`}
                      onClick={() => onLog(c.id)}>Log</button>
                    <Link className="btn small" to={`/companies/${c.id}/edit`} aria-label={`Edit ${c.company}`}>Edit</Link>
                    <button type="button" className="btn small danger" disabled={busyId === c.id} aria-label={`Delete ${c.company}`}
                      onClick={() => onDelete(c)}>Delete</button>
                  </div>
                </Cell>
              </tr>
              {openLogs.has(c.id) && (
                <tr className="log-row"><td colSpan={8}><CompanyLog log={c.log} /></td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function CompaniesPage() {
  const [companies, setCompanies] = useState(null);
  const [query, setQuery] = useState('');
  const [busyId, setBusyId] = useState('');
  const [openLogs, setOpenLogs] = useState(() => new Set());
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const timer = useRef();

  useEffect(() => {
    api('/companies').then((d) => setCompanies(d.companies)).catch((e) => setError(e.message));
    return () => clearTimeout(timer.current);
  }, []);

  const { active, rejected } = useMemo(() => {
    const q = query.trim().toLowerCase();
    const found = (companies || [])
      .filter((c) => !q || [c.company, c.role].some((v) => v.toLowerCase().includes(q)))
      .sort((a, b) => b.appliedDate.localeCompare(a.appliedDate));
    return { active: found.filter((c) => c.status !== REJECTED), rejected: found.filter((c) => c.status === REJECTED) };
  }, [companies, query]);

  if (!companies) return <div className="center muted">{error || 'Loading…'}</div>;

  const run = async (id, action) => {
    setBusyId(id);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId('');
    }
  };

  const onStatus = (c, status) => run(c.id, async () => {
    const res = await api(`/companies/${c.id}`, { method: 'PUT', body: { status } });
    setCompanies((list) => list.map((x) => (x.id === c.id ? res.company : x)));
    setToast(status === REJECTED ? `${c.company} moved to Rejected` : `${c.company}: ${status}`);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(''), 2000);
  });

  const onDelete = (c) => {
    if (!window.confirm(`Delete ${c.company}? This cannot be undone.`)) return;
    run(c.id, async () => {
      await api(`/companies/${c.id}`, { method: 'DELETE' });
      setCompanies((list) => list.filter((x) => x.id !== c.id));
    });
  };

  const onLog = (id) => setOpenLogs((open) => {
    const next = new Set(open);
    if (!next.delete(id)) next.add(id);
    return next;
  });

  const table = { busyId, openLogs, onLog, onStatus, onDelete };

  return (
    <div className="companies">
      <header className="companies-head">
        <h1>Companies</h1>
        <div className="row">
          <Link className="btn" to="/">Back to board</Link>
          <Link className="btn primary" to="/companies/new">+ Add company</Link>
        </div>
      </header>
      {companies.length > 0 && (
        <input type="search" aria-label="Search companies" placeholder="Search by company or role" value={query} onChange={(e) => setQuery(e.target.value)} />
      )}
      {error && <span className="error" role="alert">{error}</span>}

      <section className="card">
        {active.length > 0 ? <CompanyTable companies={active} {...table} /> : (
          <p className="muted empty">
            {companies.length === 0 ? 'No companies yet. Add the first one you applied to.' : query.trim() ? 'No matching companies here.' : 'No active applications.'}
          </p>
        )}
      </section>

      {rejected.length > 0 && (
        <details className="card rejected-box">
          <summary>Rejected ({rejected.length})</summary>
          <CompanyTable companies={rejected} {...table} />
        </details>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

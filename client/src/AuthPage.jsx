import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';

const COLORS = ['#2f5bea', '#d9480f', '#0c8599', '#7048e8'];

function Avatar({ name, index }) {
  return (
    <span className="avatar" style={{ background: COLORS[index % COLORS.length] }}>
      {name.trim()[0]?.toUpperCase()}
    </span>
  );
}

function PinInput({ value, onChange, label = '6-digit PIN', disabled, autoFocus = true }) {
  const ref = useRef(null);
  useEffect(() => {
    if (autoFocus && !disabled) ref.current?.focus();
  }, [autoFocus, disabled]);
  return (
    <label className="pin">
      <input
        ref={ref}
        aria-label={label}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      <span className="pin-boxes" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} className={`pin-box ${i < value.length ? 'filled' : ''} ${i === value.length ? 'active' : ''}`}>
            {i < value.length ? '•' : ''}
          </span>
        ))}
      </span>
    </label>
  );
}

export default function AuthPage({ onAuth }) {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState(null);
  const [creating, setCreating] = useState(false);
  const [pin, setPin] = useState('');
  const [name, setName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoadError('');
    api('/users').then(setData).catch((e) => setLoadError(e.message));
  };
  useEffect(load, []);

  const reset = () => {
    setSelected(null);
    setCreating(false);
    setPin('');
    setName('');
    setInviteCode('');
    setError('');
  };

  const login = async (value) => {
    setPin(value);
    if (value.length < 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      const { user } = await api('/auth/login', { method: 'POST', body: { id: selected.id, pin: value } });
      onAuth(user);
    } catch (err) {
      setError(err.message);
      setPin('');
      setBusy(false);
    }
  };

  const signup = async (e) => {
    e.preventDefault();
    if (pin.length !== 6) return setError('PIN must be exactly 6 digits.');
    setBusy(true);
    setError('');
    try {
      const { user } = await api('/auth/signup', { method: 'POST', body: { name, pin, inviteCode } });
      onAuth(user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  let body;
  if (loadError) {
    body = (
      <div className="stack">
        <div className="error" role="alert">{loadError}</div>
        <button className="btn" onClick={load}>Try again</button>
      </div>
    );
  } else if (!data) {
    body = <p className="muted">Loading…</p>;
  } else if (selected) {
    body = (
      <div className="stack picker-step">
        <Avatar name={selected.name} index={selected.index} />
        <h1>{selected.name}</h1>
        <p className="muted">Enter your 6-digit PIN</p>
        <PinInput value={pin} onChange={login} disabled={busy} />
        {error && <div className="error" role="alert">{error}</div>}
        <button className="link" onClick={reset}>Back</button>
      </div>
    );
  } else if (creating) {
    body = (
      <form className="stack" onSubmit={signup}>
        <h1>Create profile</h1>
        <label className="field"><span>Name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={40} autoFocus />
        </label>
        {data.inviteRequired && (
          <label className="field"><span>Invite code</span>
            <input value={inviteCode} onChange={(e) => setInviteCode(e.target.value)} required />
          </label>
        )}
        <div className="field"><span>Choose a 6-digit PIN</span>
          <PinInput value={pin} onChange={setPin} autoFocus={false} />
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : 'Create profile'}</button>
        <button type="button" className="link" onClick={reset}>Back</button>
      </form>
    );
  } else {
    const canAdd = data.users.length < data.maxUsers;
    body = (
      <div className="stack picker-step">
        <h1>Who's applying?</h1>
        {data.users.length === 0 && <p className="muted">No profiles yet. Create the first one.</p>}
        <div className="profiles">
          {data.users.map((u, i) => (
            <button key={u.id} className="profile-card" onClick={() => setSelected({ ...u, index: i })}>
              <Avatar name={u.name} index={i} />
              <span>{u.name}</span>
            </button>
          ))}
          {canAdd && (
            <button className="profile-card add" onClick={() => setCreating(true)}>
              <span className="avatar plus">+</span>
              <span>Add profile</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="center">
      <div className="card auth">
        <div className="brand"><img src="/favicon.svg" alt="" width="26" height="26" /> ApplyKit</div>
        {body}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { mdiWeatherNight, mdiWhiteBalanceSunny } from '@mdi/js';

let openToast = () => {};
let openConfirm = () => {};

export const showToast = (text, { error = false } = {}) => openToast({ text, error });

// Resolves to true when the user presses the action button.
export const confirmDialog = (options) => new Promise((resolve) => openConfirm({ ...options, resolve }));

// Pages with unsaved typing ask before the header takes the user away.
let unsaved = false;
export const canLeave = async () =>
  !unsaved || confirmDialog({ title: 'Discard changes?', text: 'What you changed here is not saved.', action: 'Discard' });

export function useLeaveGuard(dirty) {
  useEffect(() => {
    if (!dirty) return;
    const warn = (e) => e.preventDefault();
    unsaved = true;
    window.addEventListener('beforeunload', warn);
    return () => {
      unsaved = false;
      window.removeEventListener('beforeunload', warn);
    };
  }, [dirty]);
}

export function Icon({ path, size = 18 }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d={path} fill="currentColor" /></svg>;
}

export function Toaster() {
  const [toast, setToast] = useState(null);
  useEffect(() => {
    openToast = setToast;
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.error ? 6000 : 2000);
    return () => clearTimeout(timer);
  }, [toast]);
  return toast && <div className={`toast ${toast.error ? 'bad' : ''}`} role={toast.error ? 'alert' : 'status'}>{toast.text}</div>;
}

export function ConfirmHost() {
  const [ask, setAsk] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    openConfirm = setAsk;
  }, []);
  useEffect(() => {
    if (ask) ref.current.showModal();
  }, [ask]);
  if (!ask) return null;
  const answer = (yes) => {
    ask.resolve(yes);
    setAsk(null);
  };
  return (
    <dialog ref={ref} className="card dialog" aria-labelledby="confirm-title" onClose={() => answer(false)}
      onClick={(e) => e.target === ref.current && answer(false)}>
      <div className="dialog-body">
        <h2 id="confirm-title">{ask.title}</h2>
        {ask.text && <p className="muted">{ask.text}</p>}
        <div className="row dialog-actions">
          <button type="button" className="btn" onClick={() => answer(false)}>Cancel</button>
          <button type="button" className="btn solid-danger" onClick={() => answer(true)}>{ask.action}</button>
        </div>
      </div>
    </dialog>
  );
}

export function ThemeButton() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme === 'dark');
  const toggle = () => {
    const theme = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('applykit_theme', theme);
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
    setDark(!dark);
  };
  const label = dark ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} onClick={toggle}>
      <Icon path={dark ? mdiWhiteBalanceSunny : mdiWeatherNight} />
    </button>
  );
}

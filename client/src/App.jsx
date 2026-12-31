import { Fragment, useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { allSaved, clearCache, drafts, preload } from './cache.js';
import { ConfirmHost, Toaster } from './ui.jsx';
import AuthPage from './AuthPage.jsx';
import SetupPage from './SetupPage.jsx';
import BoardPage from './BoardPage.jsx';
import AnnouncementFormPage from './AnnouncementFormPage.jsx';
import AnnouncementsPage from './AnnouncementsPage.jsx';
import Buddy from './Buddy.jsx';
import { setBuddyUser } from './buddyEngine.js';
import Header from './Header.jsx';
import CompaniesPage from './CompaniesPage.jsx';
import CompanyFormPage from './CompanyFormPage.jsx';

export default function App() {
  return (
    <>
      <Pages />
      <Buddy />
      <Toaster />
      <ConfirmHost />
    </>
  );
}

function Pages() {
  const [user, setUser] = useState(undefined);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const lastUserId = useRef(null);

  useEffect(() => {
    preload(); // do not wait for the login check: most visits are already logged in
    api('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      clearCache();
      setUser(null);
    };
    window.addEventListener('applykit:expired', onExpired);
    return () => window.removeEventListener('applykit:expired', onExpired);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  const userId = user?.id;
  useEffect(() => setBuddyUser(user?.name), [user?.name]);
  useEffect(() => {
    if (!userId) return;
    // Drafts belong to the profile that typed them.
    if (lastUserId.current && lastUserId.current !== userId) drafts.clear();
    lastUserId.current = userId;
    preload();
    // All tabs share one login, so another tab may have switched to a different profile.
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      api('/auth/me').then((d) => {
        if (d.user.id === userId) return preload();
        clearCache();
        setUser(d.user);
      }).catch((e) => e.status === 401 && window.dispatchEvent(new Event('applykit:expired')));
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [userId]);

  if (user === undefined) return <div className="center muted">Loading…</div>;

  const login = (u) => {
    setUser(u);
    navigate(u.setupDone ? '/' : '/setup', { replace: true });
  };

  const logout = async () => {
    await allSaved();
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    clearCache();
    drafts.clear();
    setUser(null);
    navigate('/', { replace: true });
  };

  if (!user) return <AuthPage onAuth={login} />;

  // The key gives each profile fresh pages when the login changes.
  return (
    <Fragment key={user.id}>
      <Header user={user} onLogout={logout} />
      <Routes>
        <Route path="/setup" element={<SetupPage user={user} onUser={setUser} />} />
        <Route
          path="/"
          element={user.setupDone ? <BoardPage /> : <Navigate to="/setup" replace />}
        />
        {user.setupDone && (
          <>
            <Route path="/announcements" element={<AnnouncementsPage />} />
            <Route path="/announcements/new" element={<AnnouncementFormPage user={user} />} />
            <Route path="/companies" element={<CompaniesPage />} />
            <Route path="/companies/new" element={<CompanyFormPage />} />
            <Route path="/companies/:id/edit" element={<CompanyFormPage />} />
          </>
        )}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Fragment>
  );
}

import { useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api } from './api.js';
import AuthPage from './AuthPage.jsx';
import SetupPage from './SetupPage.jsx';
import BoardPage from './BoardPage.jsx';
import AnnouncementFormPage from './AnnouncementFormPage.jsx';
import AnnouncementsPage from './AnnouncementsPage.jsx';
import CompaniesPage from './CompaniesPage.jsx';
import CompanyFormPage from './CompanyFormPage.jsx';

const TAB_KEY = 'applykit_active';

export default function App() {
  const [user, setUser] = useState(undefined);
  const navigate = useNavigate();

  useEffect(() => {
    // A newly opened tab always starts at the profile picker.
    if (!sessionStorage.getItem(TAB_KEY)) {
      setUser(null);
      return;
    }
    api('/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null));
  }, []);

  useEffect(() => {
    const onExpired = () => {
      sessionStorage.removeItem(TAB_KEY);
      setUser(null);
    };
    window.addEventListener('applykit:expired', onExpired);
    return () => window.removeEventListener('applykit:expired', onExpired);
  }, []);

  if (user === undefined) return <div className="center muted">Loading…</div>;

  const login = (u) => {
    sessionStorage.setItem(TAB_KEY, '1');
    setUser(u);
    navigate(u.setupDone ? '/' : '/setup', { replace: true });
  };

  const logout = async () => {
    sessionStorage.removeItem(TAB_KEY);
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    navigate('/', { replace: true });
  };

  if (!user) return <AuthPage onAuth={login} />;

  return (
    <Routes>
      <Route path="/setup" element={<SetupPage user={user} onUser={setUser} onLogout={logout} />} />
      <Route
        path="/"
        element={user.setupDone ? <BoardPage user={user} onLogout={logout} /> : <Navigate to="/setup" replace />}
      />
      {user.setupDone && (
        <>
          <Route path="/announcements" element={<AnnouncementsPage />} />
          <Route path="/announcements/new" element={<AnnouncementFormPage />} />
          <Route path="/companies" element={<CompaniesPage />} />
          <Route path="/companies/new" element={<CompanyFormPage />} />
          <Route path="/companies/:id/edit" element={<CompanyFormPage />} />
        </>
      )}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

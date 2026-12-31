import { mdiBullhorn, mdiLogout } from '@mdi/js';
import { Link, useNavigate } from 'react-router-dom';
import { useCached } from './cache.js';
import Logo from './Logo.jsx';
import { canLeave, Icon, ThemeButton } from './ui.jsx';

export default function Header({ user, onLogout }) {
  const navigate = useNavigate();
  const { data } = useCached('/announcements');
  const unread = Boolean(data?.announcements.some((a) => a.isNew));

  const go = (to) => async (e) => {
    e.preventDefault();
    if (await canLeave()) navigate(to);
  };
  const logout = async () => {
    if (await canLeave()) onLogout();
  };

  return (
    <header className="app-head">
      <Link className="brand small-brand" to="/" title="Board" draggable={false} onClick={go('/')}>
        <Logo /> <span className="ellipsis">{user.name}</span>
      </Link>
      <div className="row head-icons">
        <ThemeButton />
        <button type="button" className="icon-btn" aria-label="Log out" title="Log out" onClick={logout}>
          <Icon path={mdiLogout} />
        </button>
        {user.setupDone && (
          <Link className="icon-btn" to="/announcements" title="Announcements" aria-label={unread ? 'Announcements, new' : 'Announcements'} onClick={go('/announcements')}>
            <Icon path={mdiBullhorn} />
            {unread && <span className="dot" />}
          </Link>
        )}
      </div>
    </header>
  );
}

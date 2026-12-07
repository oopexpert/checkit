import { useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { logout } from '../api/auth';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useSubmit } from '../hooks/useSubmit';
import { ErrorNotice } from './ErrorNotice';

export function AppFrame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state, expireSession, clearSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const logoutButtonRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(logoutButtonRef);
  const [error, setError] = useState<string>();

  if (state.status !== 'authenticated') return null;

  const signOut = async () => {
    setError(undefined);
    await submit(async () => {
      try {
        await logout();
        clearSession();
        navigate('/login', { replace: true, state: { from: '/', logout: true } });
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 401 && reason.code === 'SESSION_EXPIRED') {
          expireSession();
          navigate('/login', { replace: true, state: { from: `${location.pathname}${location.search}${location.hash}`, sessionExpired: true } });
          return;
        }
        setError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR');
      }
    });
  };

  return (
    <>
      <a className="skip-link" href="#main-content">{t('auth.skipToMain')}</a>
      <header className="app-header">
        {!state.user.passwordChangeRequired && <>
          <Link className="app-brand" to="/">{t('app.name')}</Link>
          <nav className="app-nav" aria-label={t('app.navigation')}>
            <Link to="/" aria-current={location.pathname === '/' ? 'page' : undefined}>{t('app.start')}</Link>
            <Link to="/account" aria-current={location.pathname === '/account' ? 'page' : undefined}>{t('app.account')}</Link>
            {state.user.permissions.manageUsers && <Link to="/users" aria-current={location.pathname.startsWith('/users') ? 'page' : undefined}>{t('app.users')}</Link>}
            {state.user.permissions.manageClients && <Link to="/clients" aria-current={location.pathname.startsWith('/clients') ? 'page' : undefined}>{t('app.clients')}</Link>}
            {state.user.permissions.myClients && <Link to="/my-clients" aria-current={location.pathname.startsWith('/my-clients') ? 'page' : undefined}>{t('app.myClients')}</Link>}
          </nav>
        </>}
        <div className="app-account">
          <span>{t('auth.start.signedInAs', { username: state.user.username })}</span>
          <button ref={logoutButtonRef} type="button" className="button button--secondary" disabled={pending} onClick={() => void signOut()}>
            {t('app.logout')}
          </button>
          {error && <ErrorNotice code={error} />}
        </div>
      </header>
      <main className="app-main" id="main-content" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}

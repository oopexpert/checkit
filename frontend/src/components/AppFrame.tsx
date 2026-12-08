import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { Building2, BriefcaseBusiness, House, Users } from 'lucide-react';
import { logout } from '../api/auth';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { AccountMenu } from './AccountMenu';
import { ErrorNotice } from './ErrorNotice';

export function AppFrame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state, expireSession, clearSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string>();

  if (state.status !== 'authenticated') return null;

  const signOut = async () => {
    setError(undefined);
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
  };

  return (
    <>
      <a className="skip-link" href="#main-content">{t('auth.skipToMain')}</a>
      <header className="app-header">
        {!state.user.passwordChangeRequired && <>
          <Link className="app-brand" to="/">{t('app.name')}</Link>
          <nav className="app-nav" aria-label={t('app.navigation')}>
            <Link to="/" aria-current={location.pathname === '/' ? 'page' : undefined}><House className="app-nav__icon" aria-hidden="true" focusable={false} />{t('app.start')}</Link>
            {state.user.permissions.manageUsers && <Link to="/users" aria-current={location.pathname.startsWith('/users') ? 'page' : undefined}><Users className="app-nav__icon" aria-hidden="true" focusable={false} />{t('app.users')}</Link>}
            {state.user.permissions.manageClients && <Link to="/clients" aria-current={location.pathname.startsWith('/clients') ? 'page' : undefined}><Building2 className="app-nav__icon" aria-hidden="true" focusable={false} />{t('app.clients')}</Link>}
            {state.user.permissions.myClients && <Link to="/my-clients" aria-current={location.pathname.startsWith('/my-clients') ? 'page' : undefined}><BriefcaseBusiness className="app-nav__icon" aria-hidden="true" focusable={false} />{t('app.myClients')}</Link>}
          </nav>
        </>}
        <AccountMenu
          username={state.user.username}
          canOpenAccount={!state.user.passwordChangeRequired}
          accountActive={location.pathname === '/account'}
          onLogout={signOut}
          renderAccountLink={({ className, ariaCurrent }) => <Link to="/account" className={className} aria-current={ariaCurrent}>{t('app.account')}</Link>}
        />
        {error && <ErrorNotice code={error} />}
      </header>
      <main className="app-main" id="main-content" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}

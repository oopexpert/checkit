import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { Building2, BriefcaseBusiness, Users } from 'lucide-react';
import { logout } from '../api/auth';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { AccountMenu } from './AccountMenu';
import { ErrorNotice } from './ErrorNotice';
import logo1x from '../assets/checkit-logo-160.webp';
import logo2x from '../assets/checkit-logo-320.webp';

export function AppFrame({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state, expireSession, clearSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string>();

  if (state.status !== 'authenticated') return null;

  const { manageUsers, manageClients, myClients } = state.user.permissions;
  const hasNavigationItems = manageUsers || manageClients || myClients;

  const signOut = async () => {
    setError(undefined);
    try {
      await logout();
      clearSession();
      void navigate('/login', { replace: true, state: { from: '/', logout: true } });
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 401 && reason.code === 'SESSION_EXPIRED') {
        expireSession();
        void navigate('/login', { replace: true, state: { from: `${location.pathname}${location.search}${location.hash}`, sessionExpired: true } });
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
          <Link className="app-brand" to="/" aria-label={t('app.brandHome')} aria-current={location.pathname === '/' ? 'page' : undefined}>
            <img src={logo1x} srcSet={`${logo1x} 1x, ${logo2x} 2x`} width={160} height={40} alt="" />
          </Link>
          {hasNavigationItems && <nav className="app-nav" aria-label={t('app.navigation')}>
            {manageUsers && <Link to="/users" aria-current={location.pathname.startsWith('/users') ? 'page' : undefined}><Users className="app-nav__icon" aria-hidden="true" focusable={false} />{t('app.users')}</Link>}
            {manageClients && <Link to="/clients" aria-current={location.pathname.startsWith('/clients') ? 'page' : undefined}><Building2 className="app-nav__icon" aria-hidden="true" focusable={false} />{t('app.clients')}</Link>}
            {myClients && <Link to="/my-clients" aria-current={location.pathname.startsWith('/my-clients') ? 'page' : undefined}><BriefcaseBusiness className="app-nav__icon" aria-hidden="true" focusable={false} />{t('app.myClients')}</Link>}
          </nav>}
        </>}
        <AccountMenu
          username={state.user.username}
          canOpenAccount={!state.user.passwordChangeRequired}
          accountActive={location.pathname === '/account'}
          onLogout={signOut}
          renderAccountLink={({ className, ariaCurrent }) => <Link to="/account" className={className} aria-current={ariaCurrent} onClick={(event) => {
            // Schon auf Mein Konto: keine Navigation, damit der Verlaufseintrag (und damit "Zurueck"/"Zur Startseite") unveraendert bleibt.
            const plainClick = event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
            if (location.pathname === '/account' && plainClick) event.preventDefault();
          }}>{t('app.account')}</Link>}
        />
        {error && <ErrorNotice code={error} />}
      </header>
      <main className="app-main" id="main-content" tabIndex={-1}>
        {children}
      </main>
    </>
  );
}

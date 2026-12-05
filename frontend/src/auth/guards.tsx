import { Navigate, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { ForbiddenPage } from '../features/auth/ForbiddenPage';

export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return '/';
  }
  return value;
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading') return <p className="page-loading" role="status">{t('auth.loadingSession')}</p>;
  if (state.status === 'anonymous') {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={state.sessionExpired ? { from, sessionExpired: true } : { from }} />;
  }
  if (state.user.passwordChangeRequired && location.pathname !== '/password') {
    return <Navigate to="/password" replace />;
  }
  return children;
}

export function RequirePasswordChange({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state } = useAuth();
  if (state.status === 'loading') return <p className="page-loading" role="status">{t('auth.loadingSession')}</p>;
  if (state.status === 'anonymous') return <Navigate to="/login" replace />;
  if (!state.user.passwordChangeRequired) return <Navigate to="/" replace />;
  return children;
}

export function RequirePasswordChanged({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state } = useAuth();
  if (state.status === 'loading') return <p className="page-loading" role="status">{t('auth.loadingSession')}</p>;
  if (state.status === 'anonymous') return <Navigate to="/login" replace />;
  if (state.user.passwordChangeRequired) return <Navigate to="/password" replace />;
  return children;
}

export function RequirePermission({ children, permission }: { children: ReactNode; permission: 'manageUsers' }) {
  const { state } = useAuth();
  if (state.status !== 'authenticated') return null;
  if (!state.user.permissions[permission]) return <ForbiddenPage />;
  return children;
}

export function RequireAnonymous({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading') return <p className="page-loading" role="status">{t('auth.loadingSession')}</p>;
  if (state.status === 'authenticated') {
    if (state.user.passwordChangeRequired) return <Navigate to="/password" replace />;
    const from = typeof location.state === 'object' && location.state !== null && 'from' in location.state
      ? location.state.from
      : undefined;
    return <Navigate to={safeReturnPath(from)} replace />;
  }
  return children;
}

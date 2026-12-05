import { Navigate, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { useAuth } from './AuthProvider';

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
  return children;
}

export function RequireAnonymous({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { state } = useAuth();
  const location = useLocation();
  if (state.status === 'loading') return <p className="page-loading" role="status">{t('auth.loadingSession')}</p>;
  if (state.status === 'authenticated') {
    const from = typeof location.state === 'object' && location.state !== null && 'from' in location.state
      ? location.state.from
      : undefined;
    return <Navigate to={safeReturnPath(from)} replace />;
  }
  return children;
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchAuthSession, type AuthUser } from '../api/auth';

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous'; sessionExpired: boolean; loggedOut?: boolean }
  | { status: 'authenticated'; user: AuthUser };

interface AuthContextValue {
  state: AuthState;
  refresh: () => Promise<void>;
  authenticate: (user: AuthUser) => void;
  expireSession: () => void;
  clearSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    setState({ status: 'loading' });
    try {
      const session = await fetchAuthSession();
      setState(session.authenticated && session.user
        ? { status: 'authenticated', user: session.user }
        : { status: 'anonymous', sessionExpired: session.sessionExpired });
    } catch {
      setState({ status: 'anonymous', sessionExpired: false });
    }
  }, []);

  const authenticate = useCallback((user: AuthUser) => {
    setState({ status: 'authenticated', user });
  }, []);

  const expireSession = useCallback(() => {
    setState((current) => ({ status: 'anonymous', sessionExpired: current.status === 'authenticated' }));
  }, []);

  // Bewusstes Abmelden: Die zuletzt besuchte Seite darf der naechsten Anmeldung (evtl. anderes Konto) nicht als Ziel mitgegeben werden.
  const clearSession = useCallback(() => setState({ status: 'anonymous', sessionExpired: false, loggedOut: true }), []);

  useEffect(() => {
    const handleExpired = () => expireSession();
    window.addEventListener('checkit:session-expired', handleExpired);
    return () => window.removeEventListener('checkit:session-expired', handleExpired);
  }, [expireSession]);

  useEffect(() => {
    if (state.status === 'authenticated') window.dispatchEvent(new Event('checkit:session-changed'));
  }, [state]);

  useEffect(() => {
    void refresh();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [refresh]);

  const value = useMemo(() => ({ state, refresh, authenticate, expireSession, clearSession }), [state, refresh, authenticate, expireSession, clearSession]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext);
}

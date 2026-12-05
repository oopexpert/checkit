import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchAuthSession, type AuthUser } from '../api/auth';

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous'; sessionExpired: boolean }
  | { status: 'authenticated'; user: AuthUser };

interface AuthContextValue {
  state: AuthState;
  refresh: () => Promise<void>;
  authenticate: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  const refresh = useCallback(async () => {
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

  useEffect(() => {
    void refresh();
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void refresh();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [refresh]);

  const value = useMemo(() => ({ state, refresh, authenticate }), [state, refresh, authenticate]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}

import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router';
import { RequireAuth, RequirePasswordChange, RequirePasswordChanged } from './auth/guards';
import { LoginPage } from './features/auth/LoginPage';
import { PublicNotFoundPage } from './features/auth/PublicNotFoundPage';
import { StartPage } from './features/auth/StartPage';
import { ForbiddenPage } from './features/auth/ForbiddenPage';
import { StatusPage } from './features/status/StatusPage';
import { PasswordPage, AccountPage } from './features/auth/PasswordPages';

/** Öffentliche Statusseite und geschützte Startseite. */
export const routes: RouteObject[] = [
  { path: '/', element: <RequireAuth><RequirePasswordChanged><StartPage /></RequirePasswordChanged></RequireAuth> },
  { path: '/password', element: <RequireAuth><RequirePasswordChange><PasswordPage /></RequirePasswordChange></RequireAuth> },
  { path: '/account', element: <RequireAuth><RequirePasswordChanged><AccountPage /></RequirePasswordChanged></RequireAuth> },
  { path: '/login', element: <LoginPage /> },
  { path: '/status', element: <StatusPage /> },
  { path: '/forbidden', element: <ForbiddenPage /> },
  { path: '*', element: <PublicNotFoundPage /> },
];

export const createAppRouter = () => createBrowserRouter(routes);
export const createTestRouter = (initialEntries: string[]) => createMemoryRouter(routes, { initialEntries });

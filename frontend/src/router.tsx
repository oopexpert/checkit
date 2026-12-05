import { createBrowserRouter, createMemoryRouter, type RouteObject } from 'react-router';
import { RequireAuth, RequirePasswordChange, RequirePasswordChanged, RequirePermission } from './auth/guards';
import { LoginPage } from './features/auth/LoginPage';
import { PublicNotFoundPage } from './features/auth/PublicNotFoundPage';
import { StartPage } from './features/auth/StartPage';
import { ForbiddenPage } from './features/auth/ForbiddenPage';
import { StatusPage } from './features/status/StatusPage';
import { PasswordPage, AccountPage } from './features/auth/PasswordPages';
import { UsersPage } from './features/users/UsersPage';
import { UserCreatePage } from './features/users/UserCreatePage';
import { UserDetailPage } from './features/users/UserDetailPage';

/** Öffentliche Statusseite und geschützte Startseite. */
export const routes: RouteObject[] = [
  { path: '/', element: <RequireAuth><RequirePasswordChanged><StartPage /></RequirePasswordChanged></RequireAuth> },
  { path: '/password', element: <RequireAuth><RequirePasswordChange><PasswordPage /></RequirePasswordChange></RequireAuth> },
  { path: '/account', element: <RequireAuth><RequirePasswordChanged><AccountPage /></RequirePasswordChanged></RequireAuth> },
  { path: '/users', element: <RequireAuth><RequirePasswordChanged><RequirePermission permission="manageUsers"><UsersPage /></RequirePermission></RequirePasswordChanged></RequireAuth> },
  { path: '/users/new', element: <RequireAuth><RequirePasswordChanged><RequirePermission permission="manageUsers"><UserCreatePage /></RequirePermission></RequirePasswordChanged></RequireAuth> },
  { path: '/users/:username', element: <RequireAuth><RequirePasswordChanged><RequirePermission permission="manageUsers"><UserDetailPage /></RequirePermission></RequirePasswordChanged></RequireAuth> },
  { path: '/login', element: <LoginPage /> },
  { path: '/status', element: <StatusPage /> },
  { path: '/forbidden', element: <ForbiddenPage /> },
  { path: '*', element: <PublicNotFoundPage /> },
];

export const createAppRouter = () => createBrowserRouter(routes);
export const createTestRouter = (initialEntries: string[]) => createMemoryRouter(routes, { initialEntries });

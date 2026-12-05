import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../api/client';
import { createI18n } from '../i18n';
import { AuthProvider } from './AuthProvider';
import { RequireAuth, RequireAnonymous, RequirePasswordChange, RequirePasswordChanged, RequirePermission, safeReturnPath } from './guards';

const sessionResponse = (authenticated: boolean, passwordChangeRequired = false, manageUsers = true) => new Response(JSON.stringify({
  authenticated,
  sessionExpired: false,
  csrfToken: 'csrf',
  ...(authenticated ? { user: { username: 'admin', passwordChangeRequired, permissions: { manageUsers } } } : {}),
}), { status: 200 });

function renderRoutes(initialEntries: string[], authenticated = false, passwordChangeRequired = false, manageUsers = true) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sessionResponse(authenticated, passwordChangeRequired, manageUsers)));
  const router = createMemoryRouter([
    { path: '/', element: <RequireAuth><RequirePasswordChanged><h1>Startziel</h1></RequirePasswordChanged></RequireAuth> },
    { path: '/private', element: <RequireAuth><RequirePasswordChanged><h1>Privat</h1></RequirePasswordChanged></RequireAuth> },
    { path: '/password', element: <RequireAuth><RequirePasswordChange><h1>Passwort</h1></RequirePasswordChange></RequireAuth> },
    { path: '/users', element: <RequireAuth><RequirePasswordChanged><RequirePermission permission="manageUsers"><h1>Benutzerverwaltung</h1></RequirePermission></RequirePasswordChanged></RequireAuth> },
    { path: '/users/:username', element: <RequireAuth><RequirePasswordChanged><RequirePermission permission="manageUsers"><h1>Benutzerdetail</h1></RequirePermission></RequirePasswordChanged></RequireAuth> },
    { path: '/login', element: <RequireAnonymous><h1>Login</h1></RequireAnonymous> },
  ], { initialEntries });
  render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}>
    <AuthProvider><RouterProvider router={router} /></AuthProvider>
  </I18nextProvider>);
  return router;
}

describe('Routenschutz', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetApiClientForTests();
  });

  it('leitet anonym auf /login und bewahrt die Rueckkehradresse', async () => {
    const router = renderRoutes(['/private?from=link#top']);
    await screen.findByRole('heading', { name: 'Login' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.state).toEqual({ from: '/private?from=link#top' });
  });

  it('leitet angemeldete Benutzer von /login zum sicheren Ziel oder /', async () => {
    const router = renderRoutes([{ pathname: '/login', state: { from: '/private?tab=a' } } as never], true);
    await screen.findByRole('heading', { name: 'Privat' });
    expect(router.state.location.pathname).toBe('/private');

    const safeRouter = renderRoutes([{ pathname: '/login', state: { from: '//evil.example' } } as never], true);
    await screen.findByRole('heading', { name: 'Startziel' });
    expect(safeRouter.state.location.pathname).toBe('/');
  });

  it('erzwingt den Passwortwechsel auf geschuetzten Routen', async () => {
    const router = renderRoutes(['/private'], true, true);
    await screen.findByRole('heading', { name: 'Passwort' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/password'));
  });

  it('zeigt bei direktem Aufruf ohne manageUsers die Forbidden-Seite an derselben Adresse', async () => {
    const router = renderRoutes(['/users'], true, false, false);
    await screen.findByRole('heading', { name: 'Keine Berechtigung' });
    expect(router.state.location.pathname).toBe('/users');
  });

  it('schützt auch /users/:username vor Benutzern ohne manageUsers', async () => {
    const router = renderRoutes(['/users/anna'], true, false, false);
    await screen.findByRole('heading', { name: 'Keine Berechtigung' });
    expect(router.state.location.pathname).toBe('/users/anna');
  });

  it('leitet einen ausstehenden Passwortwechsel von /users nach /password um', async () => {
    const router = renderRoutes(['/users'], true, true, true);
    await screen.findByRole('heading', { name: 'Passwort' });
    expect(router.state.location.pathname).toBe('/password');
  });

  it('leitet /password nach erledigtem Wechsel auf /', async () => {
    const router = renderRoutes(['/password'], true, false);
    await screen.findByRole('heading', { name: 'Startziel' });
    expect(router.state.location.pathname).toBe('/');
  });

  it.each([undefined, 'https://evil.example', '//evil.example', '/\\evil', 'relative'])('weist unsicheres Ziel %s ab', (path) => {
    expect(safeReturnPath(path)).toBe('/');
  });

  it('erhaelt lokalen Pfad samt Query und Fragment', () => {
    expect(safeReturnPath('/users?sort=name#list')).toBe('/users?sort=name#list');
  });
});

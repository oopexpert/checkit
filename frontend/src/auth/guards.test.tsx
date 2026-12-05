import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../api/client';
import { createI18n } from '../i18n';
import { AuthProvider } from './AuthProvider';
import { RequireAuth, RequireAnonymous, safeReturnPath } from './guards';

const sessionResponse = (authenticated: boolean) => new Response(JSON.stringify({
  authenticated,
  sessionExpired: false,
  csrfToken: 'csrf',
  ...(authenticated ? { user: { username: 'admin', passwordChangeRequired: false, permissions: { manageUsers: true } } } : {}),
}), { status: 200 });

function renderRoutes(initialEntries: string[], authenticated = false) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sessionResponse(authenticated)));
  const router = createMemoryRouter([
    { path: '/', element: <h1>Startziel</h1> },
    { path: '/private', element: <RequireAuth><h1>Privat</h1></RequireAuth> },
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

  it.each([undefined, 'https://evil.example', '//evil.example', '/\\evil', 'relative'])('weist unsicheres Ziel %s ab', (path) => {
    expect(safeReturnPath(path)).toBe('/');
  });

  it('erhaelt lokalen Pfad samt Query und Fragment', () => {
    expect(safeReturnPath('/users?sort=name#list')).toBe('/users?sort=name#list');
  });
});

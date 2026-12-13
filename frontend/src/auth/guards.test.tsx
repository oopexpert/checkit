import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../api/client';
import { createI18n } from '../i18n';
import { AuthProvider } from './AuthProvider';
import { safeReturnPath } from './guards';
import { createTestRouter } from '../router';

const sessionResponse = (authenticated: boolean, passwordChangeRequired = false, manageUsers = true, manageClients = true) => new Response(JSON.stringify({
  authenticated,
  sessionExpired: false,
  csrfToken: 'csrf',
  ...(authenticated ? { user: { username: 'admin', passwordChangeRequired, permissions: { manageUsers, manageClients, myClients: false } } } : {}),
}), { status: 200 });

function renderRoutes(initialEntries: string[], authenticated = false, passwordChangeRequired = false, manageUsers = true, manageClients = true) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sessionResponse(authenticated, passwordChangeRequired, manageUsers, manageClients)));
  const router = createTestRouter(initialEntries);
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
    const router = renderRoutes(['/users?from=link#top']);
    const heading = await screen.findByRole('heading', { name: 'Anmelden' });
    expect(heading).toHaveClass('visually-hidden');
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('img', { name: 'CheckIt' }).closest('a')).toBeNull();
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.state).toEqual({ from: '/users?from=link#top' });
  });

  it('leitet angemeldete Benutzer von /login zum sicheren Ziel oder /', async () => {
    const router = renderRoutes([{ pathname: '/login', state: { from: '/account?tab=a' } } as never], true);
    await screen.findByRole('heading', { name: 'Mein Konto' });
    expect(router.state.location.pathname).toBe('/account');
    expect(screen.getByRole('button', { name: /admin/ })).toHaveAttribute('aria-current', 'page');

    cleanup();
    const safeRouter = renderRoutes([{ pathname: '/login', state: { from: '//evil.example' } } as never], true);
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(safeRouter.state.location.pathname).toBe('/');
  });

  it('erzwingt den Passwortwechsel auf geschuetzten Routen', async () => {
    const router = renderRoutes(['/account'], true, true);
    await screen.findByRole('heading', { name: 'Neues Passwort festlegen' });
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

  it.each(['/clients', '/clients/new', '/clients/Acme/rename'])('zeigt bei direktem Aufruf von %s ohne manageClients die Forbidden-Seite an derselben Adresse', async (path) => {
    const router = renderRoutes([path], true, false, true, false);
    await screen.findByRole('heading', { name: 'Keine Berechtigung' });
    expect(router.state.location.pathname).toBe(path);
  });

  it('leitet einen ausstehenden Passwortwechsel von /users nach /password um', async () => {
    const router = renderRoutes(['/users'], true, true, true);
    await screen.findByRole('heading', { name: 'Neues Passwort festlegen' });
    expect(router.state.location.pathname).toBe('/password');
  });

  it('leitet /password nach erledigtem Wechsel auf /', async () => {
    const router = renderRoutes(['/password'], true, false);
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(router.state.location.pathname).toBe('/');
  });

  it.each([undefined, 'https://evil.example', '//evil.example', '/\\evil', 'relative'])('weist unsicheres Ziel %s ab', (path) => {
    expect(safeReturnPath(path)).toBe('/');
  });

  it('erhaelt lokalen Pfad samt Query und Fragment', () => {
    expect(safeReturnPath('/users?sort=name#list')).toBe('/users?sort=name#list');
  });
});

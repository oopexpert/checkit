import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, createMemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../api/client';
import { AuthProvider } from '../auth/AuthProvider';
import { RequireAuth } from '../auth/guards';
import { createI18n } from '../i18n';
import { PageHeading } from './PageHeading';
import { AppFrame } from './AppFrame';

const session = (manageUsers = true, manageClients = true, myClients = false) => new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf',
  user: { username: 'admin', passwordChangeRequired: false, permissions: { manageUsers, manageClients, myClients } } }), { status: 200 });

function renderFrame(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter([
    { path: '/', element: <AppFrame><PageHeading focusOnMount>Willkommen bei CheckIt</PageHeading></AppFrame> },
    { path: '/login', element: <PageHeading focusOnMount>Anmelden</PageHeading> },
  ], { initialEntries: ['/'] });
  render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}>
    <AuthProvider><RouterProvider router={router} /></AuthProvider>
  </I18nextProvider>);
  return router;
}

describe('AppFrame', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('zeigt Logo-Link, berechtigte Navigation, angemeldeten Namen, Skip-Link und semantische Hauptregion', async () => {
    renderFrame(vi.fn().mockResolvedValue(session()));
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    const logoLink = screen.getByRole('link', { name: 'CheckIt – zur Startseite' });
    expect(logoLink).toHaveAttribute('href', '/');
    expect(logoLink).toHaveAttribute('aria-current', 'page');
    expect(logoLink.querySelector('img')).toHaveAttribute('alt', '');
    expect(logoLink.querySelector('img')).toHaveAttribute('width', '160');
    expect(logoLink.querySelector('img')).toHaveAttribute('height', '40');
    expect(logoLink.querySelector('img')?.getAttribute('srcset')).toMatch(/1x, .* 2x$/);
    expect(screen.getByRole('navigation', { name: 'Hauptnavigation' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mein Konto' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Benutzer' })).toHaveAttribute('href', '/users');
    expect(screen.getByRole('link', { name: 'Mandanten' })).toHaveAttribute('href', '/clients');
    const accountMenu = document.querySelector('.app-account');
    expect(accountMenu).toHaveTextContent('admin');
    expect(screen.getByRole('button', { name: /admin/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Abmelden' })).not.toBeInTheDocument();
    expect([...document.querySelectorAll('.app-nav svg')].every((icon) => icon.getAttribute('aria-hidden') === 'true'
      && icon.getAttribute('focusable') === 'false' && icon.querySelector('title') === null && icon.textContent?.trim() === '')).toBe(true);
    expect([...screen.getAllByRole('link').filter((link) => link.closest('.app-nav'))].map((link) => link.textContent?.trim())).toEqual(['Benutzer', 'Mandanten']);
    expect(screen.getByRole('link', { name: 'Zum Hauptinhalt springen' })).toHaveAttribute('href', '#main-content');
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
  });

  it('zeigt Benutzer-Navigation nur mit manageUsers', async () => {
    renderFrame(vi.fn().mockResolvedValue(session(false, false)));
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(screen.queryByRole('link', { name: 'Benutzer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mandanten' })).not.toBeInTheDocument();
  });

  it('gibt ohne Navigationsrechte kein leeres nav aus', async () => {
    renderFrame(vi.fn().mockResolvedValue(session(false, false, false)));
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(screen.queryByRole('navigation', { name: 'Hauptnavigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CheckIt – zur Startseite' })).toBeInTheDocument();
  });

  it('zeigt Mandanten-Navigation nur mit manageClients und markiert den aktuellen Bereich', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(session(false, true)).mockResolvedValueOnce(new Response(JSON.stringify({ clients: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const router = createMemoryRouter([{ path: '/clients', element: <AppFrame><PageHeading focusOnMount>Mandanten</PageHeading></AppFrame> }], { initialEntries: ['/clients'] });
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
    expect(await screen.findByRole('link', { name: 'Mandanten' })).toHaveAttribute('aria-current', 'page');

    cleanup();
    const noPermissionRouter = createMemoryRouter([{ path: '/', element: <AppFrame><PageHeading focusOnMount>Willkommen bei CheckIt</PageHeading></AppFrame> }]);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(session(true, false)));
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={noPermissionRouter} /></AuthProvider></I18nextProvider>);
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(screen.queryByRole('link', { name: 'Mandanten' })).not.toBeInTheDocument();
  });

  it('zeigt Meine Mandanten nur mit myClients und nie zusammen mit Mandanten', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(session(false, false, true)));
    const router = createMemoryRouter([{ path: '/my-clients', element: <AppFrame><PageHeading focusOnMount>Meine Mandanten</PageHeading></AppFrame> }], { initialEntries: ['/my-clients'] });
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
    expect(await screen.findByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Mandanten' })).not.toBeInTheDocument();
  });

  it('zeigt bei ausstehendem Passwortwechsel keine Navigation und nur Abmelden im Kontomenü', async () => {
    const pendingSession = new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf',
      user: { username: 'admin', passwordChangeRequired: true, permissions: { manageUsers: true, manageClients: true, myClients: true } } }), { status: 200 });
    const router = createMemoryRouter([{ path: '/password', element: <AppFrame><PageHeading focusOnMount>Neues Passwort festlegen</PageHeading></AppFrame> }], { initialEntries: ['/password'] });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(pendingSession));
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
    await screen.findByRole('heading', { name: 'Neues Passwort festlegen' });
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'CheckIt – zur Startseite' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /admin/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Mein Konto' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /admin/ }));
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mein Konto' })).not.toBeInTheDocument();
    expect(document.querySelector('.account-menu__identity')).toHaveTextContent('Angemeldet als admin');
  });

  it('meldet ab, fokussiert die Folgeseite und blockiert Doppelklick-Anfragen', async () => {
    let resolveLogout: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn().mockResolvedValueOnce(session()).mockImplementationOnce(
      () => new Promise<Response>((resolve) => { resolveLogout = resolve; }),
    );
    const router = renderFrame(fetchMock);
    const trigger = await screen.findByRole('button', { name: /admin/ });
    await userEvent.click(trigger);
    const button = screen.getByRole('button', { name: 'Abmelden' });
    await userEvent.dblClick(button);
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/auth/logout')).toHaveLength(1);
    expect(button).toBeDisabled();
    await act(async () => resolveLogout?.(new Response(JSON.stringify({ csrfToken: 'rotated' }), { status: 200 })));
    expect(await screen.findByRole('heading', { name: 'Anmelden' })).toHaveFocus();
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'POST', headers: { 'X-CSRF-Token': 'csrf' } });
  });

  it('gibt der Anmeldeseite nach dem Abmelden von einer Unterseite kein Rueckkehrziel mit (sonst landet ein anderes Konto dort)', async () => {
    function LoginState() { const location = useLocation(); return <p data-testid="login-state">{JSON.stringify(location.state)}</p>; }
    const fetchMock = vi.fn().mockResolvedValueOnce(session(false, false, true)).mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const router = createMemoryRouter([
      { path: '/my-clients/Demo/checks', element: <RequireAuth><AppFrame><PageHeading focusOnMount>Pruefungen</PageHeading></AppFrame></RequireAuth> },
      { path: '/login', element: <LoginState /> },
    ], { initialEntries: ['/my-clients/Demo/checks'] });
    render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
    await userEvent.click(await screen.findByRole('button', { name: /admin/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Abmelden' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(JSON.parse((await screen.findByTestId('login-state')).textContent ?? 'null')).toEqual({ from: '/', logout: true });
  });});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { AuthProvider } from '../../auth/AuthProvider';
import { RequireAuth, RequirePasswordChange, RequirePasswordChanged } from '../../auth/guards';
import { createI18n } from '../../i18n';
import { runAxe } from '../../test/axe';
import { PasswordPage, AccountPage } from './PasswordPages';
import { StartPage } from './StartPage';

const session = (required: boolean) => new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf',
  user: { username: 'admin', passwordChangeRequired: required, permissions: { manageUsers: false, manageClients: false, myClients: false } } }), { status: 200 });
const policies = () => new Response(JSON.stringify({ password: { minLength: 8, maxLength: 128 } }), { status: 200 });

function renderPages(initialPath: string, fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter([
    { path: '/', element: <RequireAuth><RequirePasswordChanged><StartPage /></RequirePasswordChanged></RequireAuth> },
    { path: '/password', element: <RequireAuth><RequirePasswordChange><PasswordPage /></RequirePasswordChange></RequireAuth> },
    { path: '/account', element: <RequireAuth><RequirePasswordChanged><AccountPage /></RequirePasswordChanged></RequireAuth> },
    { path: '/login', element: <h1>Anmelden</h1> },
  ], { initialEntries: [initialPath] });
  render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
  return router;
}

describe('Passwortseiten', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('leitet ausstehende Wechsel auf /password und ermoeglicht dort Abmelden', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(session(true))
      .mockResolvedValueOnce(policies())
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'rotated' }), { status: 200 }));
    const router = renderPages('/account', fetchMock);
    await screen.findByRole('heading', { name: 'Neues Passwort festlegen' });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Neues Passwort festlegen' })).toHaveFocus());
    expect(screen.getByText('Aus Sicherheitsgründen müssen Sie Ihr Initialpasswort ändern, bevor Sie fortfahren.')).toBeInTheDocument();
    expect(document.querySelector('.app-account')).toHaveTextContent('admin');
    expect(screen.getByRole('button', { name: /admin/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Abmelden' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Start' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Abbrechen' })).not.toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/password'));
    await userEvent.click(screen.getByRole('button', { name: /admin/ }));
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Abmelden' }));
    await screen.findByRole('heading', { name: 'Anmelden' });
    expect(fetchMock.mock.calls[2][0]).toBe('/api/auth/logout');
  });

  it('leitet nach erfolgreichem Pflichtwechsel weiter und fokussiert die Hauptueberschrift', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(session(true))
      .mockResolvedValueOnce(policies())
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'fresh', user: {
        username: 'admin', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: false },
      } }), { status: 200 }));
    const router = renderPages('/password', fetchMock);
    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'initial-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'replacement-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'replacement-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Willkommen bei CheckIt' })).toHaveFocus());
    expect(router.state.location.pathname).toBe('/');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('zeigt Mein Konto, den lesenden Namen und angesagten Erfolg direkt an der Aktion', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(session(false))
      .mockResolvedValueOnce(policies())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    renderPages('/account', fetchMock);
    await screen.findByRole('heading', { name: 'Mein Konto' });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Mein Konto' })).toHaveFocus());
    expect(screen.getByText('Anmeldename:').parentElement).toHaveTextContent('admin');
    expect(screen.getByRole('heading', { name: 'Passwort ändern' })).toBeInTheDocument();
    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'old-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'replacement-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'replacement-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Passwort geändert')).toHaveAttribute('role', 'status');
    expect(screen.getByLabelText('Aktuelles Passwort')).toHaveValue('');
  });

  it('US-K1.1 AC4: die Passwortaenderung erzeugt keinen Verlaufseintrag, "Zurück" fuehrt weiter auf die Seite davor (axe ohne Verstoss)', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(session(false))
      .mockResolvedValueOnce(policies())
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    const router = createMemoryRouter([
      { path: '/prev', element: <h1>Vorige Seite</h1> },
      { path: '/account', element: <RequireAuth><RequirePasswordChanged><AccountPage /></RequirePasswordChanged></RequireAuth> },
    ], { initialEntries: ['/prev', '/account'], initialIndex: 1 });
    const { container } = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
    const heading = await screen.findByRole('heading', { name: 'Mein Konto' });
    const back = screen.getByRole('link', { name: 'Zurück' });
    expect(back.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(heading).toHaveFocus());
    expect(await runAxe(container)).toEqual([]);
    const entryBefore = router.state.location.key;

    await userEvent.type(await screen.findByLabelText('Aktuelles Passwort'), 'old-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort'), 'replacement-password');
    await userEvent.type(screen.getByLabelText('Neues Passwort wiederholen'), 'replacement-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort ändern' }));
    expect(await screen.findByText('Passwort geändert')).toHaveAttribute('role', 'status');
    expect(router.state.location.pathname).toBe('/account');
    expect(router.state.location.key).toBe(entryBefore);

    await userEvent.click(screen.getByRole('link', { name: 'Zurück' }));

    expect(await screen.findByRole('heading', { name: 'Vorige Seite' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/prev');
  });
});

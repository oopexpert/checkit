import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { createI18n } from '../../i18n';
import { runAxe } from '../../test/axe';
import { AuthProvider } from '../../auth/AuthProvider';
import { safeReturnPath as guardSafeReturnPath } from '../../auth/guards';
import { safeReturnPath } from '../../auth/returnPath';
import { createTestRouter } from '../../router';

const sessionResponse = () => new Response(JSON.stringify({ authenticated: false, sessionExpired: false, csrfToken: 'csrf-token' }), { status: 200 });
const user = { username: 'security_admin', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: false } };
const loginResponse = () => new Response(JSON.stringify({ user, csrfToken: 'rotated-token' }), { status: 200 });

function renderLogin(path = '/login') {
  const router = createTestRouter([path]);
  const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}>
    <AuthProvider><RouterProvider router={router} /></AuthProvider>
  </I18nextProvider>);
  return { ...view, router };
}

describe('LoginPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetApiClientForTests();
  });

  it('zeigt Logo, Labels und Autocomplete; die verborgene h1 bleibt fokussiert und axe besteht', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sessionResponse()));
    const { container } = renderLogin();
    const heading = await screen.findByRole('heading', { name: 'Anmelden', level: 1 });
    expect(heading).toHaveClass('visually-hidden');
    await waitFor(() => expect(heading).toHaveFocus());
    const logo = screen.getByRole('img', { name: 'CheckIt' });
    expect(logo).toHaveAttribute('width', '320');
    expect(logo).toHaveAttribute('height', '80');
    expect(logo.getAttribute('srcset')).toMatch(/1x, .* 2x$/);
    expect(logo.closest('a')).toBeNull();
    expect(screen.getByLabelText('Anmeldename')).toHaveAttribute('autocomplete', 'username');
    expect(screen.getByLabelText('Passwort')).toHaveAttribute('autocomplete', 'current-password');
    expect(screen.queryByText('Nach mehreren Fehlversuchen wird das Konto vorübergehend gesperrt.')).not.toBeInTheDocument();
    expect(container.querySelector('form')).not.toHaveAttribute('aria-describedby');
    expect(screen.getByRole('link', { name: 'Zum Hauptinhalt springen' })).toHaveAttribute('href', '#main-content');
    expect(await runAxe(container)).toEqual([]);
  });

  it('AC9: prueft leere Pflichtfelder inline, fokussiert das erste Feld und sendet nicht', async () => {
    const fetchMock = vi.fn().mockResolvedValue(sessionResponse());
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    await screen.findByRole('heading', { name: 'Anmelden' });
    const submit = screen.getByRole('button', { name: 'Anmelden' });
    expect(submit).toBeEnabled();
    await userEvent.click(submit);
    expect(await screen.findByText('Anmeldenamen eingeben')).toBeInTheDocument();
    expect(screen.getByText('Passwort eingeben')).toBeInTheDocument();
    expect(screen.getByLabelText('Anmeldename')).toHaveFocus();
    expect(screen.getByLabelText('Anmeldename')).toHaveAttribute('aria-describedby', 'username-error');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('AC6: gleiche Fehlermeldung, Name bleibt, Passwort wird geleert und Fokus wandert dorthin', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 401, code: 'LOGIN_FAILED' }), { status: 401 }));
    vi.stubGlobal('fetch', fetchMock);
    const { container } = renderLogin();
    await screen.findByRole('heading', { name: 'Anmelden' });
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));

    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent('Anmeldename oder Passwort ist falsch.');
    expect(screen.getByLabelText('Anmeldename')).toHaveValue('security_admin');
    expect(screen.getByLabelText('Passwort')).toHaveValue('');
    expect(screen.getByLabelText('Passwort')).toHaveFocus();
    expect(container.querySelector('form')).toHaveAttribute('aria-describedby', 'login-error');
    expect(await runAxe(container)).toEqual([]);
  });

  it.each([
    ['Netzwerkfehler', 'errors.BACKEND_UNREACHABLE', () => Promise.reject(new TypeError('secret backend detail'))],
    ['503-Antwort', 'errors.SERVICE_UNAVAILABLE', () => Promise.resolve(new Response(JSON.stringify({
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'raw backend response',
      stackTrace: 'private stack trace',
      requestId: 'private-request-id',
    }), { status: 503 }))],
  ])('AC8: zeigt bei einem %s eine sichere Meldung und behaelt beide Eingaben', async (_failure, messageKey, failedLogin) => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockImplementationOnce(failedLogin);
    vi.stubGlobal('fetch', fetchMock);
    const { container } = renderLogin();
    await screen.findByRole('heading', { name: 'Anmelden' });
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'initial-secret');
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));

    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent(createI18n({}, { language: 'de' }).t(
      messageKey as 'errors.BACKEND_UNREACHABLE' | 'errors.SERVICE_UNAVAILABLE',
    ));
    expect(container.querySelector('form')).toHaveAttribute('aria-describedby', 'login-error');
    expect(screen.getByLabelText('Anmeldename')).toHaveValue('security_admin');
    expect(screen.getByLabelText('Passwort')).toHaveValue('initial-secret');
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeEnabled();
    expect(document.body.textContent).not.toMatch(/secret backend detail|raw backend response|private stack trace|private-request-id|SERVICE_UNAVAILABLE|BACKEND_UNREACHABLE/);
  });

  it('AC12: erneuert nach CSRF-Fehler den Nachweis und erlaubt einen erfolgreichen erneuten Versuch', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(new Response(JSON.stringify({ status: 403, code: 'CSRF_INVALID' }), { status: 403 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ authenticated: false, sessionExpired: false, csrfToken: 'fresh-csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(loginResponse());
    vi.stubGlobal('fetch', fetchMock);
    const { router } = renderLogin();
    await screen.findByRole('heading', { name: 'Anmelden' });
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'initial-secret');
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(createI18n({}, { language: 'de' }).t('errors.action.CSRF_INVALID'));
    expect(screen.queryByRole('heading', { name: 'Willkommen bei CheckIt' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anmelden' })).toBeEnabled();
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/login');
    expect(fetchMock.mock.calls[1][1]?.headers).toMatchObject({ 'X-CSRF-Token': 'csrf-token' });
    expect(fetchMock.mock.calls[2][0]).toBe('/api/auth/session');

    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[3][0]).toBe('/api/auth/login');
    expect(fetchMock.mock.calls[3][1]?.headers).toMatchObject({ 'X-CSRF-Token': 'fresh-csrf-token' });
  });

  it('zeigt bei VALIDATION_FAILED mit unbekanntem Feld ein Banner und fokussiert den Auslöser', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'request-1',
        fieldErrors: [{ field: 'unknownField', code: 'UNKNOWN_RULE', params: {} }],
      }), { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    await screen.findByRole('heading', { name: 'Anmelden' });
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'secret');
    const submit = screen.getByRole('button', { name: 'Anmelden' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Anmeldung ist zurzeit nicht möglich. Versuchen Sie es später erneut.');
    expect(submit).toHaveFocus();
    expect(screen.getByLabelText('Anmeldename')).toHaveValue('security_admin');
    expect(screen.getByLabelText('Passwort')).toHaveValue('secret');
  });

  it('zeigt Feldfehler unabhängig von Antwortstatus und Top-Level-Code', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: 'about:blank', status: 409, code: 'USERNAME_CONFLICT', requestId: 'request-login-conflict',
        fieldErrors: [{ field: 'username', code: 'USERNAME_TAKEN', params: {} }],
      }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    const username = await screen.findByLabelText('Anmeldename');
    await userEvent.type(username, 'anna');
    await userEvent.type(screen.getByLabelText('Passwort'), 'secret');
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByText('Dieser Anmeldename ist bereits vergeben.')).toBeInTheDocument();
    expect(username).toHaveFocus();
  });

  it('UX3/AC14: zeigt Ladezustand, verhindert doppelte Anfragen und sendet mit Enter', async () => {
    let resolveLogin: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveLogin = resolve; }));
    vi.stubGlobal('fetch', fetchMock);
    renderLogin();
    await screen.findByRole('heading', { name: 'Anmelden' });
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'secret');
    await userEvent.keyboard('{Enter}');

    expect(await screen.findByRole('button', { name: 'Anmeldung läuft…' })).toBeDisabled();
    expect(screen.getByLabelText('Anmeldename')).toBeEnabled();
    expect(screen.getByLabelText('Passwort')).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('Anmeldung läuft…');
    await userEvent.click(screen.getByRole('button', { name: 'Anmeldung läuft…' }));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await act(async () => resolveLogin?.(loginResponse()));
    expect(await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' })).toHaveFocus();
  });

  it('AC4/AC11: nach Login Start, Fokus auf h1, keine Erfolgsmeldung; bestaetigt angemeldete Adresse', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(loginResponse());
    vi.stubGlobal('fetch', fetchMock);
    const { router } = renderLogin('/login');
    await screen.findByRole('heading', { name: 'Anmelden' });
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'initial-password');
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    expect(await screen.findByRole('button', { name: /security_admin/ })).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Willkommen bei CheckIt' })).toHaveFocus());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('AC10: Anmeldung leitet an die sichere lokale Rueckkehradresse weiter', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(loginResponse());
    vi.stubGlobal('fetch', fetchMock);
    const { router } = renderLogin('/login');
    await screen.findByRole('heading', { name: 'Anmelden' });
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'initial-password');
    // LoginPage interprets navigation state; inject the target through the current route's state in a test-only location update.
    await act(async () => router.navigate('/login', { state: { from: '/?section=home#overview' }, replace: true }));
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(router.state.location.pathname).toBe('/');
    expect(router.state.location.search).toBe('?section=home');
    expect(router.state.location.hash).toBe('#overview');
  });

  it('nutzt dieselbe Zielprüfung wie die Umleitung', () => {
    expect(safeReturnPath).toBe(guardSafeReturnPath);
  });

  it('AC1: ignoriert die Rueckkehradresse bei ausstehendem Passwortwechsel', async () => {
    const requiredUser = { ...user, passwordChangeRequired: true };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(sessionResponse())
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: requiredUser, csrfToken: 'rotated-token' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { router } = renderLogin('/login');
    await screen.findByRole('heading', { name: 'Anmelden' });
    await act(async () => router.navigate('/login', { state: { from: '/account' }, replace: true }));
    await userEvent.type(screen.getByLabelText('Anmeldename'), 'security_admin');
    await userEvent.type(screen.getByLabelText('Passwort'), 'initial-password');
    await userEvent.click(screen.getByRole('button', { name: 'Anmelden' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/password'));
  });

  it('zeigt den Ablaufhinweis bei einer abgelaufenen Sitzung', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(sessionResponse()));
    const { router } = renderLogin();
    await screen.findByRole('heading', { name: 'Anmelden' });
    await act(async () => router.navigate('/login', { state: { from: '/?section=home', sessionExpired: true } }));
    expect(await screen.findByText('Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('heading', { name: 'Anmelden' })).toHaveFocus();
    // Reload-Schutz: das Flag steht nicht mehr im Verlaufseintrag, die Rueckkehradresse bleibt, der Hinweis bleibt sichtbar.
    await waitFor(() => expect(router.state.location.state).toEqual({ from: '/?section=home' }));
    expect(screen.getByText('Ihre Sitzung ist abgelaufen. Melden Sie sich erneut an.')).toBeInTheDocument();
  });
});

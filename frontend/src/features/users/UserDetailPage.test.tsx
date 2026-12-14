import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { fetchPolicies } from '../../api/policies';
import { deleteUser, getUser, resetPassword } from '../../api/users';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { UserDetailPage } from './UserDetailPage';
import { PageHeading } from '../../components/PageHeading';

vi.mock('../../components/AppFrame', () => ({ AppFrame: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../api/policies', () => ({ fetchPolicies: vi.fn() }));
vi.mock('../../api/users', () => ({ deleteUser: vi.fn(), getUser: vi.fn(), resetPassword: vi.fn() }));

const policy = { username: { minLength: 3, maxLength: 30, pattern: '' }, password: { minLength: 8, maxLength: 128 } };
const detail = { username: 'anna', passwordChangeRequired: false, self: false };

function renderPage(username = 'anna') {
  const router = createMemoryRouter([
    { path: '/users/:username', element: <UserDetailPage /> },
    { path: '/users', element: <PageHeading focusOnMount>Benutzer</PageHeading> },
    { path: '/account', element: <PageHeading focusOnMount>Mein Konto</PageHeading> },
  ], { initialEntries: [`/users/${encodeURIComponent(username)}`] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('UserDetailPage', () => {
  beforeEach(() => {
    vi.mocked(getUser).mockResolvedValue(detail);
    vi.mocked(fetchPolicies).mockResolvedValue(policy);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
  });
  afterEach(() => { vi.resetAllMocks(); document.body.removeAttribute('tabindex'); });

  it('zeigt Detail, Passwortzustand, Richtlinie und Folgehinweis ohne wiederholte Überschrift; besteht axe', async () => {
    const { container } = renderPage();
    expect(await screen.findByRole('heading', { name: 'anna' })).toBeInTheDocument();
    expect(screen.getByText('Passwort gesetzt')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Benutzerliste' })).toHaveAttribute('href', '/users');
    expectBackLinkBeforeHeading('Zur Benutzerliste', 'anna');
    expect(screen.getByRole('heading', { name: 'Passwort' })).toBeInTheDocument();
    expect(screen.getByText('Das Initialpasswort muss mindestens 8 und höchstens 128 Zeichen enthalten.')).toBeInTheDocument();
    expect(screen.getByText('Der Benutzer muss das Passwort bei der nächsten Anmeldung ändern. Bestehende Sitzungen enden.')).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('fokussiert leeres Feld und bei Feldfehler den Input, leert Passwort und zeigt Erfolg bis zur nächsten Eingabe', async () => {
    vi.mocked(resetPassword).mockRejectedValueOnce(new ApiError(422, 'VALIDATION_FAILED', [
      { field: 'newInitialPassword', code: 'PASSWORD_TOO_SHORT', params: { min: 8 } },
    ])).mockRejectedValueOnce(new ApiError(422, 'VALIDATION_FAILED', [
      { field: 'newInitialPassword', code: 'PASSWORD_TOO_LONG', params: { max: 128 } },
    ])).mockResolvedValueOnce(undefined);
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    const input = screen.getByLabelText('Initialpasswort');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    expect(input).toHaveFocus();
    expect(await screen.findByText('Initialpasswort eingeben')).toBeInTheDocument();
    await userEvent.type(input, 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    expect(await screen.findByText('Das Initialpasswort muss mindestens 8 Zeichen enthalten.')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    await userEvent.type(input, 'long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    expect(await screen.findByText('Das Initialpasswort darf höchstens 128 Zeichen enthalten.')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(input).toHaveFocus();
    await userEvent.type(input, 'long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    expect(await screen.findByText('Passwort zurückgesetzt. Der Benutzer muss es bei der nächsten Anmeldung ändern.')).toHaveAttribute('role', 'status');
    expect(screen.getByText('Passwortwechsel ausstehend')).toBeInTheDocument();
    expect(input).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Passwort zurücksetzen' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Passwort zurücksetzen' })).toHaveFocus();
  });

  it('fokussiert nach Fehlern ohne Feldfehler wieder die Aktion und nach Navigation die Hauptüberschrift', async () => {
    vi.mocked(resetPassword).mockRejectedValueOnce(new ApiError(403, 'CSRF_INVALID'));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    const resetButton = screen.getByRole('button', { name: 'Passwort zurücksetzen' });
    await waitFor(() => expect(resetButton).toHaveFocus());

    await userEvent.click(screen.getByRole('link', { name: 'Zur Benutzerliste' }));
    expect(await screen.findByRole('heading', { name: 'Benutzer' })).toHaveFocus();
  });

  it('zeigt bei VALIDATION_FAILED mit unbekanntem Feld ein Banner und fokussiert den Auslöser', async () => {
    vi.mocked(resetPassword).mockRejectedValueOnce(new ApiError(422, 'VALIDATION_FAILED', [
      { field: 'unknownField', code: 'UNKNOWN_RULE', params: {} },
    ], 'request-8'));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    const input = screen.getByLabelText('Initialpasswort');
    await userEvent.type(input, 'initial-secret');
    const submit = screen.getByRole('button', { name: 'Passwort zurücksetzen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(submit).toHaveFocus());
    expect(input).toHaveValue('initial-secret');
  });

  it('zeigt Passwortfeldfehler bei 409 USER_ALREADY_EXISTS mit Feldfokus', async () => {
    vi.mocked(resetPassword).mockRejectedValueOnce(new ApiError(409, 'USER_ALREADY_EXISTS', [
      { field: 'newInitialPassword', code: 'PASSWORD_TOO_SHORT', params: { min: 8 } },
    ], 'request-reset-conflict'));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    const password = screen.getByLabelText('Initialpasswort');
    await userEvent.type(password, 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    expect(await screen.findByText('Das Initialpasswort muss mindestens 8 Zeichen enthalten.')).toBeInTheDocument();
    expect(password).toHaveFocus();
  });

  it.each(['SERVICE_UNAVAILABLE', 'CSRF_INVALID'])('behält Passwort bei %s und fokussiert den Auslöser', async (code) => {
    vi.mocked(resetPassword).mockRejectedValueOnce(new ApiError(code === 'CSRF_INVALID' ? 403 : 503, code, [], 'request-9'));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    const input = screen.getByLabelText('Initialpasswort');
    await userEvent.type(input, 'initial-secret');
    const submit = screen.getByRole('button', { name: 'Passwort zurücksetzen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(submit).toHaveFocus());
    expect(input).toHaveValue('initial-secret');
  });

  it.each(['Erfolg', 'Fehler ohne Feldfehler'])('stellt nach echtem Browser-Fokusverlust bei %s den Fokus wieder her', async (outcome) => {
    let finishReset: (() => void) | undefined;
    vi.mocked(resetPassword).mockImplementation(() => new Promise<void>((resolve, reject) => {
      finishReset = () => outcome === 'Erfolg' ? resolve() : reject(new ApiError(403, 'CSRF_INVALID'));
    }));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'long-enough-password');
    const button = screen.getByRole('button', { name: 'Passwort zurücksetzen' });
    await userEvent.click(button);
    expect(button).toBeDisabled();
    button.blur();
    document.body.tabIndex = -1;
    document.body.focus();
    expect(document.activeElement).toBe(document.body);

    await act(async () => finishReset?.());
    await waitFor(() => expect(button).toBeEnabled());
    expect(button).toHaveFocus();
  });

  it('ueberschreibt nach simuliertem Fokusverlust nicht den Fokus auf einem serverseitigen Fehlerfeld', async () => {
    let rejectReset: (() => void) | undefined;
    vi.mocked(resetPassword).mockImplementation(() => new Promise<void>((_resolve, reject) => {
      rejectReset = () => reject(new ApiError(422, 'VALIDATION_FAILED', [
        { field: 'newInitialPassword', code: 'PASSWORD_TOO_SHORT', params: { min: 8 } },
      ]));
    }));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    const input = screen.getByLabelText('Initialpasswort');
    await userEvent.type(input, 'long-enough-password');
    const button = screen.getByRole('button', { name: 'Passwort zurücksetzen' });
    await userEvent.click(button);
    button.blur();
    document.body.tabIndex = -1;
    document.body.focus();
    expect(document.activeElement).toBe(document.body);

    await act(async () => rejectReset?.());
    expect(await screen.findByText('Das Initialpasswort muss mindestens 8 Zeichen enthalten.')).toBeInTheDocument();
    expect(input).toHaveFocus();
  });

  it('schützt eigenes Konto mit Link statt Formular', async () => {
    vi.mocked(getUser).mockResolvedValue({ ...detail, self: true });
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    expect(screen.getByText(/Ihr eigenes Passwort ändern Sie unter/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mein Konto' })).toHaveAttribute('href', '/account');
    expect(screen.queryByRole('button', { name: 'Passwort zurücksetzen' })).not.toBeInTheDocument();
    expect(screen.getByText('Das eigene Konto kann nicht gelöscht werden.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Benutzer löschen' })).not.toBeInTheDocument();
  });

  it('bestätigt das benannte Löschen mit sicherem Fokus, Abbrechen und Fokuswiederherstellung', async () => {
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    const trigger = screen.getByRole('button', { name: 'Benutzer löschen' });
    await userEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Benutzer „anna“ löschen?' });
    expect(screen.getByText('Das Konto wird endgültig entfernt, der Benutzer kann sich nicht mehr anmelden. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    expect(await runAxe(dialog)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(deleteUser).not.toHaveBeenCalled();
  });

  it('bricht bei Escape über das native Dialog-cancel-Ereignis ab und bricht lange Titel um', async () => {
    const longUsername = 'a'.repeat(200);
    vi.mocked(getUser).mockResolvedValue({ ...detail, username: longUsername });
    renderPage(longUsername);
    await screen.findByRole('heading', { name: longUsername });
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer löschen' }));
    const dialog = await screen.findByRole('dialog', { name: `Benutzer „${longUsername}“ löschen?` });
    expect(dialog.querySelector('h2')).toHaveTextContent(longUsername);
    const cancelEvent = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(false);
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
  });

  it('kehrt nach erfolgreichem Löschen zur Liste zurück und fokussiert deren Überschrift', async () => {
    vi.mocked(deleteUser).mockResolvedValue(undefined);
    const { router } = renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer löschen' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Benutzer löschen' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/users'));
    expect(await screen.findByRole('heading', { name: 'Benutzer' })).toHaveFocus();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it.each([
    ['LAST_ADMINISTRATOR', 'Der letzte Administrator kann nicht gelöscht werden.'],
    ['SYSTEM_USER_PROTECTED', 'Dieser Systembenutzer ist geschützt und kann nicht gelöscht werden.'],
  ])('hält den Dialog bei %s offen und zeigt eine verständliche Meldung', async (code, message) => {
    vi.mocked(deleteUser).mockRejectedValue(new ApiError(409, code));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer löschen' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Benutzer löschen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('dialog', { name: 'Benutzer „anna“ löschen?' })).toBeInTheDocument();
  });

  it('zeigt bei zwischenzeitlichem Löschen 404 mit Listenlink, ohne den Dialog zu schließen', async () => {
    vi.mocked(deleteUser).mockRejectedValue(new ApiError(404, 'USER_NOT_FOUND'));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer löschen' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Benutzer löschen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Dieser Benutzer existiert nicht mehr.');
    expect(screen.getByRole('alert').querySelector('a')).toHaveAttribute('href', '/users');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('sendet bei wiederholtem Klick höchstens eine Löschanfrage', async () => {
    let finishDelete: (() => void) | undefined;
    vi.mocked(deleteUser).mockImplementation(() => new Promise<void>((resolve) => { finishDelete = resolve; }));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer löschen' }));
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', { name: 'Benutzer löschen' });
    await userEvent.click(confirm);
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer wird gelöscht…' }));
    expect(deleteUser).toHaveBeenCalledTimes(1);
    finishDelete?.();
    await screen.findByRole('heading', { name: 'Benutzer' });
  });

  it('wechselt bei serverseitigem Selbstschutz in die Ansicht für das eigene Konto', async () => {
    vi.mocked(resetPassword).mockRejectedValue(new ApiError(409, 'OWN_ACCOUNT_PROTECTED'));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    expect(await screen.findByText(/Ihr eigenes Passwort ändern Sie unter/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Initialpasswort')).not.toBeInTheDocument();
  });

  it('zeigt für nicht mehr vorhandene Konten den vorgesehenen Zustand mit Rückweg', async () => {
    vi.mocked(getUser).mockRejectedValue(new ApiError(404, 'USER_NOT_FOUND'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Benutzer existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Benutzerliste' })).toHaveAttribute('href', '/users');
  });

  it('meldet CSRF-Fehler ohne Backend-Details und verhindert Doppelsendungen', async () => {
    let resolveReset: (() => void) | undefined;
    vi.mocked(resetPassword).mockImplementation(() => new Promise<void>((resolve) => { resolveReset = resolve; }));
    renderPage();
    await screen.findByRole('heading', { name: 'anna' });
    const input = screen.getByLabelText('Initialpasswort');
    await userEvent.type(input, 'long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Passwort wird zurückgesetzt…' }));
    expect(resetPassword).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Passwort wird zurückgesetzt…' })).toBeDisabled();
    expect(input).toBeEnabled();
    resolveReset?.();
    await waitFor(() => expect(screen.getByText('Passwort zurückgesetzt. Der Benutzer muss es bei der nächsten Anmeldung ändern.')).toHaveAttribute('role', 'status'));

    vi.mocked(resetPassword).mockRejectedValueOnce(new ApiError(403, 'CSRF_INVALID'));
    await userEvent.type(input, 'long-enough-password');
    await userEvent.click(screen.getByRole('button', { name: 'Passwort zurücksetzen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion konnte nicht ausgeführt werden. Laden Sie die Seite neu und versuchen Sie es erneut.');
  });
});

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { fetchUsers } from '../../api/users';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { UserCreatePage } from './UserCreatePage';
import { UsersPage } from './UsersPage';
import { PageHeading } from '../../components/PageHeading';

vi.mock('../../components/AppFrame', () => ({ AppFrame: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../api/users', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/users')>();
  return { ...actual, fetchUsers: vi.fn() };
});

const policies = { username: { minLength: 3, maxLength: 30, pattern: '[a-z0-9][a-z0-9._-]*' }, password: { minLength: 8, maxLength: 128 } };
const fieldFailure = (field: string, code: string, params = {}) => new Response(JSON.stringify({
  type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'request-validation',
  fieldErrors: [{ field, code, params }],
}), { status: 422 });

function renderPage(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter([
    { path: '/users/new', element: <UserCreatePage /> },
    { path: '/users', element: <PageHeading focusOnMount>Benutzer</PageHeading> },
  ], { initialEntries: ['/users/new'] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('UserCreatePage', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); resetApiClientForTests(); });

  it('lädt Regeln, zeigt Folgehinweis, fokussiert erstes Fehlerfeld und besteht axe', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(policies), { status: 200 }));
    const { container } = renderPage(fetchMock);
    expect(await screen.findByText('Der Anmeldename muss 3 bis 30 Zeichen lang sein; erlaubt sind Kleinbuchstaben, Zahlen, Punkt, Unterstrich und Bindestrich.')).toBeInTheDocument();
    expect(screen.getByText('Der Benutzer muss das Initialpasswort bei der ersten Anmeldung ändern.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer anlegen' }));
    expect(await screen.findByText('Anmeldenamen eingeben')).toBeInTheDocument();
    expect(screen.getByLabelText('Anmeldename')).toHaveFocus();
    expect(screen.getByLabelText('Anmeldename')).toHaveAttribute('aria-describedby', 'username-hint username-error');
    expect(await runAxe(container)).toEqual([]);
  });

  it('erhält Anmeldename bei Feldfehler, leert Passwort und zeigt Duplikatfehler inline', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(policies), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(fieldFailure('username', 'USERNAME_TAKEN'));
    renderPage(fetchMock);
    await userEvent.type(await screen.findByLabelText('Anmeldename'), 'anna');
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer anlegen' }));
    expect(await screen.findByText('Dieser Anmeldename ist bereits vergeben.')).toBeInTheDocument();
    expect(screen.getByLabelText('Anmeldename')).toHaveValue('anna');
    expect(screen.getByLabelText('Initialpasswort')).toHaveValue('');
    expect(screen.getByLabelText('Anmeldename')).toHaveFocus();
  });

  it('zeigt den Konflikt USER_ALREADY_EXISTS am Anmeldenamen und fokussiert das Feld', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(policies), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: 'about:blank', status: 409, code: 'USER_ALREADY_EXISTS', requestId: 'request-conflict',
        fieldErrors: [{ field: 'username', code: 'USERNAME_TAKEN', params: {} }],
      }), { status: 409 }));
    renderPage(fetchMock);
    const username = await screen.findByLabelText('Anmeldename');
    await userEvent.type(username, 'anna');
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer anlegen' }));
    expect(await screen.findByText('Dieser Anmeldename ist bereits vergeben.')).toBeInTheDocument();
    expect(username).toHaveFocus();
    expect(username).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('USER_ALREADY_EXISTS')).not.toBeInTheDocument();
  });

  it('zeigt Passwortfeldfehler bei 409 USER_ALREADY_EXISTS und fokussiert das Passwortfeld', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(policies), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: 'about:blank', status: 409, code: 'USER_ALREADY_EXISTS', requestId: 'request-create-password-conflict',
        fieldErrors: [{ field: 'initialPassword', code: 'PASSWORD_TOO_SHORT', params: { min: 8 } }],
      }), { status: 409 }));
    renderPage(fetchMock);
    await userEvent.type(await screen.findByLabelText('Anmeldename'), 'anna');
    const password = screen.getByLabelText('Initialpasswort');
    await userEvent.type(password, 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer anlegen' }));
    expect(await screen.findByText('Mindestens 8 Zeichen')).toBeInTheDocument();
    expect(password).toHaveFocus();
    expect(password).toHaveValue('');
  });

  it('zeigt bei VALIDATION_FAILED mit unbekanntem Feld ein Banner und fokussiert den Auslöser', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(policies), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'request-5',
        fieldErrors: [{ field: 'other', code: 'UNKNOWN_RULE', params: {} }],
      }), { status: 422 }));
    renderPage(fetchMock);
    await userEvent.type(await screen.findByLabelText('Anmeldename'), 'anna');
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'secret-pass');
    const submit = screen.getByRole('button', { name: 'Benutzer anlegen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(submit).toHaveFocus();
    expect(screen.getByLabelText('Anmeldename')).toHaveValue('anna');
    expect(screen.getByLabelText('Initialpasswort')).toHaveValue('secret-pass');
  });

  it.each([
    ['503', { type: 'about:blank', status: 503, code: 'SERVICE_UNAVAILABLE', requestId: 'request-6' }, 503],
    ['CSRF', { type: 'about:blank', status: 403, code: 'CSRF_INVALID', requestId: 'request-7' }, 403],
  ])('behält Eingaben bei %s und fokussiert den Auslöser', async (_label, body, status) => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(policies), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
    renderPage(fetchMock);
    await userEvent.type(await screen.findByLabelText('Anmeldename'), 'anna');
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'secret-pass');
    const submit = screen.getByRole('button', { name: 'Benutzer anlegen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(submit).toHaveFocus());
    expect(screen.getByLabelText('Anmeldename')).toHaveValue('anna');
    expect(screen.getByLabelText('Initialpasswort')).toHaveValue('secret-pass');
  });

  it('fragt beim Verlassen mit sicherer Voreinstellung nach und navigiert nach Bestätigung', async () => {
    renderPage(vi.fn().mockResolvedValue(new Response(JSON.stringify(policies), { status: 200 })));
    await userEvent.type(await screen.findByLabelText('Anmeldename'), 'anna');
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }));
    expect(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Weiter bearbeiten' })).toHaveFocus();
    expect(screen.getByText('Die Angaben für den neuen Benutzer gehen verloren.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Eingaben verwerfen' }));
    await screen.findByRole('heading', { name: 'Benutzer' });
  });

  it('behandelt Escape als Weiterbearbeiten und stellt Fokus und Eingaben wieder her', async () => {
    const user = userEvent.setup();
    renderPage(vi.fn().mockResolvedValue(new Response(JSON.stringify(policies), { status: 200 })));
    const username = await screen.findByLabelText('Anmeldename');
    await user.type(username, 'anna');
    await user.click(screen.getByRole('link', { name: 'Abbrechen' }));
    await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' });

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Anmeldename')).toHaveValue('anna');
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveFocus();
  });

  it('verwendet den normalisierten Benutzernamen für die Markierung und fokussiert die Zielüberschrift', async () => {
    vi.mocked(fetchUsers).mockResolvedValue({ users: [{ username: 'erna', passwordChangeRequired: true, self: false }] });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(policies), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ username: 'erna', passwordChangeRequired: true }), { status: 201 }));
    const router = createMemoryRouter([
      { path: '/users/new', element: <UserCreatePage /> },
      { path: '/users', element: <UsersPage /> },
    ], { initialEntries: ['/users/new'] });
    vi.stubGlobal('fetch', fetchMock);
    renderWithI18n(<RouterProvider router={router} />);
    await userEvent.type(await screen.findByLabelText('Anmeldename'), 'Erna');
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer anlegen' }));

    await waitFor(() => expect(router.state.location.state).toEqual({ newlyCreated: 'erna' }));
    expect(router.state.location.pathname).toBe('/users');
    expect(await screen.findByText('Neu angelegt')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Benutzer' })).toHaveFocus();
  });

  it('verhindert Doppelsendungen', async () => {
    let resolveCreate: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(policies), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveCreate = resolve; }));
    renderPage(fetchMock);
    await userEvent.type(await screen.findByLabelText('Anmeldename'), 'anna');
    await userEvent.type(screen.getByLabelText('Initialpasswort'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer anlegen' }));
    await userEvent.click(screen.getByRole('button', { name: 'Benutzer wird angelegt…' }));
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/users')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Benutzer wird angelegt…' })).toBeDisabled();
    expect(screen.getByLabelText('Anmeldename')).toBeEnabled();
    expect(screen.getByLabelText('Initialpasswort')).toBeEnabled();
    resolveCreate?.(new Response(JSON.stringify({ username: 'anna', passwordChangeRequired: true }), { status: 201 }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Benutzer' })).toBeInTheDocument());
  });
});

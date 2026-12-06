import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { ClientCreatePage } from './ClientCreatePage';
import { ClientsPage } from './ClientsPage';
import { PageHeading } from '../../components/PageHeading';

vi.mock('../../api/clients', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/clients')>();
  return { ...actual, fetchClients: vi.fn() };
});

const validationFailure = (code: string, params = {}) => new Response(JSON.stringify({
  type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'request-validation',
  fieldErrors: [{ field: 'name', code, params }],
}), { status: 422 });

function renderPage(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter([
    { path: '/clients/new', element: <ClientCreatePage /> },
    { path: '/clients', element: <PageHeading focusOnMount>Mandanten</PageHeading> },
  ], { initialEntries: ['/clients/new'] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('ClientCreatePage', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); resetApiClientForTests(); });

  it('zeigt Aufgabe mit Hilfetext, Fokus, Dokumenttitel und besteht axe', async () => {
    const { container } = renderPage(vi.fn());
    const heading = await screen.findByRole('heading', { name: 'Mandant anlegen' });
    expect(heading).toHaveFocus();
    expect(document.title).toBe('Mandant anlegen – CheckIt');
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-describedby', 'client-name-hint');
    expect(screen.getByLabelText('Name')).toHaveAttribute('autocomplete', 'off');
    expect(screen.getByText('1 bis 100 Zeichen, ohne „/“ und „\\“.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mandant anlegen' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveAttribute('href', '/clients');
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('maxLength');
    expect(await runAxe(container)).toEqual([]);
  });

  it('validiert lokal nur das Pflichtfeld, verknüpft den Fehler und erhält die Eingabe nach API-Fehler', async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(validationFailure('NAME_REQUIRED'));
    const { container } = renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await user.click(screen.getByRole('button', { name: 'Mandant anlegen' }));
    expect(await screen.findByText('Namen eingeben.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/clients', expect.anything());
    await user.clear(input);
    await user.type(input, 'Acme');
    await user.click(screen.getByRole('button', { name: 'Mandant anlegen' }));
    expect(await screen.findByText('Namen eingeben.')).toBeInTheDocument();
    expect(input).toHaveValue('Acme');
    expect(input).toHaveAttribute('aria-describedby', 'client-name-hint client-name-error');
    expect(await runAxe(container)).toEqual([]);
  });

  it.each([
    ['NAME_REQUIRED', 'Namen eingeben.'],
    ['NAME_TOO_LONG', 'Der Name darf höchstens 100 Zeichen lang sein.'],
    ['NAME_INVALID', 'Der Name darf weder „/“ noch „\\“ noch Steuerzeichen enthalten.'],
    ['NAME_RESERVED', 'Dieser Name ist reserviert. Bitte wählen Sie einen anderen Namen.'],
  ])('mappt reales 422-Feldformat für %s zentral inline', async (code, message) => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(validationFailure(code, code === 'NAME_TOO_LONG' ? { max: 100 } : {}));
    renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.type(input, 'Unzulässiger Name');
    await userEvent.click(screen.getByRole('button', { name: 'Mandant anlegen' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveValue('Unzulässiger Name');
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('zeigt 409 CLIENT_ALREADY_EXISTS mit NAME_TAKEN am Feld und erhält den Namen', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'CLIENT_ALREADY_EXISTS', requestId: 'request-conflict',
        fieldErrors: [{ field: 'name', code: 'NAME_TAKEN', params: {} }] }), { status: 409 }));
    renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.type(input, 'Acme');
    await userEvent.click(screen.getByRole('button', { name: 'Mandant anlegen' }));
    expect(await screen.findByText('Dieser Mandantenname ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveValue('Acme');
    expect(screen.queryByText('CLIENT_ALREADY_EXISTS')).not.toBeInTheDocument();
  });

  it('zeigt 503 als Banner, behält den Namen und fokussiert den Auslöser', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 503, code: 'RIGHTS_SETUP_UNAVAILABLE', requestId: 'request-rights' }), { status: 503 }));
    renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.type(input, 'Acme');
    const submit = screen.getByRole('button', { name: 'Mandant anlegen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Rechteverwaltung ist vorübergehend nicht verfügbar. Versuchen Sie es später erneut.');
    await waitFor(() => expect(submit).toHaveFocus());
    expect(input).toHaveValue('Acme');
  });

  it('zeigt einen unbekannten Feldfehler zentral als Banner und fokussiert den Auslöser', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'unknown-field',
        fieldErrors: [{ field: 'other', code: 'UNRECOGNIZED_RULE', params: {} }] }), { status: 422 }));
    renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.type(input, 'Acme');
    const submit = screen.getByRole('button', { name: 'Mandant anlegen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    expect(submit).toHaveFocus();
    expect(input).toHaveValue('Acme');
  });

  it('verhindert Doppelsendungen und hält Eingabe aktiv', async () => {
    let resolveCreate: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveCreate = resolve; }));
    renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.type(input, 'Acme');
    await userEvent.dblClick(screen.getByRole('button', { name: 'Mandant anlegen' }));
    expect(fetchMock.mock.calls.filter(([url]) => url === '/api/clients')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Mandant wird angelegt…' })).toBeDisabled();
    expect(input).toBeEnabled();
    await act(async () => resolveCreate?.(new Response(JSON.stringify({ name: 'Acme' }), { status: 201 })));
  });

  it('fragt beim Abbrechen sicher nach, Escape bearbeitet weiter, Bestätigung navigiert', async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    const close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close });
    const user = userEvent.setup();
    const { router, container } = renderPage(vi.fn());
    await user.type(await screen.findByLabelText('Name'), 'Acme');
    await user.click(screen.getByRole('link', { name: 'Abbrechen' }));
    expect(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Weiter bearbeiten' })).toHaveFocus();
    expect(screen.getByText('Die Angaben für den neuen Mandanten gehen verloren.')).toBeInTheDocument();
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: false, cancelable: true }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByLabelText('Name')).toHaveValue('Acme');
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveFocus();
    fireEvent.click(screen.getByRole('link', { name: 'Abbrechen' }));
    await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' });
    fireEvent.click(screen.getByRole('button', { name: 'Eingaben verwerfen' }));
    expect(router.state.location.pathname).toBe('/clients');
  });

  it('fragt ohne Eingabe nicht nach und kann abbrechen', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ clients: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const router = createMemoryRouter([
      { path: '/clients/new', element: <ClientCreatePage /> },
      { path: '/clients', element: <PageHeading focusOnMount>Mandantenliste</PageHeading> },
    ], { initialEntries: ['/clients/new'] });
    renderWithI18n(<RouterProvider router={router} />);
    await userEvent.click(await screen.findByRole('link', { name: 'Abbrechen' }));
    expect(await screen.findByRole('heading', { name: 'Mandantenliste' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('kehrt nach Erfolg zurück und markiert sowie fokussiert den neuen Listeneintrag', async () => {
    const { fetchClients } = await import('../../api/clients');
    const responseFixture = { name: 'Ähre & Co' };
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ ...responseFixture, version: 1 }] });
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(responseFixture), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ clients: [{ ...responseFixture, version: 1 }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const router = createMemoryRouter([
      { path: '/clients/new', element: <ClientCreatePage /> },
      { path: '/clients', element: <ClientsPage /> },
      { path: '/away', element: <PageHeading focusOnMount>Andere Seite</PageHeading> },
    ], { initialEntries: ['/clients/new'] });
    const { container } = renderWithI18n(<RouterProvider router={router} />);
    await userEvent.type(await screen.findByLabelText('Name'), 'Ähre & Co');
    await userEvent.click(screen.getByRole('button', { name: 'Mandant anlegen' }));
    const newCell = await screen.findByRole('cell', { name: 'Ähre & Co Neu angelegt' });
    await waitFor(() => expect(newCell).toHaveFocus());
    expect(router.state.location.pathname).toBe('/clients');
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByRole('cell', { name: 'Ähre & Co Neu angelegt' })).toBeInTheDocument();
    expect(responseFixture).not.toHaveProperty('id');
    expect(fetchMock.mock.calls.find(([url]) => url === '/api/clients')?.[1]).toMatchObject({
      method: 'POST', body: JSON.stringify({ name: 'Ähre & Co' }),
    });
    const technicalId = /\b(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|\d{3,})\b/i;
    expect(container.textContent).not.toMatch(technicalId);
    for (const element of container.querySelectorAll<HTMLElement>('[href], [title]')) {
      expect(element.getAttribute('href') ?? '').not.toMatch(technicalId);
      expect(element.getAttribute('title') ?? '').not.toMatch(technicalId);
    }
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(document.title).toBe('Mandanten – CheckIt');

    await act(async () => router.navigate('/away'));
    await act(async () => router.navigate('/clients'));
    await screen.findByText('1 Mandant');
    expect(screen.queryByText('Neu angelegt')).not.toBeInTheDocument();
  });

  it.each([
    ['CSRF', { type: 'about:blank', status: 403, code: 'CSRF_INVALID', requestId: 'csrf-error' }, 403, 'Die Aktion konnte nicht ausgeführt werden. Laden Sie die Seite neu und versuchen Sie es erneut.'],
    ['401', { type: 'about:blank', status: 401, code: 'NOT_AUTHENTICATED', requestId: 'anonymous-error' }, 401, 'Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.'],
  ])('zeigt bei %s eine sichere Meldung und behält Eingaben', async (_title, body, status, message) => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
    renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.type(input, 'Acme');
    const submit = screen.getByRole('button', { name: 'Mandant anlegen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(input).toHaveValue('Acme');
    await waitFor(() => expect(submit).toHaveFocus());
  });
});

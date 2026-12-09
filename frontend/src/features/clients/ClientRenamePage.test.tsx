import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { ClientRenamePage } from './ClientRenamePage';
import { ClientsPage } from './ClientsPage';
import { PageHeading } from '../../components/PageHeading';

vi.mock('../../api/clients', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../api/clients')>();
  return { ...actual, fetchClients: vi.fn() };
});

const client = { name: 'Acme', version: 7 };
const problem = (status: number, code: string, fieldErrors: unknown[] = []) => new Response(JSON.stringify({
  type: 'about:blank', status, code, requestId: 'rename-request', ...(fieldErrors.length ? { fieldErrors } : {}),
}), { status });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function renderPage(fetchMock: ReturnType<typeof vi.fn>, pathname = '/clients/Acme/rename') {
  vi.stubGlobal('fetch', fetchMock);
  const router = createMemoryRouter([
    { path: '/clients/:client/rename', element: <ClientRenamePage /> },
    { path: '/clients', element: <ClientsPage /> },
    { path: '/away', element: <PageHeading focusOnMount>Andere Seite</PageHeading> },
  ], { initialEntries: [pathname] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

function detailResponse(fetchMock: ReturnType<typeof vi.fn>, detail: unknown = client) {
  fetchMock.mockResolvedValueOnce(json(detail));
}
function csrf(fetchMock: ReturnType<typeof vi.fn>) {
  fetchMock.mockResolvedValueOnce(json({ csrfToken: 'csrf' }));
}

describe('ClientRenamePage', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); },
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: function (this: HTMLDialogElement) { this.removeAttribute('open'); },
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); resetApiClientForTests(); });

  it('zeigt Laden, lädt Mandantenvorbelegung, Titel und barrierearmes Formular', async () => {
    let resolveDetail: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn().mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveDetail = resolve; }));
    const { container } = renderPage(fetchMock);
    expect(screen.getByRole('status')).toHaveTextContent('Mandant wird geladen');
    await act(async () => resolveDetail?.(json(client)));
    const heading = await screen.findByRole('heading', { name: 'Mandant umbenennen' });
    expect(heading).toHaveFocus();
    expect(document.title).toBe('Mandant umbenennen – CheckIt');
    expect(screen.getByLabelText('Name')).toHaveValue('Acme');
    expect(screen.getByText('1 bis 100 Zeichen, ohne „/“ und „\\“.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Umbenennen' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveAttribute('href', '/clients');
    expect(container.textContent).not.toContain('version');
    expect(window.location.href).not.toContain('version');
    expect(await runAxe(container)).toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/Acme', expect.objectContaining({ method: 'GET' }));
  });

  it('zeigt beim Laden 404 die Meldung und einen Link zur Liste', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(problem(404, 'CLIENT_NOT_FOUND'));
    renderPage(fetchMock);
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Mandantenliste' })).toHaveAttribute('href', '/clients');
  });

  it('zeigt bei Ladefehler Erneut versuchen', async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error('private detail')).mockResolvedValueOnce(json(client));
    renderPage(fetchMock);
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('Acme');
  });

  it('kehrt bei unverändertem getrimmtem Namen ohne Schreibaufruf zurück', async () => {
    const fetchMock = vi.fn(); detailResponse(fetchMock);
    const { router } = renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.clear(input);
    await userEvent.type(input, ' Acme ');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/clients'));
    expect(fetchMock.mock.calls.filter(([url, options]) => url === '/api/clients/Acme' && (options as RequestInit | undefined)?.method === 'PUT')).toHaveLength(0);
  });

  it('ändert die Schreibweise mit Versionsstand und kehrt mit Marker sowie Fokus zur Liste zurück', async () => {
    const { fetchClients } = await import('../../api/clients');
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ name: 'ACME', version: 8 }] });
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(json({ name: 'ACME', version: 8 }));
    const { router } = renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name'));
    await userEvent.type(screen.getByLabelText('Name'), 'ACME');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    const result = await screen.findByRole('cell', { name: 'ACME Umbenannt' });
    await waitFor(() => expect(result).toHaveFocus());
    expect(router.state.location.pathname).toBe('/clients');
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/Acme', expect.objectContaining({
      method: 'PUT', body: JSON.stringify({ name: 'ACME', version: 7 }),
    }));
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByRole('cell', { name: 'ACME Umbenannt' })).toBeInTheDocument();
    await act(async () => router.navigate('/away'));
    await act(async () => router.navigate('/clients'));
    await screen.findByText('1 Mandant');
    expect(screen.queryByText('Umbenannt')).not.toBeInTheDocument();
  });

  it.each([
    ['NAME_REQUIRED', 'Namen eingeben.'],
    ['NAME_TOO_LONG', 'Der Name darf höchstens 100 Zeichen lang sein.'],
    ['NAME_INVALID', 'Der Name darf weder „/“ noch „\\“ noch Steuerzeichen enthalten.'],
    ['NAME_RESERVED', 'Dieser Name ist reserviert. Bitte wählen Sie einen anderen Namen.'],
  ])('zeigt 422 %s verständlich am Feld', async (code, message) => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(problem(422, 'VALIDATION_FAILED', [{ field: 'name', code, params: {} }]));
    renderPage(fetchMock);
    const input = await screen.findByLabelText('Name');
    await userEvent.clear(input); await userEvent.type(input, 'Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-describedby', 'client-name-hint client-name-error');
    expect(input).toHaveValue('Neu');
  });

  it('zeigt 409 CLIENT_ALREADY_EXISTS / NAME_TAKEN am Feld', async () => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(problem(409, 'CLIENT_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN', params: {} }]));
    renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name')); await userEvent.type(screen.getByLabelText('Name'), 'Other');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Dieser Mandantenname ist bereits vergeben.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveFocus();
    expect(screen.getByLabelText('Name')).toHaveValue('Other');
  });

  it('zeigt Versionskonflikt mit Neu laden, behält Eingabe bis zum Neuladen und übernimmt den Servernamen danach', async () => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(problem(409, 'VERSION_CONFLICT'));
    fetchMock.mockResolvedValueOnce(json({ name: 'Servername', version: 9 }));
    renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name')); await userEvent.type(screen.getByLabelText('Name'), 'Mein Name');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Zwischenzeitlich geändert, bitte neu laden.');
    expect(screen.getByLabelText('Name')).toHaveValue('Mein Name');
    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    expect(await screen.findByLabelText('Name')).toHaveValue('Servername');
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/Acme', expect.objectContaining({ method: 'GET' }));
  });

  it('zeigt bei 404 beim Speichern den Nicht-mehr-vorhanden-Zustand', async () => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(problem(404, 'CLIENT_NOT_FOUND'));
    renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name')); await userEvent.type(screen.getByLabelText('Name'), 'Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Mandantenliste' })).toBeInTheDocument();
  });

  it('löscht trotz geänderter Eingabe ersetzend ohne Router-State und fokussiert die Mandantenliste', async () => {
    const { fetchClients } = await import('../../api/clients');
    vi.mocked(fetchClients).mockResolvedValue({ clients: [] });
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));
    const { router } = renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name'));
    await userEvent.type(screen.getByLabelText('Name'), 'Geänderter Name');
    await userEvent.click(screen.getByRole('button', { name: 'Mandant ‚Acme‘ löschen' }));
    const dialog = screen.getByRole('dialog', { name: 'Mandant ‚Acme‘ löschen?' });
    expect(within(dialog).getByText('Der Mandant wird endgültig entfernt. Seine zugeordneten Manager und Prüfer verlieren den Zugriff. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mandant löschen' }));
    const heading = await screen.findByRole('heading', { name: 'Mandanten' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(router.state.location.pathname).toBe('/clients');
    expect(router.state.location.state).toBeNull();
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/Acme', expect.objectContaining({ method: 'DELETE' }));
    expect(screen.queryByText('Geändert')).not.toBeInTheDocument();
  });

  it('zeigt den Anzahlkonflikt fokussiert im Dialog und nach 404 den Nicht-mehr-vorhanden-Zustand', async () => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockImplementationOnce(async () => json({ type: 'about:blank', status: 409, code: 'CLIENT_NOT_EMPTY',
      counts: { categories: 2, checkElementTypes: 1, unitsUnderTest: 5 }, requestId: 'delete-conflict' }, 409));
    fetchMock.mockResolvedValueOnce(problem(404, 'CLIENT_NOT_FOUND'));
    renderPage(fetchMock);
    await screen.findByLabelText('Name');
    await userEvent.click(screen.getByRole('button', { name: 'Mandant ‚Acme‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mandant löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Der Mandant kann nicht gelöscht werden, weil er noch Inhalte hat: 2 Kategorien, 1 Prüfmerkmaltyp, 5 Prüfobjekte.');
    expect(alert).toHaveTextContent('Ein Manager des Mandanten muss sie zuerst löschen.');
    expect(within(alert).queryByRole('list')).not.toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Mandant löschen' });
    await waitFor(() => expect(confirm).toHaveFocus());
    await userEvent.click(confirm);
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Mandantenliste' })).toHaveAttribute('href', '/clients');
  });

  it('zeigt Prüfprofile als Anzahl und bleibt bei einer Blockade nur durch Profile ohne Kategorienhinweis offen', async () => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(json({ type: 'about:blank', status: 409, code: 'CLIENT_NOT_EMPTY',
      counts: { categories: 0, checkElementTypes: 0, unitsUnderTest: 0, profiles: 1 }, requestId: 'profile-conflict' }, 409));
    renderPage(fetchMock);
    await screen.findByLabelText('Name');
    await userEvent.click(screen.getByRole('button', { name: 'Mandant ‚Acme‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Mandant löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Der Mandant kann nicht gelöscht werden, weil er noch Inhalte hat: 1 Prüfprofil.');
    expect(alert).not.toHaveTextContent('Kategorie');
    expect(alert).toHaveTextContent('Ein Manager des Mandanten muss sie zuerst löschen.');
    expect(await runAxe(dialog)).toEqual([]);
    expect(dialog).toHaveAttribute('open');
  });

  it('sendet bei Doppelklick genau eine Anfrage und hält das Feld aktiv', async () => {
    let resolveRename: ((response: Response) => void) | undefined;
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { resolveRename = resolve; }));
    renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name')); await userEvent.type(screen.getByLabelText('Name'), 'Neu');
    await userEvent.dblClick(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(fetchMock.mock.calls.filter(([url, options]) => url === '/api/clients/Acme' && (options as RequestInit).method === 'PUT')).toHaveLength(1);
    expect(screen.getByLabelText('Name')).toBeEnabled();
    await act(async () => resolveRename?.(json({ name: 'Neu', version: 8 })));
  });

  it('fragt beim Verlassen geänderter Eingaben nach und kann sicher verwerfen', async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    const close = vi.fn(function (this: HTMLDialogElement) { this.removeAttribute('open'); });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close });
    const user = userEvent.setup(); const fetchMock = vi.fn(); detailResponse(fetchMock);
    const { router, container } = renderPage(fetchMock);
    await user.clear(await screen.findByLabelText('Name')); await user.type(screen.getByLabelText('Name'), 'Neu');
    await user.click(screen.getByRole('link', { name: 'Abbrechen' }));
    expect(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Weiter bearbeiten' })).toHaveFocus();
    expect(await runAxe(container)).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Eingaben verwerfen' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/clients'));
  });

  it.each([[503, 'SERVICE_UNAVAILABLE'], [500, 'INTERNAL_ERROR']])('zeigt %s %s als Banner, bewahrt den Namen und fokussiert den Auslöser', async (status, code) => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(problem(status, code));
    renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name')); await userEvent.type(screen.getByLabelText('Name'), 'Neu');
    const submit = screen.getByRole('button', { name: 'Umbenennen' });
    await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await waitFor(() => expect(submit).toHaveFocus());
    expect(screen.getByLabelText('Name')).toHaveValue('Neu');
  });

  it('zeigt SESSION_EXPIRED sicher als Banner', async () => {
    const fetchMock = vi.fn(); detailResponse(fetchMock); csrf(fetchMock);
    fetchMock.mockResolvedValueOnce(problem(401, 'SESSION_EXPIRED'));
    renderPage(fetchMock);
    await userEvent.clear(await screen.findByLabelText('Name')); await userEvent.type(screen.getByLabelText('Name'), 'Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
  });
});

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { assignInspector, fetchInspectorCandidates, fetchInspectors, revokeInspector } from '../../api/assignments';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { InspectorsPage } from './InspectorsPage';

vi.mock('../../api/assignments', () => ({ fetchInspectors: vi.fn(), fetchInspectorCandidates: vi.fn(), assignInspector: vi.fn(), revokeInspector: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

const list = (inspectors: Array<{ username: string; role: 'INSPECTOR' | 'MANAGER'; manager?: boolean }> = []) => ({
  client: { name: 'Ähre & Co' }, inspectors: inspectors.map((inspector) => ({ ...inspector, manager: inspector.manager ?? inspector.role === 'MANAGER' })),
});
const choices = { users: [{ username: 'berta' }, { username: 'anna' }] };

function renderPage() {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/inspectors', element: <InspectorsPage /> },
    { path: '/my-clients/:client', element: <h1>Mandantenübersicht</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/inspectors'] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

async function selectUser(username = 'anna') {
  const input = await screen.findByRole('combobox', { name: 'Benutzer' });
  await userEvent.type(input, username);
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(input).toHaveValue(username);
  return input;
}

describe('InspectorsPage', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchInspectors).mockResolvedValue(list());
    vi.mocked(fetchInspectorCandidates).mockResolvedValue(choices);
  });
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt h1-Fokus, Titel, Leerzustand, Rücklink und barrierefreie Aufgabe', async () => {
    const { container } = renderWithI18n(<main><RouterProvider router={createMemoryRouter([
      { path: '/my-clients/:client/inspectors', element: <InspectorsPage /> },
    ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/inspectors'] })} /></main>);
    const heading = await screen.findByRole('heading', { name: 'Prüfer von Ähre & Co' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(document.title).toBe('Prüfer von Ähre & Co – CheckIt');
    expect(await screen.findByText('Diesem Mandanten sind noch keine Personen mit Prüfrecht zugeordnet.')).toBeInTheDocument();
    expect(screen.getByText('0 Personen mit Prüfrecht')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prüfer zuordnen' })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Zur Mandantenübersicht' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co');
    expectBackLinkBeforeHeading('Zur Mandantenübersicht', 'Prüfer von Ähre & Co');
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Managerrolle als Text samt Hinweis ohne Entziehaktion und zählt Personen', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([
      { username: 'managerin', role: 'MANAGER' }, { username: 'anna', role: 'INSPECTOR' },
    ]));
    vi.mocked(fetchInspectorCandidates).mockResolvedValue({ users: [{ username: 'berta' }] });
    const { container } = renderPage();
    expect(await screen.findByText('2 Personen mit Prüfrecht')).toBeInTheDocument();
    const managerItem = screen.getByText('managerin').closest('li')!;
    expect(managerItem).toHaveTextContent('Manager');
    expect(managerItem).toHaveTextContent('Prüfrecht über die Rolle Manager');
    expect(managerItem.querySelector('button')).not.toBeInTheDocument();
    expect(screen.getByText('anna').closest('li')).toHaveTextContent('Prüfer');
    expect(screen.getByRole('heading', { name: 'Prüfer von Ähre & Co' }).tagName).toBe('H1');
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt einen ausdrücklich zugeordneten Manager als Prüfer und Manager mit Entzugshinweis', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'managerin', role: 'INSPECTOR', manager: true }]));
    vi.mocked(fetchInspectorCandidates).mockResolvedValue({ users: [{ username: 'berta' }] });
    vi.mocked(revokeInspector).mockResolvedValue(undefined);
    renderPage();
    const item = (await screen.findByText('managerin')).closest('li')!;
    expect(item).toHaveTextContent('Prüfer und Manager');
    const revoke = screen.getByRole('button', { name: 'Prüfer entziehen: managerin' });
    await userEvent.click(revoke);
    expect(screen.getByRole('dialog')).toHaveTextContent('managerin kann Ähre & Co nicht mehr prüfen. Der Zugriff als Zugehöriger bleibt bestehen.');
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('bietet keine Manager als Prüferkandidaten an', async () => {
    vi.mocked(fetchInspectorCandidates).mockResolvedValue({ users: [{ username: 'berta' }] });
    renderPage();
    const input = await screen.findByRole('combobox', { name: 'Benutzer' });
    await userEvent.type(input, 'manager');
    expect(screen.queryByRole('option', { name: 'manager' })).not.toBeInTheDocument();
    expect(await screen.findByText('Kein passender Benutzer gefunden')).toBeInTheDocument();
  });

  it('bestätigt den Prüferentzug, bietet Escape und Abbruch an und fokussiert danach die Auswahl', async () => {
    vi.mocked(fetchInspectors).mockResolvedValueOnce(list([{ username: 'bob', role: 'INSPECTOR' }]))
      .mockResolvedValueOnce(list());
    vi.mocked(fetchInspectorCandidates).mockResolvedValueOnce(choices).mockResolvedValueOnce({ users: [{ username: 'bob' }, ...choices.users] });
    vi.mocked(revokeInspector).mockResolvedValue(undefined);
    renderPage();
    const trigger = await screen.findByRole('button', { name: 'Prüfer entziehen: bob' });
    await userEvent.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('bob kann Ähre & Co nicht mehr prüfen.');
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer entziehen' }));
    await waitFor(() => expect(revokeInspector).toHaveBeenCalledWith('Ähre & Co', 'bob'));
    const userSelection = await screen.findByRole('combobox', { name: 'Benutzer' });
    expect(userSelection).toHaveFocus();
    await userEvent.type(userSelection, 'bob');
    expect(await screen.findByRole('option', { name: 'bob' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('hält den Dialog bei Teilausfall offen, lädt bei 404 neu und meldet 409', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'bob', role: 'INSPECTOR' }]));
    vi.mocked(revokeInspector).mockRejectedValueOnce(new ApiError(503, 'ASSIGNMENT_INCOMPLETE'))
      .mockResolvedValueOnce(undefined);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Prüfer entziehen: bob' }));
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer entziehen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Der Entzug konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer entziehen' }));
    await waitFor(() => expect(revokeInspector).toHaveBeenCalledTimes(2));
  });

  it('zeigt bei bereits entzogenem Prüfer nur Schließen und meldet INSPECTOR_VIA_MANAGER', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'bob', role: 'INSPECTOR' }]));
    vi.mocked(revokeInspector).mockRejectedValueOnce(new ApiError(404, 'ASSIGNMENT_NOT_FOUND'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Prüfer entziehen: bob' }));
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer entziehen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Zuordnung existiert nicht mehr.');
    expect(screen.queryByRole('button', { name: 'Prüfer entziehen' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Schließen' })).toBeInTheDocument();

    vi.mocked(revokeInspector).mockRejectedValueOnce(new ApiError(409, 'INSPECTOR_VIA_MANAGER'));
    await userEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Prüfer entziehen: bob' }));
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer entziehen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('bob ist Manager und hat das Prüfrecht über diese Rolle.');
  });

  it('meldet den Fehler beim Laden der Auswahl mit Erneut versuchen und lässt die Prüferliste sichtbar', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'bob', role: 'INSPECTOR' }]));
    vi.mocked(fetchInspectorCandidates).mockRejectedValue(new ApiError(503, 'USER_SELECTION_UNAVAILABLE'));
    renderPage();
    expect(await screen.findByRole('button', { name: 'Prüfer entziehen: bob' })).toBeEnabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Die Benutzerauswahl konnte nicht geladen werden.');
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument();
    expect(screen.queryByText(/wenden Sie sich an den Administrator/)).not.toBeInTheDocument();
  });

  it('verhindert Doppelklick beim Entzug und besteht axe im Bestätigungsdialog', async () => {
    let resolve!: () => void;
    vi.mocked(revokeInspector).mockReturnValue(new Promise<void>((done) => { resolve = done; }));
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'bob', role: 'INSPECTOR' }]));
    const { container } = renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Prüfer entziehen: bob' }));
    expect(await runAxe(container)).toEqual([]);
    const confirm = screen.getByRole('button', { name: 'Prüfer entziehen' });
    fireEvent.click(confirm); fireEvent.click(confirm);
    expect(revokeInspector).toHaveBeenCalledTimes(1);
    await act(async () => resolve());
  });

  it('ordnet per Auswahl zu, markiert die Zeile und lässt den Fokus im Feld', async () => {
    vi.mocked(fetchInspectors).mockResolvedValueOnce(list()).mockResolvedValueOnce(list([{ username: 'anna', role: 'INSPECTOR' }]));
    vi.mocked(assignInspector).mockResolvedValue({ username: 'anna' });
    renderPage();
    const input = await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer zuordnen' }));
    expect(await screen.findByText('Neu zugeordnet')).toBeInTheDocument();
    await waitFor(() => expect(input).toHaveValue(''));
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.getByRole('status')).toHaveTextContent('anna wurde neu zugeordnet.');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('zeigt bei leerer Auswahl Feldfehler und Fokus ohne Request', async () => {
    renderPage();
    const input = await screen.findByRole('combobox', { name: 'Benutzer' });
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer zuordnen' }));
    expect(await screen.findByText('Wählen Sie einen Benutzer aus.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(assignInspector).not.toHaveBeenCalled();
  });

  it('fragt nur die Kandidaten- und Prüferlisten des Mandanten ab', async () => {
    renderPage();
    await screen.findByRole('combobox', { name: 'Benutzer' });
    expect(fetchInspectorCandidates).toHaveBeenCalledWith('Ähre & Co');
    expect(fetchInspectors).toHaveBeenCalledWith('Ähre & Co');
  });

  it.each([
    [409, 'ASSIGNMENT_ALREADY_EXISTS', 'anna ist bereits Prüfer dieses Mandanten.'],
    [409, 'ASSOCIATE_REQUIRED', 'anna gehört nicht zu diesem Mandanten. Der Administrator ordnet Benutzer dem Mandanten zu.'],
    [409, 'INSPECTOR_VIA_MANAGER', 'anna ist Manager und hat das Prüfrecht über diese Rolle.'],
  ])('übersetzt Feldfehler mit realem API-Code %s %s', async (status, code, message) => {
    vi.mocked(assignInspector).mockRejectedValue(new ApiError(status, code, [{ field: 'username', code }], 'request-15'));
    renderPage();
    const input = await selectUser('anna');
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer zuordnen' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('meldet den Fehler beim Laden der Auswahl ohne Administratorverweis und erhält die Prüferliste', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'managerin', role: 'MANAGER' }]));
    vi.mocked(fetchInspectorCandidates).mockRejectedValue(new ApiError(503, 'USER_SELECTION_UNAVAILABLE', [], 'request-selection'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Benutzerauswahl konnte nicht geladen werden.');
    expect(screen.getByText('managerin')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Benutzer' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Prüfer zuordnen' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Erneut versuchen' })).toBeInTheDocument();
  });

  it('macht die Benutzerauswahl nach erneutem Laden wieder verfügbar', async () => {
    vi.mocked(fetchInspectorCandidates)
      .mockRejectedValueOnce(new ApiError(503, 'USER_SELECTION_UNAVAILABLE', [], 'request-selection'))
      .mockResolvedValueOnce(choices);
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Benutzerauswahl konnte nicht geladen werden.');
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    const input = await screen.findByRole('combobox', { name: 'Benutzer' });
    await userEvent.type(input, 'anna');
    expect(await screen.findByRole('option', { name: 'anna' })).toBeInTheDocument();
  });

  it('zeigt ASSOCIATE_REQUIRED beim Zuordnen als verständlichen Feldfehler mit Fokus', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'managerin', role: 'MANAGER' }]));
    vi.mocked(fetchInspectorCandidates).mockResolvedValue(choices);
    vi.mocked(assignInspector).mockRejectedValue(new ApiError(409, 'ASSOCIATE_REQUIRED', [{ field: 'username', code: 'ASSOCIATE_REQUIRED' }], 'request-associate'));
    renderPage();
    const input = await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer zuordnen' }));
    expect(await screen.findByText('anna gehört nicht zu diesem Mandanten. Der Administrator ordnet Benutzer dem Mandanten zu.')).toBeInTheDocument();
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.getByText('managerin')).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('hält bei Ladefehler der Auswahl die Liste sichtbar und zeigt beim Zuordnen den Auswahlfehler am Feld', async () => {
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'bob', role: 'INSPECTOR' }]));
    vi.mocked(fetchInspectorCandidates).mockRejectedValue(new ApiError(503, 'USER_SELECTION_UNAVAILABLE'));
    renderPage();
    const input = await screen.findByRole('combobox', { name: 'Benutzer' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Benutzerauswahl konnte nicht geladen werden.');
    expect(screen.getByText('bob')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Prüfer zuordnen' }));
    expect(await screen.findByText('Die Benutzerauswahl konnte nicht geladen werden.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(assignInspector).not.toHaveBeenCalled();
  });

  it('unterscheidet leere Zugehörigkeit von ausschließlich zugeordneten Prüfern und Manager-Einträgen', async () => {
    vi.mocked(fetchInspectorCandidates).mockResolvedValue({ users: [] });
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'leitung', role: 'MANAGER' }]));
    const first = renderPage();
    expect(await screen.findByText('Diesem Mandanten sind noch keine Zugehörigen zugeordnet. Der Administrator ordnet Benutzer zu; danach können Sie sie hier als Prüfer eintragen.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Benutzer' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Prüfer zuordnen' })).toBeEnabled();
    expect(await runAxe(first.container)).toEqual([]);
    first.unmount();

    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'pruefer', role: 'INSPECTOR' }]));
    renderPage();
    expect(await screen.findByText('Alle Zugehörigen sind bereits Prüfer.')).toBeInTheDocument();
    expect(screen.getByText('pruefer')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Benutzer' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Prüfer zuordnen' })).toBeEnabled();
  });

  it('besteht axe bei allen Zugehörigen bereits als Prüfer', async () => {
    vi.mocked(fetchInspectorCandidates).mockResolvedValue({ users: [] });
    vi.mocked(fetchInspectors).mockResolvedValue(list([{ username: 'pruefer', role: 'INSPECTOR' }]));
    const { container } = renderPage();
    expect(await screen.findByText('Alle Zugehörigen sind bereits Prüfer.')).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('verhindert Doppelklick und sendet nur einen Zuordnungsrequest', async () => {
    let resolve!: (value: { username: string }) => void;
    vi.mocked(assignInspector).mockReturnValue(new Promise((done) => { resolve = done; }));
    vi.mocked(fetchInspectors).mockResolvedValueOnce(list()).mockResolvedValueOnce(list([{ username: 'anna', role: 'INSPECTOR' }]));
    renderPage();
    await selectUser();
    const submit = screen.getByRole('button', { name: 'Prüfer zuordnen' });
    fireEvent.click(submit);
    fireEvent.click(submit);
    expect(assignInspector).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ username: 'anna' }));
    expect(await screen.findByText('Neu zugeordnet')).toBeInTheDocument();
  });

  it('zeigt bei 404 CLIENT_NOT_FOUND einen Rückweg zur Mandantenliste', async () => {
    vi.mocked(fetchInspectors).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
  });

  it('verweigert Prüfern die Seite bevor Prüfer- oder Kandidatendaten abgefragt werden', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(fetchInspectors).not.toHaveBeenCalled();
    expect(fetchInspectorCandidates).not.toHaveBeenCalled();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('zeigt den Rückweg zur Mandantenübersicht', async () => {
    const { router } = renderPage();
    await screen.findByRole('heading', { name: 'Prüfer von Ähre & Co' });
    await userEvent.click(screen.getByRole('link', { name: 'Zur Mandantenübersicht' }));
    expect(await screen.findByRole('heading', { name: 'Mandantenübersicht' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients/%C3%84hre%20%26%20Co');
  });
});

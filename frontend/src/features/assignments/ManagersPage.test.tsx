import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchManagerCandidates, fetchManagers, assignManager, revokeManager } from '../../api/assignments';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { ManagersPage } from './ManagersPage';

vi.mock('../../api/assignments', () => ({ fetchManagers: vi.fn(), fetchManagerCandidates: vi.fn(), assignManager: vi.fn(), revokeManager: vi.fn() }));

const managerList = (usernames: string[]) => ({ client: { name: 'Ähre & Co' }, managers: usernames.map((username) => ({ username })) });
const candidates = { users: [{ username: 'berta' }, { username: 'anna' }] };

function renderPage() {
  const router = createMemoryRouter([{ path: '/clients/:client/managers', element: <ManagersPage /> }], {
    initialEntries: ['/clients/%C3%84hre%20%26%20Co/managers'],
  });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

async function selectUser(username = 'anna') {
  const input = await screen.findByRole('combobox', { name: 'Benutzer' });
  await userEvent.type(input, username);
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(input).toHaveValue(username);
  return input;
}

describe('ManagersPage', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    vi.mocked(fetchManagers).mockResolvedValue(managerList([]));
    vi.mocked(fetchManagerCandidates).mockResolvedValue(candidates);
  });
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt Fokus, Titel, Leerzustand, Auswahl und keine technischen Angaben', async () => {
    const { container } = renderPage();
    const heading = await screen.findByRole('heading', { name: 'Manager von Ähre & Co' });
    expectBackLinkBeforeHeading('Zur Mandantenliste', 'Manager von Ähre & Co');
    await waitFor(() => expect(heading).toHaveFocus());
    expect(await screen.findByText('Dieser Mandant hat noch keinen Manager.')).toBeInTheDocument();
    expect(screen.getByText('0 Manager')).toBeInTheDocument();
    expect(screen.getByText('Wählen Sie oben einen Benutzer aus, um ihn als Manager zuzuordnen.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manager zuordnen' })).toBeEnabled();
    expect(document.title).toBe('Manager von Ähre & Co – CheckIt');
    expect(container.textContent).not.toMatch(/security_admin|role|reader|leserolle|[0-9a-f]{8}-[0-9a-f]{4}/i);
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt deutsche Managerliste mit singularer und pluraler Bezugswortzählung', async () => {
    vi.mocked(fetchManagers).mockResolvedValue(managerList(['Zora', 'anna']));
    renderPage();
    expect(await screen.findByText('2 Manager')).toBeInTheDocument();
    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('span')?.textContent?.trim())).toEqual(['anna', 'Zora']);
    vi.mocked(fetchManagers).mockResolvedValue(managerList(['anna']));
    renderPage();
    expect(await screen.findByText('1 Manager')).toBeInTheDocument();
  });

  it('AssignmentPanel zeigt Name, Marke und Aktion getrennt in einer flexiblen Zeile', async () => {
    vi.mocked(fetchManagers).mockResolvedValueOnce(managerList([])).mockResolvedValueOnce(managerList(['anna']));
    vi.mocked(assignManager).mockResolvedValue({ username: 'anna' });
    renderPage();
    await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Manager zuordnen' }));

    const item = await screen.findByRole('listitem');
    const content = item.querySelector<HTMLDivElement>('.assignment-list__content');
    const identity = item.querySelector<HTMLDivElement>('.assignment-list__identity');
    const name = identity?.querySelector<HTMLSpanElement>('span');
    const marker = item.querySelector<HTMLSpanElement>('.users-new');
    const action = within(item).getByRole('button', { name: 'Manager entziehen: anna' });
    expect(item).toHaveClass('assignment-list__row');
    expect(content?.contains(identity ?? null)).toBe(true);
    expect(identity?.contains(name ?? null)).toBe(true);
    expect(identity?.contains(marker ?? null)).toBe(true);
    expect(item.contains(action)).toBe(true);
    expect(name).toHaveTextContent('anna');
    expect(marker).toHaveTextContent('Neu zugeordnet');
    expect(marker?.parentElement).toBe(identity);
    expect(action.parentElement).toBe(item);
    expect(name?.textContent).not.toContain('Neu zugeordnet');
  });

  it('verwendet fuer Dokumenttitel und Hauptueberschrift denselben kanonischen Mandantennamen', async () => {
    vi.mocked(fetchManagers).mockResolvedValue({ client: { name: 'Kanonischer Name' }, managers: [] });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Manager von Kanonischer Name' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Manager von Kanonischer Name – CheckIt'));
  });

  it('ordnet zu, kennzeichnet die neue Zeile, leert das Feld und behält dort den Fokus', async () => {
    vi.mocked(fetchManagers).mockResolvedValueOnce(managerList([])).mockResolvedValueOnce(managerList(['anna']));
    vi.mocked(assignManager).mockResolvedValue({ username: 'anna' });
    renderPage();
    const input = await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Manager zuordnen' }));
    const newItem = await screen.findByText('Neu zugeordnet');
    expect(newItem).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('anna wurde neu zugeordnet.');
    await waitFor(() => expect(input).toHaveValue(''));
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('zeigt clientseitig Pflichtfehler am Feld mit Fokus und sendet nichts', async () => {
    renderPage();
    const input = await screen.findByRole('combobox', { name: 'Benutzer' });
    await userEvent.click(screen.getByRole('button', { name: 'Manager zuordnen' }));
    expect(await screen.findByText('Wählen Sie einen Benutzer aus.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(assignManager).not.toHaveBeenCalled();
  });

  it.each([
    [409, 'ADMINISTRATOR_CANNOT_MANAGE', 'Administrator und kann nicht als Manager'],
    [409, 'ASSIGNMENT_ALREADY_EXISTS', 'bereits Manager dieses Mandanten'],
    [422, 'USERNAME_UNKNOWN', 'Dieser Benutzer existiert nicht mehr'],
  ])('zeigt Feldfehler %s %s und aktualisiert Zuordnungen bei Konflikt', async (status, code, message) => {
    vi.mocked(assignManager).mockRejectedValue(new ApiError(status, code, [{ field: 'username', code }], 'request-1'));
    renderPage();
    const input = await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Manager zuordnen' }));
    expect(await screen.findByText(new RegExp(message))).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    if (code !== 'ADMINISTRATOR_CANNOT_MANAGE') await waitFor(() => expect(fetchManagers).toHaveBeenCalledTimes(2));
  });

  it.each(['ASSIGNMENT_INCOMPLETE', 'RIGHTS_SETUP_UNAVAILABLE'])('behält Auswahl bei %s, meldet Fehler am Auslöser und erlaubt Wiederholung', async (code) => {
    vi.mocked(assignManager)
      .mockRejectedValueOnce(new ApiError(503, code, [], 'request-down'))
      .mockResolvedValueOnce({ username: 'anna' });
    vi.mocked(fetchManagers).mockResolvedValueOnce(managerList([])).mockResolvedValueOnce(managerList(['anna'])).mockResolvedValueOnce(managerList(['anna']));
    renderPage();
    const input = await selectUser();
    const button = screen.getByRole('button', { name: 'Manager zuordnen' });
    await userEvent.click(button);
    const error = await screen.findByRole('alert');
    expect(error).toHaveTextContent(code === 'ASSIGNMENT_INCOMPLETE'
      ? 'Die Zuordnung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.'
      : 'Die Rechteverwaltung ist vorübergehend nicht verfügbar. Versuchen Sie es später erneut.');
    expect(input).toHaveValue('anna');
    expect(screen.queryByText('Neu zugeordnet')).not.toBeInTheDocument();
    await waitFor(() => expect(fetchManagers).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(button).toHaveFocus());
    await userEvent.click(button);
    expect(await screen.findByText('Neu zugeordnet')).toBeInTheDocument();
  });

  it('behält nach ASSIGNMENT_INCOMPLETE die Auswahl trotz aktualisierter Kandidatenliste und wiederholt denselben Request', async () => {
    vi.mocked(assignManager)
      .mockRejectedValueOnce(new ApiError(503, 'ASSIGNMENT_INCOMPLETE', [], 'request-down'))
      .mockResolvedValueOnce({ username: 'anna' });
    vi.mocked(fetchManagers).mockResolvedValueOnce(managerList([])).mockResolvedValueOnce(managerList([])).mockResolvedValueOnce(managerList(['anna']));
    vi.mocked(fetchManagerCandidates).mockResolvedValueOnce(candidates).mockResolvedValueOnce({ users: [{ username: 'berta' }] }).mockResolvedValueOnce({ users: [{ username: 'berta' }] });
    renderPage();
    const input = await selectUser();
    const submit = screen.getByRole('button', { name: 'Manager zuordnen' });
    await userEvent.click(submit);
    await screen.findByRole('alert');
    await waitFor(() => expect(fetchManagerCandidates).toHaveBeenCalledTimes(2));
    expect(input).toHaveValue('anna');
    await userEvent.click(input);
    expect(screen.queryByRole('option', { name: 'anna' })).not.toBeInTheDocument();
    expect(input).toHaveValue('anna');
    await userEvent.tab();
    await userEvent.click(submit);
    expect(assignManager).toHaveBeenNthCalledWith(1, 'Ähre & Co', 'anna');
    expect(assignManager).toHaveBeenNthCalledWith(2, 'Ähre & Co', 'anna');
    expect(await screen.findByText('Neu zugeordnet')).toBeInTheDocument();
  });

  it('verhindert eine doppelte Anfrage bei Doppelklick', async () => {
    let resolveAssignment!: (value: { username: string }) => void;
    vi.mocked(assignManager).mockReturnValue(new Promise((resolve) => { resolveAssignment = resolve; }));
    vi.mocked(fetchManagers).mockResolvedValueOnce(managerList([])).mockResolvedValueOnce(managerList(['anna']));
    renderPage();
    await selectUser();
    const button = screen.getByRole('button', { name: 'Manager zuordnen' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(assignManager).toHaveBeenCalledTimes(1);
    await act(async () => { resolveAssignment({ username: 'anna' }); });
    expect(await screen.findByText('Neu zugeordnet')).toBeInTheDocument();
  });

  it('zeigt den Rückweg bei CLIENT_NOT_FOUND', async () => {
    vi.mocked(fetchManagers).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Mandantenliste' })).toHaveAttribute('href', '/clients');
  });

  it('zeigt bei Ladefehlern eine Wiederholung', async () => {
    vi.mocked(fetchManagers).mockRejectedValueOnce(new Error('private data'));
    renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('0 Manager')).toBeInTheDocument();
  });

  it('bestätigt den Entzug mit Name und Folge, startet sicher, erlaubt Escape und belässt die Liste', async () => {
    vi.mocked(fetchManagers).mockResolvedValue(managerList(['anna']));
    const { container } = renderWithI18n(<main><RouterProvider router={createMemoryRouter([
      { path: '/clients/:client/managers', element: <ManagersPage /> },
    ], { initialEntries: ['/clients/%C3%84hre%20%26%20Co/managers'] })} /></main>);
    const trigger = await screen.findByRole('button', { name: 'Manager entziehen: anna' });
    await userEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Manager „anna“ entziehen?' });
    expect(dialog).toHaveTextContent('anna verliert den Zugriff auf Ähre & Co vollständig, auch als Prüfer. Soll anna weiter dazugehören, ordnen Sie sie danach als Zugehörige zu.');
    expect(await runAxe(container)).toEqual([]);
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(dialog).not.toBeVisible());
    expect(trigger).toHaveFocus();
    expect(screen.getByText('anna', { selector: 'li span' })).toBeInTheDocument();
    expect(revokeManager).not.toHaveBeenCalled();
    await userEvent.click(trigger);
    const escapeDialog = screen.getByRole('dialog');
    expect(screen.getByRole('button', { name: 'Abbrechen' })).toHaveFocus();
    fireEvent(escapeDialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(escapeDialog).not.toBeVisible());
    expect(trigger).toHaveFocus();
    expect(revokeManager).not.toHaveBeenCalled();
  });

  it('entzieht den letzten Manager, aktualisiert Zählung und Auswahl und setzt den Fokus zurück', async () => {
    vi.mocked(fetchManagers).mockResolvedValueOnce(managerList(['anna'])).mockResolvedValueOnce(managerList([]));
    vi.mocked(revokeManager).mockResolvedValue(undefined);
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Manager entziehen: anna' }));
    await userEvent.click(screen.getByRole('dialog').querySelector('button.button--danger')!);
    const input = screen.getByRole('combobox', { name: 'Benutzer' });
    await waitFor(() => expect(input).toHaveFocus());
    expect(await screen.findByText('0 Manager')).toBeInTheDocument();
    expect(screen.getByText('Dieser Mandant hat noch keinen Manager.')).toBeInTheDocument();
    await userEvent.type(input, 'anna');
    expect(await screen.findByRole('option', { name: 'anna' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('hält bei Teilausfall den Dialog offen und erlaubt die erfolgreiche Wiederholung', async () => {
    vi.mocked(fetchManagers).mockResolvedValue(managerList(['anna']));
    vi.mocked(revokeManager).mockRejectedValueOnce(new ApiError(503, 'ASSIGNMENT_INCOMPLETE', [], 'request-503'))
      .mockResolvedValueOnce(undefined);
    const { container } = renderWithI18n(<main><RouterProvider router={createMemoryRouter([
      { path: '/clients/:client/managers', element: <ManagersPage /> },
    ], { initialEntries: ['/clients/%C3%84hre%20%26%20Co/managers'] })} /></main>);
    await userEvent.click(await screen.findByRole('button', { name: 'Manager entziehen: anna' }));
    const confirm = screen.getByRole('dialog').querySelector('button.button--danger')!;
    expect(await runAxe(container)).toEqual([]);
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(revokeManager).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('alert')).toHaveTextContent('Der Entzug konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.');
    expect(screen.getByRole('dialog')).toBeVisible();
    await userEvent.click(confirm);
    await waitFor(() => expect(revokeManager).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('aktualisiert bei ASSIGNMENT_NOT_FOUND und zeigt die Meldung im offenen Dialog', async () => {
    vi.mocked(fetchManagers).mockResolvedValue(managerList(['anna']));
    vi.mocked(revokeManager).mockRejectedValue(new ApiError(404, 'ASSIGNMENT_NOT_FOUND', [], 'request-404'));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Manager entziehen: anna' }));
    await userEvent.click(screen.getByRole('dialog').querySelector('button.button--danger')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Zuordnung existiert nicht mehr.');
    expect(screen.getByRole('dialog')).toBeVisible();
    expect(within(screen.getByRole('dialog')).getAllByRole('button')).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('combobox', { name: 'Benutzer' })).toHaveFocus();
    await waitFor(() => expect(fetchManagers).toHaveBeenCalledTimes(2));
  });

  it('besteht axe im offenen Entzugsdialog', async () => {
    vi.mocked(fetchManagers).mockResolvedValue(managerList(['anna']));
    const { container } = renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Manager entziehen: anna' }));
    expect(await runAxe(container)).toEqual([]);
  });
});

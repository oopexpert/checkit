import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchMyClient } from '../../api/myClients';
import { fetchCheckStructure, fetchChecks, type CheckRecord, type CheckStructure } from '../../api/checks';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { ChecksPage } from './ChecksPage';

vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));
vi.mock('../../api/checks', () => ({ deleteCheck: vi.fn(), fetchChecks: vi.fn(), fetchCheckStructure: vi.fn(), reopenCheck: vi.fn(), updateCheckUnitReason: vi.fn() }));

function renderPage() {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/checks', element: <ChecksPage /> },
    { path: '/my-clients/:client/checks/new', element: <h1>Neue Prüfung</h1> },
    { path: '/my-clients/:client/checks/:check', element: <h1>Prüfung</h1> },
    { path: '/my-clients/:client', element: <h1>Mandantenübersicht</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/checks'] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

/** Wählt in einer Auswahl (Combobox mit Liste) per Mausklick einen Eintrag. */
async function choose(label: string, option: string) {
  await userEvent.click(screen.getByRole('combobox', { name: label }));
  await userEvent.click(within(screen.getByRole('listbox', { name: label })).getByRole('option', { name: option }));
}

describe('ChecksPage', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('Leerzustand: Hauptüberschrift mit Fokus, genau eine Überschrift, Aktion „Neue Prüfung“', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [] });
    const { container } = renderPage();
    const heading = await screen.findByRole('heading', { name: 'Prüfungen' });
    expectBackLinkBeforeHeading('Zur Mandantenübersicht', 'Prüfungen');
    await waitFor(() => expect(heading).toHaveFocus());
    expect(document.title).toBe('Prüfungen von Ähre & Co – CheckIt');
    expect(screen.getAllByRole('heading')).toHaveLength(1);
    expect(screen.getByText('Noch keine Prüfungen.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Neue Prüfung' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/checks/new');
    expect(await runAxe(container)).toEqual([]);
    await userEvent.click(screen.getByRole('link', { name: 'Neue Prüfung' }));
    expect(await screen.findByRole('heading', { name: 'Neue Prüfung' })).toBeInTheDocument();
  });

  it('zeigt Manager dieselbe Seite, einem Fremden Mandant nicht gefunden und bei Ausfall eine Meldung', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [] });
    const manager = renderPage();
    expect(await screen.findByRole('link', { name: 'Neue Prüfung' })).toBeInTheDocument();
    manager.unmount();
    vi.mocked(fetchMyClient).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    const foreign = renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    foreign.unmount();
    vi.mocked(fetchMyClient).mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Prüfungen' })).toBeInTheDocument();
  });

  it('zeigt Prüfungen neueste zuerst mit Version, Zeitpunkt und offenem Zustand; Manager sieht Ersteller', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [
      { check: 'older', profile: 'Küche', releaseNumber: 2, createdAt: '2026-12-09T12:00:00Z', state: 'OPEN' },
      { check: 'newer', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' },
    ] });
    vi.mocked(fetchCheckStructure).mockResolvedValue({ check: 'newer', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
      summary: { total: 1, rated: 0, recorded: 0, missing: 1, reasonedItems: 0, missingRatings: [{ unit: 'WC 1', checkElementType: 'Mülleimer', qualityElementType: 'bestückt' }] }, counts: { units: 1, items: 1, ratings: 1 },
      units: [{ name: 'WC 1', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: '', defaultQuantity: 1, quantity: null, reason: null,
        ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING' }] }] }] } satisfies CheckStructure);
    const inspector = renderPage();
    const links = await screen.findAllByRole('link', { name: /öffnen/ });
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAccessibleName(/Standard/);
    expect(within(links[0]!).getByText('(Version 3)')).toBeInTheDocument();
    expect(within(links[0]!).getByText('Offen')).toBeInTheDocument();
    expect(within(links[0]!).getByText(/10\.12\.2026/)).toBeInTheDocument();
    expect(screen.getByText('2 Prüfungen')).toBeInTheDocument();
    expect(screen.queryByText(/Erstellt von/)).not.toBeInTheDocument();
    expect(links[0]).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/checks/newer');
    const resumeLinks = await screen.findAllByRole('link', { name: 'Fortsetzen: Weiter mit WC 1' });
    expect(resumeLinks[0]).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/checks/newer/units/WC%201/items/M%C3%BClleimer');
    expect(await runAxe(inspector.container)).toEqual([]);
    inspector.unmount();

    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [
      { check: 'manager-check', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', createdBy: 'anna', state: 'OPEN' },
    ] });
    const manager = renderPage();
    expect(await screen.findByText('Erstellt von anna')).toBeInTheDocument();
    expect(await runAxe(manager.container)).toEqual([]);
  });

  it('nennt beim Warten auf die Mandantenprüfung "Prüfungen werden geladen…", nicht den Mandanten', async () => {
    vi.mocked(fetchMyClient).mockReturnValue(new Promise(() => undefined));
    renderPage();
    expect(await screen.findByText('Prüfungen werden geladen…')).toBeInTheDocument();
    expect(screen.queryByText('Mandant wird geladen…')).not.toBeInTheDocument();
    expect(fetchChecks).not.toHaveBeenCalled();
  });

  it('zeigt Lade-, Fehler- und Leerzustände und kann die Liste erneut laden', async () => {
    let resolve!: (value: { checks: CheckRecord[] }) => void;
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockReturnValueOnce(new Promise((done) => { resolve = done; }));
    const { container, unmount } = renderPage();
    await waitFor(() => expect(fetchChecks).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Prüfungen werden geladen…')).toBeInTheDocument();
    await act(async () => resolve({ checks: [{ check: 'x', profile: 'Standard', releaseNumber: 1, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' }] }));
    expect(await screen.findByRole('link', { name: /Standard, angelegt am .*öffnen/ })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/checks/x');
    expect(await runAxe(container)).toEqual([]);
    unmount();

    vi.mocked(fetchChecks).mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE')).mockResolvedValue({ checks: [] });
    const failed = renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('Noch keine Prüfungen.')).toBeInTheDocument();
    expect(fetchChecks).toHaveBeenCalledTimes(3);
    expect(await runAxe(failed.container)).toEqual([]);
    failed.unmount();
  });

  it('zeigt standardmäßig nur offene Prüfungen; "Alle" und "Abgeschlossen" stehen in der Adresse', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [
      { check: 'open', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' },
      { check: 'done', profile: 'Küche', releaseNumber: 1, createdAt: '2026-12-09T12:00:00Z', state: 'COMPLETED' },
    ] });
    const { router } = renderPage();
    expect(await screen.findByText('1 von 2 Prüfungen')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveTextContent('Offen');
    expect(router.state.location.search).toBe('');
    expect(screen.getByRole('link', { name: /Standard/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Küche/ })).not.toBeInTheDocument();
    await choose('Status', 'Alle');
    expect(await screen.findByText('2 Prüfungen')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?state=ALL');
    await choose('Status', 'Abgeschlossen');
    expect(await screen.findByText('1 von 2 Prüfungen')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?state=COMPLETED');
    expect(screen.getByRole('link', { name: /Küche/ })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Standard/ })).not.toBeInTheDocument();
    await choose('Status', 'Offen');
    expect(router.state.location.search).toBe('');
  });

  it('filtert nach Prüfprofil und setzt die Filter auf "Alle" zurück', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [
      { check: 'open', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' },
      { check: 'done', profile: 'Küche', releaseNumber: 1, createdAt: '2026-12-09T12:00:00Z', state: 'COMPLETED' },
    ] });
    const { router } = renderPage();
    await screen.findByText('1 von 2 Prüfungen');
    await choose('Prüfprofil', 'Küche');
    expect(await screen.findByText('Keine Prüfung entspricht dem Filter.')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?profile=K%C3%BCche');
    await userEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen' }));
    expect(router.state.location.search).toBe('?state=ALL');
    expect(await screen.findByText('2 Prüfungen')).toBeInTheDocument();
  });

  it('zeigt Offen als blauen Kreis mit Fragezeichen und Abgeschlossen grün hinterlegt mit grünem Haken, auch in der Auswahl', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [
      { check: 'open', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' },
      { check: 'done', profile: 'Küche', releaseNumber: 1, createdAt: '2026-12-09T12:00:00Z', state: 'COMPLETED' },
    ] });
    const { container } = renderPage();
    await screen.findByText('1 von 2 Prüfungen');
    const open = screen.getByRole('link', { name: /Standard/ });
    expect(open.querySelector('.status-symbol--open')).not.toBeNull();
    expect(within(open).getByText('Offen')).toHaveClass('visually-hidden');
    expect(open.closest('li')).not.toHaveClass('checks-list__item--completed');
    await choose('Status', 'Alle');
    const done = await screen.findByRole('link', { name: /Küche/ });
    expect(done.querySelector('.status-symbol--done')).not.toBeNull();
    expect(within(done).getByText('Abgeschlossen')).toHaveClass('visually-hidden');
    expect(done.closest('li')).toHaveClass('checks-list__item--completed');
    await userEvent.click(screen.getByRole('combobox', { name: 'Status' }));
    const options = within(screen.getByRole('listbox', { name: 'Status' })).getAllByRole('option');
    expect(options.map((option) => option.textContent)).toEqual(['Alle', 'Offen', 'Abgeschlossen']);
    expect(options[0]!.querySelector('.status-symbol')).toBeNull();
    expect(options[1]!.querySelector('.status-symbol--open')).not.toBeNull();
    expect(options[2]!.querySelector('.status-symbol--done')).not.toBeNull();
    expect(await runAxe(container)).toEqual([]);
  });

  it('bedient die Statusauswahl per Tastatur und schließt sie mit Escape ohne Änderung', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [
      { check: 'open', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' },
      { check: 'done', profile: 'Küche', releaseNumber: 1, createdAt: '2026-12-09T12:00:00Z', state: 'COMPLETED' },
    ] });
    const { router } = renderPage();
    await screen.findByText('1 von 2 Prüfungen');
    const select = screen.getByRole('combobox', { name: 'Status' });
    select.focus();
    expect(select).toHaveAttribute('aria-expanded', 'false');
    await userEvent.keyboard('{ArrowDown}');
    expect(select).toHaveAttribute('aria-expanded', 'true');
    expect(select).toHaveAttribute('aria-activedescendant', expect.stringContaining('option-1'));
    await userEvent.keyboard('{Escape}');
    expect(select).toHaveAttribute('aria-expanded', 'false');
    expect(router.state.location.search).toBe('');
    await userEvent.keyboard('{Enter}{ArrowDown}{Enter}');
    expect(router.state.location.search).toBe('?state=COMPLETED');
    expect(select).toHaveTextContent('Abgeschlossen');
    expect(select).toHaveFocus();
    await userEvent.keyboard('{Enter}{Home}{Enter}');
    expect(router.state.location.search).toBe('?state=ALL');
  });

  it('zeigt die Lösch-Hinweiszeile aus Router-State bei der Liste als Status', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Acme', role: 'INSPECTOR' });
    vi.mocked(fetchChecks).mockResolvedValue({ checks: [] });
    const router = createMemoryRouter([{ path: '/my-clients/:client/checks', element: <ChecksPage /> }], {
      initialEntries: [{ pathname: '/my-clients/Acme/checks', state: { deletedCheckDate: '10.12.2026' } }],
    });
    const view = renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByText('Prüfung vom 10.12.2026 gelöscht')).toHaveAttribute('role', 'status');
    expect(router.state.location.state).toEqual({ deletedCheckDate: '10.12.2026' });
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount(); router.dispose();
  });
});

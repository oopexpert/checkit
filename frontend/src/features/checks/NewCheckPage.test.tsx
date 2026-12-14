import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchCheckableProfiles, type CheckableProfile } from '../../api/checkableProfiles';
import { createCheck, fetchCheckStructure } from '../../api/checks';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { NewCheck, NewCheckPage } from './NewCheckPage';
import { CheckOverviewPlaceholder } from './CheckOverviewPlaceholder';

vi.mock('../../api/checkableProfiles', () => ({ fetchCheckableProfiles: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));
vi.mock('../../api/checks', () => ({ createCheck: vi.fn(), deleteCheck: vi.fn(), fetchCheckStructure: vi.fn(), reopenCheck: vi.fn(), updateCheckUnitReason: vi.fn() }));

const releasedAt = '2026-12-10T12:00:00Z';

function renderPage() {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/checks/new', element: <NewCheckPage /> },
    { path: '/my-clients/:client/checks', element: <h1>Prüfungen</h1> },
    { path: '/my-clients/:client/profiles', element: <h1>Prüfprofile</h1> },
  ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/checks/new'] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('NewCheckPage', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('Karten sortiert, nur freigegebene: Name, Version mit Bezugswort und deutsches Datum, Fokus auf h1, keine Aktion', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchCheckableProfiles).mockResolvedValue({ profiles: [
      { name: 'Standard', releaseNumber: 3, releasedAt }, { name: 'Küche', releaseNumber: 1, releasedAt: '2026-11-02T12:00:00Z' },
    ] });
    const { container } = renderPage();
    const heading = await screen.findByRole('heading', { level: 1, name: 'Neue Prüfung' });
    expectBackLinkBeforeHeading('Zu den Prüfungen', 'Neue Prüfung');
    await waitFor(() => expect(heading).toHaveFocus());
    expect(document.title).toBe('Neue Prüfung – Ähre & Co – CheckIt');
    const cards = await screen.findAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(within(cards[0]!).getByRole('heading', { level: 2, name: 'Küche' })).toBeInTheDocument();
    expect(within(cards[0]!).getByText('Version 1, freigegeben am 02.11.2026')).toBeInTheDocument();
    expect(within(cards[1]!).getByRole('heading', { level: 2, name: 'Standard' })).toBeInTheDocument();
    expect(within(cards[1]!).getByText('Version 3, freigegeben am 10.12.2026')).toBeInTheDocument();
    expect(screen.queryByText('Entwurf neu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mit Küche beginnen' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Zu den Prüfprofilen' })).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\bid\b/i);
    expect(vi.mocked(fetchCheckableProfiles)).toHaveBeenCalledWith('Ähre & Co');
    expect(await runAxe(container)).toEqual([]);
  });

  it('kein Profil freigegeben (Prüfer ohne Link, Manager mit Link)', async () => {
    vi.mocked(fetchCheckableProfiles).mockResolvedValue({ profiles: [] });
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    const inspector = renderPage();
    expect(await screen.findByText('Es ist noch kein Prüfprofil freigegeben. Ein Manager muss ein Prüfprofil erst freigeben.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Zu den Prüfprofilen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(await runAxe(inspector.container)).toEqual([]);
    inspector.unmount();

    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    const manager = renderPage();
    const link = await screen.findByRole('link', { name: 'Zu den Prüfprofilen' });
    expect(link).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles');
    expect(await runAxe(manager.container)).toEqual([]);
    await userEvent.click(link);
    expect(await screen.findByRole('heading', { name: 'Prüfprofile' })).toBeInTheDocument();
    expect(manager.router.state.location.pathname).toBe('/my-clients/%C3%84hre%20%26%20Co/profiles');
  });

  it('zeigt bei 503 Meldung mit Erneut-versuchen und lädt danach die Karten', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchCheckableProfiles).mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE'))
      .mockResolvedValue({ profiles: [{ name: 'Standard', releaseNumber: 1, releasedAt }] });
    const { container } = renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByRole('heading', { level: 2, name: 'Standard' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('Laden, Fehler, viele Karten: Ladetext, 30 Karten und Name mit 100 Zeichen', async () => {
    let resolve!: (value: { profiles: CheckableProfile[] }) => void;
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchCheckableProfiles).mockReturnValue(new Promise((done) => { resolve = done; }));
    const { container } = renderPage();
    expect(await screen.findByText('Prüfprofile werden geladen…')).toBeInTheDocument();
    const long = 'x'.repeat(100);
    await act(async () => resolve({ profiles: [{ name: long, releaseNumber: 12, releasedAt },
      ...Array.from({ length: 29 }, (_, index) => ({ name: `Prüfprofil ${index + 1}`, releaseNumber: index + 1, releasedAt }))] }));
    const cards = await screen.findAllByRole('listitem');
    expect(cards).toHaveLength(30);
    expect(screen.getByRole('heading', { level: 2, name: long })).toBeInTheDocument();
    expect(cards.map((card) => card.querySelector('h2')?.textContent).slice(0, 3)).toEqual(['Prüfprofil 1', 'Prüfprofil 2', 'Prüfprofil 3']);
    expect(screen.queryByText('Prüfprofile werden geladen…')).not.toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Mandant nicht gefunden bei 404 und Keine Berechtigung bei 403 der Mitgliedschaft', async () => {
    vi.mocked(fetchMyClient).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    const missing = renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    missing.unmount();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchCheckableProfiles).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(fetchCheckableProfiles).toHaveBeenCalledTimes(1);
  });

  it('bietet je Karte einen Platz für die Aktion, den US-4.9 füllt, ohne die Karte zu ändern', async () => {
    renderWithI18n(<MemoryRouter><NewCheck deps={{ client: 'Acme', canonicalClient: 'Acme', membership: 'member', role: 'INSPECTOR',
      load: async () => ({ profiles: [{ name: 'Standard', releaseNumber: 2, releasedAt }] }),
      renderAction: (profile) => <button type="button">{`Beginnen mit ${profile.name}`}</button> }} /></MemoryRouter>);
    const card = (await screen.findAllByRole('listitem'))[0]!;
    expect(within(card).getByRole('button', { name: 'Beginnen mit Standard' })).toBeInTheDocument();
    expect(within(card).getByText('Version 2, freigegeben am 10.12.2026')).toBeInTheDocument();
  });

  it('legt mit einer Kennung an, verhindert Doppelklick-Anfragen und öffnet die Prüfung', async () => {
    let resolve!: (value: { check: string; profile: string; releaseNumber: number; createdAt: string; state: 'OPEN' }) => void;
    vi.mocked(createCheck).mockReturnValue(new Promise((done) => { resolve = done; }));
    vi.mocked(fetchCheckStructure).mockResolvedValue({ check: 'test-id', profile: 'Standard', releaseNumber: 3, createdAt: releasedAt, state: 'OPEN',
      units: [], summary: { total: 0, rated: 0, recorded: 0, missing: 0, reasonedItems: 0, zeroQuantityItems: 0, missingRatings: [] }, counts: { units: 0, items: 0, ratings: 0 } });
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchCheckableProfiles).mockResolvedValue({ profiles: [{ name: 'Standard', releaseNumber: 3, releasedAt }] });
    const router = createMemoryRouter([
      { path: '/my-clients/:client/checks/new', element: <NewCheckPage /> },
      { path: '/my-clients/:client/checks/:check', element: <CheckOverviewPlaceholder /> },
    ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/checks/new'] });
    renderWithI18n(<main><RouterProvider router={router} /></main>);
    const start = await screen.findByRole('button', { name: 'Mit Standard beginnen' });
    await userEvent.dblClick(start);
    expect(createCheck).toHaveBeenCalledTimes(1);
    expect(createCheck).toHaveBeenCalledWith('Ähre & Co', expect.any(String), 'Standard');
    expect(start).toHaveTextContent('Prüfung wird angelegt …');
    await act(async () => resolve({ check: 'test-id', profile: 'Standard', releaseNumber: 3, createdAt: releasedAt, state: 'OPEN' }));
    const heading = await screen.findByRole('heading', { name: 'Standard – Version 3' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(router.state.location.pathname).toBe('/my-clients/%C3%84hre%20%26%20Co/checks/test-id');
  });

  it('behält nach Netzfehler bei Wiederholung dieselbe Kennung, meldet Fehler und fokussiert ihn', async () => {
    vi.spyOn(crypto, 'randomUUID').mockReturnValue('00000000-0000-4000-8000-000000000001');
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchCheckableProfiles).mockResolvedValue({ profiles: [{ name: 'Standard', releaseNumber: 3, releasedAt }] });
    vi.mocked(createCheck).mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE')).mockResolvedValue({ check: '00000000-0000-4000-8000-000000000001', profile: 'Standard', releaseNumber: 3, createdAt: releasedAt, state: 'OPEN' });
    const router = createMemoryRouter([
      { path: '/my-clients/:client/checks/new', element: <NewCheckPage /> },
      { path: '/my-clients/:client/checks/:check', element: <h1>Prüfung</h1> },
    ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/checks/new'] });
    renderWithI18n(<main><RouterProvider router={router} /></main>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Mit Standard beginnen' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Die Prüfung konnte nicht angelegt werden. Versuchen Sie es später erneut.');
    await waitFor(() => expect(alert).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Mit Standard beginnen' }));
    expect(createCheck).toHaveBeenNthCalledWith(1, 'Ähre & Co', '00000000-0000-4000-8000-000000000001', 'Standard');
    expect(createCheck).toHaveBeenNthCalledWith(2, 'Ähre & Co', '00000000-0000-4000-8000-000000000001', 'Standard');
    expect(await screen.findByRole('heading', { name: 'Prüfung' })).toBeInTheDocument();
  });

  it.each([
    ['PROFILE_NOT_RELEASED', 'Dieses Prüfprofil ist nicht freigegeben.'],
    ['NO_REQUIRED_RATINGS', 'Dieses Prüfprofil verlangt keine Bewertungen. Eine Prüfung ist nicht möglich.'],
    ['CHECK_ID_IN_USE', 'Die Prüfung konnte nicht begonnen werden. Versuchen Sie es erneut.'],
  ])('zeigt %s als verständlichen Kartenfehler', async (code, message) => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    vi.mocked(fetchCheckableProfiles).mockResolvedValue({ profiles: [{ name: 'Standard', releaseNumber: 3, releasedAt }] });
    vi.mocked(createCheck).mockRejectedValue(new ApiError(code === 'NO_REQUIRED_RATINGS' ? 422 : 409, code));
    renderPage();
    await userEvent.click(await screen.findByRole('button', { name: 'Mit Standard beginnen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
  });
});

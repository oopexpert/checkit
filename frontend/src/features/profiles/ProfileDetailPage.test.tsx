import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { PageHeading } from '../../components/PageHeading';
import { ProfileDetail, ProfileDetailPage, type ProfileDetailDeps } from './ProfileDetailPage';
import { Profiles } from './ProfilesPage';

vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));
vi.mock('../../api/profiles', () => ({ fetchProfile: vi.fn(), deleteProfile: vi.fn() }));
vi.mock('../../api/profileReleases', () => ({
  fetchCurrentProfileRelease: vi.fn().mockResolvedValue({ currentRelease: null, schemaChanged: true, profileChanged: true, changeToken: 'token' }),
  releaseProfile: vi.fn(),
}));
vi.mock('../../api/qualityElementTypes', () => ({ fetchQualityElementTypes: vi.fn(), createQualityElementType: vi.fn(), deleteQualityElementType: vi.fn(), fetchQualityElementType: vi.fn(), renameQualityElementType: vi.fn() }));
vi.mock('../../api/qualityElements', () => ({ fetchQualityElements: vi.fn(), createQualityElement: vi.fn(), deleteQualityElement: vi.fn() }));
vi.mock('../../api/requiredRatings', () => ({ fetchRequiredRatings: vi.fn() }));

import { deleteProfile, fetchProfile } from '../../api/profiles';
import { createQualityElementType, fetchQualityElementTypes } from '../../api/qualityElementTypes';
import { fetchQualityElements } from '../../api/qualityElements';
import { fetchRequiredRatings } from '../../api/requiredRatings';

function renderPage(path = '/my-clients/%C3%84hre%20%26%20Co/profiles/Standard') {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/profiles/:profile', element: <ProfileDetailPage /> },
    { path: '/my-clients/:client/profiles/:profile/rename', element: <h1>Prüfprofil umbenennen</h1> },
    { path: '/my-clients/:client/profiles', element: <PageHeading focusOnMount>Prüfprofile</PageHeading> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: [path] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });
beforeEach(async () => {
  const releases = await import('../../api/profileReleases');
  vi.mocked(releases.fetchCurrentProfileRelease).mockResolvedValue({ currentRelease: null, schemaChanged: true, profileChanged: true, changeToken: 'token' });
  vi.mocked(releases.releaseProfile).mockResolvedValue({ releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
});

function dialogMocks() {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
}

describe('ProfileDetailPage', () => {
  it('lädt mit Router-State, zeigt h1, Umbenennen-Link, Rückweg und fokussiert die h1', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard & Küche', version: 1 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard & Küche' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard & Küche' }, qualityElementTypes: [], categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'm²', selected: [] }] }] });
    const { container } = renderPage('/my-clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche');
    const heading = await screen.findByRole('heading', { name: 'Prüfprofil ‚Standard & Küche‘' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('link', { name: 'Umbenennen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche/rename');
    expect(screen.getByRole('link', { name: 'Zurück zu den Prüfprofilen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles');
    expectBackLinkBeforeHeading('Zurück zu den Prüfprofilen', 'Prüfprofil ‚Standard & Küche‘');
    expect(screen.getByRole('heading', { level: 2, name: 'Freigabe' })).toBeInTheDocument();
    const typesTab = screen.getByRole('tab', { name: 'Qualitätsmerkmaltypen (0)' });
    expect(screen.getByRole('tabpanel', { name: 'Qualitätsmerkmaltypen (0)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Qualitätsmerkmaltypen/ })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Qualitätsmerkmale (0)' })).toBeInTheDocument();
    expect(typesTab).toHaveAttribute('aria-selected', 'true');
    expect(document.title).toBe('Prüfprofil Standard & Küche – Ähre & Co – CheckIt');
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Fokus und Rückweg bei fehlendem Prüfprofil', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND'));
    vi.mocked(fetchQualityElementTypes).mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND'));
    vi.mocked(fetchQualityElements).mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND'));
    renderPage();
    const heading = await screen.findByRole('heading', { name: 'Dieses Prüfprofil existiert nicht mehr.' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('link', { name: 'Zurück zu den Prüfprofilen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles');
  });

  it('verweigert Prüfern und Administratoren den Direktaufruf nach dem Mitgliedschaftscheck', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(fetchProfile).not.toHaveBeenCalled();
    expect(fetchQualityElementTypes).not.toHaveBeenCalled();
    expect(fetchQualityElements).not.toHaveBeenCalled();
    expect(createQualityElementType).not.toHaveBeenCalled();
  });

  it('navigiert zum bestehenden Umbenennen und nach dorthin gehört der Listenrückweg weiterhin dort', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: '', selected: ['sichtbar sauber'] }] }] });
    const user = userEvent.setup();
    const router = createMemoryRouter([
      { path: '/my-clients/:client/profiles/:profile', element: <ProfileDetailPage /> },
      { path: '/my-clients/:client/profiles/:profile/rename', element: <h1>Prüfprofil umbenennen</h1> },
    ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/profiles/Standard'] });
    renderWithI18n(<RouterProvider router={router} />);
    await user.click(await screen.findByRole('link', { name: 'Umbenennen' }));
    expect(await screen.findByRole('heading', { name: 'Prüfprofil umbenennen' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients/%C3%84hre%20%26%20Co/profiles/Standard/rename');
  });

  it('bewahrt den Router-State-Marker nach dessen Löschung und fokussiert den umbenannten Typ', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [{ name: 'Krümelfrei', version: 1 }] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: ['Krümelfrei'], categories: [] });
    const router = createMemoryRouter([{ path: '/my-clients/:client/profiles/:profile', element: <ProfileDetailPage /> }],
      { initialEntries: [{ pathname: '/my-clients/Acme/profiles/Standard', state: { renamedType: 'Krümelfrei' } }] });
    renderWithI18n(<RouterProvider router={router} />);
    const marker = await screen.findByText('Umbenannt');
    await waitFor(() => expect(marker.closest('.quality-element-types__name')).toHaveFocus());
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(await screen.findByText('Umbenannt')).toBeInTheDocument();
  });

  it('stellt den Matrix-Tab aus der Adresse wieder her und wechselt mit Pfeiltasten', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [{ name: 'Krümelfrei', version: 0 }] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: ['Krümelfrei'], categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: ['Krümelfrei'] }] }] });
    const user = userEvent.setup();
    const { router } = renderPage('/my-clients/%C3%84hre%20%26%20Co/profiles/Standard?tab=quality-elements');
    const matrixTab = await screen.findByRole('tab', { name: 'Qualitätsmerkmale (1)' });
    expect(matrixTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('tabpanel', { name: 'Qualitätsmerkmale (1)' })).toBeInTheDocument();
    const firstTab = screen.getByRole('tab', { name: 'Qualitätsmerkmaltypen (1)' });
    expect(firstTab).toHaveAttribute('tabindex', '-1');
    matrixTab.focus();
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(router.state.location.search).toBe(''));
    await waitFor(() => expect(firstTab).toHaveFocus());
    expect(fetchQualityElements).toHaveBeenCalledOnce();
  });

  it('aktualisiert den Matrixzähler nach dem Anlegen eines Qualitätsmerkmaltyps', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }] });
    vi.mocked(createQualityElementType).mockResolvedValue({ name: 'Krümelfrei', version: 0 });
    const user = userEvent.setup();
    renderPage();
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Krümelfrei');
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp anlegen' }));
    expect(await screen.findByRole('tab', { name: 'Qualitätsmerkmaltypen (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Qualitätsmerkmale (0)' })).toBeInTheDocument();
  });

  it('bietet drei benannte Tabs ohne Zähler für notwendige Bewertungen, stellt URL wieder her und wechselt per Tastatur', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [{ name: 'sichtbar sauber', version: 0 }] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: ['sichtbar sauber'], categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'm²', selected: ['sichtbar sauber'] }] }] });
    vi.mocked(fetchRequiredRatings).mockResolvedValue({ profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: 'm²', qualityElementType: 'sichtbar sauber', defaultQuantity: null }] }], uncoveredUnitsUnderTest: [] });
    const user = userEvent.setup();
    const { router } = renderPage('/my-clients/%C3%84hre%20%26%20Co/profiles/Standard?tab=required-ratings');
    const ratingTab = await screen.findByRole('tab', { name: 'Notwendige Bewertungen' });
    expect(ratingTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('tabpanel', { name: 'Notwendige Bewertungen' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Qualitätsmerkmaltypen (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Qualitätsmerkmale (1)' })).toBeInTheDocument();
    expect(await screen.findByText('1 notwendige Bewertung für 1 Prüfobjekt')).toBeInTheDocument();
    ratingTab.focus();
    await user.keyboard('{ArrowLeft}');
    await waitFor(() => expect(router.state.location.search).toBe('?tab=quality-elements'));
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Qualitätsmerkmale (1)' })).toHaveFocus());
    expect(fetchRequiredRatings).toHaveBeenCalledOnce();
  });

  it('lädt die Vorschau bei jedem Wechsel erneut und zeigt so Änderungen aus der Matrix', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: '', selected: ['sichtbar sauber'] }] }] });
    vi.mocked(fetchRequiredRatings).mockResolvedValueOnce({ profile: { name: 'Standard' }, total: 0, groups: [], uncoveredUnitsUnderTest: [{ name: 'WC', category: 'Sanitär' }] })
      .mockResolvedValueOnce({ profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: null, qualityElementType: 'sichtbar sauber', defaultQuantity: null }] }], uncoveredUnitsUnderTest: [] });
    const user = userEvent.setup();
    renderPage();
    const previewTab = await screen.findByRole('tab', { name: 'Notwendige Bewertungen' });
    await user.click(previewTab);
    expect(await screen.findByText('Für diese Prüfobjekte verlangt das Prüfprofil keine Bewertung.')).toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Qualitätsmerkmaltypen (0)' }));
    await user.click(screen.getByRole('tab', { name: 'Notwendige Bewertungen' }));
    await waitFor(() => expect(document.querySelector('.required-ratings__summary')).toHaveTextContent('1 notwendige Bewertung für 1 Prüfobjekt'));
    expect(fetchRequiredRatings).toHaveBeenCalledTimes(2);
  });

  it('leitet einen nicht mehr vorhandenen Profilaufruf im dritten Tab zur vorgesehenen Meldung', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    vi.mocked(fetchRequiredRatings).mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND'));
    renderPage('/my-clients/%C3%84hre%20%26%20Co/profiles/Standard?tab=required-ratings');
    expect(await screen.findByRole('heading', { name: 'Dieses Prüfprofil existiert nicht mehr.' })).toBeInTheDocument();
  });

  it('zeigt die Anzahlen im Löschdialog, Einzahl und ohne Teile', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [
      { name: 'Sauberkeit', version: 0 }, { name: 'Geruch', version: 0 }, { name: 'Sichtbarkeit', version: 0 },
    ] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [
      { name: 'Sanitär', rows: [{ checkElementType: 'Oberfläche', unit: '', selected: ['Sauberkeit'] }] },
    ] });
    const user = userEvent.setup();
    const { container, unmount } = renderPage();
    const trigger = await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' });
    expect(trigger.closest('.danger-zone')).toBeInTheDocument();
    expect(trigger.closest('.profile-detail__tabs')).toBeNull();
    await user.click(trigger);
    let dialog = screen.getByRole('dialog', { name: 'Prüfprofil ‚Standard‘ löschen?' });
    expect(dialog).toHaveTextContent('Das Prüfprofil, sein 1 Qualitätsmerkmal und seine 3 Qualitätsmerkmaltypen werden endgültig entfernt. Die Kategorien, Prüfmerkmaltypen und Prüfobjekte des Prüfschemas bleiben erhalten. Das lässt sich nicht rückgängig machen.');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus());
    expect(await runAxe(container)).toEqual([]);
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    await waitFor(() => expect(trigger).toHaveFocus());
    unmount();

    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    const emptyPage = renderPage();
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' }));
    dialog = screen.getByRole('dialog', { name: 'Prüfprofil ‚Standard‘ löschen?' });
    expect(dialog).toHaveTextContent('Das Prüfprofil wird endgültig entfernt. Die Kategorien, Prüfmerkmaltypen und Prüfobjekte des Prüfschemas bleiben erhalten. Das lässt sich nicht rückgängig machen.');
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    emptyPage.unmount();
  });

  it('zeigt für ein freigegebenes Profil den Hinweis statt des Löschens und ohne Versionen im Text', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [{ name: 'Sauberkeit', version: 0 }] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    const releases = await import('../../api/profileReleases');
    vi.mocked(releases.fetchCurrentProfileRelease).mockResolvedValue({ currentRelease: {
      releaseNumber: 2, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna',
    }, schemaChanged: false, profileChanged: false, changeToken: null });
    const { container } = renderPage();
    expect(await screen.findByText('Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Prüfprofil ‚Standard‘ löschen/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prüfprofil löschen' })).not.toBeInTheDocument();
    expect(deleteProfile).not.toHaveBeenCalled();
    expect(await runAxe(container)).toEqual([]);
  });

  it('bietet das Löschen erst an, wenn der Freigabestand bekannt ist', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    const releases = await import('../../api/profileReleases');
    let finishRelease!: (value: Awaited<ReturnType<typeof releases.fetchCurrentProfileRelease>>) => void;
    vi.mocked(releases.fetchCurrentProfileRelease).mockReturnValue(new Promise((resolve) => { finishRelease = resolve; }));
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Freigabe' });
    await screen.findByRole('tab', { name: 'Qualitätsmerkmaltypen (0)' });
    expect(screen.queryByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' })).not.toBeInTheDocument();
    expect(screen.queryByText(/kann nicht gelöscht werden/)).not.toBeInTheDocument();
    finishRelease({ currentRelease: null, schemaChanged: true, profileChanged: true, changeToken: 'token' });
    expect(await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' })).toBeInTheDocument();
  });

  it('ersetzt nach der Freigabe auf der Seite das Löschen durch den Hinweis, ohne Neuladen', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    const user = userEvent.setup();
    renderPage();
    expect(await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' })).toBeInTheDocument();
    expect(screen.queryByText(/kann nicht gelöscht werden/)).not.toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil freigeben' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Prüfprofil freigeben' }));
    expect(await screen.findByText('Aktuell freigegeben: Version 1 (am 10.12.2026, von anna)')).toBeInTheDocument();
    expect(await screen.findByText(/Ein freigegebenes Prüfprofil kann nicht gelöscht werden/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' })).not.toBeInTheDocument();
    expect(fetchProfile).toHaveBeenCalledOnce();
  });

  it('PROFILE_RELEASED im Dialog bleibt offen, fokussiert die Hauptaktion und lädt beim Schließen neu', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    vi.mocked(deleteProfile).mockRejectedValue(new ApiError(409, 'PROFILE_RELEASED'));
    const reload = vi.fn();
    const user = userEvent.setup();
    const deps: ProfileDetailDeps = { client: 'Ähre & Co', canonicalClient: 'Ähre & Co', membership: 'manager', profile: 'Standard',
      load: fetchQualityElementTypes as ProfileDetailDeps['load'], create: createQualityElementType as ProfileDetailDeps['create'],
      remove: async () => undefined, loadProfile: fetchProfile as ProfileDetailDeps['loadProfile'],
      loadMatrix: fetchQualityElements as ProfileDetailDeps['loadMatrix'], loadRequiredRatings: fetchRequiredRatings as ProfileDetailDeps['loadRequiredRatings'],
      deleteProfile: deleteProfile as ProfileDetailDeps['deleteProfile'], onDeleted: vi.fn(), onDeleteGone: reload,
      loadRelease: async () => ({ currentRelease: null, schemaChanged: true, profileChanged: true, changeToken: 'token' }), releaseProfile: async () => ({ releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' }),
      setElement: async () => undefined, removeElement: async () => undefined, onGone: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <ProfileDetail deps={deps} /> }], { initialEntries: ['/my-clients/Ähre%20%26%20Co/profiles/Standard'] });
    renderWithI18n(<RouterProvider router={router} />);
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    const action = within(dialog).getByRole('button', { name: 'Prüfprofil löschen' });
    await user.click(action);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Das Prüfprofil wurde inzwischen freigegeben und kann nicht gelöscht werden.');
    await waitFor(() => expect(action).toHaveFocus());
    expect(dialog).toHaveAttribute('open');
    expect(reload).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });

  it('öffnet den Dialog während ausstehender Zähler mit dem sicheren Fallback, ohne die Aktion zu deaktivieren', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    let finishTypes!: (value: { profile: { name: string }; qualityElementTypes: { name: string; version: number }[] }) => void;
    vi.mocked(fetchQualityElementTypes).mockReturnValue(new Promise((resolve) => { finishTypes = resolve; }));
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    const user = userEvent.setup();
    renderPage();
    const trigger = await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' });
    expect(trigger).toBeEnabled();
    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Das Prüfprofil und seine Qualitätsmerkmale sowie Qualitätsmerkmaltypen werden endgültig entfernt.');
    finishTypes({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
  });

  it('löscht trotz Tabwechsel genau einmal', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [{ name: 'Sauberkeit', version: 0 }] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: ['Sauberkeit'], categories: [] });
    const listedProfiles = [{ name: 'Standard', version: 0 }, { name: 'Küche', version: 1 }];
    vi.mocked(deleteProfile).mockImplementation(async () => {
      const index = listedProfiles.findIndex(({ name }) => name === 'Standard');
      if (index >= 0) listedProfiles.splice(index, 1);
    });
    const user = userEvent.setup();
    const router = createMemoryRouter([
      { path: '/my-clients/:client/profiles/:profile', element: <ProfileDetailPage /> },
      { path: '/my-clients/:client/profiles', element: <Profiles deps={{ client: 'Ähre & Co', canonicalClient: 'Ähre & Co', membership: 'manager',
        load: vi.fn().mockImplementation(async () => ({ client: { name: 'Ähre & Co' }, profiles: [...listedProfiles] })), clearMarker: vi.fn() }} /> },
    ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/profiles/Standard'] });
    renderWithI18n(<RouterProvider router={router} />);
    const trigger = await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' });
    await user.click(screen.getByRole('tab', { name: 'Qualitätsmerkmale (0)' }));
    await user.click(trigger);
    await user.dblClick(screen.getByRole('button', { name: 'Prüfprofil löschen' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/%C3%84hre%20%26%20Co/profiles'));
    expect(deleteProfile).toHaveBeenCalledOnce();
    expect(router.state.historyAction).toBe('REPLACE');
    expect(router.state.location.state).toBeNull();
    expect(await screen.findByRole('heading', { name: 'Prüfprofile' })).toHaveFocus();
    expect(await screen.findByText('1 Prüfprofil')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Küche' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Standard' })).not.toBeInTheDocument();
  });

  it('404 im Dialog bleibt offen und lädt beim Schließen neu', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    vi.mocked(deleteProfile).mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND'));
    const reload = vi.fn();
    const user = userEvent.setup();
    const deps: ProfileDetailDeps = { client: 'Ähre & Co', canonicalClient: 'Ähre & Co', membership: 'manager', profile: 'Standard',
      load: fetchQualityElementTypes as ProfileDetailDeps['load'], create: createQualityElementType as ProfileDetailDeps['create'],
      remove: async () => undefined, loadProfile: fetchProfile as ProfileDetailDeps['loadProfile'],
      loadMatrix: fetchQualityElements as ProfileDetailDeps['loadMatrix'], loadRequiredRatings: fetchRequiredRatings as ProfileDetailDeps['loadRequiredRatings'],
      deleteProfile: deleteProfile as ProfileDetailDeps['deleteProfile'], onDeleted: vi.fn(), onDeleteGone: reload,
       loadRelease: async () => ({ currentRelease: null, schemaChanged: true, profileChanged: true, changeToken: 'token' }), releaseProfile: async () => ({ releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' }),
      setElement: async () => undefined, removeElement: async () => undefined, onGone: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <ProfileDetail deps={deps} /> }], { initialEntries: ['/my-clients/Ähre%20%26%20Co/profiles/Standard'] });
    renderWithI18n(<RouterProvider router={router} />);
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfprofil löschen' }));
    expect(await within(dialog).findByText('Dieses Prüfprofil existiert nicht mehr.')).toBeInTheDocument();
    expect(dialog).toHaveAttribute('open');
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(reload).toHaveBeenCalledOnce());
  });

  it('503 hält den Dialog offen und fokussiert die Hauptaktion', async () => {
    dialogMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
    vi.mocked(fetchQualityElements).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] });
    vi.mocked(deleteProfile).mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfprofil löschen' }));
    const action = within(dialog).getByRole('button', { name: 'Prüfprofil löschen' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await waitFor(() => expect(action).toHaveFocus());
    expect(dialog).toHaveAttribute('open');
  });
});

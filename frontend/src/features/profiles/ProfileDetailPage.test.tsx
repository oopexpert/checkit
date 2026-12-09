import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { ProfileDetailPage } from './ProfileDetailPage';

vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));
vi.mock('../../api/profiles', () => ({ fetchProfile: vi.fn() }));
vi.mock('../../api/qualityElementTypes', () => ({ fetchQualityElementTypes: vi.fn(), createQualityElementType: vi.fn(), deleteQualityElementType: vi.fn(), fetchQualityElementType: vi.fn(), renameQualityElementType: vi.fn() }));
vi.mock('../../api/qualityElements', () => ({ fetchQualityElements: vi.fn(), createQualityElement: vi.fn(), deleteQualityElement: vi.fn() }));
vi.mock('../../api/requiredRatings', () => ({ fetchRequiredRatings: vi.fn() }));

import { fetchProfile } from '../../api/profiles';
import { createQualityElementType, fetchQualityElementTypes } from '../../api/qualityElementTypes';
import { fetchQualityElements } from '../../api/qualityElements';
import { fetchRequiredRatings } from '../../api/requiredRatings';

function renderPage(path = '/my-clients/%C3%84hre%20%26%20Co/profiles/Standard') {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/profiles/:profile', element: <ProfileDetailPage /> },
    { path: '/my-clients/:client/profiles/:profile/rename', element: <h1>Prüfprofil umbenennen</h1> },
    { path: '/my-clients/:client/profiles', element: <h1>Prüfprofile</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: [path] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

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
    const { router } = renderPage();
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
    vi.mocked(fetchRequiredRatings).mockResolvedValue({ profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: 'm²', qualityElementType: 'sichtbar sauber', maxValue: null }] }], uncoveredUnitsUnderTest: [] });
    const user = userEvent.setup();
    const { router } = renderPage('/my-clients/%C3%84hre%20%26%20Co/profiles/Standard?tab=required-ratings');
    const ratingTab = await screen.findByRole('tab', { name: 'Notwendige Bewertungen' });
    expect(ratingTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('tabpanel', { name: 'Notwendige Bewertungen' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Qualitätsmerkmaltypen (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Qualitätsmerkmale (1)' })).toBeInTheDocument();
    expect(screen.getByText('1 notwendige Bewertung für 1 Prüfobjekt')).toBeInTheDocument();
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
      .mockResolvedValueOnce({ profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: null, qualityElementType: 'sichtbar sauber', maxValue: null }] }], uncoveredUnitsUnderTest: [] });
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
});

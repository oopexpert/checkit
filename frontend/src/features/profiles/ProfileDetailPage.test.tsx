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
vi.mock('../../api/qualityElementTypes', () => ({ fetchQualityElementTypes: vi.fn(), createQualityElementType: vi.fn(), fetchQualityElementType: vi.fn(), renameQualityElementType: vi.fn() }));

import { fetchProfile } from '../../api/profiles';
import { createQualityElementType, fetchQualityElementTypes } from '../../api/qualityElementTypes';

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
    const { container } = renderPage('/my-clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche');
    const heading = await screen.findByRole('heading', { name: 'Prüfprofil ‚Standard & Küche‘' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('link', { name: 'Umbenennen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche/rename');
    expect(screen.getByRole('link', { name: 'Zurück zu den Prüfprofilen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles');
    expect(screen.getByRole('heading', { name: 'Qualitätsmerkmaltypen (0)' })).toBeInTheDocument();
    expect(document.title).toBe('Prüfprofil Standard & Küche – Ähre & Co – CheckIt');
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Fokus und Rückweg bei fehlendem Prüfprofil', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND'));
    vi.mocked(fetchQualityElementTypes).mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND'));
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
    expect(createQualityElementType).not.toHaveBeenCalled();
  });

  it('navigiert zum bestehenden Umbenennen und nach dorthin gehört der Listenrückweg weiterhin dort', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfile).mockResolvedValue({ name: 'Standard', version: 0 });
    vi.mocked(fetchQualityElementTypes).mockResolvedValue({ profile: { name: 'Standard' }, qualityElementTypes: [] });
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
    const router = createMemoryRouter([{ path: '/my-clients/:client/profiles/:profile', element: <ProfileDetailPage /> }],
      { initialEntries: [{ pathname: '/my-clients/Acme/profiles/Standard', state: { renamedType: 'Krümelfrei' } }] });
    renderWithI18n(<RouterProvider router={router} />);
    const marker = await screen.findByText('Umbenannt');
    await waitFor(() => expect(marker.closest('.quality-element-types__name')).toHaveFocus());
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(await screen.findByText('Umbenannt')).toBeInTheDocument();
  });
});

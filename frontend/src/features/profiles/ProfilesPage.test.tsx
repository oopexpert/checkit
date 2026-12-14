import { act, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchProfiles } from '../../api/profiles';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { ProfilesPage } from './ProfilesPage';

vi.mock('../../api/profiles', () => ({ fetchProfiles: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

function renderPage(state?: unknown) {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/profiles', element: <ProfilesPage /> },
    { path: '/my-clients/:client', element: <h1>Mandantenübersicht</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: [{ pathname: '/my-clients/%C3%84hre%20%26%20Co/profiles', state } as never] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('ProfilesPage', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt Laden, Leerzustand, nur eine Anlegeaktion und Mandantenkontext', async () => {
    let resolve!: (value: { client: { name: string }; profiles: [] }) => void;
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfiles).mockReturnValue(new Promise((done) => { resolve = done; }));
    const { container } = renderPage();
    expect(await screen.findByText('Prüfprofile werden geladen…')).toBeInTheDocument();
    await act(async () => resolve({ client: { name: 'Ähre & Co' }, profiles: [] }));
    expect(document.title).toBe('Prüfprofile von Ähre & Co – CheckIt');
    const heading = await screen.findByRole('heading', { name: 'Prüfprofile' });
    expectBackLinkBeforeHeading('Zur Mandantenübersicht', 'Prüfprofile');
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByText('Noch keine Prüfprofile.', { exact: false })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Prüfprofil anlegen' })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Prüfprofil anlegen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles/new');
    expect(screen.getAllByRole('heading', { name: 'Prüfprofile' })).toHaveLength(1);
    expect(await runAxe(container)).toEqual([]);
  });

  it('sortiert deutsch, zählt Singular/Plural und zeigt keine IDs', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfiles).mockResolvedValue({ client: { name: 'Ähre & Co' }, profiles: [
      { name: 'Zebra', version: 1, currentReleaseNumber: null }, { name: 'Ähre', version: 2, currentReleaseNumber: 1 }, { name: 'Apfel', version: 3, currentReleaseNumber: 3 },
    ] });
    const { container, unmount } = renderPage();
    expect(await screen.findByText('3 Prüfprofile')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect([...container.querySelectorAll('tbody tr td:first-child')].map((cell) => cell.textContent?.trim())).toEqual(['Ähre', 'Apfel', 'Zebra']);
    expect(screen.getByRole('link', { name: 'Ähre' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles/%C3%84hre');
    expect(screen.getByRole('cell', { name: 'Version 1' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Version 3' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Nicht freigegeben' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Freigabestand' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\b(?:id|version)\b/i);
    expect(await runAxe(container)).toEqual([]);
    unmount();
    vi.mocked(fetchProfiles).mockResolvedValueOnce({ client: { name: 'Ähre & Co' }, profiles: [{ name: 'Einzeln', version: 1 }] });
    renderPage();
    expect(await screen.findByText('1 Prüfprofil')).toBeInTheDocument();
  });

  it('markiert und fokussiert neu angelegte Profile ohne Erfolgsmeldung', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfiles).mockResolvedValue({ client: { name: 'Ähre & Co' }, profiles: [{ name: 'Öl & Wasser', version: 1 }] });
    const { router } = renderPage({ newlyCreated: 'Öl & Wasser' });
    const cell = await screen.findByRole('cell', { name: 'Öl & Wasser Neu angelegt' });
    await waitFor(() => expect(cell).toHaveFocus());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await waitFor(() => router.state.location.state)).toBeNull();
  });

  it('markiert umbenanntes Prüfprofil mit Text und fokussiert den Eintrag (Marker bleibt nach Löschen des Router-State)', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfiles).mockResolvedValue({ client: { name: 'Ähre & Co' }, profiles: [{ name: 'STANDARD', version: 1 }] });
    const { router } = renderPage({ renamed: 'STANDARD' });
    const cell = await screen.findByRole('cell', { name: 'STANDARD Umbenannt' });
    await waitFor(() => expect(cell).toHaveFocus());
    expect(await waitFor(() => router.state.location.state)).toBeNull();
    expect(screen.getByRole('cell', { name: 'STANDARD Umbenannt' })).toBeInTheDocument();
    expect(screen.queryByText('Neu angelegt')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'STANDARD' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles/STANDARD');
    expect(screen.getByRole('link', { name: 'Prüfprofil ‚STANDARD‘ umbenennen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/profiles/STANDARD/rename');
  });

  it('zeigt Fehler mit Wiederholen und 404-Rückweg; verweigert Prüfern', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfiles).mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE')).mockResolvedValueOnce({ client: { name: 'Ähre & Co' }, profiles: [] });
    const first = renderPage();
    await screen.findByRole('alert');
    await screen.findByRole('button', { name: 'Erneut versuchen' }).then((button) => button.click());
    expect(await screen.findByText('Noch keine Prüfprofile.', { exact: false })).toBeInTheDocument();
    first.unmount();

    vi.resetAllMocks();
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(fetchProfiles).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Prüfprofil anlegen' })).not.toBeInTheDocument();
  });

  it('behandelt CLIENT_NOT_FOUND als nicht mehr vorhandenen Mandanten', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchProfiles).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
  });
});

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { ChecksPage } from './ChecksPage';

vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

function renderPage() {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/checks', element: <ChecksPage /> },
    { path: '/my-clients/:client/checks/new', element: <h1>Neue Prüfung</h1> },
    { path: '/my-clients/:client', element: <h1>Mandantenübersicht</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/checks'] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('ChecksPage', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('Leerzustand: Hauptüberschrift mit Fokus, genau eine Überschrift, Aktion „Neue Prüfung“', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    const { container } = renderPage();
    expect(await screen.findByText('Mandant wird geladen…')).toBeInTheDocument();
    const heading = await screen.findByRole('heading', { name: 'Prüfungen' });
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
});

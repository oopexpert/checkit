import { screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchUnitsUnderTest } from '../../api/unitsUnderTest';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { UnitsUnderTestPage } from './UnitsUnderTestPage';

vi.mock('../../api/unitsUnderTest', () => ({ fetchUnitsUnderTest: vi.fn(), fetchUnitUnderTest: vi.fn(), renameUnitUnderTest: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

function renderPage(state?: unknown) {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/units-under-test', element: <UnitsUnderTestPage /> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: [{ pathname: '/my-clients/Acme/units-under-test', state } as never] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('UnitsUnderTestPage Router-Verdrahtung', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('markiert und fokussiert den neuen Eintrag auch nach dem Löschen des Router-States; fokussiert h1 als Fallback', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Acme', role: 'MANAGER' });
    vi.mocked(fetchUnitsUnderTest).mockResolvedValue({ client: { name: 'Acme' }, unitsUnderTest: [{ name: 'Raum 1', category: 'Büro', version: 0 }] });
    const { router, unmount } = renderPage({ newlyCreated: 'Raum 1' });
    const cell = await screen.findByRole('cell', { name: 'Raum 1 Neu angelegt' });
    expectBackLinkBeforeHeading('Zur Mandantenübersicht', 'Prüfobjekte');
    await waitFor(() => expect(cell).toHaveFocus());
    expect(screen.getByRole('link', { name: 'Raum 1' })).toHaveAttribute('href', '/my-clients/Acme/units-under-test/Raum%201');
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByRole('cell', { name: 'Raum 1 Neu angelegt' })).toBeInTheDocument();
    expect(screen.queryByText('Neu angelegt')).toHaveTextContent('Neu angelegt');
    unmount();

    vi.mocked(fetchUnitsUnderTest).mockResolvedValueOnce({ client: { name: 'Acme' }, unitsUnderTest: [{ name: 'Anderer Raum', category: 'Büro', version: 0 }] });
    renderPage({ newlyCreated: 'Fehlt' });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Prüfobjekte' })).toHaveFocus());
    expect(screen.queryByText('Neu angelegt')).not.toBeInTheDocument();
  });

  it('markiert umbenanntes Prüfobjekt mit Text und behält den Marker nach dem Löschen des Router-States', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Acme', role: 'MANAGER' });
    vi.mocked(fetchUnitsUnderTest).mockResolvedValue({ client: { name: 'Acme' }, unitsUnderTest: [{ name: 'RAUM 1', category: 'Büro', version: 1 }] });
    const { router } = renderPage({ renamed: 'RAUM 1' });
    const cell = await screen.findByRole('cell', { name: 'RAUM 1 Umbenannt' });
    await waitFor(() => expect(cell).toHaveFocus());
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByRole('cell', { name: 'RAUM 1 Umbenannt' })).toBeInTheDocument();
    expect(screen.queryByText('Neu angelegt')).not.toBeInTheDocument();
  });

  it('verweigert Prüfern den API-Aufruf und führt bei unbekanntem Mandanten zurück', async () => {
    vi.mocked(fetchMyClient).mockResolvedValueOnce({ name: 'Acme', role: 'INSPECTOR' });
    const inspector = renderPage();
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(fetchUnitsUnderTest).not.toHaveBeenCalled();
    inspector.unmount();

    vi.mocked(fetchMyClient).mockRejectedValueOnce(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
    expect(fetchUnitsUnderTest).not.toHaveBeenCalled();
  });
});

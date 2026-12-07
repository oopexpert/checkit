import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { fetchCategories } from '../../api/categories';
import { createUnitUnderTest } from '../../api/unitsUnderTest';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { UnitUnderTestCreatePage } from './UnitUnderTestCreatePage';

vi.mock('../../api/categories', () => ({ fetchCategories: vi.fn() }));
vi.mock('../../api/unitsUnderTest', () => ({ createUnitUnderTest: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

function renderPage() {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/units-under-test/new', element: <UnitUnderTestCreatePage /> },
    { path: '/my-clients/:client/units-under-test', element: <h1>Prüfobjektliste</h1> },
  ], { initialEntries: ['/my-clients/Acme/units-under-test/new'] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('UnitUnderTestCreatePage Router-Verdrahtung', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('legt an und navigiert mit newlyCreated in den Router-State zur Liste', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Acme', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockResolvedValue({ client: { name: 'Acme' }, categories: [{ name: 'Büro', version: 0 }] });
    vi.mocked(createUnitUnderTest).mockResolvedValue({ name: 'Raum 1', category: 'Büro', version: 0 });
    const user = userEvent.setup();
    const { router } = renderPage();
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Raum 1');
    await user.type(screen.getByRole('combobox', { name: 'Kategorie' }), 'Büro');
    await user.keyboard('{ArrowDown}{Enter}');
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt anlegen' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/Acme/units-under-test'));
    expect(router.state.location.state).toEqual({ newlyCreated: 'Raum 1' });
    expect(createUnitUnderTest).toHaveBeenCalledWith('Acme', 'Raum 1', 'Büro');
  });

  it('bricht ohne Eingabe ohne Rückfrage zur Liste ab', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Acme', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockResolvedValue({ client: { name: 'Acme' }, categories: [] });
    const user = userEvent.setup();
    const { router } = renderPage();
    await user.click(await screen.findByRole('link', { name: 'Abbrechen' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/Acme/units-under-test'));
    expect(router.state.location.state).toBeNull();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(createUnitUnderTest).not.toHaveBeenCalled();
  });
});

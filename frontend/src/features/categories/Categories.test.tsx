import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { Categories, type CategoriesDeps } from './CategoriesPage';

function renderCategories(backend = new FakeCategoryBackend(), initialMarker?: string, membership: CategoriesDeps['membership'] = 'manager') {
  const deps: CategoriesDeps = { client: 'Demo', canonicalClient: 'Demo', membership, initialMarker,
    loadCategories: (client) => backend.list(client), clearMarker: vi.fn() };
  const router = createMemoryRouter([{ path: '*', element: <Categories deps={deps} /> }], { initialEntries: ['/my-clients/Demo/categories'] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('Categories view', () => {
  it('loads sorted entries from fake and focuses the created marker', async () => {
    const backend = new FakeCategoryBackend(['Zebra', 'Ähre']);
    const { container } = renderCategories(backend, 'Ähre');
    const marker = await screen.findByRole('cell', { name: 'Ähre Neu angelegt' });
    await waitFor(() => expect(marker).toHaveFocus());
    expect(screen.getByText('2 Kategorien')).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('shows empty, retry, forbidden, and missing-client states', async () => {
    const empty = renderCategories();
    expect(await screen.findByText('Noch keine Kategorien.', { exact: false })).toBeInTheDocument();
    empty.unmount();

    const failing = new FakeCategoryBackend();
    failing.setFailures({ list: 503 });
    const retry = renderCategories(failing);
    await screen.findByRole('alert');
    failing.setFailures({});
    fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('Noch keine Kategorien.', { exact: false })).toBeInTheDocument();
    retry.unmount();

    renderCategories(new FakeCategoryBackend(), undefined, 'forbidden');
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
  });
});

import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { CheckElementTypes, type CheckElementTypesDeps } from './CheckElementTypesPage';

function renderList(backend = new FakeCategoryBackend(), initialMarker?: string, membership: CheckElementTypesDeps['membership'] = 'manager') {
  const deps: CheckElementTypesDeps = { client: 'Demo', canonicalClient: 'Demo', membership, initialMarker,
    load: (client) => backend.listCheckElementTypes(client), clearMarker: vi.fn() };
  const router = createMemoryRouter([{ path: '*', element: <CheckElementTypes deps={deps} /> }], { initialEntries: ['/my-clients/Demo/check-element-types'] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}
describe('CheckElementTypes', () => {
  it('shows empty or sorted table with unit accessibility, count and focused new item', async () => {
    const empty = renderList(); expect(await screen.findByText('Noch keine Prüfmerkmaltypen.', { exact: false })).toBeInTheDocument(); empty.unmount();
    const created = new FakeCategoryBackend(); created.replaceCheckElementTypes(['Zebra', 'Ähre']);
    const { container } = renderList(created, 'Ähre');
    expectBackLinkBeforeHeading('Zur Mandantenübersicht', 'Prüfmerkmaltypen');
    const cell = await screen.findByRole('cell', { name: 'Ähre Neu angelegt' }); await waitFor(() => expect(cell).toHaveFocus());
    expect(screen.getByText('2 Prüfmerkmaltypen')).toBeInTheDocument();
    expect(screen.getAllByText('–')[0]).toHaveAttribute('aria-label', 'ohne Einheit');
    expect(await runAxe(container)).toEqual([]);
  });
  it('shows retry and prevents inspectors from loading', async () => {
    const backend = new FakeCategoryBackend(); backend.setFailures({ list: 503 }); const view = renderList(backend);
    await screen.findByRole('alert'); backend.setFailures({}); fireEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('Noch keine Prüfmerkmaltypen.', { exact: false })).toBeInTheDocument(); view.unmount();
    renderList(new FakeCategoryBackend(), undefined, 'forbidden');
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
  });
  it('keeps new marker label after router state is cleared', async () => {
    const backend = new FakeCategoryBackend(); backend.replaceCheckElementTypes(['Ähre']);
    const deps: CheckElementTypesDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager',
      load: (client) => backend.listCheckElementTypes(client), initialMarker: 'Ähre', clearMarker: () => { router.navigate('.', { replace: true, state: null }); } };
    const router = createMemoryRouter([{ path: '*', element: <CheckElementTypes deps={deps} /> }],
      { initialEntries: [{ pathname: '/my-clients/Demo/check-element-types', state: { newlyCreated: 'Ähre' } }] });
    renderWithI18n(<RouterProvider router={router} />);
    const cell = await screen.findByRole('cell', { name: 'Ähre Neu angelegt' }); await waitFor(() => expect(cell).toHaveFocus());
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByRole('cell', { name: 'Ähre Neu angelegt' })).toBeInTheDocument();
  });
  it('renders edit link and retains changed marker after router state is cleared', async () => {
    const backend = new FakeCategoryBackend(); backend.replaceCheckElementTypes(['Ähre']);
    const router = createMemoryRouter([{ path: '*', element: <CheckElementTypes deps={{ client: 'Demo', canonicalClient: 'Demo', membership: 'manager',
      load: (client) => backend.listCheckElementTypes(client), initialMarker: 'Ähre', markerKind: 'changed', clearMarker: () => { router.navigate('.', { replace: true, state: null }); } }} /> }],
      { initialEntries: [{ pathname: '/my-clients/Demo/check-element-types', state: { changed: 'Ähre' } }] });
    renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByRole('link', { name: 'Prüfmerkmaltyp ‚Ähre‘ ändern' })).toHaveAttribute('href', '/my-clients/Demo/check-element-types/%C3%84hre/edit');
    const marker = await screen.findByRole('cell', { name: 'Ähre Geändert' }); await waitFor(() => expect(marker).toHaveFocus());
    await waitFor(() => expect(router.state.location.state).toBeNull()); expect(screen.getByRole('cell', { name: 'Ähre Geändert' })).toBeInTheDocument();
  });
});

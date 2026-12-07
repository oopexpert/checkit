import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { CheckElementTypeEdit, type CheckElementTypeEditDeps } from './CheckElementTypeEditPage';

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function(this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function(this: HTMLDialogElement) { this.removeAttribute('open'); } });

function renderEdit(backend = new FakeCategoryBackend(), scenario = 'standard-edit') {
  backend.replaceCheckElementTypes(scenario === 'duplicate-edit' ? ['Fenster', 'Küche'] : ['Fenster'], 'Stück');
  const deps: CheckElementTypeEditDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', type: 'Fenster',
    loadType: (client, type) => backend.getCheckElementType(client, scenario === 'type-not-found' ? 'missing' : type),
    updateType: (client, type, value) => {
      if (scenario === 'duplicate-edit') return backend.updateCheckElementType(client, type, { ...value, name: 'Küche' });
      if (scenario === 'version-edit') backend.changeCheckElementTypeBetweenRequests(type);
      if (scenario === 'unit-too-long-edit') return backend.updateCheckElementType(client, type, { ...value, unit: 'x'.repeat(21) });
      return backend.updateCheckElementType(client, type, value);
    }, onUpdated: vi.fn(), onCancel: vi.fn(),
    useLeaveGuard: (dirty) => dirty ? { state: 'blocked', reset: vi.fn(), proceed: vi.fn() } : { state: 'unblocked' } };
  const router = createMemoryRouter([{ path: '*', element: <CheckElementTypeEdit deps={deps} /> }], { initialEntries: ['/my-clients/Demo/check-element-types/Fenster/edit'] });
  return { deps, router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('CheckElementTypeEdit', () => {
  it('updates unit and name, clears the unit and navigates to the changed marker', async () => {
    const backend = new FakeCategoryBackend(); const view = renderEdit(backend);
    expect(await screen.findByLabelText('Einheit')).toHaveValue('Stück');
    fireEvent.change(screen.getByLabelText('Einheit'), { target: { value: 'm²' } });
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    await waitFor(() => expect(view.deps.onUpdated).toHaveBeenCalledWith('Fenster'));
    expect(await backend.getCheckElementType('Demo', 'Fenster')).toMatchObject({ unit: 'm²', version: 1 }); view.unmount();
  });
  it('keeps form values and focuses mapped field errors', async () => {
    const backend = new FakeCategoryBackend(); backend.replaceCheckElementTypes(['Fenster', 'Küche']); const view = renderEdit(backend, 'duplicate-edit');
    await screen.findByLabelText('Name'); fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Küche' } });
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Küche'); await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus()); view.unmount();
  });
  it('shows version conflict without discarding input and reloads current data', async () => {
    const view = renderEdit(new FakeCategoryBackend(), 'version-edit'); await screen.findByLabelText('Name');
    fireEvent.change(screen.getByLabelText('Einheit'), { target: { value: 'm²' } }); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    expect(await screen.findByText('Zwischenzeitlich geändert, bitte neu laden.')).toBeInTheDocument(); expect(screen.getByLabelText('Einheit')).toHaveValue('m²');
    fireEvent.click(screen.getByRole('button', { name: 'Neu laden' })); await waitFor(() => expect(screen.getByLabelText('Einheit')).toHaveValue('Stück')); view.unmount();
  });
  it('does not load for inspectors and reports removed types with list link', async () => {
    const loadType = vi.fn(); const deps: CheckElementTypeEditDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'forbidden', type: 'Fenster',
      loadType, updateType: vi.fn(), onUpdated: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <CheckElementTypeEdit deps={deps} /> }]); renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument(); expect(loadType).not.toHaveBeenCalled();
    const missing = renderEdit(new FakeCategoryBackend(), 'type-not-found');
    expect(await screen.findByText('Dieser Prüfmerkmaltyp existiert nicht mehr.')).toBeInTheDocument(); expect(screen.getByRole('link', { name: 'Zur Prüfmerkmaltypenliste' })).toBeInTheDocument();
    expect(await runAxe(missing.container)).toEqual([]); missing.unmount();
  });
});

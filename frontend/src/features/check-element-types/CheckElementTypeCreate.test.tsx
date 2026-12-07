import { fireEvent, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { afterEach } from 'vitest';
import { ApiError } from '../../api/client';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { renderWithI18n } from '../../test/render';
import { CheckElementTypeCreate, type CheckElementTypeCreateDeps } from './CheckElementTypeCreatePage';

afterEach(() => vi.restoreAllMocks());
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function(this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function(this: HTMLDialogElement) { this.removeAttribute('open'); } });

function renderCreate(backend = new FakeCategoryBackend()) {
  const deps: CheckElementTypeCreateDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager',
    create: (client, name, unit) => backend.createCheckElementType(client, name, unit), onCreated: vi.fn(), onCancel: vi.fn(),
    useLeaveGuard: (dirty) => dirty ? { state: 'blocked', reset: vi.fn(), proceed: vi.fn() } : { state: 'unblocked' } };
  const router = createMemoryRouter([{ path: '*', element: <CheckElementTypeCreate deps={deps} /> }], { initialEntries: ['/my-clients/Demo/check-element-types/new'] });
  return { deps, ...renderWithI18n(<RouterProvider router={router} />) };
}
describe('CheckElementTypeCreate', () => {
  it('creates optional unit and maps duplicate/unit validation with focus and preserved input', async () => {
    const backend = new FakeCategoryBackend(); backend.replaceCheckElementTypes(['Büro']); const view = renderCreate(backend);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'BÜRO' } }); fireEvent.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp anlegen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('BÜRO');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Büro neu' } });
    fireEvent.change(screen.getByLabelText('Einheit'), { target: { value: 'x'.repeat(21) } }); fireEvent.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp anlegen' }));
    expect(await screen.findByText('Die Einheit darf höchstens 20 Zeichen lang sein.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText('Einheit')).toHaveFocus()); expect(screen.getByLabelText('Name')).toHaveValue('Büro neu'); view.unmount();
  });
  it('prevents duplicate submissions and shows server failure', async () => {
    const create = vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    const deps: CheckElementTypeCreateDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', create,
      onCreated: vi.fn(), onCancel: vi.fn(), useLeaveGuard: () => ({ state: 'unblocked' }) };
    const router = createMemoryRouter([{ path: '*', element: <CheckElementTypeCreate deps={deps} /> }], { initialEntries: ['/my-clients/Demo/check-element-types/new'] });
    renderWithI18n(<RouterProvider router={router} />); fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Neu' } });
    const button = screen.getByRole('button', { name: 'Prüfmerkmaltyp anlegen' }); fireEvent.click(button); fireEvent.click(button);
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(create).toHaveBeenCalledTimes(1);
  });
});

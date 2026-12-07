import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { UnitUnderTestRename, type UnitUnderTestRenameDeps } from './UnitUnderTestRenamePage';

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });

function createBackend() {
  const backend = new FakeCategoryBackend(['Büro']); backend.replaceUnitsUnderTest(['Raum 1']); return backend;
}

function renderRename(backend = createBackend()) {
  const onRenamed = vi.fn(); const onCancel = vi.fn();
  const deps: UnitUnderTestRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', unit: 'Raum 1',
    load: (client, unit) => backend.getUnitUnderTest(client, unit), rename: (client, unit, name, version) => backend.renameUnitUnderTest(client, unit, name, version),
    onRenamed, onCancel };
  const router = createMemoryRouter([{ path: '*', element: <UnitUnderTestRename deps={deps} /> }], { initialEntries: ['/my-clients/Demo/units-under-test/Raum%201/rename'] });
  return { onRenamed, onCancel, backend, router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('UnitUnderTestRename', () => {
  afterEach(() => { cleanup(); });

  it('preloads name, shows read-only category hint and allows case-only rename', async () => {
    const { onRenamed, container } = renderRename();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    expect(input).toHaveValue('Raum 1');
    const category = screen.getByRole('textbox', { name: 'Kategorie' });
    expect(category).toHaveValue('Büro'); expect(category).toHaveAttribute('readonly');
    expect(screen.getByText('Die Kategorie lässt sich nicht ändern. Zum Wechseln Prüfobjekt löschen und neu anlegen.')).toBeInTheDocument();
    await userEvent.clear(input); await userEvent.type(input, 'RAUM 1');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith('RAUM 1'));
    expect(await runAxe(container)).toEqual([]);
  });

  it('shows duplicate field error with preserved value and focus', async () => {
    const backend = new FakeCategoryBackend(); backend.replace(['Büro']); backend.replaceUnitsUnderTest(['Raum 1', 'Küche']);
    const { backend: renderedBackend } = renderRename(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'KÜCHE');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveValue('KÜCHE');
    expect(await renderedBackend.getUnitUnderTest('Demo', 'Raum 1')).toMatchObject({ name: 'Raum 1', category: 'Büro' });
  });

  it('reports version conflicts and reloads current name', async () => {
    const { backend, onRenamed } = renderRename();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu'); backend.changeUnitUnderTestBetweenRequests('Raum 1');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Zwischenzeitlich geändert, bitte neu laden.')).toBeInTheDocument();
    expect(input).toHaveValue('Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    await waitFor(() => expect(input).toHaveValue('Raum 1'));
    expect(onRenamed).not.toHaveBeenCalled();
  });

  it('reports missing object and ignores no-op without sending a request', async () => {
    const missing: UnitUnderTestRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', unit: 'Fehlt',
      load: async () => { throw new ApiError(404, 'UNIT_UNDER_TEST_NOT_FOUND'); }, rename: vi.fn(), onRenamed: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <UnitUnderTestRename deps={missing} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByRole('heading', { name: 'Dieses Prüfobjekt existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Prüfobjektliste' })).toHaveAttribute('href', '/my-clients/Demo/units-under-test');

    cleanup();
    const { onCancel, backend } = renderRename();
    await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(onCancel).toHaveBeenCalledOnce();
    expect(await backend.getUnitUnderTest('Demo', 'Raum 1')).toMatchObject({ name: 'Raum 1', version: 0 });
  });

  it('prevents duplicate submissions and focuses submit control after server failure', async () => {
    let resolve!: (value: { name: string; category: string; version: number }) => void;
    const pending: UnitUnderTestRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', unit: 'Raum 1',
      load: async () => ({ name: 'Raum 1', category: 'Büro', version: 0 }),
      rename: vi.fn(() => new Promise<{ name: string; category: string; version: number }>((done) => { resolve = done; })), onRenamed: vi.fn(), onCancel: vi.fn() };
    const pendingRouter = createMemoryRouter([{ path: '*', element: <UnitUnderTestRename deps={pending} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={pendingRouter} />);
    const pendingInput = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(pendingInput); await userEvent.type(pendingInput, 'Neu');
    const pendingButton = screen.getByRole('button', { name: 'Umbenennen' });
    fireEvent.click(pendingButton); fireEvent.click(pendingButton);
    expect(pending.rename).toHaveBeenCalledTimes(1);
    resolve({ name: 'Neu', category: 'Büro', version: 1 });

    cleanup();
    const backend = new FakeCategoryBackend(); backend.replace(['Büro']); backend.replaceUnitsUnderTest(['Raum 1']); backend.setFailures({ renameUnit: 503 });
    renderRename(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Umbenennen' })).toHaveFocus());
    expect(input).toHaveValue('Neu');
  });

  it('asks before discarding changed name', async () => {
    const backend = new FakeCategoryBackend(['Büro']); backend.replaceUnitsUnderTest(['Raum 1']);
    let router!: ReturnType<typeof createMemoryRouter>;
    const deps: UnitUnderTestRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', unit: 'Raum 1',
      load: (client, unit) => backend.getUnitUnderTest(client, unit), rename: (client, unit, name, version) => backend.renameUnitUnderTest(client, unit, name, version),
      onRenamed: vi.fn(), onCancel: () => { void router.navigate('/my-clients/Demo/units-under-test'); } };
    router = createMemoryRouter([{ path: '*', element: <UnitUnderTestRename deps={deps} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Änderung');
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Eingaben verwerfen?' })).toBeInTheDocument();
    expect(router.state.location.pathname).toContain('/rename');
  });
});

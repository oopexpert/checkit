import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { CategoryRename, type CategoryRenameDeps } from './CategoryRenamePage';

function renderRename(backend = new FakeCategoryBackend(['Büro'])) {
  const onRenamed = vi.fn(); const onCancel = vi.fn();
  const deps: CategoryRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', category: 'Büro',
    loadCategory: (client, category) => backend.get(client, category), renameCategory: (client, category, name, version) => backend.rename(client, category, name, version),
    onRenamed, onCancel, useLeaveGuard: () => ({ state: 'unblocked' }) };
  const router = createMemoryRouter([{ path: '*', element: <CategoryRename deps={deps} /> }], { initialEntries: ['/my-clients/Demo/categories/Büro/rename'] });
  return { onRenamed, onCancel, backend, router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('CategoryRename', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  it('lädt vorbelegt, erlaubt Schreibweisenänderung und meldet den fokussierten Eintrag', async () => {
    const { onRenamed, container } = renderRename();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    expect(input).toHaveValue('Büro');
    await userEvent.clear(input); await userEvent.type(input, 'BÜRO');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith('BÜRO'));
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus', async () => {
    const { backend } = renderRename(new FakeCategoryBackend(['Büro', 'Küche']));
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'KÜCHE');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveValue('KÜCHE'); expect(input).toHaveFocus();
    expect(await backend.get('Demo', 'Büro')).toEqual({ name: 'Büro', version: 0 });
  });

  it('zeigt Versionskonflikt und lädt den aktuellen Stand neu', async () => {
    const backend = new FakeCategoryBackend(['Büro']);
    const { onRenamed } = renderRename(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu'); backend.changeBetweenRequests('Büro');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Zwischenzeitlich geändert, bitte neu laden.')).toBeInTheDocument();
    expect(input).toHaveValue('Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    await waitFor(() => expect(input).toHaveValue('Büro'));
    expect(onRenamed).not.toHaveBeenCalled();
  });

  it('zeigt Kategorie-404 mit Rückweg und verhindert Doppelklick', async () => {
    const missing: CategoryRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', category: 'Büro',
      loadCategory: async () => { throw new ApiError(404, 'CATEGORY_NOT_FOUND'); }, renameCategory: vi.fn(), onRenamed: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <CategoryRename deps={missing} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByRole('heading', { name: 'Diese Kategorie existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Kategorieliste' })).toHaveAttribute('href', '/my-clients/Demo/categories');

    let resolve!: (value: { name: string; version: number }) => void;
    const pendingDeps: CategoryRenameDeps = { ...missing, loadCategory: async () => ({ name: 'Büro', version: 0 }),
      renameCategory: vi.fn(() => new Promise<{ name: string; version: number }>((done) => { resolve = done; })) };
    const pendingRouter = createMemoryRouter([{ path: '*', element: <CategoryRename deps={pendingDeps} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={pendingRouter} />);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu');
    const button = screen.getByRole('button', { name: 'Umbenennen' });
    fireEvent.click(button); fireEvent.click(button);
    expect(pendingDeps.renameCategory).toHaveBeenCalledTimes(1);
    resolve({ name: 'Neu', version: 1 });
  });

  it('kehrt bei unverändertem Namen ohne API-Aufruf zurück und behandelt 503 fokussiert', async () => {
    const unchanged = new FakeCategoryBackend(['Büro']);
    const deps: CategoryRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', category: 'Büro',
      loadCategory: (client, category) => unchanged.get(client, category), renameCategory: vi.fn(), onRenamed: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <CategoryRename deps={deps} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(deps.onCancel).toHaveBeenCalledOnce(); expect(deps.renameCategory).not.toHaveBeenCalled();

    document.body.innerHTML = '';
    const failing = new FakeCategoryBackend(['Büro']); failing.setFailures({ rename: 503 });
    const view = renderRename(failing);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Umbenennen' })).toHaveFocus();
    expect(input).toHaveValue('Neu');
    view.unmount();
  });
});

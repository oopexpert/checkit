import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { CategoryCreate, type CategoryCreateDeps } from './CategoryCreatePage';

function renderCreate(backend = new FakeCategoryBackend()) {
  const onCreated = vi.fn();
  const onCancel = vi.fn();
  const deps: CategoryCreateDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager',
    createCategory: (client, name) => backend.create(client, name), onCreated, onCancel,
    useLeaveGuard: () => ({ state: 'unblocked' }) };
  const router = createMemoryRouter([{ path: '*', element: <CategoryCreate deps={deps} /> }], { initialEntries: ['/my-clients/Demo/categories/new'] });
  return { onCreated, onCancel, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('CategoryCreate view', () => {
  it('validates, preserves duplicate input, and completes using the shared fake backend', async () => {
    const backend = new FakeCategoryBackend(['Büro']);
    const { onCreated, container } = renderCreate(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'BÜRO');
    await userEvent.click(screen.getByRole('button', { name: 'Kategorie anlegen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveValue('BÜRO');
    await userEvent.clear(input);
    await userEvent.type(input, 'Neue Kategorie');
    await userEvent.click(screen.getByRole('button', { name: 'Kategorie anlegen' }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith('Neue Kategorie'));
    expect(await runAxe(container)).toEqual([]);
  });

  it('reports server failure without losing typed value', async () => {
    const backend = new FakeCategoryBackend();
    backend.setFailures({ create: 503 });
    renderCreate(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'Neue Kategorie');
    await userEvent.click(screen.getByRole('button', { name: 'Kategorie anlegen' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(input).toHaveValue('Neue Kategorie');
  });
});

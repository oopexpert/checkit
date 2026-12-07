import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { UnitUnderTestCreate, type UnitUnderTestCreateDeps } from './UnitUnderTestCreatePage';

afterEach(cleanup);
function deps(overrides: Partial<UnitUnderTestCreateDeps> = {}): UnitUnderTestCreateDeps {
  return { client: 'Acme', canonicalClient: 'Acme', membership: 'manager', loadCategories: async () => ({ client: { name: 'Acme' }, categories: [{ name: 'Büro', version: 0 }] }),
    create: vi.fn(async (_client, name, category) => ({ name, category, version: 0 })), onCreated: vi.fn(), onCancel: vi.fn(), ...overrides };
}
function renderCreate(componentDeps: UnitUnderTestCreateDeps) {
  const router = createMemoryRouter([{ path: '*', element: <UnitUnderTestCreate deps={componentDeps} /> }], { initialEntries: ['/new'] });
  return renderWithI18n(<RouterProvider router={router} />);
}
describe('UnitUnderTestCreate', () => {
  it('requires category, chooses by keyboard and creates with selected category', async () => {
    const user = userEvent.setup(); const d = deps(); renderCreate(d);
    const category = await screen.findByRole('combobox', { name: 'Kategorie' });
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Raum 1');
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt anlegen' }));
    expect(await screen.findByText('Kategorie auswählen.', { exact: true })).toBeInTheDocument();
    await waitFor(() => expect(category).toHaveFocus());
    await user.click(category); await user.keyboard('{ArrowDown}{Enter}');
    expect(category).toHaveValue('Büro');
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt anlegen' }));
    await waitFor(() => expect(d.create).toHaveBeenCalledWith('Acme', 'Raum 1', 'Büro'));
  });
  it('shows no-category guidance while preserving the name field, and maps duplicate errors inline', async () => {
    const user = userEvent.setup(); const d = deps({ loadCategories: async () => ({ client: { name: 'Acme' }, categories: [] }) });
    renderCreate(d);
    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.type(name, 'Raum');
    expect(await screen.findByText('Legen Sie zuerst eine Kategorie an.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kategorien' })).toHaveAttribute('href', '/my-clients/Acme/categories');
    expect(name).toHaveValue('Raum');
  });
  it('maps a server duplicate to the name field and preserves the entered value', async () => {
    const user = userEvent.setup(); const d = deps({ create: vi.fn(async () => { throw new ApiError(409, 'UNIT_UNDER_TEST_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }]); }) });
    renderCreate(d);
    const name = screen.getByRole('textbox', { name: 'Name' });
    await user.type(name, 'Raum');
    const category = await screen.findByRole('combobox', { name: 'Kategorie' });
    await user.click(category); await user.keyboard('{ArrowDown}{Enter}');
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt anlegen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveValue('Raum');
  });
});

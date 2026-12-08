import { cleanup, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it } from 'vitest';
import { createI18n } from '../i18n';
import { runAxe } from '../test/axe';
import { registry } from './registry';
import { FakeCategoryBackend } from './fakeCategoryBackend';

afterEach(cleanup);
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });

describe('Sandbox registry', () => {
  it('renders every registered component scenario without runtime or axe violations', async () => {
    for (const entry of registry) {
      for (const scenario of entry.scenarios) {
        const backend = new FakeCategoryBackend();
        const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
          clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
        scenario.setup(control);
        const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: [entry.id === 'category-create' ? '/new' : entry.id === 'category-rename' ? '/Büro/rename' : entry.id === 'check-element-type-edit' ? '/Fenster/edit' : entry.id === 'unit-under-test-rename' ? '/Raum 1/rename' : '/'] });
        const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
        const heading = scenario.id === 'forbidden'
          ? 'Keine Berechtigung'
          : scenario.id === 'not-found'
            ? 'Dieser Mandant existiert nicht mehr.'
            : entry.id === 'unit-under-test-detail' && scenario.id === 'unit-not-found'
              ? 'Dieses Prüfobjekt existiert nicht mehr.'
            : entry.id === 'category-detail' && scenario.id === 'category-not-found'
              ? 'Diese Kategorie existiert nicht mehr.'
            : entry.id === 'category-create' ? 'Kategorie anlegen' : entry.id === 'category-rename' ? 'Kategorie umbenennen'
                : entry.id === 'category-detail' ? 'Kategorie ‚Sanitär‘'
                : entry.id === 'check-element-types' ? 'Prüfmerkmaltypen' : entry.id === 'check-element-type-create' ? 'Prüfmerkmaltyp anlegen'
                : entry.id === 'check-element-type-edit' ? 'Prüfmerkmaltyp ändern' : entry.id === 'units-under-test' ? 'Prüfobjekte'
                 : entry.id === 'unit-under-test-create' ? 'Prüfobjekt anlegen' : entry.id === 'unit-under-test-detail' ? 'Prüfobjekt ‚WC‘' : entry.id === 'unit-under-test-rename'
                    ? 'Prüfobjekt umbenennen' : 'Kategorien';
        await waitFor(() => expect(view.container.querySelector('h1')?.textContent).toBe(heading));
        expect(await runAxe(view.container), `${entry.id}/${scenario.id}`).toEqual([]);
        view.unmount();
      }
    }
  }, 20000);

  it('moves focus to the newly created list item when the last eligible type is used', async () => {
    const entry = registry.find(({ id }) => id === 'unit-under-test-detail');
    const scenario = entry?.scenarios.find(({ id }) => id === 'last-type');
    expect(entry).toBeDefined();
    expect(scenario).toBeDefined();
    const backend = new FakeCategoryBackend();
    const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
    scenario?.setup(control);
    const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/my-clients/Demo/units-under-test/WC'] });
    const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
    const user = userEvent.setup();
    const combo = await view.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await waitFor(() => expect(combo).not.toBeDisabled());
    await user.type(combo, 'Sauberkeit');
    await waitFor(() => expect(view.getByRole('option', { name: 'Sauberkeit (Stück)' })).toBeInTheDocument());
    await user.keyboard('{ArrowDown}{Enter}');
    await user.click(view.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    const item = await view.findByRole('listitem');
    const accessibleItem = within(item).getByRole('group', { name: 'Prüfmerkmal ‚Sauberkeit‘ (Stück), Neu angelegt' });
    await waitFor(() => expect(accessibleItem).toHaveFocus());
    expect(accessibleItem).toHaveAccessibleName('Prüfmerkmal ‚Sauberkeit‘ (Stück), Neu angelegt');
    expect(view.queryByRole('combobox', { name: 'Prüfmerkmaltyp' })).not.toBeInTheDocument();
    expect(view.getByText('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();
  });

  it('covers the category assignment removal dialogs and reference conflict notices with axe', async () => {
    const entry = registry.find(({ id }) => id === 'category-detail');
    expect(entry).toBeDefined();
    for (const id of ['remove-dialog', 'remove-block-two', 'remove-block-many', 'remove-not-found', 'remove-server-error']) {
      const scenario = entry!.scenarios.find((item) => item.id === id);
      expect(scenario).toBeDefined();
      const backend = new FakeCategoryBackend();
      Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
      Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
      const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario!.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/category'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      const trigger = await view.findByRole('button', { name: 'Zuordnung von ‚Sauberkeit‘ entfernen' });
      await userEvent.setup().click(trigger);
      if (id.startsWith('remove-block')) await userEvent.setup().click(await view.findByRole('button', { name: /^Zuordnung entfernen$/ }));
      expect(await runAxe(view.container), `category-detail/${id}`).toEqual([]);
      view.unmount();
    }
  }, 20000);
});

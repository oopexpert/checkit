import { cleanup, render, waitFor } from '@testing-library/react';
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
            : entry.id === 'category-detail' && scenario.id === 'category-not-found'
              ? 'Diese Kategorie existiert nicht mehr.'
            : entry.id === 'category-create' ? 'Kategorie anlegen' : entry.id === 'category-rename' ? 'Kategorie umbenennen'
                : entry.id === 'category-detail' ? 'Kategorie ‚Sanitär‘'
                : entry.id === 'check-element-types' ? 'Prüfmerkmaltypen' : entry.id === 'check-element-type-create' ? 'Prüfmerkmaltyp anlegen'
                : entry.id === 'check-element-type-edit' ? 'Prüfmerkmaltyp ändern' : entry.id === 'units-under-test' ? 'Prüfobjekte'
                  : entry.id === 'unit-under-test-create' ? 'Prüfobjekt anlegen' : entry.id === 'unit-under-test-rename'
                    ? 'Prüfobjekt umbenennen' : 'Kategorien';
        await waitFor(() => expect(view.container.querySelector('h1')?.textContent).toBe(heading));
        expect(await runAxe(view.container), `${entry.id}/${scenario.id}`).toEqual([]);
        view.unmount();
      }
    }
  }, 20000);
});

import { cleanup, render, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { afterEach, expect } from 'vitest';
import { createI18n } from '../i18n';
import { runAxe } from '../test/axe';
import { registry } from './registry';
import { FakeCategoryBackend } from './fakeCategoryBackend';
import { FakeProfileBackend } from './fakeProfileBackend';
import { FakeCheckBackend } from './fakeCheckBackend';
import { MemoryDraftStore } from '../features/checks/localDraft/LocalDraftStore';

export const registryTestGroups = [
  ['profiles', 'profile-create', 'profile-rename', 'profile-detail', 'quality-element-type-rename'],
  ['checks', 'check-overview', 'check-summary', 'new-check'],
  ['check-capture'],
  ['categories', 'category-create', 'category-rename', 'category-detail', 'check-element-types', 'check-element-type-create', 'check-element-type-edit'],
  ['account-menu', 'delete-entity-action', 'client-rename-delete', 'units-under-test', 'unit-under-test-create', 'unit-under-test-rename', 'unit-under-test-detail', 'my-clients-associate', 'associates'],
  ['inspectors'],
] as const;

afterEach(cleanup);
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
  configurable: true,
  value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); },
});
Object.defineProperty(HTMLDialogElement.prototype, 'close', {
  configurable: true,
  value: function (this: HTMLDialogElement) { this.removeAttribute('open'); },
});

function expectedHeading(entryId: string, scenarioId: string): string {
  if (entryId === 'account-menu') return 'Kontomenü';
  if (entryId === 'my-clients-associate') return 'Meine Mandanten';
  if (entryId === 'associates') return 'Zugehörige von Demo';
  if (entryId === 'inspectors') return 'Prüfer von Demo';
  if (entryId === 'delete-entity-action') return 'Komponenten';
  if (entryId === 'client-rename-delete') return 'Mandant bearbeiten';
  if (entryId !== 'quality-element-type-rename' && scenarioId === 'forbidden') return 'Keine Berechtigung';
  if (entryId === 'check-capture') return ['server-error', 'pending'].includes(scenarioId) ? 'Prüfmerkmal erfassen' : 'WC 2: Mülleimer';
  if (entryId === 'check-overview') {
    if (['check-not-found', 'server-error', 'slow'].includes(scenarioId)) return 'Prüfung';
    if (scenarioId === 'client-not-found') return 'Dieser Mandant existiert nicht mehr.';
    return 'Standard – Version 3';
  }
  if (entryId === 'check-summary') return 'Prüfung abschließen';
  if (entryId !== 'quality-element-type-rename' && scenarioId === 'not-found') return 'Dieser Mandant existiert nicht mehr.';
  if (entryId === 'unit-under-test-detail' && scenarioId === 'unit-not-found') return 'Dieses Prüfobjekt existiert nicht mehr.';
  if (entryId === 'category-detail' && scenarioId === 'category-not-found') return 'Diese Kategorie existiert nicht mehr.';
  if (entryId === 'profile-create') return 'Prüfprofil anlegen';
  if (entryId === 'profile-rename') return scenarioId === 'profile-not-found' ? 'Dieses Prüfprofil existiert nicht mehr.' : 'Prüfprofil umbenennen';
  if (entryId === 'quality-element-type-rename') return 'Qualitätsmerkmaltyp umbenennen';
  if (entryId === 'profile-detail') return scenarioId === 'profile-not-found' ? 'Dieses Prüfprofil existiert nicht mehr.' : 'Prüfprofil ‚Standard‘';
  if (entryId === 'profiles') return 'Prüfprofile';
  if (entryId === 'category-create') return 'Kategorie anlegen';
  if (entryId === 'category-rename') return 'Kategorie umbenennen';
  if (entryId === 'category-detail') return 'Kategorie ‚Sanitär‘';
  if (entryId === 'check-element-types') return 'Prüfmerkmaltypen';
  if (entryId === 'check-element-type-create') return 'Prüfmerkmaltyp anlegen';
  if (entryId === 'check-element-type-edit') return 'Prüfmerkmaltyp ändern';
  if (entryId === 'units-under-test') return 'Prüfobjekte';
  if (entryId === 'unit-under-test-create') return 'Prüfobjekt anlegen';
  if (entryId === 'unit-under-test-detail') return 'Prüfobjekt ‚WC‘';
  if (entryId === 'unit-under-test-rename') return 'Prüfobjekt umbenennen';
  if (entryId === 'checks') return 'Prüfungen';
  if (entryId === 'new-check') return 'Neue Prüfung';
  return 'Kategorien';
}

function initialPath(entryId: string): string {
  if (entryId === 'category-create') return '/new';
  if (entryId === 'profile-create') return '/profiles/new';
  if (entryId === 'category-rename') return '/Büro/rename';
  if (entryId === 'profile-rename') return '/Standard/rename';
  if (entryId === 'check-element-type-edit') return '/Fenster/edit';
  if (entryId === 'unit-under-test-rename') return '/Raum 1/rename';
  return '/';
}

export async function renderRegistryScenarios(entryIds: readonly string[]): Promise<void> {
  for (const entryId of entryIds) {
    const entry = registry.find(({ id }) => id === entryId);
    expect(entry, `Registry entry ${entryId}`).toBeDefined();
    for (const scenario of entry!.scenarios) {
      if (entry!.id === 'check-overview' && scenario.id.startsWith('delete-')) continue;
      const backend = new FakeCategoryBackend();
      const profileBackend = new FakeProfileBackend();
      const checkBackend = new FakeCheckBackend();
      const control = {
        backend, profileBackend, checkBackend, draftStore: new MemoryDraftStore(), client: 'Demo',
        log: () => undefined, go: () => undefined, initialMarker: undefined, clearMarker: () => undefined,
        useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined,
      };
      scenario.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario, control) }], {
        initialEntries: [initialPath(entryId)],
      });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await waitFor(() => expect(view.container.querySelector('h1')?.textContent).toBe(expectedHeading(entryId, scenario.id)));
      if (entryId === 'my-clients-associate') expect(view.container).toHaveTextContent('Zugehöriger');
      if (entryId === 'associates') expect(view.container).toHaveTextContent('Zugehörigen zuordnen');
      if (entryId === 'check-overview' && scenario.id === 'check-not-found') {
        await view.findByRole('alert');
        await waitFor(() => expect(view.container.querySelector('h1')?.textContent).toBe('Prüfung'));
      }
      expect(await runAxe(view.container), `${entryId}/${scenario.id}`).toEqual([]);
      view.unmount();
    }
  }
}

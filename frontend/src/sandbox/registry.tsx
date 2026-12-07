import type { ReactNode } from 'react';
import { ApiError } from '../api/client';
import { CategoryCreate, type CategoryCreateDeps } from '../features/categories/CategoryCreatePage';
import { Categories, type CategoriesDeps } from '../features/categories/CategoriesPage';
import { CategoryRename, type CategoryRenameDeps } from '../features/categories/CategoryRenamePage';
import { FakeCategoryBackend } from './fakeCategoryBackend';
import { CheckElementTypes, type CheckElementTypesDeps } from '../features/check-element-types/CheckElementTypesPage';
import { CheckElementTypeCreate, type CheckElementTypeCreateDeps } from '../features/check-element-types/CheckElementTypeCreatePage';

export interface SandboxControl { backend: FakeCategoryBackend; log(message: string): void; go(path: string, state?: unknown): void; client: string; initialMarker?: string; clearMarker(): void; useLeaveGuard(dirty: boolean): import('../features/categories/CategoryCreatePage').LeaveGuard; openDiscard(): void; cancelDiscard(): void }
export interface Scenario { id: string; title: string; setup(control: SandboxControl): void }
export interface SandboxEntry { id: string; title: string; scenarios: Scenario[]; render(scenario: Scenario, control: SandboxControl): ReactNode }

const scenario = (id: string, title: string, setup: Scenario['setup'] = () => undefined): Scenario => ({ id, title, setup });
export const checkElementTypeScenarios = [
  scenario('empty', 'Leer'), scenario('three', '3 Einträge', ({ backend }) => backend.replaceCheckElementTypes(['Küche', 'Büro', 'Sanitär'])),
  scenario('many', '200 Einträge', ({ backend }) => backend.replaceCheckElementTypes(Array.from({ length: 200 }, (_, i) => `Merkmaltyp ${String(i + 1).padStart(3, '0')}`))),
  scenario('long', 'Langer Name', ({ backend }) => backend.replaceCheckElementTypes(['x'.repeat(100)])),
  scenario('with-unit', 'Mit Einheit', ({ backend }) => backend.replaceCheckElementTypes(['Büro'], 'Stück')),
  scenario('load-error', 'Ladefehler', ({ backend }) => backend.setFailures({ list: 503 })),
  scenario('forbidden', 'Prüfer'), scenario('not-found', 'Mandant nicht gefunden'),
  scenario('duplicate', 'Duplikat', ({ backend }) => backend.replaceCheckElementTypes(['Büro'])),
  scenario('unit-too-long', 'Einheit zu lang'),
];
export const categoryScenarios = [
  scenario('empty', 'Leer'), scenario('three', '3 Einträge', ({ backend }) => backend.replace(['Küche', 'Büro', 'Sanitär'])),
  scenario('many', '200 Einträge', ({ backend }) => backend.replace(Array.from({ length: 200 }, (_, index) => `Kategorie ${String(index + 1).padStart(3, '0')}`))),
  scenario('long', 'Langer Name', ({ backend }) => backend.replace(['x'.repeat(100)])),
  scenario('load-error', 'Ladefehler (503)', ({ backend }) => backend.setFailures({ list: 503 })),
  scenario('load-error-500', 'Ladefehler (500)', ({ backend }) => backend.setFailures({ list: 500 })),
  scenario('slow', 'Langsames Laden', ({ backend }) => { backend.delayMs = 1200; }),
  scenario('forbidden', 'Rolle Prüfer'), scenario('not-found', 'Mandant nicht gefunden'),
  scenario('duplicate', 'Duplikat beim Anlegen', ({ backend }) => backend.replace(['Büro'])),
  scenario('create-error', '503 beim Anlegen', ({ backend }) => backend.setFailures({ create: 503 })),
];

export const categoryRenameScenarios = [
  scenario('standard', 'Standard', ({ backend }) => backend.replace(['Büro', 'Küche'])),
  scenario('case-change', 'Schreibweise ändern', ({ backend }) => backend.replace(['Büro'])),
  scenario('duplicate-rename', 'Duplikat', ({ backend }) => backend.replace(['Büro', 'Küche'])),
  scenario('version-conflict', 'VERSION_CONFLICT', ({ backend }) => backend.replace(['Büro'])),
  scenario('category-not-found', 'Kategorie nicht gefunden'),
  scenario('not-found', 'Mandant nicht gefunden'),
  scenario('forbidden', 'Prüfer'),
  scenario('server-error', '503', ({ backend }) => backend.setFailures({ rename: 503 })),
];

function membership(s: Scenario): CategoryCreateDeps['membership'] {
  if (s.id === 'forbidden') return 'forbidden';
  if (s.id === 'not-found') return 'not-found';
  if (s.id === 'load-error') return 'manager';
  return 'manager';
}

export const registry: SandboxEntry[] = [
  { id: 'categories', title: 'Kategorien', scenarios: categoryScenarios, render: (s, control) => {
    const deps: CategoriesDeps = { client: control.client, canonicalClient: control.client, membership: membership(s),
      loadCategories: async (client) => { try { return await control.backend.list(client); } catch (error) { control.log(`Laden: ${error instanceof ApiError ? error.code : 'Fehler'}`); throw error; } },
      initialMarker: control.initialMarker, markerKind: 'created', clearMarker: () => { control.log('Marker-Zustand entfernt'); control.clearMarker(); } };
    return <Categories deps={deps} />;
  } },
  { id: 'category-create', title: 'Kategorie anlegen', scenarios: categoryScenarios, render: (s, control) => {
    const deps: CategoryCreateDeps = { client: control.client, canonicalClient: control.client, membership: membership(s),
      createCategory: (client, name) => control.backend.create(client, name), onCreated: (name) => { control.log(`Angelegt: ${name}`); control.go(`/my-clients/${encodeURIComponent(control.client)}/categories`, { newlyCreated: name }); },
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); },
      useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <CategoryCreate deps={deps} />;
  } },
  { id: 'category-rename', title: 'Kategorie umbenennen', scenarios: categoryRenameScenarios, render: (s, control) => {
    const category = 'Büro';
    const deps: CategoryRenameDeps = { client: control.client, canonicalClient: control.client, membership: membership(s), category,
      loadCategory: async (client, name) => control.backend.get(client, s.id === 'category-not-found' ? 'missing' : name),
      renameCategory: (client, oldName, name, version) => {
        if (s.id === 'duplicate-rename') return control.backend.rename(client, oldName, 'Küche', version);
        if (s.id === 'version-conflict') { control.backend.changeBetweenRequests(oldName); }
        return control.backend.rename(client, oldName, s.id === 'case-change' ? 'BÜRO' : name, version);
      },
      onRenamed: (name) => { control.log(`Umbenannt: ${name}`); control.go(`/my-clients/${encodeURIComponent(control.client)}/categories`, { renamed: name }); },
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); }, useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <CategoryRename deps={deps} />;
  } },
  { id: 'check-element-types', title: 'Prüfmerkmaltypen', scenarios: checkElementTypeScenarios, render: (s, control) => {
    const backend = control.backend;
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: CheckElementTypesDeps = { client: control.client, canonicalClient: control.client, membership,
      load: (client) => backend.listCheckElementTypes(client), initialMarker: control.initialMarker, clearMarker: control.clearMarker };
    return <CheckElementTypes deps={deps} />;
  } },
  { id: 'check-element-type-create', title: 'Prüfmerkmaltyp anlegen', scenarios: checkElementTypeScenarios, render: (s, control) => {
    const backend = control.backend;
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: CheckElementTypeCreateDeps = { client: control.client, canonicalClient: control.client, membership,
      create: (client, name, unit) => backend.createCheckElementType(client, name, unit), onCreated: (name) => control.go(`/my-clients/${encodeURIComponent(control.client)}/check-element-types`, { newlyCreated: name }),
      onCancel: () => control.go(`/my-clients/${encodeURIComponent(control.client)}/check-element-types`), useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <CheckElementTypeCreate deps={deps} />;
  } },
];

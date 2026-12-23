import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { ApiError } from '../api/client';
import { CategoryCreate, type CategoryCreateDeps } from '../features/categories/CategoryCreatePage';
import { Categories, type CategoriesDeps } from '../features/categories/CategoriesPage';
import { CategoryRename, type CategoryRenameDeps } from '../features/categories/CategoryRenamePage';
import { CategoryDetail, type CategoryDetailDeps } from '../features/categories/CategoryDetailPage';
import type { CategoryTypeAssignment } from '../api/categoryTypes';
import { FakeCategoryBackend } from './fakeCategoryBackend';
import { CheckElementTypes, type CheckElementTypesDeps } from '../features/check-element-types/CheckElementTypesPage';
import { CheckElementTypeCreate, type CheckElementTypeCreateDeps } from '../features/check-element-types/CheckElementTypeCreatePage';
import { CheckElementTypeEdit, type CheckElementTypeEditDeps } from '../features/check-element-types/CheckElementTypeEditPage';
import { UnitsUnderTest, type UnitsUnderTestDeps } from '../features/units-under-test/UnitsUnderTestPage';
import { UnitUnderTestCreate, type UnitUnderTestCreateDeps } from '../features/units-under-test/UnitUnderTestCreatePage';
import { UnitUnderTestRename, type UnitUnderTestRenameDeps } from '../features/units-under-test/UnitUnderTestRenamePage';
import { UnitUnderTestDetail, type UnitUnderTestDetailDeps } from '../features/units-under-test/UnitUnderTestDetailPage';
import { DeleteEntityAction } from '../components/DeleteEntityAction';
import { ClientRename, type ClientRenameDeps } from '../features/clients/ClientRenamePage';
import { AssociatesPage } from '../features/assignments/AssociatesPage';
import { InspectorsPage } from '../features/assignments/InspectorsPage';
import type { InspectorAssignmentBackend } from '../features/assignments/useInspectorAssignmentData';
import type { InspectorList } from '../api/assignments';
import { FakeAssociateBackend } from './fakeAssociateBackend';
import { MyClientsPage } from '../features/clients/MyClientsPage';
import { associateClient, FakeMyClientsBackend } from './fakeMyClientsBackend';
import type { ClientDetail } from '../api/clients';
import { AccountMenu } from '../components/AccountMenu';
import { Profiles, type ProfilesDeps } from '../features/profiles/ProfilesPage';
import { ProfileCreate, type ProfileCreateDeps } from '../features/profiles/ProfileCreatePage';
import { ProfileRename, type ProfileRenameDeps } from '../features/profiles/ProfileRenamePage';
import { ProfileDetail, type ProfileDetailDeps } from '../features/profiles/ProfileDetailPage';
import { FakeProfileBackend } from './fakeProfileBackend';
import { FakeCheckBackend } from './fakeCheckBackend';
import { Checks, type ChecksDeps } from '../features/checks/ChecksPage';
import { CheckOverview, type CheckOverviewDeps } from '../features/checks/CheckOverviewPlaceholder';
import { CheckCapture, type CheckCaptureDeps } from '../features/checks/CheckCapturePage';
import { CheckSummary, type CheckSummaryDeps } from '../features/checks/CheckSummaryPage';
import { NewCheck, type NewCheckDeps } from '../features/checks/NewCheckPage';
import { QualityElementTypeRename, type QualityElementTypeRenameDeps } from '../features/profiles/QualityElementTypeRenamePage';
import { MemoryDraftStore, type LocalDraftStore } from '../features/checks/localDraft/LocalDraftStore';

export interface SandboxControl { backend: FakeCategoryBackend; profileBackend?: FakeProfileBackend; checkBackend?: FakeCheckBackend; draftStore?: LocalDraftStore; log(message: string): void; go(path: string, state?: unknown): void; client: string; initialMarker?: string; clearMarker(): void; useLeaveGuard(dirty: boolean): import('../features/categories/CategoryCreatePage').LeaveGuard; openDiscard(): void; cancelDiscard(): void }
export interface Scenario { id: string; title: string; setup(control: SandboxControl): void }
export interface SandboxEntry { id: string; title: string; scenarios: Scenario[]; render(scenario: Scenario, control: SandboxControl): ReactNode }

function CheckCaptureScenarioView({ deps, directCompleted }: { deps: CheckCaptureDeps; directCompleted: boolean }) {
  const location = useLocation();
  const overviewPath = `/my-clients/${encodeURIComponent(deps.canonicalClient || deps.client)}/checks/${encodeURIComponent(deps.check)}`;
  if (directCompleted && location.pathname === overviewPath) {
    const overviewDeps: CheckOverviewDeps = { client: deps.client, canonicalClient: deps.canonicalClient, check: deps.check, membership: deps.membership,
      load: deps.load };
    return <CheckOverview deps={overviewDeps} />;
  }
  return <CheckCapture deps={deps} />;
}

function DeleteEntitySandbox({ scenario: current, control }: { scenario: Scenario; control: SandboxControl }) {
  const { t } = useTranslation();
  return <main className="page"><h1>{t('sandbox.title')}</h1><DeleteEntityAction name="WC" labels={{ action: 'unitsUnderTest.delete.action', accessible: 'unitsUnderTest.delete.accessible',
    title: 'unitsUnderTest.delete.title', cancel: 'unitsUnderTest.cancel', confirm: 'unitsUnderTest.delete.confirm', pending: 'unitsUnderTest.delete.pending', notFound: 'unitsUnderTest.delete.notFound' }}
    description={t(current.id === 'delete-empty' ? 'unitsUnderTest.delete.description' : 'unitsUnderTest.delete.descriptionWithCount_one', { count: 1 })}
     remove={() => {
        return current.id === 'delete-blocked' ? control.backend.deleteCategoryType(control.client, 'Sanitär', 'Sauberkeit')
         : control.backend.deleteUnitUnderTest(control.client, 'WC');
     }}
    onDeleted={() => control.go('/units-under-test')} onGone={() => control.log('Prüfobjekt erneut laden')}
     {...(current.id === 'delete-blocked' ? { blockedCode: 'CATEGORY_TYPE_IN_USE', inUse: { intro: 'categories.types.remove.inUse.intro', hint: 'categories.types.remove.inUse.hint' } } : {})}
      /></main>;
}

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
export const profileScenarios = [
  scenario('empty', 'Leer'),
  scenario('three', '3 Einträge', ({ profileBackend }) => profileBackend?.replace(['Küche', 'Büro', 'Sanitär'])),
  scenario('many', '200 Einträge', ({ profileBackend }) => profileBackend?.replace(Array.from({ length: 200 }, (_, index) => `Prüfprofil ${String(index + 1).padStart(3, '0')}`))),
  scenario('duplicate', 'Konflikt NAME_TAKEN', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.setDuplicateOnCreate(true); }),
  scenario('not-found', '404', ({ profileBackend }) => profileBackend?.setFailures({ list: 404 })),
  scenario('server-error', '503', ({ profileBackend }) => profileBackend?.setFailures({ list: 503 })),
  scenario('slow', 'Wartezustand', ({ profileBackend }) => { if (profileBackend) profileBackend.delayMs = 1200; }),
];

const releasedAt = '2026-12-10T12:00:00Z';
export const checksScenarios = [
  scenario('member', 'Prüfer, keine Prüfungen'),
  scenario('multiple', 'Mehrere Prüfungen', ({ checkBackend }) => checkBackend?.replaceChecks([
    { check: 'check-2', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' },
    { check: 'check-1', profile: 'Küche', releaseNumber: 2, createdAt: '2026-12-09T12:00:00Z', state: 'OPEN' },
  ]) || checkBackend?.replaceStructure('check-2', overviewBase)),
  scenario('manager', 'Manager mit Ersteller', ({ checkBackend }) => { checkBackend?.replaceChecks([
    { check: 'check-manager', profile: 'Standard', releaseNumber: 3, createdAt: releasedAt, createdBy: 'anna', state: 'OPEN' },
  ]); checkBackend?.replaceStructure('check-manager', overviewBase); }),
  scenario('load-error', 'Ladefehler', ({ checkBackend }) => checkBackend?.failCheckWith(503, 'SERVICE_UNAVAILABLE')),
  scenario('forbidden', 'Keine Berechtigung'), scenario('not-found', 'Mandant nicht gefunden'),
];
const overviewBase = {
  check: 'demo-check', profile: 'Standard', releaseNumber: 3, createdAt: releasedAt, state: 'OPEN' as const,
   summary: { total: 3, rated: 0, recorded: 12, missing: 3, reasonedItems: 0, notRatedRatings: 0, excludedUnits: 0, excludedUnitNames: [], missingRatings: [
    { unit: 'WC 2', checkElementType: 'Mülleimer', qualityElementType: 'bestückt' },
    { unit: 'WC 2', checkElementType: 'Mülleimer', qualityElementType: 'geleert' },
    { unit: 'Flur EG', checkElementType: 'Boden', qualityElementType: 'sichtbar sauber' },
  ] },
  counts: { units: 2, items: 2, ratings: 3 },
  units: [
    { name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: 2, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] }] },
    { name: 'Flur EG', category: 'Flur', items: [{ checkElementType: 'Boden', unit: 'm²', defaultQuantity: null, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'sichtbar sauber', value: null, state: 'MISSING' }] }] },
  ],
};
export const checkOverviewScenarios = [
  scenario('unit-excluded-action', 'Prüfobjekt nicht bewertet, Aktion', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...overviewBase, summary: { ...overviewBase.summary, rated: 2, missing: 1, excludedUnits: 1, excludedUnitNames: ['WC 2'], missingRatings: overviewBase.summary.missingRatings.slice(2) },
    units: [{ ...overviewBase.units[0], reason: 'Wiederverschmutzung', items: [{ ...overviewBase.units[0].items[0], quantity: null, ratings: overviewBase.units[0].items[0].ratings.map((rating) => ({ ...rating, value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT', state: 'REASONED' })) }] }, overviewBase.units[1]],
  })),
  scenario('unit-excluded-completed', 'Abgeschlossenes Prüfobjekt nicht bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...overviewBase, state: 'COMPLETED', summary: { ...overviewBase.summary, rated: 3, missing: 0, excludedUnits: 1, excludedUnitNames: ['WC 2'], missingRatings: [] },
    units: [{ ...overviewBase.units[0], reason: 'Wiederverschmutzung', items: [{ ...overviewBase.units[0].items[0], quantity: null, ratings: overviewBase.units[0].items[0].ratings.map((rating) => ({ ...rating, value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT', state: 'REASONED' })) }] }, overviewBase.units[1]],
  })),
  scenario('structure', 'Mehrere Prüfobjekte', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
   scenario('partial', 'Teilweise bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, summary: { ...overviewBase.summary, rated: 1, missing: 2, reasonedItems: 0, missingRatings: overviewBase.summary.missingRatings.slice(1) }, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], ratings: [{ qualityElementType: 'bestückt', value: 2, state: 'RATED' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] }] }, overviewBase.units[1]] })),
   scenario('done', 'Abgeschlossen bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, state: 'COMPLETED', completedAt: releasedAt, summary: { ...overviewBase.summary, total: 3, rated: 3, missing: 0, reasonedItems: 0, missingRatings: [] }, units: overviewBase.units.map((unit) => ({ ...unit, items: unit.items.map((item) => ({ ...item, quantity: 2, ratings: item.ratings.map((rating) => ({ ...rating, value: 2, state: 'RATED' })) })) })) })),
  scenario('completed-manager', 'Manager kann abgeschlossene Prüfung wieder öffnen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, state: 'COMPLETED', completedAt: releasedAt })),
   scenario('many', 'Viele Prüfobjekte', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, counts: { units: 30, items: 30, ratings: 30 }, summary: { ...overviewBase.summary, total: 30, rated: 0, recorded: 0, missing: 30, reasonedItems: 0, missingRatings: [] }, units: Array.from({ length: 30 }, (_, index) => ({ name: `Prüfobjekt ${index + 1}`, category: 'Bereich', items: [{ ...overviewBase.units[0].items[0], ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING' }] }] })) })),
  scenario('manager', 'Manager sieht Ersteller', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, createdBy: 'anna' })),
   scenario('empty', 'Keine Prüfobjekte', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, counts: { units: 0, items: 0, ratings: 0 }, summary: { ...overviewBase.summary, total: 0, rated: 0, recorded: 0, missing: 0, reasonedItems: 0, missingRatings: [] }, units: [] })),
  scenario('long', 'Lange Namen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, units: [{ ...overviewBase.units[0], name: 'Prüfobjekt '.repeat(9), items: [{ ...overviewBase.units[0].items[0], checkElementType: 'Prüfmerkmal '.repeat(9) }] }] })),
  scenario('check-not-found', 'Prüfung nicht vorhanden', ({ checkBackend }) => checkBackend?.failCheckWith(404, 'CHECK_NOT_FOUND')),
  scenario('server-error', 'Serverfehler', ({ checkBackend }) => checkBackend?.failCheckWith(503, 'SERVICE_UNAVAILABLE')),
  scenario('forbidden', 'Keine Berechtigung'),
  scenario('client-not-found', 'Mandant nicht gefunden'),
  scenario('slow', 'Laden', ({ checkBackend }) => { if (checkBackend) checkBackend.delayMs = 1200; checkBackend?.replaceStructure('demo-check', overviewBase); }),
  scenario('delete-dialog', 'Löschen mit 12 Bewertungen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('delete-dialog-manager', 'Manager löscht offene Prüfung', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('delete-one', 'Löschen mit einer Bewertung', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, summary: { ...overviewBase.summary, recorded: 1 } })),
  scenario('delete-empty', 'Löschen ohne Bewertungen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, summary: { ...overviewBase.summary, recorded: 0 } })),
  scenario('delete-completed-inspector', 'Prüfer ohne Aktion bei abgeschlossener Prüfung', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, state: 'COMPLETED', completedAt: releasedAt })),
  scenario('delete-completed-manager', 'Manager löscht abgeschlossene Prüfung', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, state: 'COMPLETED', completedAt: releasedAt })),
  scenario('delete-404', 'Löschen: Prüfung nicht vorhanden', ({ checkBackend }) => { checkBackend?.replaceStructure('demo-check', overviewBase); checkBackend?.failDeleteWith(404, 'CHECK_NOT_FOUND'); }),
  scenario('delete-forbidden', 'Löschen: keine Berechtigung', ({ checkBackend }) => { checkBackend?.replaceStructure('demo-check', overviewBase); checkBackend?.failDeleteWith(403, 'FORBIDDEN'); }),
  scenario('delete-503', 'Löschen: Serverfehler', ({ checkBackend }) => { checkBackend?.replaceStructure('demo-check', overviewBase); checkBackend?.failDeleteWith(503, 'SERVICE_UNAVAILABLE'); }),
];
/** Zeile "bestückt" bewertet (2 von 2), optional mit Kommentar; Zeile "geleert" fehlt noch. */
function commentStructure(comment: string | null) {
  return { ...overviewBase, summary: { ...overviewBase.summary, rated: 1, missing: 1, recorded: 1, missingRatings: overviewBase.summary.missingRatings.slice(1, 2) },
    units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: 2, ratings: [
      { qualityElementType: 'bestückt', value: 2, state: 'RATED', reason: null, reasonLevel: null, comment },
      { qualityElementType: 'geleert', value: null, state: 'MISSING', reason: null, reasonLevel: null, comment: null },
    ] }] }, overviewBase.units[1]] };
}
export const checkCaptureScenarios = [
  scenario('unit-excluded-capture', 'Prüfobjekt ausgeschlossen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...overviewBase, summary: { ...overviewBase.summary, rated: 2, missing: 1, excludedUnits: 1, excludedUnitNames: ['WC 2'], missingRatings: overviewBase.summary.missingRatings.slice(2) },
    units: [{ ...overviewBase.units[0], reason: 'Wiederverschmutzung', items: [{ ...overviewBase.units[0].items[0], quantity: null, ratings: overviewBase.units[0].items[0].ratings.map((rating) => ({ ...rating, value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT', state: 'REASONED' })) }] }, overviewBase.units[1]],
  })),
  scenario('empty', 'Leer', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], defaultQuantity: null }] }] })),
  scenario('standard', 'Standardmenge', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('row-error', 'Fehler direkt an der Zeile', ({ checkBackend }) => {
    checkBackend?.replaceStructure('demo-check', { ...overviewBase, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: 2, defaultQuantity: null }] }] });
    checkBackend?.failEntryWith(422, 'VALIDATION_FAILED');
  }),
  scenario('toast-success', 'Gespeichert', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('local-hint', 'Lokaler Hinweis', ({ checkBackend, draftStore }) => { checkBackend?.replaceStructure('demo-check', overviewBase); seedLocalDrafts(draftStore, 1); checkBackend?.failEntryWith(503, 'SERVICE_UNAVAILABLE'); }),
  scenario('partial', 'Teilweise bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: 2, ratings: [{ qualityElementType: 'bestückt', value: 1, state: 'RATED' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] }] }] })),
  scenario('reason-set', 'Begründung gespeichert', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: 2, reason: 'Tür verschlossen', ratings: [{ qualityElementType: 'bestückt', value: null, state: 'REASONED' }, { qualityElementType: 'geleert', value: null, state: 'REASONED' }] }] }] })),
   scenario('reasoned', 'Begründet nicht bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, summary: { ...overviewBase.summary, total: 3, rated: 1, missing: 0, reasonedItems: 1, missingRatings: [] }, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: null, reason: 'Tür verschlossen', ratings: [{ qualityElementType: 'bestückt', value: null, state: 'REASONED', reason: 'Tür verschlossen', reasonLevel: 'ITEM' }, { qualityElementType: 'geleert', value: null, state: 'REASONED', reason: 'Tür verschlossen', reasonLevel: 'ITEM' }] }] }] })),
  scenario('item-reason-set', 'Prüfmerkmal begründet nicht bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...overviewBase, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: null, reason: 'Baustelle',
      ratings: overviewBase.units[0].items[0].ratings.map((rating) => ({ ...rating, value: null, reason: 'Baustelle', reasonLevel: 'ITEM', state: 'REASONED' })) }] }],
  })),
  scenario('item-reason-withdrawn', 'Prüfmerkmal-Begründung zurückgenommen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...overviewBase, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: null, reason: null,
      ratings: overviewBase.units[0].items[0].ratings.map((rating) => ({ ...rating, value: null, reason: null, reasonLevel: null, state: 'MISSING' })) }] }],
  })),
  scenario('item-reason-discarded', 'Entwurf für nicht bewertetes Prüfmerkmal verworfen', ({ checkBackend, draftStore }) => {
    checkBackend?.replaceStructure('demo-check', { ...overviewBase, units: [{ ...overviewBase.units[0], items: [{
      ...overviewBase.units[0].items[0], quantity: null, reason: 'Tür verschlossen', ratings: overviewBase.units[0].items[0].ratings.map((rating) => ({
        ...rating, value: null, reason: 'Tür verschlossen', reasonLevel: 'ITEM', state: 'REASONED',
      })),
    }] }] });
    void draftStore?.put({ id: 'item-not-rated-draft', client: 'Demo', check: 'demo-check', username: 'sandbox', unit: 'WC 2', item: 'Mülleimer',
      kind: 'quantity', value: 2, enteredAt: 1 });
    checkBackend?.failEntryWith(409, 'ITEM_NOT_RATED');
  }),
  scenario('unit-excluded-discarded', 'Entwurf für ausgeschlossenes Prüfobjekt verworfen', ({ checkBackend, draftStore }) => {
    checkBackend?.replaceStructure('demo-check', overviewBase);
    void draftStore?.put({ id: 'unit-excluded-draft', client: 'Demo', check: 'demo-check', username: 'sandbox', unit: 'WC 2', item: 'Mülleimer',
      kind: 'quantity', value: 2, enteredAt: 1 });
    checkBackend?.failEntryWith(409, 'UNIT_EXCLUDED');
  }),
  scenario('rating-not-rated', 'Zeile begründet nicht bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...overviewBase, summary: { ...overviewBase.summary, rated: 1, missing: 2, notRatedRatings: 1 },
    units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: 2, ratings: [
      { qualityElementType: 'bestückt', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
      { qualityElementType: 'geleert', value: null, state: 'MISSING', reason: null, reasonLevel: null },
    ] }] }, overviewBase.units[1]],
  })),
  scenario('rating-reason-required', 'Begründung fehlt', ({ checkBackend }) => {
    checkBackend?.replaceStructure('demo-check', overviewBase);
    checkBackend?.failRatingNoteWith(422, 'REASON_REQUIRED');
  }),
  scenario('comment-collapsed', 'Kommentar eingeklappt', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', commentStructure(null))),
  scenario('comment-open-with-text', 'Kommentar mit Text, aufgeklappt', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', commentStructure('Spiegel gesprungen'))),
  scenario('comment-on-not-rated', 'Kommentar bleibt beim Wechsel zu nicht bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', commentStructure('Spiegel gesprungen'))),
  scenario('comment-too-long', 'Kommentar zu lang', ({ checkBackend }) => {
    checkBackend?.replaceStructure('demo-check', commentStructure(null));
    checkBackend?.failRatingNoteWith(422, 'REASON_TOO_LONG');
  }),
  scenario('rating-everything-ok', 'Alles ok', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('above-quantity', 'Wert über Menge', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('below-values', 'Menge unter Bewertung', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, units: [{ ...overviewBase.units[0], items: [{ ...overviewBase.units[0].items[0], quantity: 2, ratings: [{ qualityElementType: 'bestückt', value: 3, state: 'RATED' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] }] }] })),
  scenario('completed', 'Abgeschlossen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, state: 'COMPLETED' })),
  scenario('completed-during-entry', 'Prüfung währenddessen abgeschlossen', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('direct-completed', 'Abgeschlossene Prüfung zeigt Lesemodus', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', { ...overviewBase, state: 'COMPLETED', completedAt: releasedAt })),
  scenario('server-error', '503', ({ checkBackend }) => checkBackend?.failCheckWith(503, 'SERVICE_UNAVAILABLE')),
  scenario('save-error', '503 beim Speichern', ({ checkBackend }) => { checkBackend?.replaceStructure('demo-check', overviewBase); checkBackend?.failEntryWith(503, 'SERVICE_UNAVAILABLE'); }),
  scenario('pending', 'Wartezustand', ({ checkBackend }) => { if (checkBackend) { checkBackend.delayMs = 1200; checkBackend.replaceStructure('demo-check', overviewBase); } }),
  scenario('unsent-three', 'Offen mit ungesendeten Änderungen (3)', ({ checkBackend, draftStore }) => { checkBackend?.replaceStructure('demo-check', overviewBase); seedLocalDrafts(draftStore, 3); checkBackend?.failEntryWith(503, 'SERVICE_UNAVAILABLE', 3); }),
  scenario('offline', 'Offline', ({ checkBackend, draftStore }) => { checkBackend?.replaceStructure('demo-check', overviewBase); seedLocalDrafts(draftStore, 1); checkBackend?.failEntryWith(0, 'BACKEND_UNREACHABLE'); }),
  scenario('session-expired', 'Sitzung abgelaufen', ({ checkBackend, draftStore }) => { checkBackend?.replaceStructure('demo-check', overviewBase); seedLocalDrafts(draftStore, 1); checkBackend?.failEntryWith(401, 'SESSION_EXPIRED'); }),
  scenario('rejected', 'Abgelehnt', ({ checkBackend, draftStore }) => { checkBackend?.replaceStructure('demo-check', overviewBase); seedLocalDrafts(draftStore, 1); checkBackend?.failEntryWith(422, 'VALIDATION_FAILED'); }),
  scenario('completed-three', 'Abgeschlossen währenddessen (3 verworfen)', ({ checkBackend, draftStore }) => { checkBackend?.replaceStructure('demo-check', overviewBase); seedLocalDrafts(draftStore, 3); checkBackend?.failEntryWith(409, 'CHECK_COMPLETED'); }),
  scenario('no-local-storage', 'Kein lokaler Speicher', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', overviewBase)),
  scenario('resume-local', 'Wiederaufnahme mit lokalen Werten', ({ checkBackend, draftStore }) => { checkBackend?.replaceStructure('demo-check', overviewBase); seedLocalDrafts(draftStore, 1); checkBackend?.failEntryWith(503, 'SERVICE_UNAVAILABLE'); }),
];

function seedLocalDrafts(store: LocalDraftStore | undefined, count: number): void {
  if (!store) return;
  for (let index = 0; index < count; index += 1) {
    const quality = index === 0 ? 'bestückt' : index === 1 ? 'geleert' : 'sauber';
    void store.put({ id: `local-${index}`, client: 'Demo', check: 'demo-check', username: 'sandbox', unit: 'WC 2', item: 'Mülleimer',
      quality, kind: 'rating', value: index + 1, enteredAt: index + 1 });
  }
}
export const checkSummaryScenarios = [
  scenario('excluded-unit-summary', 'Prüfobjekt vollständig nicht bewertet', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...overviewBase, summary: { ...overviewBase.summary, rated: 2, missing: 1, excludedUnits: 1, excludedUnitNames: ['WC 2'], missingRatings: overviewBase.summary.missingRatings.slice(2) },
    units: [{ ...overviewBase.units[0], reason: 'Wiederverschmutzung', items: [{ ...overviewBase.units[0].items[0], quantity: null, ratings: overviewBase.units[0].items[0].ratings.map((rating) => ({ ...rating, value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT', state: 'REASONED' })) }] }, overviewBase.units[1]],
  })),
  scenario('no-missing', 'Ohne Lücken', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
     ...overviewBase, summary: { ...overviewBase.summary, rated: 3, recorded: 3, missing: 0, missingRatings: [] },
  })),
  scenario('with-comments', 'Mit Kommentaren', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
    ...commentStructure('Spiegel gesprungen'), summary: { ...overviewBase.summary, rated: 1, missing: 0, recorded: 1, missingRatings: [] },
  })),
  scenario('with-missing', 'Mit Lücken', ({ checkBackend }) => checkBackend?.replaceStructure('demo-check', {
      ...overviewBase, summary: { ...overviewBase.summary, missing: 4, reasonedItems: 2,
      missingRatings: Array.from({ length: 4 }, (_, index) => ({ unit: index < 3 ? 'WC 2' : 'Flur EG', checkElementType: index < 3 ? 'Mülleimer' : 'Boden', qualityElementType: `Merkmal ${index + 1}` })) },
  })),
];
export const newCheckScenarios = [
  scenario('two', 'Zwei freigegebene Prüfprofile', ({ checkBackend }) => checkBackend?.replace([
    { name: 'Standard', releaseNumber: 3, releasedAt }, { name: 'Küche', releaseNumber: 1, releasedAt }])),
  scenario('one', 'Ein freigegebenes Prüfprofil', ({ checkBackend }) => checkBackend?.replace([{ name: 'Standard', releaseNumber: 1, releasedAt }])),
  scenario('many', '30 freigegebene Prüfprofile', ({ checkBackend }) => checkBackend?.replace(Array.from({ length: 30 }, (_, index) => (
    { name: `Prüfprofil ${index + 1}`, releaseNumber: index + 1, releasedAt })))),
  scenario('long', 'Name mit 100 Zeichen', ({ checkBackend }) => checkBackend?.replace([{ name: 'x'.repeat(100), releaseNumber: 12, releasedAt }])),
  scenario('empty-inspector', 'Kein Prüfprofil freigegeben (Prüfer)'),
  scenario('empty-manager', 'Kein Prüfprofil freigegeben (Manager)'),
  scenario('load-error', 'Ladefehler (503)', ({ checkBackend }) => checkBackend?.failWith(503)),
  scenario('begin-error', 'Fehler beim Beginnen', ({ checkBackend }) => { checkBackend?.replace([{ name: 'Küche', releaseNumber: 1, releasedAt }]); checkBackend?.failCheckWith(409, 'PROFILE_NOT_RELEASED'); }),
  scenario('slow', 'Wartezustand', ({ checkBackend }) => { if (checkBackend) checkBackend.delayMs = 1200; }),
  scenario('forbidden', 'Keine Berechtigung'),
  scenario('not-found', 'Mandant nicht gefunden'),
];

function checkMembership(s: Scenario): ChecksDeps['membership'] {
  return s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'member';
}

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
export const profileRenameScenarios = [
  scenario('standard', 'Standard', ({ profileBackend }) => profileBackend?.replace(['Standard', 'Küche'])),
  scenario('case-change', 'Schreibweise ändern', ({ profileBackend }) => profileBackend?.replace(['Standard'])),
  scenario('duplicate-rename', 'Duplikat', ({ profileBackend }) => profileBackend?.replace(['Standard', 'Küche'])),
  scenario('version-conflict', 'VERSION_CONFLICT', ({ profileBackend }) => profileBackend?.replace(['Standard'])),
  scenario('profile-not-found', 'Prüfprofil nicht gefunden'),
  scenario('not-found', 'Mandant nicht gefunden'),
  scenario('forbidden', 'Prüfer'),
  scenario('server-error', '503', ({ profileBackend }) => profileBackend?.setFailures({ rename: 503 })),
];
export const profileDetailScenarios = [
  scenario('empty', 'Leer', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes([]); }),
  scenario('list', 'Liste', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['Sauberkeit', 'Ähre']); }),
  scenario('many', '200 Einträge', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(Array.from({ length: 200 }, (_, index) => `Merkmaltyp ${index + 1}`)); }),
  scenario('duplicate', 'Duplikat', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.setDuplicateQualityType(true); }),
  scenario('profile-not-found', 'Prüfprofil nicht gefunden', ({ profileBackend }) => { profileBackend?.replace([]); }),
  scenario('release-not-released', 'Nicht freigegeben', ({ profileBackend }) => profileBackend?.replace(['Standard'])),
  scenario('release-released', 'Freigegeben', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']);
    profileBackend?.setCurrentRelease('Standard', { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
  }),
  scenario('release-schema-changed', 'Prüfschema geändert', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setCurrentRelease('Standard', { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
    profileBackend?.setReleaseChanges('Standard', true, false);
  }),
  scenario('release-profile-changed', 'Prüfprofil geändert', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setCurrentRelease('Standard', { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
    profileBackend?.setReleaseChanges('Standard', false, true);
  }),
  scenario('release-both-changed', 'Prüfschema und Prüfprofil geändert', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setCurrentRelease('Standard', { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
    profileBackend?.setReleaseChanges('Standard', true, true);
  }),
  scenario('release-unchanged', 'Keine Änderungen', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setCurrentRelease('Standard', { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
    profileBackend?.setReleaseChanges('Standard', false, false);
  }),
  scenario('release-dialog', 'Freigabedialog', ({ profileBackend }) => profileBackend?.replace(['Standard'])),
  scenario('release-conflict', 'Freigabekonflikt', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setReleaseFailure({ status: 409, code: 'RELEASE_CONFLICT' });
  }),
  scenario('release-nothing-to-release', 'Keine Änderungen beim Freigeben', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setCurrentRelease('Standard', { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
    profileBackend?.setReleaseChanges('Standard', true, true); profileBackend?.setReleaseFailure({ status: 409, code: 'NOTHING_TO_RELEASE' });
  }),
  scenario('release-draft-changed', 'Entwurf inzwischen geändert', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setCurrentRelease('Standard', { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
    profileBackend?.setReleaseChanges('Standard', true, false); profileBackend?.changeDraftBeforeNextRelease();
  }),
  scenario('release-not-found', 'Prüfprofil beim Freigeben nicht gefunden', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setReleaseFailure({ status: 404, code: 'PROFILE_NOT_FOUND' });
  }),
  scenario('release-server-error', '503 beim Freigeben', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']); profileBackend?.setReleaseFailure({ status: 503, code: 'SERVICE_UNAVAILABLE' });
  }),
  scenario('server-error', '503', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.setQualityFailures({ list: 503 }); }),
  scenario('slow', 'Wartezustand', ({ profileBackend }) => { profileBackend?.replace(['Standard']); if (profileBackend) profileBackend.delayMs = 1200; }),
  scenario('forbidden', 'Prüfer', ({ profileBackend }) => profileBackend?.replace(['Standard'])),
  scenario('matrix', 'Matrix', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei', 'sichtbar sauber']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }, { checkElementType: 'Geruch', unit: '', selected: ['krümelfrei'] }] }, { name: 'Flur', rows: [] }]); }),
  scenario('matrix-no-categories', 'Keine Kategorien', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.replaceMatrix([]); }),
  scenario('matrix-no-rows', 'Keine Prüfmerkmaltypen zugeordnet', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [] }]); }),
  scenario('matrix-no-quality-types', 'Keine Qualitätsmerkmaltypen', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes([]); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }]); }),
  scenario('matrix-conflict-409', '409 Konflikt', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }]); profileBackend?.setElementFailure({ status: 409, code: 'QUALITY_ELEMENT_ALREADY_EXISTS' }); }),
  scenario('matrix-conflict-404', '404 nicht mehr vorhanden', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: ['krümelfrei'] }] }]); profileBackend?.setElementFailure({ status: 404, code: 'QUALITY_ELEMENT_NOT_FOUND' }); }),
  scenario('matrix-conflict-422', '422 Matrix geändert', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }]); profileBackend?.setElementFailure({ status: 422, code: 'VALIDATION_FAILED', field: 'checkElementType', fieldCode: 'CATEGORY_TYPE_UNKNOWN' }); }),
  scenario('matrix-server-error', '503 beim Speichern', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }]); profileBackend?.setElementFailure({ status: 503, code: 'SERVICE_UNAVAILABLE' }); }),
  scenario('matrix-slow', 'Matrix Wartezustand', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }]); if (profileBackend) profileBackend.elementDelayMs = 1200; }),
  scenario('required-ratings-loading', 'Notwendige Bewertungen laden', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['sichtbar sauber']); profileBackend?.replaceRequiredRatings({ profile: { name: 'Standard' }, total: 0, groups: [], uncoveredUnitsUnderTest: [] }); if (profileBackend) profileBackend.requiredRatingsDelayMs = 1200; }),
  scenario('required-ratings-empty', 'Keine Qualitätsmerkmale', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['sichtbar sauber']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'm²', selected: [] }] }]); profileBackend?.replaceRequiredRatings({ profile: { name: 'Standard' }, total: 0, groups: [], uncoveredUnitsUnderTest: [{ name: 'WC', category: 'Sanitär' }] }); }),
  scenario('required-ratings-no-units', 'Keine Prüfobjekte', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['sichtbar sauber']); profileBackend?.replaceMatrix([]); profileBackend?.replaceRequiredRatings({ profile: { name: 'Standard' }, total: 0, groups: [], uncoveredUnitsUnderTest: [] }); }),
  scenario('required-ratings-preview', 'Gruppierte Bewertungen und nicht abgedeckte Prüfobjekte', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['sichtbar sauber']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'm²', selected: ['sichtbar sauber'] }] }]); profileBackend?.replaceRequiredRatings({ profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: 'm²', qualityElementType: 'sichtbar sauber', defaultQuantity: 12 }] }], uncoveredUnitsUnderTest: [{ name: 'Ähre', category: 'Leer' }] }); }),
  scenario('required-ratings-decimal-preview', 'Vorschau mit Dezimalwert', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['sichtbar sauber']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'm²', selected: ['sichtbar sauber'] }] }]); profileBackend?.replaceRequiredRatings({ profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: 'm²', qualityElementType: 'sichtbar sauber', defaultQuantity: 12.5 }] }], uncoveredUnitsUnderTest: [] }); }),
  scenario('required-ratings-covered', 'Alle abgedeckt', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['sichtbar sauber']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'm²', selected: ['sichtbar sauber'] }] }]); profileBackend?.replaceRequiredRatings({ profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: 'm²', qualityElementType: 'sichtbar sauber', defaultQuantity: null }] }], uncoveredUnitsUnderTest: [] }); }),
  scenario('required-ratings-server-error', 'Vorschau 503', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.setRequiredRatingsFailure({ status: 503, code: 'SERVICE_UNAVAILABLE' }); }),
  scenario('required-ratings-profile-not-found', 'Vorschau 404', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.setRequiredRatingsFailure({ status: 404, code: 'PROFILE_NOT_FOUND' }); }),
  scenario('required-ratings-forbidden', 'Vorschau Forbidden', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.setRequiredRatingsFailure({ status: 403, code: 'FORBIDDEN' }); }),
  scenario('delete-type-dialog', 'Qualitätsmerkmaltyp löschen', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); }),
  scenario('delete-type-blocked', 'Löschen durch Qualitätsmerkmal blockiert', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['Sauberkeit']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'm²', selected: ['Sauberkeit'] }] }]); }),
  scenario('delete-type-not-found', 'Qualitätsmerkmaltyp beim Löschen nicht gefunden', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.setQualityFailures({ delete: 404 }); }),
  scenario('delete-profile-counts', 'Prüfprofil löschen mit Anzahlen', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['Sauberkeit', 'Geruch']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Oberfläche', unit: '', selected: ['Sauberkeit', 'Geruch'] }] }]); }),
  scenario('delete-profile-released', 'Freigegebenes Prüfprofil: Hinweis statt Löschen', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']);
    profileBackend?.replaceQualityTypes(['Sauberkeit', 'Geruch']);
    profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Oberfläche', unit: '', selected: ['Sauberkeit', 'Geruch'] }] }]);
    profileBackend?.setCurrentRelease('Standard', { releaseNumber: 2, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
  }),
  scenario('delete-profile-released-meanwhile', 'Löschen abgelehnt: inzwischen freigegeben', ({ profileBackend }) => {
    profileBackend?.replace(['Standard']);
    profileBackend?.replaceQualityTypes(['Sauberkeit']);
    profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Oberfläche', unit: '', selected: ['Sauberkeit'] }] }]);
    profileBackend?.releaseDuringNextDeleteRequest();
  }),
  scenario('delete-profile-singular', 'Prüfprofil löschen mit Einzahl', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['Sauberkeit']); profileBackend?.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Oberfläche', unit: '', selected: ['Sauberkeit'] }] }]); }),
  scenario('delete-profile-empty', 'Prüfprofil löschen ohne Daten', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes([]); profileBackend?.replaceMatrix([]); }),
  scenario('delete-profile-not-found', 'Prüfprofil beim Löschen nicht gefunden', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes([]); profileBackend?.setFailures({ delete: 404 }); }),
  scenario('delete-profile-server-error', '503 beim Prüfprofil löschen', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes([]); profileBackend?.setFailures({ delete: 503 }); }),
];
export const qualityElementTypeRenameScenarios = [
  scenario('standard', 'Standard', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei', 'sauber']); }),
  scenario('case-change', 'Schreibweise ändern', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); }),
  scenario('duplicate-rename', 'Duplikat', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei', 'sauber']); }),
  scenario('version-conflict', 'VERSION_CONFLICT', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); }),
  scenario('type-not-found', 'Qualitätsmerkmaltyp nicht gefunden', ({ profileBackend }) => { profileBackend?.replace(['Standard']); }),
  scenario('profile-not-found', 'Prüfprofil nicht gefunden', ({ profileBackend }) => profileBackend?.replace([])),
  scenario('not-found', 'Mandant nicht gefunden'), scenario('forbidden', 'Prüfer'),
  scenario('server-error', '503', ({ profileBackend }) => { profileBackend?.replace(['Standard']); profileBackend?.replaceQualityTypes(['krümelfrei']); profileBackend?.setQualityFailures({ rename: 503 }); }),
];
export const associateScenarios = [
  scenario('associates-empty', 'Keine Zugehörigen'),
  scenario('associates-list', 'Zugehörige vorhanden'),
  scenario('associates-revoke-incomplete', 'Entzug: Teilausfall'),
  scenario('associates-revoke-manager-conflict', 'Entzug: Managerkonflikt'),
];
export const inspectorScenarios = [
  scenario('inspectors-no-associates', 'Keine Zugehörigen'),
  scenario('inspectors-all-assigned', 'Alle Zugehörigen sind Prüfer'),
  scenario('inspectors-associate-required', 'Zugehörigkeit erforderlich'),
];
const sampleAssignments: CategoryTypeAssignment[] = [
  { name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 },
  { name: 'Sicherheit', unit: 'm²', importance: 8, level: 2, version: 1 },
];
export const categoryDetailScenarios = [
  scenario('empty', 'Leer', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit', 'Sicherheit'], 'Stück'); }),
  scenario('two-assignments', 'Zwei Zuordnungen', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit', 'Sicherheit', 'Temperatur'], 'Stück'); backend.replaceCategoryTypes(sampleAssignments); }),
  scenario('no-types', 'Keine Prüfmerkmaltypen im Mandanten', ({ backend }) => backend.replace(['Sanitär'])),
  scenario('already-assigned', '409 bereits zugeordnet', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.setFailures({ assignCategoryType: 409 }); }),
  scenario('unknown-type', '422 unbekannter Typ', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.setFailures({ assignCategoryType: 422 }); }),
  scenario('importance-required', '422 Gewichtung Pflicht', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); }),
  scenario('importance-range', '422 Gewichtungsbereich', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.setCategoryTypeFailure({ status: 422, code: 'VALIDATION_FAILED', field: 'importance', fieldCode: 'IMPORTANCE_OUT_OF_RANGE' }); }),
  scenario('level-required', '422 Ebene Pflicht', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); }),
  scenario('level-range', '422 Ebenenbereich', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.setCategoryTypeFailure({ status: 422, code: 'VALIDATION_FAILED', field: 'level', fieldCode: 'LEVEL_OUT_OF_RANGE' }); }),
  scenario('version-conflict', 'VERSION_CONFLICT', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setFailures({ updateCategoryType: 409 }); }),
  scenario('category-not-found', '404 Kategorie', ({ backend }) => { backend.replace(['Sanitär']); backend.setFailures({ categoryTypes: 404 }); }),
  scenario('assignment-not-found', '404 Zuordnung', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setFailures({ updateCategoryType: 404 }); }),
  scenario('server-error', '503', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.setFailures({ categoryTypes: 503 }); }),
  scenario('remove-dialog', 'Entfernungsdialog', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); }),
  scenario('remove-block-two', 'Blockade mit zwei Prüfobjekten', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryTypeRemoveConflict(['WC', 'Waschbecken']); }),
   scenario('remove-block-many', 'Blockade mit zwölf Prüfobjekten', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryTypeRemoveConflict(Array.from({ length: 10 }, (_, index) => `Prüfobjekt ${index + 1}`), 12); }),
   scenario('remove-profile-only', 'Blockade durch Prüfprofil', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryTypeProfileConflict(['Standard'], false, 2); }),
  scenario('remove-not-found', '404 Zuordnung beim Entfernen', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryTypeRemoveFailure(404); }),
  scenario('remove-server-error', '503 beim Entfernen', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryTypeRemoveFailure(503); }),
  scenario('delete-ok', 'Kategorie löschen (ohne Zuordnungen)', ({ backend }) => backend.replace(['Sanitär'])),
  scenario('delete-with-assignments', 'Kategorie löschen (mit Zuordnungen)', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit', 'Sicherheit'], 'Stück'); backend.replaceCategoryTypes(sampleAssignments); }),
  scenario('delete-block-two', 'Kategorie löschen blockiert mit zwei Prüfobjekten', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryDeleteConflict(['WC', 'Waschbecken']); }),
   scenario('delete-block-many', 'Kategorie löschen blockiert mit zwölf Prüfobjekten', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryDeleteConflict(Array.from({ length: 10 }, (_, index) => `Prüfobjekt ${index + 1}`), 12); }),
   scenario('delete-profile-mixed', 'Kategorie blockiert durch Prüfobjekt und Prüfprofil', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([sampleAssignments[0]]); backend.setCategoryProfileConflict(['Standard'], true, 2); }),
  scenario('delete-not-found', 'Kategorie löschen (404)', ({ backend }) => { backend.replace(['Sanitär']); backend.setFailures({ deleteCategory: 404 }); }),
  scenario('delete-server-error', 'Kategorie löschen (503)', ({ backend }) => { backend.replace(['Sanitär']); backend.setFailures({ deleteCategory: 503 }); }),
];
export const checkElementTypeEditScenarios = [
  scenario('standard-edit', 'Standard', ({ backend }) => backend.replaceCheckElementTypes(['Fenster'], 'Stück')),
  scenario('clear-unit', 'Einheit leeren', ({ backend }) => backend.replaceCheckElementTypes(['Fenster'], 'Stück')),
  scenario('case-edit', 'Schreibweise ändern', ({ backend }) => backend.replaceCheckElementTypes(['Büro'])),
  scenario('duplicate-edit', 'Duplikat', ({ backend }) => backend.replaceCheckElementTypes(['Fenster', 'Küche'])),
  scenario('version-edit', 'VERSION_CONFLICT', ({ backend }) => backend.replaceCheckElementTypes(['Fenster'], 'Stück')),
  scenario('type-not-found', 'Typ nicht gefunden'), scenario('not-found', 'Mandant nicht gefunden'), scenario('forbidden', 'Prüfer'),
  scenario('unit-too-long-edit', 'Einheit zu lang', ({ backend }) => backend.replaceCheckElementTypes(['Fenster'], 'Stück')),
  scenario('delete-ok', 'Prüfmerkmaltyp löschen', ({ backend }) => backend.replaceCheckElementTypes(['Fenster'], 'Stück')),
  scenario('delete-block-two', 'Löschen blockiert mit zwei Kategorien', ({ backend }) => { backend.replaceCheckElementTypes(['Fenster'], 'Stück'); backend.setCheckElementTypeDeleteConflict(['Küche', 'Sanitär']); }),
  scenario('delete-block-many', 'Löschen blockiert mit zwölf Kategorien', ({ backend }) => { backend.replaceCheckElementTypes(['Fenster'], 'Stück'); backend.setCheckElementTypeDeleteConflict(Array.from({ length: 10 }, (_, index) => `Kategorie ${index + 1}`), 12); }),
  scenario('delete-not-found', 'Prüfmerkmaltyp löschen (404)', ({ backend }) => { backend.replaceCheckElementTypes(['Fenster'], 'Stück'); backend.setFailures({ deleteCheckElementType: 404 }); }),
  scenario('delete-server-error', 'Prüfmerkmaltyp löschen (503)', ({ backend }) => { backend.replaceCheckElementTypes(['Fenster'], 'Stück'); backend.setFailures({ deleteCheckElementType: 503 }); }),
];
export const unitUnderTestScenarios = [
  scenario('empty', 'Leer', ({ backend }) => backend.replace(['Büro'])), scenario('three', '3 Einträge', ({ backend }) => { backend.replace(['Küche', 'Büro']); backend.replaceUnitsUnderTest(['Raum 1', 'Büro', 'Sanitär']); }),
  scenario('many', '200 Einträge', ({ backend }) => { backend.replace(['Büro']); backend.replaceUnitsUnderTest(Array.from({ length: 200 }, (_, i) => `Prüfobjekt ${i + 1}`)); }),
  scenario('long', 'Langer Name', ({ backend }) => { backend.replace(['Büro']); backend.replaceUnitsUnderTest(['x'.repeat(100)]); }),
  scenario('no-category', 'Keine Kategorie', ({ backend }) => backend.replace([])),
  scenario('load-error', 'Ladefehler', ({ backend }) => { backend.replace(['Büro']); backend.setFailures({ list: 503 }); }),
  scenario('forbidden', 'Prüfer', ({ backend }) => backend.replace(['Büro'])), scenario('not-found', 'Mandant nicht gefunden', ({ backend }) => backend.replace(['Büro'])),
  scenario('duplicate', 'Duplikat', ({ backend }) => { backend.replace(['Büro', 'Küche']); backend.replaceUnitsUnderTest(['Raum 1']); }),
  scenario('category-unknown', 'Kategorie unbekannt', ({ backend }) => backend.replace(['Büro'])),
];
export const unitUnderTestRenameScenarios = [
  scenario('standard', 'Standard', ({ backend }) => { backend.replace(['Büro', 'Küche']); backend.replaceUnitsUnderTest(['Raum 1']); }),
  scenario('case-change', 'Schreibweise ändern', ({ backend }) => { backend.replace(['Büro']); backend.replaceUnitsUnderTest(['Raum 1']); }),
  scenario('duplicate-rename', 'Duplikat', ({ backend }) => { backend.replace(['Büro']); backend.replaceUnitsUnderTest(['Raum 1', 'Küche']); }),
  scenario('version-conflict', 'VERSION_CONFLICT', ({ backend }) => { backend.replace(['Büro']); backend.replaceUnitsUnderTest(['Raum 1']); }),
  scenario('not-found', 'Mandant nicht gefunden'), scenario('forbidden', 'Prüfer'),
  scenario('server-error', '503', ({ backend }) => { backend.replace(['Büro']); backend.replaceUnitsUnderTest(['Raum 1']); backend.setFailures({ renameUnit: 503 }); }),
];
const sampleCheckElements = [
  { checkElementType: 'Sauberkeit', unit: 'Stück', defaultQuantity: 12, version: 0 },
  { checkElementType: 'Sicherheit', unit: 'm²', defaultQuantity: null, version: 1 },
];
export const checkElementScenarios = [
  scenario('empty', 'Leer', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); }),
  scenario('last-type', 'Letzter Typ', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); }),
  scenario('two', 'Zwei Einträge', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit', 'Sicherheit', 'Fenster'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }, { name: 'Sicherheit', unit: 'm²', importance: 8, level: 5, version: 0 }]); backend.replaceCheckElements(sampleCheckElements); }),
  scenario('decimal-create', 'Dezimalwert anlegen', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); }),
  scenario('decimal-format-error', 'Ungültiges Dezimalformat', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); }),
  scenario('no-types', 'Kategorie ohne Typen', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); }),
  scenario('all-used', 'Alle Typen verwendet', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.replaceCheckElements([{ ...sampleCheckElements[0] }]); }),
  scenario('duplicate', '409 bereits vorhanden', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.setFailures({ createCheckElement: 409 }); }),
  scenario('unknown-type', '422 Prüfmerkmaltyp', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.setFailures({ createCheckElement: 422 }); }),
  scenario('invalid-default-quantity', '422 Standardmenge', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.setCheckElementFailure({ status: 422, code: 'VALIDATION_FAILED', field: 'defaultQuantity', fieldCode: 'DEFAULT_QUANTITY_OUT_OF_RANGE' }); }),
  scenario('decimal-range-error', '422 Dezimalbereich', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.setCheckElementFailure({ status: 422, code: 'VALIDATION_FAILED', field: 'defaultQuantity', fieldCode: 'DEFAULT_QUANTITY_OUT_OF_RANGE' }); }),
  scenario('decimal-edit', 'Dezimalwert ändern', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.replaceCheckElements([{ checkElementType: 'Sauberkeit', unit: 'Stück', defaultQuantity: 12.5, version: 1 }]); }),
  scenario('version', 'VERSION_CONFLICT', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.replaceCheckElements([{ ...sampleCheckElements[0] }]); backend.setFailures({ updateCheckElement: 409 }); }),
  scenario('unit-not-found', '404 Prüfobjekt', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.setFailures({ checkElements: 404 }); }),
  scenario('element-not-found', '404 Prüfmerkmal', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.replaceCheckElements([{ ...sampleCheckElements[0] }]); backend.setFailures({ deleteCheckElement: 404 }); }),
  scenario('delete-dialog', 'Löschdialog', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.replaceCheckElements([{ ...sampleCheckElements[0] }]); }),
  scenario('forbidden', 'Prüferrolle'), scenario('not-found', 'Mandant nicht gefunden'),
  scenario('server-error', '503', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.setFailures({ checkElements: 503 }); }),
  scenario('delete-unit', 'Löschen', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceUnitsUnderTest(['WC'], 'Sanitär'); backend.replaceCheckElements([{ ...sampleCheckElements[0] }]); }),
];
export const deleteEntityScenarios = [
  scenario('delete-dialog', 'Dialog mit Zähler', ({ backend }) => { backend.replaceUnitsUnderTest(['WC']); backend.replaceCheckElements([{ checkElementType: 'Sauberkeit', unit: 'Stück', defaultQuantity: 1, version: 0 }]); }),
  scenario('delete-empty', 'Dialog ohne Prüfmerkmale', ({ backend }) => backend.replaceUnitsUnderTest(['WC'])),
  scenario('delete-blocked', 'Blockade mit zwölf Namen', ({ backend }) => { backend.replace(['Sanitär']); backend.replaceCheckElementTypes(['Sauberkeit'], 'Stück'); backend.replaceCategoryTypes([{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]); backend.setCategoryTypeRemoveConflict(Array.from({ length: 10 }, (_, index) => `Prüfobjekt ${index + 1}`), 12); }),
  scenario('delete-not-found', '404 Prüfobjekt', ({ backend }) => { backend.replaceUnitsUnderTest(['WC']); backend.setFailures({ deleteUnit: 404 }); }),
  scenario('delete-server-error', '503', ({ backend }) => { backend.replaceUnitsUnderTest(['WC']); backend.setFailures({ deleteUnit: 503 }); }),
  scenario('delete-pending', 'Langsames Löschen', ({ backend }) => { backend.replaceUnitsUnderTest(['WC']); backend.delayMs = 1200; }),
];

export const clientRenameDeleteScenarios = [
  scenario('delete-ok', 'Mandant löschen (mit Daten)', ({ backend }) => backend.replace(['Sanitär'])),
  scenario('delete-empty', 'Mandant löschen (leer)'),
  scenario('delete-singular', 'Mandant löschen (Einzahl)'),
  scenario('delete-server-error', '503 beim Löschen'),
  scenario('delete-not-found', '404 beim Löschen'),
  scenario('delete-pending', 'Langsames Löschen'),
];

export const accountMenuScenarios = [
  scenario('closed', 'Konto geschlossen'),
  scenario('open', 'Konto geöffnet'),
  scenario('password-pending', 'Passwortwechsel ausstehend (nur Abmelden)'),
  scenario('active', 'Mein Konto aktiv'),
  scenario('long-name', 'Langer Name'),
];

function AccountMenuSandbox({ scenario: current, control }: { scenario: Scenario; control: SandboxControl }) {
  const { t } = useTranslation();
  const username = current.id === 'long-name' ? 'benutzername'.repeat(12) : 'maria.muster';
  return <section className="page"><h1>{t('sandbox.accountMenu.title')}</h1><AccountMenu
    username={username}
    canOpenAccount={current.id !== 'password-pending'}
    accountActive={current.id === 'active'}
    defaultOpen={current.id === 'open' || current.id === 'password-pending' || current.id === 'active'}
    onLogout={() => control.log(t('app.logout'))}
    renderAccountLink={({ className, ariaCurrent }) => <a href="/account" className={className} aria-current={ariaCurrent}>{t('app.account')}</a>}
  /></section>;
}

function ClientRenameSandbox({ scenario: current, control }: { scenario: Scenario; control: SandboxControl }) {
  const countSets: Record<string, ClientDetail['counts']> = {
    'delete-ok': { profiles: 2, releasedProfiles: 1, categories: 5, checkElementTypes: 8, unitsUnderTest: 40, checks: 3 },
    'delete-singular': { profiles: 1, releasedProfiles: 1, categories: 1, checkElementTypes: 1, unitsUnderTest: 1, checks: 1 },
  };
  const detail: ClientDetail = { name: 'Klinik Nord', version: 1, counts: countSets[current.id] ?? {
    profiles: 0, releasedProfiles: 0, categories: 0, checkElementTypes: 0, unitsUnderTest: 0, checks: 0,
  } };
  const deps: ClientRenameDeps = {
    client: detail.name,
    load: async () => detail,
    rename: async (_client, name) => ({ name, version: 2 }),
    remove: async () => {
      if (current.id === 'delete-pending') await new Promise((resolve) => window.setTimeout(resolve, 1200));
      if (current.id === 'delete-not-found') throw new ApiError(404, 'CLIENT_NOT_FOUND');
      if (current.id === 'delete-server-error') throw new ApiError(503, 'SERVICE_UNAVAILABLE');
    },
    onRenamed: (name) => control.go('/clients', { renamed: name }),
    onDeleted: () => control.go('/clients'),
    onCancel: () => control.go('/clients'),
    useLeaveGuard: (dirty) => control.useLeaveGuard(dirty),
  };
  return <ClientRename deps={deps} />;
}

function membership(s: Scenario): CategoryCreateDeps['membership'] {
  if (s.id === 'forbidden') return 'forbidden';
  if (s.id === 'not-found') return 'not-found';
  if (s.id === 'load-error') return 'manager';
  return 'manager';
}

export const registry: SandboxEntry[] = [
  { id: 'inspectors', title: 'Prüfer', scenarios: inspectorScenarios, render: (s, control) => {
    let inspectors: InspectorList['inspectors'] = s.id === 'inspectors-all-assigned'
      ? [{ username: 'berta', role: 'INSPECTOR', manager: false }]
      : [{ username: 'anna', role: 'MANAGER', manager: true }];
    const backend: InspectorAssignmentBackend = {
      list: async (client) => ({ client: { name: client }, inspectors }),
      candidates: async () => ({ users: s.id === 'inspectors-no-associates' || s.id === 'inspectors-all-assigned' ? [] : [{ username: 'berta' }] }),
      assign: async (_client, username) => {
        if (s.id === 'inspectors-associate-required') throw new ApiError(409, 'ASSOCIATE_REQUIRED', [{ field: 'username', code: 'ASSOCIATE_REQUIRED' }]);
        inspectors = [...inspectors, { username, role: 'INSPECTOR', manager: false }];
        return { username };
      },
      revoke: async () => undefined,
    };
    return <InspectorsPage deps={{ backend, clientName: control.client, membership: 'manager' }} />;
  } },
  { id: 'associates', title: 'Zugehörige', scenarios: associateScenarios, render: (s, control) => {
    const backend = new FakeAssociateBackend();
    backend.setCandidates(['anna', 'bernd']);
    if (s.id === 'associates-list') backend.setAssociates(['anna']);
    if (s.id.startsWith('associates-revoke-')) backend.setAssociates(['anna']);
    if (s.id === 'associates-revoke-incomplete') backend.failNextRevocation(503, 'ASSIGNMENT_INCOMPLETE');
    if (s.id === 'associates-revoke-manager-conflict') backend.failNextRevocation(409, 'ASSOCIATE_VIA_MANAGER');
    return <AssociatesPage deps={{ backend, clientName: control.client }} />;
  } },
  { id: 'my-clients-associate', title: 'Meine Mandanten als Zugehöriger', scenarios: [scenario('associate', 'Zugehöriger')], render: (_s, control) => {
    const backend = new FakeMyClientsBackend();
    backend.setClients([associateClient(control.client)]);
    return <MyClientsPage deps={{ load: () => backend.list() }} />;
  } },
  { id: 'profiles', title: 'Prüfprofile', scenarios: profileScenarios, render: (_s, control) => {
    const backend = control.profileBackend ?? fallbackProfileBackend;
    const deps: ProfilesDeps = { client: control.client, canonicalClient: control.client, membership: membership(_s),
      load: (client) => backend.list(client), initialMarker: control.initialMarker, clearMarker: control.clearMarker };
    return <Profiles deps={deps} />;
  } },
  { id: 'profile-create', title: 'Prüfprofil anlegen', scenarios: profileScenarios, render: (_s, control) => {
    const backend = control.profileBackend ?? fallbackProfileBackend;
    const deps: ProfileCreateDeps = { client: control.client, canonicalClient: control.client, membership: membership(_s),
      create: (client, name) => backend.create(client, name), onCreated: (name) => control.go(`/my-clients/${encodeURIComponent(control.client)}/profiles`, { newlyCreated: name }),
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); }, useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <ProfileCreate deps={deps} />;
  } },
  { id: 'profile-rename', title: 'Prüfprofil umbenennen', scenarios: profileRenameScenarios, render: (s, control) => {
    const backend = control.profileBackend ?? fallbackProfileBackend;
    backend.replace(s.id === 'profile-not-found' ? [] : s.id === 'duplicate-rename' || s.id === 'standard' ? ['Standard', 'Küche'] : ['Standard']);
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: ProfileRenameDeps = { client: control.client, canonicalClient: control.client, membership, profile: 'Standard',
      load: (client, name) => backend.get(client, s.id === 'profile-not-found' ? 'Nicht vorhanden' : name),
      rename: (client, oldName, name, version) => {
        if (s.id === 'duplicate-rename') return backend.rename(client, oldName, 'Küche', version);
        if (s.id === 'version-conflict') backend.changeBetweenRenameRequests();
        return backend.rename(client, oldName, s.id === 'case-change' ? 'STANDARD' : name, version);
      },
      onRenamed: (name) => { control.log(`Umbenannt: ${name}`); control.go(`/my-clients/${encodeURIComponent(control.client)}/profiles`, { renamed: name }); },
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); }, useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <ProfileRename deps={deps} />;
  } },
  { id: 'profile-detail', title: 'Prüfprofil', scenarios: profileDetailScenarios, render: (s, control) => {
    const backend = control.profileBackend ?? fallbackProfileBackend;
    const membership = s.id === 'forbidden' ? 'forbidden' : 'manager';
    const deps: ProfileDetailDeps = { client: control.client, canonicalClient: control.client, membership, profile: 'Standard',
       loadProfile: (client, profile) => backend.get(client, profile),
       loadRelease: (client, profile) => backend.currentRelease(client, profile),
       releaseProfile: (client: string, profile: string, changeToken: string) => backend.releaseProfile(client, profile, changeToken),
      load: (client, profile) => backend.listQualityTypes(client, s.id === 'profile-not-found' ? 'missing' : profile),
      loadMatrix: (client, profile) => backend.listQualityElements(client, s.id === 'profile-not-found' ? 'missing' : profile),
      loadRequiredRatings: (client, profile) => backend.listRequiredRatings(client, s.id === 'required-ratings-profile-not-found' ? 'missing' : profile),
      setElement: (client, profile, category, row, column) => backend.setQualityElement(client, profile, category, row, column),
      removeElement: (client, profile, category, row, column) => backend.removeQualityElement(client, profile, category, row, column),
       create: (client, profile, name) => backend.createQualityType(client, profile, name),
       remove: (client, profile, type) => backend.deleteQualityType(client, profile, type),
       deleteProfile: (client, profile) => backend.delete(client, profile), onDeleted: () => control.go('/profiles'), onDeleteGone: () => control.log('Prüfprofil erneut laden'),
       onGone: () => control.go('/profiles'),
      useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <ProfileDetail deps={deps} />;
  } },
  { id: 'quality-element-type-rename', title: 'Qualitätsmerkmaltyp umbenennen', scenarios: qualityElementTypeRenameScenarios, render: (s, control) => {
    const backend = control.profileBackend ?? fallbackProfileBackend;
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: QualityElementTypeRenameDeps = { client: control.client, canonicalClient: control.client, membership,
      profile: 'Standard', qualityElementType: 'krümelfrei',
      load: (client, profile, type) => backend.getQualityType(client, s.id === 'profile-not-found' ? 'missing' : profile,
        s.id === 'type-not-found' ? 'missing' : type),
      rename: (client, profile, type, name, version) => {
        if (s.id === 'duplicate-rename') return backend.renameQualityType(client, profile, type, 'sauber', version);
        if (s.id === 'version-conflict') backend.changeQualityTypeBetweenRenameRequests();
        return backend.renameQualityType(client, profile, type, s.id === 'case-change' ? 'Krümelfrei' : name, version);
      }, onRenamed: (name) => { control.log(`Umbenannt: ${name}`); control.go(`/my-clients/${encodeURIComponent(control.client)}/profiles/Standard`, { renamedType: name }); },
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); }, useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <QualityElementTypeRename deps={deps} />;
  } },
  { id: 'account-menu', title: 'Kontomenü', scenarios: accountMenuScenarios, render: (s, control) => <AccountMenuSandbox scenario={s} control={control} /> },
  { id: 'delete-entity-action', title: 'Löschaktion', scenarios: deleteEntityScenarios, render: (s, control) => <DeleteEntitySandbox scenario={s} control={control} /> },
  { id: 'client-rename-delete', title: 'Mandant löschen', scenarios: clientRenameDeleteScenarios, render: (s, control) => <ClientRenameSandbox scenario={s} control={control} /> },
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
  { id: 'category-detail', title: 'Kategorie', scenarios: categoryDetailScenarios, render: (s, control) => {
    const category = 'Sanitär';
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: CategoryDetailDeps = { client: control.client, canonicalClient: control.client, membership, category,
      load: (client, name) => control.backend.listCategoryTypes(client, s.id === 'category-not-found' ? 'missing' : name),
      loadTypes: (client) => control.backend.listCheckElementTypes(client).then((result) => {
        if (s.id === 'server-error') throw new ApiError(503, 'SERVICE_UNAVAILABLE');
        return result;
      }),
      assign: (client, name, type, importance, level) => control.backend.assignCategoryType(client, name, type, importance, level),
      update: (client, name, type, values, version) => control.backend.updateCategoryType(client, name, type, values, version),
       remove: (client, name, type) => control.backend.deleteCategoryType(client, name, type),
       deleteCategory: (client, name) => control.backend.deleteCategory(client, name),
       onRename: () => control.go('/rename'), onBack: () => control.go('/categories'), onDeleted: () => control.go('/categories'), onGone: () => control.log('Kategorie erneut laden') };
    return <CategoryDetail deps={deps} />;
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
  { id: 'check-element-type-edit', title: 'Prüfmerkmaltyp ändern', scenarios: checkElementTypeEditScenarios, render: (s, control) => {
    const backend = control.backend; const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: CheckElementTypeEditDeps = { client: control.client, canonicalClient: control.client, membership, type: 'Fenster',
      loadType: (client, type) => backend.getCheckElementType(client, s.id === 'type-not-found' ? 'missing' : type),
      updateType: (client, type, value) => { if (s.id === 'duplicate-edit') return backend.updateCheckElementType(client, type, { ...value, name: 'Küche' });
        if (s.id === 'version-edit') backend.changeCheckElementTypeBetweenRequests(type);
        if (s.id === 'case-edit') return backend.updateCheckElementType(client, type, { ...value, name: 'FENSTER' });
        if (s.id === 'unit-too-long-edit') return backend.updateCheckElementType(client, type, { ...value, unit: 'x'.repeat(21) });
        if (s.id === 'clear-unit') return backend.updateCheckElementType(client, type, { ...value, unit: '' });
        return backend.updateCheckElementType(client, type, value); },
       deleteType: (client, type) => backend.deleteCheckElementType(client, type),
       onDeleted: () => control.go(`/my-clients/${encodeURIComponent(control.client)}/check-element-types`), onGone: () => control.log('Prüfmerkmaltyp erneut laden'),
       onUpdated: (name) => { control.log(`Geändert: ${name}`); control.go(`/my-clients/${encodeURIComponent(control.client)}/check-element-types`, { changed: name }); },
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); }, useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <CheckElementTypeEdit deps={deps} />;
  } },
  { id: 'units-under-test', title: 'Prüfobjekte', scenarios: unitUnderTestScenarios, render: (s, control) => {
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: UnitsUnderTestDeps = { client: control.client, canonicalClient: control.client, membership,
      load: (client) => control.backend.listUnitsUnderTest(client), initialMarker: control.initialMarker, clearMarker: control.clearMarker };
    return <UnitsUnderTest deps={deps} />;
  } },
  { id: 'unit-under-test-create', title: 'Prüfobjekt anlegen', scenarios: unitUnderTestScenarios, render: (s, control) => {
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: UnitUnderTestCreateDeps = { client: control.client, canonicalClient: control.client, membership,
      loadCategories: async (client) => ({ client: { name: client }, categories: (await control.backend.list(client)).categories }),
      create: (client, name, category) => control.backend.createUnitUnderTest(client, name, category),
      onCreated: (name) => { control.log(`Angelegt: ${name}`); control.go(`/my-clients/${encodeURIComponent(control.client)}/units-under-test`, { newlyCreated: name }); },
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); }, useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <UnitUnderTestCreate deps={deps} />;
  } },
  { id: 'unit-under-test-rename', title: 'Prüfobjekt umbenennen', scenarios: unitUnderTestRenameScenarios, render: (s, control) => {
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: UnitUnderTestRenameDeps = { client: control.client, canonicalClient: control.client, membership, unit: 'Raum 1',
      load: (client, unit) => control.backend.getUnitUnderTest(client, unit),
      rename: (client, oldName, name, version) => { if (s.id === 'duplicate-rename') return control.backend.renameUnitUnderTest(client, oldName, 'Küche', version);
        if (s.id === 'version-conflict') control.backend.changeUnitUnderTestBetweenRequests(oldName);
        return control.backend.renameUnitUnderTest(client, oldName, s.id === 'case-change' ? 'RAUM 1' : name, version); },
      onRenamed: (name) => { control.log(`Umbenannt: ${name}`); control.go(`/my-clients/${encodeURIComponent(control.client)}/units-under-test`, { renamed: name }); },
      onCancel: () => { control.log('Abbrechen'); control.openDiscard(); }, useLeaveGuard: (dirty) => control.useLeaveGuard(dirty) };
    return <UnitUnderTestRename deps={deps} />;
  } },
  { id: 'unit-under-test-detail', title: 'Prüfobjekt', scenarios: checkElementScenarios, render: (s, control) => {
    const backend = control.backend; const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'not-found' ? 'not-found' : 'manager';
    const deps: UnitUnderTestDetailDeps = { client: control.client, canonicalClient: control.client, membership, unit: 'WC',
      load: (client, unit) => backend.listCheckElements(client, s.id === 'unit-not-found' ? 'missing' : unit),
      loadTypes: (client, category) => backend.listCategoryTypeAssignments(client, category),
      create: (client, unit, type, value) => backend.createCheckElement(client, unit, type, value),
      updateDefaultQuantity: (client, unit, type, value, version) => backend.updateCheckElementDefaultQuantity(client, unit, type, value, version),
      remove: (client, unit, type) => backend.deleteCheckElement(client, unit, type),
      deleteUnit: (client, unit) => backend.deleteUnitUnderTest(client, unit),
      onRename: () => control.go('/rename'), onBack: () => control.go('/units-under-test'),
      onDeleted: () => control.go('/units-under-test'), onGone: () => control.log('Prüfobjekt erneut laden') };
    return <UnitUnderTestDetail deps={deps} />;
  } },
  { id: 'checks', title: 'Prüfungen', scenarios: checksScenarios, render: (s, control) => {
    const backend = control.checkBackend ?? fallbackCheckBackend;
    const deps: ChecksDeps = { client: control.client, canonicalClient: control.client, membership: checkMembership(s),
      role: s.id === 'manager' ? 'MANAGER' : 'INSPECTOR', load: (client) => backend.listChecks(client), loadStructure: (client, check) => backend.getStructure(client, check) };
    return <Checks deps={deps} />;
  } },
  { id: 'check-overview', title: 'Prüfung', scenarios: checkOverviewScenarios, render: (s, control) => {
    const backend = control.checkBackend ?? fallbackCheckBackend;
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'client-not-found' ? 'not-found' : 'member';
    const deps: CheckOverviewDeps = { client: control.client, canonicalClient: control.client, check: 'demo-check', membership,
      role: ['manager', 'completed-manager', 'delete-dialog-manager', 'delete-completed-manager'].includes(s.id) ? 'MANAGER' : 'INSPECTOR', load: (client, check) => backend.getStructure(client, check),
      reopen: (client, check) => backend.reopen(client, check), setUnitReason: (client, check, unit, reason) => backend.saveUnitReason(client, check, unit, reason),
      remove: (client, check) => backend.delete(client, check) };
    return <CheckOverview deps={deps} />;
  } },
  { id: 'check-summary', title: 'Prüfung abschließen', scenarios: checkSummaryScenarios, render: (s, control) => {
    const backend = control.checkBackend ?? fallbackCheckBackend;
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'client-not-found' ? 'not-found' : 'member';
    const deps: CheckSummaryDeps = { client: control.client, canonicalClient: control.client, check: 'demo-check', membership,
      role: s.id === 'manager' ? 'MANAGER' : 'INSPECTOR', load: (client, check) => backend.getStructure(client, check),
      complete: (client, check) => backend.complete(client, check) };
    return <CheckSummary deps={deps} />;
  } },
  { id: 'check-capture', title: 'Erfassung', scenarios: checkCaptureScenarios, render: (s, control) => {
    const backend = control.checkBackend ?? fallbackCheckBackend;
    const draftStore = control.draftStore ?? new MemoryDraftStore();
    if (s.id === 'completed-during-entry') backend.completeBeforeNextEntryWrite();
    const membership = s.id === 'forbidden' ? 'forbidden' : s.id === 'client-not-found' ? 'not-found' : 'member';
      const deps: CheckCaptureDeps = { client: control.client, canonicalClient: control.client, check: 'demo-check', unit: 'WC 2', item: 'Mülleimer', membership,
        username: s.id === 'no-local-storage' ? undefined : 'sandbox', draftStore, persistentDrafts: s.id !== 'no-local-storage',
      load: (client, check) => backend.getStructure(client, check), saveQuantity: (client, check, unit, item, quantity) => backend.saveQuantity(client, check, unit, item, quantity),
        saveRating: (client, check, unit, item, quality, value) => backend.saveRating(client, check, unit, item, quality, value),
      saveRatingNote: (client, check, unit, item, quality, note) => backend.saveRatingNote(client, check, unit, item, quality, note),
        saveUnitReason: (client, check, unit, reason) => backend.saveUnitReason(client, check, unit, reason),
       saveRatings: (client, check, unit, item, values) => backend.saveRatings(client, check, unit, item, values),
       saveReason: (client, check, unit, item, reason) => backend.saveReason(client, check, unit, item, reason) };
     return <CheckCaptureScenarioView deps={deps} directCompleted={s.id === 'direct-completed' || s.id === 'completed'} />;
  } },
  { id: 'new-check', title: 'Neue Prüfung', scenarios: newCheckScenarios, render: (s, control) => {
    const backend = control.checkBackend ?? fallbackCheckBackend;
    const deps: NewCheckDeps = { client: control.client, canonicalClient: control.client, membership: checkMembership(s),
      role: s.id === 'empty-manager' ? 'MANAGER' : 'INSPECTOR', load: (client) => backend.listCheckable(client),
      create: (client, id, profile) => backend.createCheck(client, id, profile), newId: () => 'test-check-id' };
    return <NewCheck deps={deps} />;
  } },
];

const fallbackProfileBackend = new FakeProfileBackend();
const fallbackCheckBackend = new FakeCheckBackend();

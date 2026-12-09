import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { CategoryTypeAssignment } from '../../api/categoryTypes';
import type { CheckElementTypeSummary } from '../../api/checkElementTypes';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { CategoryTypesSection, type CategoryTypesSectionDeps } from './CategoryTypesSection';

const assignments: CategoryTypeAssignment[] = [
  { name: 'Zebra', unit: 'Stück', importance: 5, version: 0 },
  { name: 'Ähre', unit: 'm²', importance: 8, version: 1 },
];
const types: CheckElementTypeSummary[] = [
  { name: 'Büro', unit: 'Stück', version: 0 }, { name: 'Zebra', unit: 'Stück', version: 0 }, { name: 'Ähre', unit: 'm²', version: 0 },
];

function makeDeps(items: CategoryTypeAssignment[] = [], available = types) {
  const backend = new FakeCategoryBackend(['Sanitär']);
  backend.replaceCheckElementTypes(available.map(({ name }) => name), available[0]?.unit ?? null);
  backend.replaceCategoryTypes(items);
  let current = [...items];
  const onChanged = vi.fn((next: CategoryTypeAssignment[]) => { current = [...next]; });
  const deps: CategoryTypesSectionDeps = {
    client: 'Acme', canonicalClient: 'Acme', category: 'Sanitär', categoryName: 'Sanitär', assignments: current, types: available,
    load: async (client, category) => backend.listCategoryTypes(client, category),
    loadTypes: async () => ({ client: { name: 'Acme' }, checkElementTypes: available }),
    assign: (client, category, name, importance) => backend.assignCategoryType(client, category, name, importance),
    updateImportance: (client, category, name, importance, version) => backend.updateCategoryTypeImportance(client, category, name, importance, version),
    remove: (client, category, name) => backend.deleteCategoryType(client, category, name),
    onChanged, onReload: vi.fn(), typePath: '/my-clients/Acme/check-element-types',
  };
  return { deps, backend, onChanged };
}

function renderSection(deps: CategoryTypesSectionDeps) {
  return renderWithI18n(<MemoryRouter><CategoryTypesSection deps={deps} /></MemoryRouter>);
}

afterEach(() => vi.restoreAllMocks());

describe('CategoryTypesSection', () => {
  it('Liste alphabetisch, Leerzustände', async () => {
    const { container, unmount } = renderSection(makeDeps(assignments).deps);
    const list = await screen.findByRole('list');
    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      expect.stringContaining('Ähre (m²)'), expect.stringContaining('Zebra (Stück)'),
    ]);
    expect(screen.getByRole('heading', { name: 'Prüfmerkmaltypen (2)' })).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\b(?:id|version)\b/i);
    expect(await runAxe(container)).toEqual([]);
    unmount();

    renderSection(makeDeps([], []).deps);
    expect(screen.getByRole('status')).toHaveTextContent('Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.');
    expect(screen.getByRole('status')).toHaveTextContent('Legen Sie zuerst einen Prüfmerkmaltyp an.');
  });

  it('zuordnen, Neu-Marker, Fokus', async () => {
    const user = userEvent.setup();
    const { deps, onChanged } = makeDeps([], [{ name: 'Sauberkeit', unit: 'Stück', version: 0 }]);
    renderSection(deps);
    const type = screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(type, 'Sau');
    await user.keyboard('{ArrowDown}{Enter}');
    await user.type(screen.getByRole('spinbutton', { name: 'Gewichtung' }), '5');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' }));
    await waitFor(() => expect(type).toHaveFocus());
    expect(screen.getByText('Sauberkeit (Stück)')).toBeInTheDocument();
    expect(screen.getByText('Neu zugeordnet')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Prüfmerkmaltypen (1)' })).toBeInTheDocument();
    expect(type).toHaveValue('');
    expect(screen.getByRole('spinbutton', { name: 'Gewichtung' })).toHaveValue(null);
    expect(onChanged).toHaveBeenCalledOnce();
  });

  it('Fokus auf erstes Fehlerfeld', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([], [{ name: 'Sauberkeit', unit: 'Stück', version: 0 }]);
    const assign = vi.fn(deps.assign);
    deps.assign = assign;
    renderSection(deps);
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' }));
    expect(await screen.findByText('Wählen Sie einen Prüfmerkmaltyp.')).toBeInTheDocument();
    expect(screen.getByText('Geben Sie eine Gewichtung an.')).toBeInTheDocument();
    const type = screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await waitFor(() => expect(type).toHaveFocus());
    expect(type).toHaveAttribute('aria-invalid', 'true');
    expect(assign).not.toHaveBeenCalled();
    await user.type(type, 'S'); await user.keyboard('{ArrowDown}{Enter}');
    const importance = screen.getByRole('spinbutton', { name: 'Gewichtung' });
    await user.type(importance, '11');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' }));
    expect(await screen.findByText('Die Gewichtung muss eine ganze Zahl von 1 bis 10 sein.')).toBeInTheDocument();
    await waitFor(() => expect(importance).toHaveFocus());
    expect(importance).toHaveValue(11);
    expect(importance).toHaveAttribute('aria-describedby', expect.stringContaining('category-type-importance-error'));
    expect(backend).toBeDefined();
  });

  it('Doppelklick höchstens eine Anfrage', async () => {
    let resolve!: (value: CategoryTypeAssignment) => void;
    const { deps } = makeDeps([], [{ name: 'Sauberkeit', unit: 'Stück', version: 0 }]);
    const assign = vi.fn(() => new Promise<CategoryTypeAssignment>((done) => { resolve = done; }));
    deps.assign = assign;
    const user = userEvent.setup();
    renderSection(deps);
    const type = screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(type, 'S'); await user.keyboard('{ArrowDown}{Enter}');
    const importance = screen.getByRole('spinbutton', { name: 'Gewichtung' }); await user.type(importance, '5');
    const button = screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' });
    fireEvent.click(button); fireEvent.click(button);
    expect(assign).toHaveBeenCalledTimes(1);
    await resolve({ name: 'Sauberkeit', unit: 'Stück', importance: 5, version: 0 });
    await waitFor(() => expect(type).toHaveFocus());
  });

  it('Feldfehler für vorhanden/unbekannt', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([], [{ name: 'Sauberkeit', unit: 'Stück', version: 0 }]);
    backend.setFailures({ assignCategoryType: 409 });
    const view = renderSection(deps);
    const type = screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(type, 'S'); await user.keyboard('{ArrowDown}{Enter}');
    const importance = screen.getByRole('spinbutton', { name: 'Gewichtung' }); await user.type(importance, '5');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' }));
    expect(await screen.findByText('‚Sauberkeit‘ ist der Kategorie ‚Sanitär‘ bereits zugeordnet. Ändern Sie dort die Gewichtung.')).toBeInTheDocument();
    await waitFor(() => expect(type).toHaveFocus());
    await waitFor(() => expect(deps.onChanged).toHaveBeenLastCalledWith([expect.objectContaining({ name: 'Sauberkeit', importance: 5 })]));
    expect(await screen.findByText('Gewichtung 5')).toBeInTheDocument();

    view.unmount();
    const unknownScenario = makeDeps([], [{ name: 'Fehlerkandidat', unit: 'Stück', version: 0 }]);
    unknownScenario.backend.setFailures({ assignCategoryType: 422 });
    renderSection(unknownScenario.deps);
    const unknownType = screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(unknownType, 'Fehlerkandidat');
    await user.keyboard('{ArrowDown}{Enter}');
    await user.type(screen.getByRole('spinbutton', { name: 'Gewichtung' }), '5');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' }));
    expect(await screen.findByText('Dieser Prüfmerkmaltyp existiert nicht mehr.')).toBeInTheDocument();
    await waitFor(() => expect(unknownType).toHaveFocus());
  });

  it('ändert, bricht ab und fokussiert zurück', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([assignments[0]]);
    renderSection(deps);
    const trigger = screen.getByRole('button', { name: 'Gewichtung von ‚Zebra‘ ändern' });
    await user.click(trigger);
    const row = within(screen.getByRole('listitem'));
    const input = row.getByRole('spinbutton', { name: 'Gewichtung' });
    await waitFor(() => expect(input).toHaveFocus());
    await user.clear(input); await user.type(input, '7');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gewichtung von ‚Zebra‘ ändern' })).toHaveFocus());
    expect(screen.getByText('Gewichtung 5')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Gewichtung von ‚Zebra‘ ändern' }));
    const updatedRow = within(screen.getByRole('listitem'));
    const edit = updatedRow.getByRole('spinbutton', { name: 'Gewichtung' }); await user.clear(edit); await user.type(edit, '7');
    await user.click(screen.getByRole('button', { name: 'Gewichtung speichern' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Gewichtung von ‚Zebra‘ ändern' })).toHaveFocus());
    expect(screen.getByText('Gewichtung 7')).toBeInTheDocument();
  });

  it('Versionskonflikt', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([assignments[0]]);
    backend.setFailures({ updateCategoryType: 409 });
    renderSection(deps);
    await user.click(screen.getByRole('button', { name: 'Gewichtung von ‚Zebra‘ ändern' }));
    const input = document.getElementById('importance-Zebra') as HTMLInputElement;
    await user.clear(input); await user.type(input, '6');
    await user.click(screen.getByRole('button', { name: 'Gewichtung speichern' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Zwischenzeitlich geändert, bitte neu laden.');
    expect(input).toHaveValue(6);
    await user.click(screen.getByRole('button', { name: 'Neu laden' }));
    await waitFor(() => expect(screen.queryByText('Zwischenzeitlich geändert, bitte neu laden.')).not.toBeInTheDocument());
  });

  it('Zuordnung nicht mehr vorhanden', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([assignments[0]]);
    backend.setFailures({ updateCategoryType: 404 });
    renderSection(deps);
    await user.click(screen.getByRole('button', { name: 'Gewichtung von ‚Zebra‘ ändern' }));
    const input = document.getElementById('importance-Zebra') as HTMLInputElement;
    await user.clear(input); await user.type(input, '6');
    await user.click(screen.getByRole('button', { name: 'Gewichtung speichern' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Zuordnung existiert nicht mehr.');
    expect(input).toHaveValue(6);
    expect(screen.getByRole('button', { name: 'Neu laden' })).toBeInTheDocument();
  });

  it('Banner bei 503', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([], [{ name: 'Sauberkeit', unit: 'Stück', version: 0 }]);
    deps.assign = vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    renderSection(deps);
    const type = screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(type, 'S'); await user.keyboard('{ArrowDown}{Enter}');
    const importance = screen.getByRole('spinbutton', { name: 'Gewichtung' }); await user.type(importance, '4');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    const button = screen.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' });
    await waitFor(() => expect(button).toHaveFocus());
    expect(type).toHaveValue('Sauberkeit (Stück)');
    expect(importance).toHaveValue(4);
  });

  it('Auslöser je Zeile mit eindeutigem Namen', async () => {
    renderSection(makeDeps(assignments).deps);
    expect(await screen.findByRole('button', { name: 'Zuordnung von ‚Ähre‘ entfernen' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' })).toBeInTheDocument();
    const row = screen.getAllByRole('listitem').find((item) => item.textContent?.includes('Zebra'))!;
    expect(within(row).getByRole('button', { name: 'Gewichtung von ‚Zebra‘ ändern' })).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' })).toHaveClass('button--danger');
  });

  it('Dialog benennt Gegenstand und Folge, Fokus auf Abbrechen, Escape, Fokusrückgabe', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([assignments[0]]);
    deps.remove = vi.fn(deps.remove);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    const showModal = vi.fn(function (this: HTMLDialogElement) { this.setAttribute('open', ''); });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    const dialog = screen.getByRole('dialog', { name: 'Zuordnung ‚Zebra‘ aus Kategorie ‚Sanitär‘ entfernen?' });
    expect(within(dialog).getByText('Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (5) geht verloren. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus());
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    expect(deps.remove).not.toHaveBeenCalled();
    await waitFor(() => expect(document.querySelector('dialog')).not.toHaveAttribute('open'));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' })).toHaveFocus());
    expect(await runAxe(document.body)).toEqual([]);
    expect(deps.remove).not.toHaveBeenCalled();
  });

  it('entfernt, aktualisiert Zähler, Fokus auf Überschrift', async () => {
    const user = userEvent.setup();
    const { deps, onChanged } = makeDeps([assignments[0]]);
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Prüfmerkmaltypen (0)' })).toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Prüfmerkmaltypen (0)' })).toHaveFocus());
    expect(onChanged).toHaveBeenLastCalledWith([]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('stellt nach erfolgreichem Dialogschließen den Fokus auf den Auslöser zurück', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([assignments[0]]);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    const cancel = screen.getByRole('button', { name: 'Abbrechen' });
    await user.click(cancel);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' })).toHaveFocus());
  });

  it('hält den Dialog bei CATEGORY_TYPE_IN_USE offen und nennt Prüfobjekte', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([assignments[0]]);
    backend.setCategoryTypeRemoveConflict(['Waschbecken', 'WC']);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    const confirm = screen.getByRole('button', { name: /^Zuordnung entfernen$/ });
    await user.click(confirm);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Die Zuordnung kann nicht entfernt werden, weil Prüfmerkmale sie noch verwenden. Betroffene Prüfobjekte (2):');
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Waschbecken', 'WC']);
    expect(alert).toHaveTextContent('Entfernen Sie zuerst diese Prüfmerkmale.');
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('button', { name: /^Zuordnung entfernen$/ })).toHaveFocus());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(confirm).toBeEnabled();
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('nennt höchstens 10 Namen und „… und n weitere“', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([assignments[0]]);
    backend.setCategoryTypeRemoveConflict(Array.from({ length: 10 }, (_, index) => `Prüfobjekt ${index + 1}`), 12);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Betroffene Prüfobjekte (12):');
    expect(within(alert).getAllByRole('listitem')).toHaveLength(10);
    expect(alert).toHaveTextContent('… und 2 weitere');
    expect(alert.querySelector('li')).toHaveAttribute('style', 'overflow-wrap: anywhere;');
  });

  it('nennt bei einer Profilblockade das Prüfprofil statt Prüfobjekte', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([assignments[0]]);
    backend.setCategoryTypeProfileConflict(['Standard']);
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Die Zuordnung kann nicht entfernt werden, weil Qualitätsmerkmale sie noch verwenden. Betroffenes Prüfprofil (1):');
    expect(within(alert).getByRole('listitem')).toHaveTextContent('Standard');
    expect(alert).toHaveTextContent('Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.');
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('erlaubt Wiederholung nach aufgelöster Blockade', async () => {
    const user = userEvent.setup();
    const { deps, backend } = makeDeps([assignments[0]]);
    backend.setCategoryTypeRemoveConflict(['WC']);
    const remove = vi.fn(async (...args: Parameters<CategoryTypesSectionDeps['remove']>) => {
      try { await backend.deleteCategoryType(...args); } catch (error) {
        if (error instanceof ApiError && error.code === 'CATEGORY_TYPE_IN_USE') {
          backend.setCategoryTypeRemoveConflict();
          throw error;
        }
        throw error;
      }
    });
    deps.remove = remove;
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    const confirm = screen.getByRole('button', { name: /^Zuordnung entfernen$/ });
    await user.click(confirm);
    expect(await screen.findByRole('alert')).toHaveTextContent('Betroffene Prüfobjekte (1):');
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(remove).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('hält den Dialog bei 404 offen', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([assignments[0]]);
    deps.remove = vi.fn().mockRejectedValue(new ApiError(404, 'CATEGORY_TYPE_NOT_FOUND'));
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Zuordnung existiert nicht mehr.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('lädt nach dem Schließen eines 404-Dialogs die Zuordnungsliste neu', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([assignments[0]]);
    deps.remove = vi.fn().mockRejectedValue(new ApiError(404, 'CATEGORY_TYPE_NOT_FOUND'));
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    const load = vi.fn(deps.load);
    deps.load = load;
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    await screen.findByRole('alert');
    await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(load).toHaveBeenCalled());
  });

  it('ruft bei fehlender Kategorie deps.onReload auf', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([assignments[0]]);
    const onReload = vi.fn();
    deps.onReload = onReload;
    deps.remove = vi.fn().mockRejectedValue(new ApiError(404, 'CATEGORY_NOT_FOUND'));
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    await waitFor(() => expect(onReload).toHaveBeenCalledOnce());
  });

  it('sendet beim Entfernen höchstens eine Anfrage', async () => {
    let resolve!: () => void;
    const { deps } = makeDeps([assignments[0]]);
    const remove = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    deps.remove = remove;
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    const confirm = screen.getByRole('button', { name: /^Zuordnung entfernen$/ });
    fireEvent.click(confirm); fireEvent.click(confirm);
    expect(remove).toHaveBeenCalledTimes(1);
    resolve();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('zeigt bei 503 eine sichere Meldung im Dialog', async () => {
    const user = userEvent.setup();
    const { deps } = makeDeps([assignments[0]]);
    deps.remove = vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Zebra‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await waitFor(() => expect(screen.getByRole('button', { name: /^Zuordnung entfernen$/ })).toHaveFocus());
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

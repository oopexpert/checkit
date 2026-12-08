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
});

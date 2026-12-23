import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { CheckElementsSection, type CheckElementsSectionDeps } from './CheckElementsSection';

const first = { checkElementType: 'Sauberkeit', unit: 'Stück', defaultQuantity: 12, version: 0 };
const second = { checkElementType: 'Sicherheit', unit: 'm²', defaultQuantity: null, version: 1 };
function makeDeps(overrides: Partial<CheckElementsSectionDeps> = {}): CheckElementsSectionDeps {
  const detail = { client: { name: 'Ähre & Co' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [] as typeof first[] };
  return { client: 'Ähre & Co', canonicalClient: 'Ähre & Co', membership: 'manager', unit: 'WC', detail,
    load: vi.fn(async () => detail), loadTypes: vi.fn(async () => [{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }, { name: 'Sicherheit', unit: 'm²', importance: 8, level: 5, version: 0 }]),
    create: vi.fn(async (_client: string, _unit: string, type: string, defaultQuantity: number | null) => ({ checkElementType: type, unit: type === 'Sauberkeit' ? 'Stück' : 'm²', defaultQuantity, version: 0 })),
    updateDefaultQuantity: vi.fn(async (_client: string, _unit: string, type: string, defaultQuantity: number | null, version: number) => ({ checkElementType: type, unit: 'Stück', defaultQuantity, version: version + 1 })),
     remove: vi.fn(async () => undefined), deleteUnit: vi.fn(async () => undefined), onChanged: vi.fn(), onReload: vi.fn(), onRename: vi.fn(), onBack: vi.fn(),
     onDeleted: vi.fn(), onGone: vi.fn(), categoryPath: '/my-clients/Acme/categories/Sanit%C3%A4r', ...overrides };
}
function rowOf(name: string): HTMLElement { return screen.getByText(name, { selector: '.entity-row__name' }).closest('li')!; }
function renderSection(deps = makeDeps()) { return { deps, ...renderWithI18n(<MemoryRouter><CheckElementsSection deps={deps} /></MemoryRouter>) }; }

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });

describe('CheckElementsSection', () => {
  it('Liste alphabetisch, Leerzustände, Hinweise mit und ohne Link', async () => {
    const empty = makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [second, first] } });
    const view = renderSection(empty);
    await waitFor(() => expect(rowOf('Sicherheit (m²)')).toHaveTextContent('ohne Standardmenge'));
    expect(rowOf('Sauberkeit (Stück)')).toHaveTextContent('Standardmenge 12');
    expect(screen.getByRole('heading', { name: 'Prüfmerkmale (2)' })).toBeInTheDocument();
    await waitFor(() => expect(empty.loadTypes).toHaveBeenCalledWith('Ähre & Co', 'Sanitär'));
    view.unmount();

    renderSection(makeDeps());
    await waitFor(() => expect(screen.getByRole('status', { name: '' })).toHaveTextContent('Dieses Prüfobjekt hat noch kein Prüfmerkmal.'));
    expect(screen.getByRole('heading', { name: 'Prüfmerkmale (0)' })).toBeInTheDocument();
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('zeigt Hinweis mit Kategorie-Link ohne Zuordnungen und blendet Formular bei vollständiger Verwendung aus', async () => {
    const noTypes = makeDeps({ loadTypes: vi.fn(async () => []) });
    const { unmount } = renderSection(noTypes);
    expect(await screen.findByText(/Dieser Kategorie sind noch keine Prüfmerkmaltypen zugeordnet/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Prüfmerkmaltypen zuordnen' })).toHaveAttribute('href', '/my-clients/Acme/categories/Sanit%C3%A4r');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    unmount();
    renderSection(makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [first, second] },
      loadTypes: vi.fn(async () => [{ name: 'Sauberkeit', unit: 'Stück', importance: 1, level: 5, version: 0 }, { name: 'Sicherheit', unit: 'm²', importance: 1, level: 5, version: 0 }]) }));
    expect(await screen.findByText('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Prüfmerkmaltypen zuordnen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('nennt im Hilfetext der Standardmenge die Nachführung aus der Prüfung, das Setzen von Hand, das Entfernen und die Abgrenzung zur Version, vor dem Feld und beim Ändern', async () => {
    const user = userEvent.setup();
    renderSection(makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [first] } }));
    const field = await screen.findByLabelText('Standardmenge (optional)');
    const expectations = ['Eine in einer Prüfung eingetragene Menge wird sofort als neue Standardmenge übernommen', 'hier lässt sie sich von Hand setzen',
      'Entfernen des Prüfmerkmals leert sie, die nächste Prüfung führt sie wieder nach', 'Die Standardmenge gehört nicht zur Version und löst keine neue Freigabe aus'];
    const hint = document.getElementById('check-element-default-quantity-hint')!;
    for (const text of expectations) expect(hint).toHaveTextContent(text);
    expect(hint.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field).toHaveAccessibleDescription(hint.textContent!);
    await user.click(screen.getByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' }));
    const editField = await screen.findByLabelText('Standardmenge (optional)', { selector: '#check-element-edit-default-quantity' });
    const editHint = document.getElementById('check-element-edit-default-quantity-hint')!;
    for (const text of expectations) expect(editHint).toHaveTextContent(text);
    expect(editHint.compareDocumentPosition(editField) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(editField).toHaveAccessibleDescription(editHint.textContent!);
  });

  it('anlegen, Neu-Marker, Fokus und genau eine Anfrage', async () => {
    const user = userEvent.setup(); const deps = makeDeps(); renderSection(deps);
    const combo = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.click(combo); await user.type(combo, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
    await user.type(screen.getByLabelText('Standardmenge (optional)'), '12');
    const create = screen.getByRole('button', { name: 'Prüfmerkmal anlegen' });
    await user.dblClick(create);
    await waitFor(() => expect(rowOf('Sauberkeit (Stück)')).toHaveTextContent('Standardmenge 12'));
    await waitFor(() => expect(screen.getByText('Neu angelegt')).toBeInTheDocument());
    await waitFor(() => expect(combo).toHaveFocus());
    expect(screen.getByRole('heading', { name: 'Prüfmerkmale (1)' })).toBeInTheDocument();
    expect(screen.getByLabelText('Standardmenge (optional)')).toHaveValue('');
    expect(deps.create).toHaveBeenCalledTimes(1);
    expect(deps.create).toHaveBeenCalledWith('Ähre & Co', 'WC', 'Sauberkeit', 12);
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('fokussiert bei letztem Typ den markierten Eintrag und blendet das Formular aus', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({
      loadTypes: vi.fn(async () => [{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }]),
    });
    renderSection(deps);
    const combo = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(combo, 'Sauberkeit');
    await user.keyboard('{ArrowDown}{Enter}');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));

    const createdItem = await screen.findByRole('listitem');
    const name = within(createdItem).getByRole('group', { name: 'Prüfmerkmal ‚Sauberkeit‘ (Stück), Neu angelegt' });
    await waitFor(() => expect(name).toHaveFocus());
    expect(name).toHaveAccessibleName('Prüfmerkmal ‚Sauberkeit‘ (Stück), Neu angelegt');
    expect(screen.queryByRole('combobox', { name: 'Prüfmerkmaltyp' })).not.toBeInTheDocument();
    expect(screen.getByText('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Prüfmerkmale (1)' })).toBeInTheDocument();
  });

  it('Fokus auf erstes Fehlerfeld und Feldfehler für vorhanden/unpassend', async () => {
    const user = userEvent.setup(); const deps = makeDeps(); renderSection(deps);
    const combo = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(screen.getByLabelText('Standardmenge (optional)'), '0');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    expect(screen.getByText('Wählen Sie einen Prüfmerkmaltyp.')).toBeInTheDocument();
    expect(screen.getByText('Die Standardmenge muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.')).toBeInTheDocument();
    await waitFor(() => expect(combo).toHaveFocus());
    expect(screen.getByLabelText('Standardmenge (optional)')).toHaveValue('0');

    deps.create = vi.fn().mockRejectedValueOnce(new ApiError(409, 'CHECK_ELEMENT_ALREADY_EXISTS', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_ALREADY_PRESENT' }]))
      .mockRejectedValueOnce(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_TYPE_UNKNOWN' }]));
    await user.clear(screen.getByLabelText('Standardmenge (optional)'));
    await user.type(combo, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    expect(await screen.findByText('‚WC‘ hat das Prüfmerkmal ‚Sauberkeit‘ bereits.')).toBeInTheDocument();
    await user.type(combo, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    expect(await screen.findByText('Dieser Prüfmerkmaltyp gehört nicht mehr zur Kategorie ‚Sanitär‘.')).toBeInTheDocument();
    expect(deps.load).toHaveBeenCalledTimes(2);
    expect(deps.loadTypes).toHaveBeenCalledTimes(3);
  });

  it('legt Dezimalwerte mit Komma an und lehnt Punkt sowie Text ohne Anfrage ab', async () => {
    const user = userEvent.setup(); const deps = makeDeps(); const view = renderSection(deps);
    const type = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(type, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
    const input = screen.getByLabelText('Standardmenge (optional)');
    await user.type(input, '12,5'); await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    await waitFor(() => expect(rowOf('Sauberkeit (Stück)')).toHaveTextContent('Standardmenge 12,5'));
    expect(deps.create).toHaveBeenCalledWith('Ähre & Co', 'WC', 'Sauberkeit', 12.5);
    expect(deps.create).toHaveBeenCalledTimes(1);
    view.unmount();

    for (const invalid of ['12.5', 'abc']) {
      const failedDeps = makeDeps();
      const view = renderSection(failedDeps);
      const combo = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
      await user.type(combo, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
      const field = screen.getByLabelText('Standardmenge (optional)');
      await user.type(field, invalid); await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
      expect(await screen.findByText('Geben Sie die Standardmenge als Zahl mit Komma an, zum Beispiel 12,5.')).toBeInTheDocument();
      expect(field).toHaveFocus(); expect(field).toHaveValue(invalid); expect(failedDeps.create).not.toHaveBeenCalled();
      view.unmount();
    }
  });

  it('zeigt Server-422 DEFAULT_QUANTITY_OUT_OF_RANGE am Feld mit Fokus und erhält den Wert', async () => {
    const user = userEvent.setup(); const deps = makeDeps({ create: vi.fn().mockRejectedValue(new ApiError(422, 'VALIDATION_FAILED', [
      { field: 'defaultQuantity', code: 'DEFAULT_QUANTITY_OUT_OF_RANGE', params: { min: 0, max: 1_000_000, maxDecimals: 6 } },
    ])) });
    renderSection(deps);
    const type = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(type, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
    const input = screen.getByLabelText('Standardmenge (optional)');
    await user.type(input, '12,5'); await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    expect(await screen.findByText('Die Standardmenge muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.')).toBeInTheDocument();
    await waitFor(() => expect(input).toHaveFocus());
    expect(input).toHaveValue('12,5');
  });

  it('erhält ganze Standardmengen beim Anlegen ohne Dezimalnullen', async () => {
    const user = userEvent.setup(); const deps = makeDeps(); renderSection(deps);
    const type = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(type, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
    await user.type(screen.getByLabelText('Standardmenge (optional)'), '12');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    await waitFor(() => expect(rowOf('Sauberkeit (Stück)')).toHaveTextContent('Standardmenge 12'));
    expect(rowOf('Sauberkeit (Stück)')).not.toHaveTextContent('Standardmenge 12,0');
    expect(deps.create).toHaveBeenCalledWith('Ähre & Co', 'WC', 'Sauberkeit', 12);
  });

  it('ändert Dezimalwert mit Komma, lehnt Punkt ab und zeigt die Eingabe formatiert vor', async () => {
    const user = userEvent.setup(); const deps = makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [{ ...first, defaultQuantity: 12.5 }] } });
    const view = renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' }));
    const input = document.getElementById('check-element-edit-default-quantity') as HTMLInputElement;
    expect(input).toHaveValue('12,5');
    await user.clear(input); await user.type(input, '7,125'); await user.click(screen.getByRole('button', { name: 'Standardmenge speichern' }));
    await waitFor(() => expect(rowOf('Sauberkeit (Stück)')).toHaveTextContent('Standardmenge 7,125'));
    expect(deps.updateDefaultQuantity).toHaveBeenCalledWith('Ähre & Co', 'WC', 'Sauberkeit', 7.125, 0);
    await user.click(screen.getByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' }));
    const edit = document.getElementById('check-element-edit-default-quantity') as HTMLInputElement;
    await user.clear(edit); await user.type(edit, '7.125'); await user.click(screen.getByRole('button', { name: 'Standardmenge speichern' }));
    expect(await screen.findByText('Geben Sie die Standardmenge als Zahl mit Komma an, zum Beispiel 12,5.')).toBeInTheDocument();
    expect(edit).toHaveFocus(); expect(edit).toHaveValue('7.125'); expect(deps.updateDefaultQuantity).toHaveBeenCalledTimes(1);
    view.unmount();
  });

  it('ändert, leert, bricht ab und fokussiert zurück', async () => {
    const user = userEvent.setup(); const deps = makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [first] } });
    renderSection(deps);
    const trigger = await screen.findByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' });
    await user.click(trigger);
    const input = document.getElementById('check-element-edit-default-quantity') as HTMLInputElement;
    await waitFor(() => expect(input).toHaveFocus());
    await user.clear(input); await user.type(input, '24'); await user.click(screen.getByRole('button', { name: 'Standardmenge speichern' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' })).toHaveFocus());
    expect(deps.updateDefaultQuantity).toHaveBeenCalledWith('Ähre & Co', 'WC', 'Sauberkeit', 24, 0);

    const edit = screen.getByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' });
    await user.click(edit); await user.clear(document.getElementById('check-element-edit-default-quantity') as HTMLInputElement);
    await user.click(screen.getByRole('button', { name: 'Standardmenge speichern' }));
    await waitFor(() => expect(rowOf('Sauberkeit (Stück)')).toHaveTextContent('ohne Standardmenge'));
    expect(deps.updateDefaultQuantity).toHaveBeenLastCalledWith('Ähre & Co', 'WC', 'Sauberkeit', null, 1);

    await user.click(screen.getByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' }));
    const field = document.getElementById('check-element-edit-default-quantity');
    await waitFor(() => expect(field).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' })).toHaveFocus());
    expect(field).not.toBeInTheDocument();
  });

  it('Versionskonflikt bleibt im Inline-Editor und erlaubt Neu laden', async () => {
    const user = userEvent.setup(); const deps = makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [first] },
      updateDefaultQuantity: vi.fn().mockRejectedValue(new ApiError(409, 'VERSION_CONFLICT')) }); renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Standardmenge von ‚Sauberkeit‘ ändern' }));
    await user.clear(document.getElementById('check-element-edit-default-quantity') as HTMLInputElement);
    await user.type(document.getElementById('check-element-edit-default-quantity') as HTMLInputElement, '18');
    await user.click(screen.getByRole('button', { name: 'Standardmenge speichern' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Zwischenzeitlich geändert, bitte neu laden.');
    await user.click(screen.getByRole('button', { name: 'Neu laden' }));
    await waitFor(() => expect(deps.load).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Standardmenge speichern' })).not.toBeInTheDocument());
  });

  it('bestätigt mit Fokus auf Abbrechen und fokussiert die Überschrift', async () => {
    const user = userEvent.setup(); const deps = makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [first] } });
    renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Prüfmerkmal ‚Sauberkeit‘ entfernen' }));
    const dialog = screen.getByRole('dialog');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus());
    expect(within(dialog).getByText('Prüfmerkmal ‚Sauberkeit‘ von ‚WC‘ entfernen?')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Prüfmerkmal entfernen' }));
    const heading = screen.getByRole('heading', { name: 'Prüfmerkmale (0)' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(deps.remove).toHaveBeenCalledWith('Ähre & Co', 'WC', 'Sauberkeit');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('behandelt 404 beim Entfernen als nicht mehr vorhanden und lädt die Liste neu', async () => {
    const user = userEvent.setup(); const deps = makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [first] },
      load: vi.fn(async () => ({ client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [] })),
      remove: vi.fn().mockRejectedValue(new ApiError(404, 'CHECK_ELEMENT_NOT_FOUND')) }); renderSection(deps);
    await user.click(await screen.findByRole('button', { name: 'Prüfmerkmal ‚Sauberkeit‘ entfernen' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Prüfmerkmal entfernen' }));
    expect(await screen.findByText('Dieses Prüfobjekt hat noch kein Prüfmerkmal.')).toBeInTheDocument();
    expect(deps.load).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Prüfmerkmale (0)' })).toHaveFocus());
  });

  it('Banner bei 503', async () => {
    const user = userEvent.setup(); const deps = makeDeps({ detail: { client: { name: 'Acme' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [] },
      create: vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE')) }); renderSection(deps);
    const combo = await screen.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await user.type(combo, 'Sauberkeit'); await user.keyboard('{ArrowDown}{Enter}');
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    expect(await screen.findByText('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.')).toBeInTheDocument();
  });
});

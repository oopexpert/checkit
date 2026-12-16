import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { CheckStructure } from '../../api/checks';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { CheckOverview, type CheckOverviewDeps } from './CheckOverviewPlaceholder';
import { Checks } from './ChecksPage';

const structure: CheckStructure = {
  check: 'internal-check', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
  units: [
    { name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: 2, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] }] },
    { name: 'Flur EG', category: 'Flur', items: [{ checkElementType: 'Boden', unit: 'm²', defaultQuantity: null, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'sichtbar sauber', value: null, state: 'MISSING' }] }] },
  ],
  summary: { total: 3, rated: 0, recorded: 12, missing: 3, reasonedItems: 0, missingRatings: [
    { unit: 'WC 2', checkElementType: 'Mülleimer', qualityElementType: 'bestückt' },
    { unit: 'WC 2', checkElementType: 'Mülleimer', qualityElementType: 'geleert' },
    { unit: 'Flur EG', checkElementType: 'Boden', qualityElementType: 'sichtbar sauber' },
  ] }, counts: { units: 2, items: 2, ratings: 3 },
};

afterEach(() => vi.restoreAllMocks());

function dialogMocks() {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
}

function renderOverview(load: CheckOverviewDeps['load'], role: CheckOverviewDeps['role'] = 'INSPECTOR') {
  return renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role, load }} /></MemoryRouter>);
}

describe('CheckOverview', () => {
  it('zeigt gelieferte Struktur, Kopf, Bezugswortzähler und Fortschritt ohne technische Kennungen', async () => {
    const view = renderOverview(async () => structure);
    const heading = await screen.findByRole('heading', { level: 1, name: 'Standard – Version 3' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getAllByRole('heading')).toHaveLength(3);
    expect(screen.queryByText('2 Prüfobjekte, 2 Prüfmerkmale, 3 Bewertungen')).not.toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'Mülleimer' })).toBeInTheDocument();
    expect(screen.queryByText('0 von 2 Bewertungen')).not.toBeInTheDocument();
    expect(screen.getByText('0 von 3 Bewertungen')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' })).toHaveAttribute('aria-valuemax', '3');
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' }).compareDocumentPosition(screen.getByText('0 von 3 Bewertungen')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Fortsetzen: Weiter mit WC 2' })).toHaveAttribute('href', '/my-clients/Acme/checks/private-id/units/WC%202/items/M%C3%BClleimer');
    expect(screen.queryByText('3 Bewertungen fehlen')).not.toBeInTheDocument();
    expect(screen.getAllByText('Offen')).toHaveLength(2);
    expect(view.container.querySelectorAll('.check-overview__ratings')).toHaveLength(0);
    expect(view.container).not.toHaveTextContent('fehlend');
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' })).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)).toEqual(['WC 2 (Sanitär)', 'Flur EG (Flur)']);
    expect(view.container.textContent).not.toContain('private-id');
    expect(screen.getByRole('link', { name: 'Zu den Prüfungen' })).toHaveAttribute('href', '/my-clients/Acme/checks');
    expectBackLinkBeforeHeading('Zu den Prüfungen', 'Standard – Version 3');
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt je Prüfmerkmal vier benannte Tabellenspalten mit separat ausgerichteter Menge', async () => {
    const data: CheckStructure = { ...structure, units: [{ name: 'WC 2', category: 'Sanitär', items: [
      { checkElementType: 'Sauberkeit', unit: 'Stück', defaultQuantity: 2, quantity: 3, reason: null, ratings: [{ qualityElementType: 'sichtbar', value: 3, state: 'RATED' }] },
      { checkElementType: 'Tür', unit: '', defaultQuantity: null, quantity: null, reason: null, ratings: [{ qualityElementType: 'Geruch', value: null, state: 'MISSING' }] },
      { checkElementType: 'Boden', unit: 'm²', defaultQuantity: null, quantity: 12.5, reason: null, ratings: [{ qualityElementType: 'sichtbar', value: 12.5, state: 'RATED' }] },
    ] }] };
    const view = renderOverview(async () => data);
    const table = await screen.findByRole('table', { name: 'Prüfmerkmale von WC 2' });
    expect(within(table).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Prüfmerkmal', 'Menge', 'Hinweis', 'Zustand']);
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows.map((row) => row.textContent)).toEqual(['Sauberkeit3 StückBewertet', 'TürOffen', 'Boden12,5 m²Bewertet']);
    expect(within(rows[0]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['3 Stück', '', 'Bewertet']);
    expect(within(rows[1]).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['', '', 'Offen']);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('WC 2 (Sanitär)');
    expect(view.container.querySelector('.check-overview__ratings')).toBeNull();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt den Ersteller nur dem Manager und filtert Teilbegriffe ohne die Gesamtsummen zu verlieren', async () => {
    const managerData = { ...structure, createdBy: 'anna', units: [...structure.units, { name: 'WC 10', category: 'Sanitär', items: [] }], counts: { units: 3, items: 2, ratings: 3 } };
    const manager = renderOverview(async () => managerData, 'MANAGER');
    expect(await screen.findByText('anna')).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: 'Prüfobjekt suchen' });
    await userEvent.type(search, 'wc sani');
    expect(screen.getByRole('heading', { level: 2, name: 'WC 2 (Sanitär)' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Flur EG (Flur)' })).not.toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'nicht da');
    expect(screen.getByText('Kein Prüfobjekt entspricht der Suche.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Suche zurücksetzen' }));
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
    expect(await runAxe(manager.container)).toEqual([]);
    manager.unmount();

    const inspector = renderOverview(async () => managerData);
    await screen.findByRole('heading', { name: 'Standard – Version 3' });
    expect(screen.queryByText('anna')).not.toBeInTheDocument();
    inspector.unmount();
  });

  it('zeigt Reserveladen, 404 ohne Leck und Serverfehler mit Wiederholung', async () => {
    let resolve!: (value: CheckStructure) => void;
    const loading = renderOverview(() => new Promise((done) => { resolve = done; }));
    expect(await screen.findByText('Prüfung wird geladen…')).toBeInTheDocument();
    await resolve(structure);
    expect(await screen.findByText('0 von 3 Bewertungen')).toBeInTheDocument();
    loading.unmount();

    const missing = renderOverview(async () => { throw new ApiError(404, 'CHECK_NOT_FOUND'); });
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Prüfung existiert nicht oder ist nicht zugänglich.');
    const missingBackLink = screen.getByRole('link', { name: 'Zu den Prüfungen' });
    const missingHeading = screen.getByRole('heading', { level: 1, name: 'Prüfung' });
    expect(missingBackLink.compareDocumentPosition(missingHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(missing.container.querySelector('.manager-back-link--top')).toBe(missingBackLink);
    expect(screen.queryByText('private-id')).not.toBeInTheDocument();
    expect(await runAxe(missing.container)).toEqual([]);
    missing.unmount();

    let attempt = 0;
    const failed = renderOverview(async () => { attempt += 1; if (attempt === 1) throw new ApiError(503, 'SERVICE_UNAVAILABLE'); return structure; });
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('0 von 3 Bewertungen')).toBeInTheDocument();
    expect(attempt).toBe(2);
    expect(await runAxe(failed.container)).toEqual([]);
  });

  it('zeigt Ausschlussgrund und aktiviert ein Prüfobjekt ohne Rückfrage wieder mit leerem Zustand', async () => {
    const excluded: CheckStructure = { ...structure, summary: { ...structure.summary, rated: 2, missing: 1,
      excludedUnits: 1, excludedUnitNames: ['WC 2'], missingRatings: structure.summary.missingRatings.slice(2) }, units: [
      { ...structure.units[0], reason: 'Wiederverschmutzung', items: [{ ...structure.units[0].items[0], quantity: null, ratings: structure.units[0].items[0].ratings.map((rating) => ({
        ...rating, value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT' as const, state: 'REASONED',
      })) }] }, structure.units[1],
    ] };
    const active: CheckStructure = { ...excluded, summary: { ...excluded.summary, rated: 0, missing: 3, excludedUnits: 0, excludedUnitNames: [], missingRatings: structure.summary.missingRatings },
      units: [{ ...structure.units[0], reason: null, items: [{ ...structure.units[0].items[0], quantity: null, ratings: structure.units[0].items[0].ratings.map((rating) => ({ ...rating, value: null, reason: null, reasonLevel: null, state: 'MISSING' })) }] }, structure.units[1]] };
    const setUnitReason = vi.fn(async (_client: string, _check: string, _unit: string, _reason: string | null) => ({ unit: active.units[0] }));
    const view = renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member',
      load: async () => excluded, setUnitReason }} /></MemoryRouter>);
    const action = await screen.findByRole('button', { name: 'Wieder in die Wertung nehmen' });
    expect(screen.getByRole('img', { name: 'Nicht bewertet: Wiederverschmutzung' })).toBeInTheDocument();
    expect(view.container.querySelector('.check-overview__unit-reason')).toBeNull();
    const excludedTable = screen.getByRole('table', { name: 'Prüfmerkmale von WC 2' });
    expect(within(excludedTable).getByRole('rowheader', { name: 'Mülleimer' })).toBeInTheDocument();
    expect(within(excludedTable).queryByRole('link', { name: 'Mülleimer' })).not.toBeInTheDocument();
    expect(within(excludedTable).queryByRole('button', { name: 'Mülleimer' })).not.toBeInTheDocument();
    expect(within(excludedTable).queryByRole('img', { name: 'Prüfmerkmal begründet nicht bewertet' })).not.toBeInTheDocument();
    expect(within(excludedTable).queryByText('Bewertet')).not.toBeInTheDocument();
    expect(within(excludedTable).queryByText('Offen')).not.toBeInTheDocument();
    expect(excludedTable.querySelector('.check-overview__item-status svg')).toBeNull();
    await userEvent.click(action);
    expect(setUnitReason).toHaveBeenCalledOnce();
    expect(setUnitReason).toHaveBeenCalledWith('Acme', 'private-id', 'WC 2', null);
    const heading = screen.getByRole('heading', { level: 2, name: 'WC 2 (Sanitär)' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByRole('button', { name: 'Wieder in die Wertung nehmen' })).not.toBeInTheDocument();
    expect(screen.getByText('0 von 3 Bewertungen')).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('schließt ein Prüfobjekt in der Übersicht komplett aus der Wertung aus (Dialog mit Pflichtbegründung) und bietet es nur bei offener Prüfung an', async () => {
    dialogMocks();
    const excluded: CheckStructure = { ...structure, units: [
      { ...structure.units[0], reason: 'Baustelle', items: [{ ...structure.units[0].items[0], ratings: structure.units[0].items[0].ratings.map((rating) => ({ ...rating, reason: 'Baustelle', reasonLevel: 'UNIT' as const, state: 'REASONED' })) }] },
      structure.units[1]] };
    const setUnitReason = vi.fn(async (_client: string, _check: string, _unit: string, _reason: string | null) => ({ unit: excluded.units[0] }));
    const view = renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', load: async () => structure, setUnitReason }} /></MemoryRouter>);
    expect(await screen.findAllByRole('button', { name: /komplett nicht bewerten$/u })).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'WC 2 komplett nicht bewerten' }));
    const dialog = screen.getByRole('dialog', { name: 'WC 2 komplett nicht bewerten' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Prüfobjekt nicht bewerten' }));
    expect(await within(dialog).findByText('Begründung eintragen.')).toBeInTheDocument();
    expect(setUnitReason).not.toHaveBeenCalled();
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Begründung' }), 'Baustelle');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Prüfobjekt nicht bewerten' }));
    await waitFor(() => expect(setUnitReason).toHaveBeenCalledWith('Acme', 'private-id', 'WC 2', 'Baustelle'));
    const reasonHint = await screen.findByRole('img', { name: 'Nicht bewertet: Baustelle' });
    expect(reasonHint).toHaveAttribute('title', 'Nicht bewertet: Baustelle');
    expect(reasonHint).toHaveAttribute('data-tooltip', 'Nicht bewertet: Baustelle');
    expect(reasonHint.querySelector('.visually-hidden')).toHaveTextContent('Nicht bewertet: Baustelle');
    expect(reasonHint.parentElement?.querySelector('h2')).toHaveTextContent('WC 2 (Sanitär)');
    expect(view.container.querySelector('.check-overview__unit-reason')).toBeNull();
    const excludedRows = screen.getByRole('table', { name: 'Prüfmerkmale von WC 2' });
    expect(within(excludedRows).getByRole('rowheader', { name: 'Mülleimer' })).toBeInTheDocument();
    expect(within(excludedRows).queryByRole('link', { name: 'Mülleimer' })).not.toBeInTheDocument();
    expect(within(excludedRows).queryByRole('button', { name: 'Mülleimer' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Wieder in die Wertung nehmen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'WC 2 komplett nicht bewerten' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Flur EG komplett nicht bewerten' })).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();

    const completed = renderOverview(async () => ({ ...structure, state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z' }));
    await screen.findByRole('heading', { level: 2, name: 'WC 2 (Sanitär)' });
    expect(screen.queryByRole('button', { name: /komplett nicht bewerten$/u })).not.toBeInTheDocument();
    completed.unmount();
  });

  it('sendet den Ausschluss nur einmal (Doppelklick) und gibt bei Escape den Fokus an den Auslöser zurück', async () => {
    dialogMocks();
    let finish!: (value: { unit: CheckStructure['units'][number] }) => void;
    const setUnitReason = vi.fn(() => new Promise<{ unit: CheckStructure['units'][number] }>((resolve) => { finish = resolve; }));
    renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', load: async () => structure, setUnitReason }} /></MemoryRouter>);
    const trigger = await screen.findByRole('button', { name: 'WC 2 komplett nicht bewerten' });
    await userEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'WC 2 komplett nicht bewerten' });
    expect(dialog).toHaveTextContent('WC 2 fällt komplett aus allen Bewertungen heraus.');
    expect(dialog).toHaveClass('confirm-dialog--reason');
    expect(within(dialog).getByRole('heading', { name: 'WC 2 komplett nicht bewerten' })).toBeInTheDocument();
    const field = within(dialog).getByRole('textbox', { name: 'Begründung' });
    expect(field.previousElementSibling).toBe(within(dialog).getByText('Begründung'));
    expect(await runAxe(dialog)).toEqual([]);
    await waitFor(() => expect(field).toHaveFocus());
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    await waitFor(() => expect(dialog).not.toHaveAttribute('open'));
    expect(trigger).toHaveFocus();
    expect(setUnitReason).not.toHaveBeenCalled();

    await userEvent.click(trigger);
    const again = screen.getByRole('dialog', { name: 'WC 2 komplett nicht bewerten' });
    await userEvent.type(within(again).getByRole('textbox', { name: 'Begründung' }), 'Wiederverschmutzung');
    const confirm = within(again).getByRole('button', { name: 'Prüfobjekt nicht bewerten' });
    await userEvent.click(confirm);
    expect(setUnitReason).toHaveBeenCalledTimes(1);
    await userEvent.dblClick(confirm);
    expect(setUnitReason).toHaveBeenCalledTimes(1);
    finish({ unit: { ...structure.units[0], reason: 'Wiederverschmutzung', items: structure.units[0].items.map((item) => ({ ...item,
      ratings: item.ratings.map((rating) => ({ ...rating, value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT' as const, state: 'REASONED' })) })) } });
    await waitFor(() => expect(again).not.toHaveAttribute('open'));
    await waitFor(() => expect(screen.getByRole('heading', { level: 2, name: 'WC 2 (Sanitär)' })).toHaveFocus());
  });
  it('meldet beim Ausschluss CHECK_COMPLETED, schließt den Dialog und zeigt die Prüfung als abgeschlossen', async () => {
    dialogMocks();
    const setUnitReason = vi.fn(async () => { throw new ApiError(409, 'CHECK_COMPLETED'); });
    renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', load: async () => structure, setUnitReason }} /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'WC 2 komplett nicht bewerten' }));
    const dialog = screen.getByRole('dialog', { name: 'WC 2 komplett nicht bewerten' });
    await userEvent.type(within(dialog).getByRole('textbox', { name: 'Begründung' }), 'Baustelle');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Prüfobjekt nicht bewerten' }));
    await waitFor(() => expect(setUnitReason).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByRole('button', { name: /komplett nicht bewerten$/u })).not.toBeInTheDocument());
  });
  it('ordnet den Kopf abgeschlossener Prüfungen in einer Zeile an (Erstellt von, Angelegt am, Abgeschlossen am mit Wieder-öffnen-Knopf darunter) ohne Zähl- und Zustandszeilen', async () => {
    const completed: CheckStructure = { ...structure, createdBy: 'anna', state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z',
      summary: { ...structure.summary, missing: 0, rated: 3, reasonedItems: 0, missingRatings: [] } };
    const manager = renderOverview(async () => completed, 'MANAGER');
    await screen.findByText('Abgeschlossen am');
    const backLink = screen.getByRole('link', { name: 'Zu den Prüfungen' });
    const heading = screen.getByRole('heading', { level: 1, name: 'Standard – Version 3' });
    expect(backLink.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([...manager.container.querySelectorAll('a[href]')].find((link) => link.classList.contains('manager-back-link'))).toBe(backLink);
    expect(backLink).toHaveAttribute('href', '/my-clients/Acme/checks');
    const meta = manager.container.querySelector('.check-overview__metadata') as HTMLElement;
    expect([...meta.querySelectorAll('dt')].map((node) => node.textContent)).toEqual(['Erstellt von', 'Angelegt am', 'Abgeschlossen am']);
    expect(meta.querySelector('.check-overview__creator')).toBeInTheDocument();
    expect(meta.querySelector('.check-overview__created-at--grows')).toBeNull();
    expect(manager.container.querySelector('.check-overview__delete-action')).toBeInTheDocument();
    const column = manager.container.querySelector('.check-overview__completed') as HTMLElement;
    expect(within(column).getByRole('button', { name: 'Wieder öffnen' })).toHaveClass('check-overview__reopen');
    expect(within(column).queryByRole('link', { name: 'Prüfung abschließen' })).not.toBeInTheDocument();
    expect(within(column).getByRole('time')).toHaveTextContent('10.12.2026');
    expect(manager.container.querySelector('.check-overview__delete-action')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader', { name: 'Zustand' })).toHaveLength(2);
    expect(screen.queryByText('Abgeschlossen')).not.toBeInTheDocument();
    expect(manager.container.querySelector('.check-overview__counts')).toBeNull();
    expect(screen.queryByText('Es fehlen keine Bewertungen.')).not.toBeInTheDocument();
    manager.unmount();

    const inspector = renderOverview(async () => completed);
    await screen.findByText('Abgeschlossen am');
    expect([...inspector.container.querySelectorAll('.check-overview__metadata dt')].map((node) => node.textContent)).toEqual(['Angelegt am', 'Abgeschlossen am']);
    expect(inspector.container.querySelector('.check-overview__created-at--grows')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wieder öffnen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Prüfung abschließen' })).not.toBeInTheDocument();
    inspector.unmount();
  });

  it('zeigt bei offenen Prüfungen die leere Abschlussspalte mit Link zur Zusammenfassung', async () => {
    for (const role of ['MANAGER', 'INSPECTOR'] as const) {
      const openCheck = role === 'MANAGER' ? { ...structure, createdBy: 'anna' } : structure;
      const view = renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role, load: async () => openCheck }} /></MemoryRouter>);
      await screen.findByRole('heading', { level: 1, name: 'Standard – Version 3' });
      expect([...view.container.querySelectorAll('.check-overview__metadata dt')].map((node) => node.textContent)).toEqual(
        role === 'MANAGER' ? ['Erstellt von', 'Angelegt am', 'Abgeschlossen am'] : ['Angelegt am', 'Abgeschlossen am'],
      );
      const column = view.container.querySelector('.check-overview__completed') as HTMLElement;
      expect(within(column).queryByRole('time')).not.toBeInTheDocument();
      expect(within(column).getByText('noch nicht abgeschlossen')).toHaveClass('visually-hidden');
      const completeLink = within(column).getByRole('link', { name: 'Prüfung abschließen' });
      expect(completeLink).toHaveAttribute('href', '/my-clients/Acme/checks/private-id/summary');
      expect(await runAxe(view.container)).toEqual([]);
      view.unmount();
    }
  });
  it('behält lange Namen vollständig und zeigt den strukturellen Leerzustand', async () => {
    const longName = 'Prüfobjekt '.repeat(10);
    const long = renderOverview(async () => ({ ...structure, units: [{ name: longName, category: 'Sanitär', items: [] }] }));
    expect(await screen.findByRole('heading', { level: 2, name: `${longName.trim()} (Sanitär)` })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Prüfobjekte' })).getAllByRole('listitem')).toHaveLength(1);
    long.unmount();
    const empty = renderOverview(async () => ({ ...structure, units: [], counts: { units: 0, items: 0, ratings: 0 }, summary: { ...structure.summary, total: 0 } }));
    expect(await screen.findByText('Diese Prüfung enthält keine bewertbaren Prüfobjekte.')).toBeInTheDocument();
    empty.unmount();
  });

  it('zeigt alle 200 Prüfobjekte ohne Kürzung oder erneute Sortierung', async () => {
    const units = Array.from({ length: 200 }, (_, index) => ({
      name: `Prüfobjekt ${String(index + 1).padStart(3, '0')}`,
      category: 'Bereich',
      items: [{ checkElementType: 'Merkmal '.repeat(12), unit: '', defaultQuantity: null, quantity: null, reason: null,
        ratings: [{ qualityElementType: 'sichtbar sauber', value: null, state: 'MISSING' }] }],
    }));
    const view = renderOverview(async () => ({ ...structure, units, counts: { units: 200, items: 200, ratings: 200 },
      summary: { total: 200, rated: 0, recorded: 0, missing: 200, reasonedItems: 0, missingRatings: [] } }));
    expect(await screen.findByText('0 von 200 Bewertungen')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(200);
    expect(screen.getAllByRole('rowheader')).toHaveLength(200);
    expect(screen.getByRole('heading', { level: 2, name: 'Prüfobjekt 001 (Bereich)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Prüfobjekt 200 (Bereich)' })).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();
  });

  it('zeigt 0 von 0 und beendet Fortsetzen bei vollständig erledigten Daten', async () => {
    const empty = renderOverview(async () => ({ ...structure, units: [], counts: { units: 0, items: 0, ratings: 0 }, summary: { total: 0, rated: 0, recorded: 0, missing: 0, reasonedItems: 0, missingRatings: [] } }));
    expect(await screen.findByText('0 von 0 Bewertungen')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Fortsetzen/u })).not.toBeInTheDocument();
    expect(screen.getByText('Alles bewertet')).toBeInTheDocument();
    empty.unmount();

    const completedData: CheckStructure = { ...structure, state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z', summary: { total: 3, rated: 3, recorded: 3, missing: 0, reasonedItems: 1, missingRatings: [] }, units: [
      { ...structure.units[0], items: [{ ...structure.units[0].items[0], quantity: null, reason: 'Wartungsarbeiten', ratings: [
        { qualityElementType: 'bestückt', value: null, state: 'REASONED', reason: 'Wartungsarbeiten', reasonLevel: 'ITEM' }, { qualityElementType: 'geleert', value: null, state: 'REASONED', reason: 'Wartungsarbeiten', reasonLevel: 'ITEM' },
      ] }] },
      { ...structure.units[1], items: [{ ...structure.units[1].items[0], ratings: [{ qualityElementType: 'sichtbar sauber', value: null, state: 'REASONED' }] }] },
    ] };
    renderOverview(async () => completedData);
    expect((await screen.findByText('Abgeschlossen am')).parentElement).toHaveTextContent('10.12.2026, 13:00');
    expect(screen.queryByText('Es fehlen keine Bewertungen.')).not.toBeInTheDocument();
    expect(screen.getAllByRole('columnheader', { name: 'Zustand' })).toHaveLength(2);
    expect(screen.queryByRole('link', { name: /Fortsetzen/u })).not.toBeInTheDocument();
  });

  it('abgeschlossen: Prüfmerkmal ist ein Link zum Lesemodus statt Aufklappen', async () => {
    const completedData: CheckStructure = { ...structure, state: 'COMPLETED', completedAt: '2026-12-10T13:32:00Z',
      summary: { ...structure.summary, rated: 3, missing: 0, reasonedItems: 1, missingRatings: [] }, units: [
      { ...structure.units[0], items: [
        { ...structure.units[0].items[0], quantity: 3, reason: 'Tür verschlossen', ratings: [
          { qualityElementType: 'bestückt', value: 2, state: 'RATED' }, { qualityElementType: 'geleert', value: null, state: 'REASONED' },
        ] },
        { ...structure.units[0].items[0], checkElementType: 'Fenster', quantity: null, reason: 'Fenster fehlt', ratings: [
          { qualityElementType: 'sauber', value: null, state: 'REASONED', reason: 'Fenster fehlt', reasonLevel: 'ITEM' },
        ] },
      ] },
      ] };
    const view = renderOverview(async () => completedData);
    await screen.findByRole('heading', { name: 'Standard – Version 3' });
    expect((await screen.findByText('Abgeschlossen am')).parentElement).toHaveTextContent('10.12.2026, 14:32');
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' })).toHaveAttribute('aria-valuenow', '3');
    expect(screen.getByText('3 von 3 Bewertungen, davon 2 begründet nicht bewertet')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' }).querySelector('.rating-progress__segment--reasoned')).not.toBeNull();
    expect(view.container.querySelector('.check-overview__summary')).toBeNull();
    expect(screen.queryByRole('link', { name: /Fortsetzen/u })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mülleimer' })).toHaveAttribute('href', '/my-clients/Acme/checks/private-id/units/WC%202/items/M%C3%BClleimer');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Mülleimer' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Fenster' })).toHaveAttribute('href', '/my-clients/Acme/checks/private-id/units/WC%202/items/Fenster');
    expect(view.container.querySelector('.check-overview__item-details, .check-overview__ratings')).toBeNull();
    expect(screen.queryByText('1 Prüfmerkmal begründet nicht bewertet')).not.toBeInTheDocument();
    expect(screen.queryByText(/Menge 0/u)).not.toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('abgeschlossenes ausgeschlossenes Prüfobjekt zeigt weiter Zeilen, aber keine Navigation oder Details', async () => {
    const excluded: CheckStructure = { ...structure, state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z',
      summary: { ...structure.summary, excludedUnits: 1, excludedUnitNames: ['WC 2'] }, units: [
        { ...structure.units[0], reason: 'Baustelle', items: [{ ...structure.units[0].items[0], ratings: structure.units[0].items[0].ratings.map((rating) => ({
          ...rating, reason: 'Baustelle', reasonLevel: 'UNIT' as const, state: 'REASONED',
        })) }] }, structure.units[1],
      ] };
    const view = renderOverview(async () => excluded);
    const hint = await screen.findByRole('img', { name: 'Nicht bewertet: Baustelle' });
    expect(hint.parentElement?.querySelector('h2')).toHaveTextContent('WC 2 (Sanitär)');
    const table = screen.getByRole('table', { name: 'Prüfmerkmale von WC 2' });
    const row = within(table).getByRole('rowheader', { name: 'Mülleimer' });
    expect(row).toBeInTheDocument();
    expect(row.querySelector('a, button')).toBeNull();
    expect(within(table).queryByRole('button', { name: 'Mülleimer' })).not.toBeInTheDocument();
    expect(within(table).queryByRole('img', { name: 'Prüfmerkmal begründet nicht bewertet' })).not.toBeInTheDocument();
    expect(view.container.querySelector('.check-overview__item-details')).toBeNull();
    expect(view.container.querySelector('.check-overview__summary')).toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'WC 2 (Sanitär)' }).closest('.check-overview__unit')).toHaveClass('check-overview__unit--excluded');
    expect(screen.getByRole('heading', { level: 2, name: /Flur EG/u }).closest('.check-overview__unit')).not.toHaveClass('check-overview__unit--excluded');
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('stellt bei begründeten Zeilen Menge, Hinweis und Zustand getrennt und zugänglich dar', async () => {
    const completed: CheckStructure = { ...structure, state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z', units: [{
      name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Tür', unit: 'Stück', defaultQuantity: 2, quantity: 3, reason: null, ratings: [
        { qualityElementType: 'Geruch', value: null, state: 'REASONED', reasonLevel: 'RATING', reason: 'Beschädigt' },
        { qualityElementType: 'sichtbar', value: 1, state: 'RATED' },
      ] }],
    }] };
    const view = renderOverview(async () => completed);
    const table = await screen.findByRole('table', { name: 'Prüfmerkmale von WC 2' });
    const row = within(table).getAllByRole('row').at(-1)!;
    const cells = within(row).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('3 Stück');
    expect(within(cells[1]).getByRole('img', { name: '1 Bewertung begründet nicht bewertet' })).toHaveAttribute('title', '1 Bewertung begründet nicht bewertet');
    expect(within(cells[1]).getByText('1 Bewertung begründet nicht bewertet', { selector: '.visually-hidden' })).toBeInTheDocument();
    expect(within(cells[1]).getByRole('img')).toHaveAttribute('tabindex', '0');
    expect(cells[1].querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(cells[2]).toHaveTextContent('Bewertet');
    expect(view.container.querySelector('.check-overview__summary')).toBeNull();
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' })).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt Prüfmerkmalhinweis für ITEM-Begründung und ignoriert UNIT-Begründung', async () => {
    const completed: CheckStructure = { ...structure, state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z', units: [{ name: 'WC 2', category: 'Sanitär', items: [
      { checkElementType: 'Tür', unit: '', defaultQuantity: null, quantity: null, reason: 'Tür verschlossen', ratings: [
        { qualityElementType: 'Geruch', value: null, state: 'REASONED', reasonLevel: 'ITEM', reason: 'Tür verschlossen' },
        { qualityElementType: 'sichtbar', value: null, state: 'REASONED', reasonLevel: 'ITEM', reason: 'Tür verschlossen' },
      ] },
      { checkElementType: 'Fenster', unit: '', defaultQuantity: null, quantity: null, reason: null, ratings: [
        { qualityElementType: 'Geruch', value: null, state: 'REASONED', reasonLevel: 'UNIT', reason: 'WC ausgeschlossen' },
      ] },
    ] }] };
    const view = renderOverview(async () => completed);
    await screen.findByRole('heading', { level: 2, name: 'WC 2 (Sanitär)' });
    expect(screen.getAllByRole('img', { name: 'Prüfmerkmal begründet nicht bewertet' })).toHaveLength(1);
    expect(screen.queryByRole('img', { name: '1 Bewertung begründet nicht bewertet' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Prüfmerkmale begründet nicht bewertet/u)).not.toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('Prüfer sieht bei abgeschlossener Prüfung keine Wiederöffnen-Aktion', async () => {
    renderOverview(async () => ({ ...structure, state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z' }));
    await screen.findByText('Abgeschlossen am');
    expect(screen.queryByRole('button', { name: 'Wieder öffnen' })).not.toBeInTheDocument();
  });

  it('Wieder öffnen: Doppelklick, 503-Fokus, bereits offen und 404', async () => {
    const completedData: CheckStructure = { ...structure, state: 'COMPLETED', completedAt: '2026-12-10T12:00:00Z' };
    let reopenCalls = 0;
    let nextError: unknown;
    const reopen = vi.fn(async () => {
      reopenCalls += 1;
      if (nextError) throw nextError;
      return structure;
    });
    const view = renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role: 'MANAGER', load: async () => completedData, reopen }} /></MemoryRouter>);
    await screen.findByText('Abgeschlossen am');
    const button = screen.getByRole('button', { name: 'Wieder öffnen' });
    await userEvent.dblClick(button);
    await waitFor(() => expect(view.container.querySelector('.check-overview__completed time')).not.toBeInTheDocument());
    expect(screen.getByText('Abgeschlossen am')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Prüfung abschließen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Wieder öffnen' })).not.toBeInTheDocument();
    expect(reopenCalls).toBe(1);
    const heading = screen.getByRole('heading', { level: 1, name: 'Standard – Version 3' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByRole('status', { name: /wieder geöffnet/i })).not.toBeInTheDocument();
    view.unmount();

    let attempt = 0;
    const failed = renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role: 'MANAGER',
      load: async () => completedData, reopen: async () => { attempt += 1; throw new ApiError(attempt === 1 ? 503 : 409, attempt === 1 ? 'SERVICE_UNAVAILABLE' : 'CHECK_NOT_COMPLETED'); } }} /></MemoryRouter>);
    await screen.findByRole('button', { name: 'Wieder öffnen' });
    const action = screen.getByRole('button', { name: 'Wieder öffnen' });
    await userEvent.click(action);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    await waitFor(() => expect(action).toHaveFocus());
    await userEvent.click(action);
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Prüfung ist bereits offen.');
    await waitFor(() => expect(screen.getByText('Abgeschlossen am')).toBeInTheDocument());
    failed.unmount();

    renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role: 'MANAGER',
      load: async () => completedData, reopen: async () => { throw new ApiError(404, 'CHECK_NOT_FOUND'); } }} /></MemoryRouter>);
    await userEvent.click(await screen.findByRole('button', { name: 'Wieder öffnen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Prüfung existiert nicht oder ist nicht zugänglich.');
  });

  it('Prüfungsdialog: Zahl, Einzahl, ohne Bewertungen, Fokus auf Abbrechen, Escape und Fokusrückgabe', async () => {
    dialogMocks();
    const user = userEvent.setup();
    const view = renderOverview(async () => structure);
    const trigger = await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Prüfung löschen?' });
    expect(dialog).toHaveTextContent('Die Prüfung ‚Standard‘ vom 10.12.2026 mit 12 erfassten Bewertungen wird endgültig gelöscht.');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus());
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(dialog).not.toHaveAttribute('open');
    view.unmount();

    for (const [recorded, expected] of [[1, 'mit 1 erfassten Bewertung'], [0, 'ohne erfasste Bewertungen']] as const) {
      const countView = renderOverview(async () => ({ ...structure, summary: { ...structure.summary, recorded } }));
      await user.click(await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' }));
      expect(screen.getByRole('dialog')).toHaveTextContent(expected);
      await user.click(screen.getByRole('button', { name: 'Abbrechen' }));
      await waitFor(() => expect(countView.container.querySelector('dialog')).not.toHaveAttribute('open'));
      countView.unmount();
    }
  });

  it('Aktion nach Rolle und Zustand: Manager immer, Prüfer nur bei offener Prüfung', async () => {
    const completed = { ...structure, state: 'COMPLETED' as const, completedAt: '2026-12-10T12:00:00Z' };
    const managerOpen = renderOverview(async () => structure, 'MANAGER');
    expect(await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' })).toBeInTheDocument();
    managerOpen.unmount();
    const managerDone = renderOverview(async () => completed, 'MANAGER');
    expect(await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' })).toBeInTheDocument();
    managerDone.unmount();
    const inspectorOpen = renderOverview(async () => structure, 'INSPECTOR');
    expect(await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' })).toBeInTheDocument();
    inspectorOpen.unmount();
    renderOverview(async () => completed, 'INSPECTOR');
    await screen.findByText(/Abgeschlossen am/u);
    expect(screen.queryByRole('button', { name: 'Prüfung ‚Standard‘ löschen' })).not.toBeInTheDocument();
  });

  it('Fokus auf Liste und Hinweiszeile nach erfolgreichem Löschen', async () => {
    dialogMocks();
    const router = createMemoryRouter([
      { path: '/my-clients/Acme/checks/private-id', element: <CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role: 'INSPECTOR', load: async () => structure, remove: vi.fn(async () => undefined) }} /> },
      { path: '/my-clients/Acme/checks', element: <Checks deps={{ client: 'Acme', canonicalClient: 'Acme', membership: 'member', role: 'INSPECTOR', load: async () => ({ checks: [] }) }} /> },
    ], { initialEntries: ['/my-clients/Acme/checks/private-id'] });
    const view = renderWithI18n(<RouterProvider router={router} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Prüfung löschen' }));
    const heading = await screen.findByRole('heading', { name: 'Prüfungen' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByText('Prüfung vom 10.12.2026 gelöscht')).toHaveAttribute('role', 'status');
    expect(router.state.location.pathname).toBe('/my-clients/Acme/checks');
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount(); router.dispose();
  });

  it('404 hält Dialog offen mit Listenlink; 503 bleibt wiederholbar und fokussiert Aktion', async () => {
    dialogMocks();
    let attempt = 0;
    const remove = vi.fn(async () => { attempt += 1; throw new ApiError(attempt === 1 ? 404 : 503, attempt === 1 ? 'CHECK_NOT_FOUND' : 'SERVICE_UNAVAILABLE'); });
    const view = renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role: 'INSPECTOR', load: async () => structure, remove }} /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Prüfung löschen' });
    await user.click(confirm);
    expect(await within(dialog).findByText('Diese Prüfung existiert nicht mehr.')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Zur Prüfungsliste' })).toHaveAttribute('href', '/my-clients/Acme/checks');
    await user.click(confirm);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    await waitFor(() => expect(confirm).toHaveFocus());
    expect(dialog).toHaveAttribute('open');
    expect(remove).toHaveBeenCalledTimes(2);
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('Doppelklick sendet beim Löschen genau eine Anfrage', async () => {
    dialogMocks();
    let finish!: () => void;
    const remove = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const view = renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role: 'INSPECTOR', load: async () => structure, remove }} /></MemoryRouter>);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Prüfung ‚Standard‘ löschen' }));
    await user.dblClick(screen.getByRole('button', { name: 'Prüfung löschen' }));
    expect(remove).toHaveBeenCalledOnce();
    finish();
    await waitFor(() => expect(view.container.querySelector('dialog')).not.toHaveAttribute('open'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    view.unmount();
  });
});

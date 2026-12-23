import 'fake-indexeddb/auto';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { CheckRatingNote, CheckStructure } from '../../api/checks';
import { runAxe } from '../../test/axe';
import { renderWithI18n } from '../../test/render';
import { CheckCapture, type CheckCaptureDeps } from './CheckCapturePage';
import { FakeCheckBackend } from '../../sandbox/fakeCheckBackend';
import { MemoryDraftStore } from './localDraft/LocalDraftStore';

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });

const sheet: CheckStructure = {
  check: 'private-check', profile: 'Standard', releaseNumber: 1, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
  summary: { total: 3, rated: 1, recorded: 1, missing: 2, reasonedItems: 0, notRatedRatings: 0, missingRatings: [] }, counts: { units: 2, items: 2, ratings: 3 },
  units: [
    { name: 'WC 1', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: 3, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING', reason: null, reasonLevel: null }, { qualityElementType: 'geleert', value: null, state: 'MISSING', reason: null, reasonLevel: null }] }] },
    { name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: null, quantity: 2, reason: null,
       ratings: [{ qualityElementType: 'sauber', value: 1, state: 'RATED', reason: null, reasonLevel: null }] }] },
  ],
};

function renderCapture(overrides: Partial<CheckCaptureDeps> = {}) {
  const deps: CheckCaptureDeps = { client: 'Demo', canonicalClient: 'Demo', check: 'private-check', unit: 'WC 1', item: 'Mülleimer', membership: 'member',
    load: vi.fn(async () => structuredClone(sheet)), saveQuantity: vi.fn(async () => undefined), saveRating: vi.fn(async () => undefined), ...overrides };
  const router = createMemoryRouter([{ path: '*', element: <CheckCapture deps={deps} /> }], { initialEntries: [`/my-clients/Demo/checks/private-check/units/${encodeURIComponent(deps.unit)}/items/${encodeURIComponent(deps.item)}`] });
  const view = renderWithI18n(<RouterProvider router={router} />);
  return { ...view, deps, router };
}

describe('CheckCapture', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('bleibt beim Wechsel zum nächsten Prüfmerkmal sichtbar (kein Rückfall auf "wird geladen"), auch solange das Nachladen läuft', async () => {
    let calls = 0;
    let finishSecondLoad!: () => void;
    const load = vi.fn(() => {
      calls += 1;
      if (calls === 1) return Promise.resolve(structuredClone(sheet));
      return new Promise<CheckStructure>((resolve) => { finishSecondLoad = () => resolve(structuredClone(sheet)); });
    });
    const RouteBound = () => {
      const { unit, item } = useParams();
      return <CheckCapture deps={{ client: 'Demo', canonicalClient: 'Demo', check: 'private-check', unit: unit ?? '', item: item ?? '', membership: 'member', load, saveQuantity: vi.fn(async () => undefined), saveRating: vi.fn(async () => undefined) }} />;
    };
    const router = createMemoryRouter([{ path: '/my-clients/Demo/checks/private-check/units/:unit/items/:item', element: <RouteBound /> }], { initialEntries: ['/my-clients/Demo/checks/private-check/units/WC%201/items/M%C3%BClleimer'] });
    const view = renderWithI18n(<RouterProvider router={router} />);
    await screen.findByRole('heading', { level: 1, name: 'WC 1: Mülleimer' });
    await router.navigate('/my-clients/Demo/checks/private-check/units/WC%202/items/M%C3%BClleimer');
    expect(await screen.findByRole('heading', { level: 1, name: 'WC 2: Mülleimer' })).toBeInTheDocument();
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText('Prüfmerkmal wird geladen…')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'WC 2: Mülleimer' })).toBeInTheDocument();
    expect(screen.getByLabelText('Menge (Stück)')).toBeInTheDocument();
    finishSecondLoad();
    expect(await screen.findByRole('heading', { level: 1, name: 'WC 2: Mülleimer' })).toBeInTheDocument();
    view.unmount();
  });

  it('zeigt die Standardmenge als Vorbelegung, ein leeres Mengenfeld ohne Platzhalter und persistente Meldungsbereiche', async () => {
    const view = renderCapture();
    const heading = await screen.findByRole('heading', { level: 1, name: 'WC 1: Mülleimer' });
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() => expect(screen.getByLabelText('Menge (Stück)')).toHaveValue('3'));
    expect(screen.queryByText(/Standardmenge/u)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).toHaveValue('');
    expect(view.container.querySelector('.check-capture__status')).toHaveTextContent('Gespeichert');
    expect(view.container.querySelector('#capture-quantity')).not.toHaveAttribute('placeholder');
    expect(screen.getByText('1 von 3 Bewertungen')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' })).toHaveAttribute('aria-valuenow', '1');
    expect(screen.queryByRole('button', { name: 'Nächste offene Bewertung' })).not.toBeInTheDocument();
    expect(view.deps.saveQuantity).not.toHaveBeenCalled();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('nennt vor dem Mengenfeld, dass die Menge für die nächste Prüfung vorgeschlagen wird, verknüpft den Hinweis und meldet die Nachführung nicht zusätzlich', async () => {
    const view = renderCapture();
    const quantity = await screen.findByLabelText('Menge (Stück)');
    const hint = screen.getByText('Die Menge wird für die nächste Prüfung vorgeschlagen.');
    expect(hint).toHaveAttribute('id', 'capture-quantity-hint');
    expect(hint.compareDocumentPosition(quantity) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hint.parentElement).toBe(quantity.parentElement);
    expect(quantity).toHaveAttribute('aria-describedby', 'capture-quantity-hint');
    await userEvent.clear(quantity); await userEvent.type(quantity, '4'); await userEvent.tab();
    await waitFor(() => expect(view.deps.saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 4));
    expect(screen.getAllByText(/vorgeschlagen/u)).toHaveLength(1);
    expect(screen.queryByText(/Standardmenge|nachgeführt/u)).not.toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('behält Feldfehler und Speicherhinweise als reservierte, zugängliche DOM-Bereiche', async () => {
    const view = renderCapture({ load: vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].defaultQuantity = null;
      return data;
    }) });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    const quantityError = view.container.querySelector('#capture-quantity-error');
    const status = view.container.querySelector('.check-capture__status');
    const saveError = view.container.querySelector('.check-capture__save-error');
    const pending = view.container.querySelector('.check-capture__pending-count');
    const storageWarning = view.container.querySelector('.check-capture__storage-warning');
    const ratingError = view.container.querySelector('#capture-rating-error-0');
    expect(quantityError).toHaveClass('check-capture__error');
    expect(quantityError?.parentElement).toHaveClass('check-capture__quantity-field');
    expect(quantityError).toBeEmptyDOMElement();
    expect(quantity).toHaveAttribute('aria-describedby', 'capture-quantity-hint');
    expect(view.container.querySelector('.check-capture__action-error')).toBeInTheDocument();
    const before = Array.from(view.container.querySelectorAll('#capture-quantity,#capture-rating-0,#capture-rating-1,.check-capture__everything-ok,.check-capture__primary'))
      .map((element) => element.getBoundingClientRect().top);
    await userEvent.click(screen.getByRole('button', { name: 'Alle 2 erfüllt, weiter' }));
    expect(await screen.findByText('Menge eintragen', { selector: '#capture-quantity-error' })).toBeInTheDocument();
    const after = Array.from(view.container.querySelectorAll('#capture-quantity,#capture-rating-0,#capture-rating-1,.check-capture__everything-ok,.check-capture__primary'))
      .map((element) => element.getBoundingClientRect().top);
    expect(after).toEqual(before);
    expect(quantity).toHaveAttribute('aria-describedby', 'capture-quantity-hint capture-quantity-error');
    expect(view.container.querySelector('#capture-quantity-error')).toBe(quantityError);
    expect(view.container.querySelector('.check-capture__status')).toBe(status);
    expect(view.container.querySelector('.check-capture__save-error')).toBe(saveError);
    expect(view.container.querySelector('.check-capture__pending-count')).toBe(pending);
    expect(view.container.querySelector('.check-capture__storage-warning')).toBe(storageWarning);
    expect(view.container.querySelector('.check-capture__quantity-local-hint')).toBeInTheDocument();
    const primary = view.container.querySelector('.check-capture__primary');
    expect(primary).toBeInTheDocument();
    expect(primary!.compareDocumentPosition(pending!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pending).toHaveAttribute('role', 'status');
    expect(pending).toHaveAttribute('aria-live', 'polite');
    expect(storageWarning).toHaveAttribute('role', 'status');
    expect(storageWarning).toHaveAttribute('aria-live', 'polite');
    expect(view.container.querySelector('#capture-rating-error-0')).toBe(ratingError);
  });

  it('stellt den Bewertungs-Hinweis beim lokalen Speichern in die Namenszeile', async () => {
    const store = new MemoryDraftStore();
    await store.put({ id: 'local-rating-layout', client: 'Demo', check: 'private-check', username: 'anna',
      unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt', kind: 'rating', value: 2, enteredAt: 1 });
    const view = renderCapture({ username: 'anna', draftStore: store,
      saveRating: vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE')) });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await waitFor(() => expect(within(view.container.querySelector('[data-quality="bestückt"]') as HTMLElement)
      .getByText('nur auf diesem Gerät gespeichert')).toBeInTheDocument());
    const row = rating.closest('.check-capture__rating') as HTMLElement;
    const heading = row.querySelector('.check-capture__rating-heading');
    const hint = within(row).getByText('nur auf diesem Gerät gespeichert');
    expect(hint.parentElement).toBe(heading);
    expect(heading).not.toBeNull();
    expect(heading!.compareDocumentPosition(rating) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(view.container.querySelector('.check-capture__quantity-local-hint')).toBeEmptyDOMElement();
  });

  it('zeigt im abgeschlossenen Lesemodus Werte, Zeilen- und Prüfmerkmalbegründung und fehlende Zeilen', async () => {
    const completed = structuredClone(sheet);
    completed.state = 'COMPLETED';
    completed.units[0].items[0] = { ...completed.units[0].items[0], quantity: 3, reason: null, ratings: [
      { qualityElementType: 'bestückt', value: 2, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'geleert', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
    ] };
    completed.units[0].items[0].ratings.push({ qualityElementType: 'vollständig', value: null, state: 'MISSING', reason: null, reasonLevel: null });

    const view = renderCapture({ load: async () => completed });
    const amount = await screen.findByLabelText('Menge (Stück)');
    expect(amount).toHaveValue('3');
    expect(amount).toHaveAttribute('readonly');
    expect(await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).toHaveValue('2');
    expect(screen.getByText('von 3 erfüllt')).toBeInTheDocument();
    expect(screen.queryByText('2 von 3 erfüllt')).not.toBeInTheDocument();
    expect(screen.queryByText('Gespeichert')).not.toBeInTheDocument();
    const ratedRow = screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' }).closest('.check-capture__rating')!;
    expect(ratedRow).toHaveClass('check-capture__rating--readonly');
    expect(ratedRow.querySelector('.check-capture__hint')).toBeNull();
    expect(screen.queryByText('Nicht bewertet: Nicht zugänglich')).not.toBeInTheDocument();
    expect(screen.getByText('geleert (nicht bewertet)', { selector: 'label' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'geleert, erfüllt, von 3' })).not.toBeInTheDocument();
    expect(screen.queryByText(/von 500 Zeichen/u)).not.toBeInTheDocument();
    expect(view.container.querySelector('.check-capture__rating-reason .check-capture__error')).toBeNull();
    expect(view.container.querySelector('.check-capture__rating-reason .check-capture__hint')).toBeNull();
    expect(screen.getByText('Fehlt: nicht bewertet')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Begründung für geleert' })).toHaveValue('Nicht zugänglich');
    expect(screen.getByRole('textbox', { name: 'Begründung für geleert' })).toHaveAttribute('readonly');
    expect(view.container.querySelector('.check-capture__readonly')).not.toBeInTheDocument();
    expect(view.container.querySelector('.check-capture__progress')).not.toBeInTheDocument();
    expect(screen.queryByText('Diese Prüfung ist abgeschlossen und kann nur gelesen werden.')).not.toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();

    const itemReason = structuredClone(completed);
    itemReason.units[0].items[0] = { ...itemReason.units[0].items[0], quantity: null, reason: 'Tür verschlossen', ratings: [
      { qualityElementType: 'bestückt', value: null, state: 'REASONED', reason: 'Tür verschlossen', reasonLevel: 'ITEM' },
    ] };
    const reasonView = renderCapture({ load: async () => itemReason });
    expect(await screen.findByText('Prüfmerkmal nicht bewertet: Tür verschlossen')).toBeInTheDocument();
    expect(screen.getByText('bestückt (nicht bewertet)', { selector: 'label' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).not.toBeInTheDocument();
    reasonView.unmount();

  });

  it('zeigt den Ausschlussgrund im direkten Lesemodus und hält Eingaben unverändert gesperrt', async () => {
    const excluded = structuredClone(sheet);
    excluded.state = 'COMPLETED';
    excluded.units[0].reason = 'Wiederverschmutzung';
    excluded.units[0].items[0].ratings = excluded.units[0].items[0].ratings.map((rating) => ({
      ...rating, value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT', state: 'REASONED',
    }));
    const view = renderCapture({ load: async () => excluded });
    expect(await screen.findAllByText('Nicht bewertet: Wiederverschmutzung')).toHaveLength(1);
    expect(screen.queryByRole('textbox', { name: 'bestückt, erfüllt, von 0' })).not.toBeInTheDocument();
    expect(screen.getByText('bestückt (nicht bewertet)', { selector: 'label' })).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('bietet auf der Erfassungsseite keinen Knopf "komplett nicht bewerten" mehr an (das Ausschließen eines Prüfobjekts steht in der Übersicht)', async () => {
    renderCapture();
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    expect(screen.queryByRole('button', { name: /komplett nicht bewerten$/u })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('Sperrt bei komplett ausgeschlossenem Prüfobjekt Menge, Zeilen und beide Umschalter, lässt Weiter aktiv', async () => {
    const excluded = structuredClone(sheet);
    excluded.units[0].reason = 'Wiederverschmutzung';
    excluded.units[0].items[0].quantity = null;
    excluded.units[0].items[0].ratings = excluded.units[0].items[0].ratings.map((rating) => ({ ...rating,
      value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT', state: 'REASONED' }));
    const view = renderCapture({ load: async () => excluded });
    await screen.findAllByText('Nicht bewertet: Wiederverschmutzung');
    expect(screen.getByLabelText('Menge (Stück)')).toBeDisabled();
    expect(screen.getByLabelText('Menge (Stück)')).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 0' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'bestückt: bewertet' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'bestückt: nicht bewertet' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Weiter' })).toBeEnabled();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('Zeilenmodus, Pflichtbegründung, Sperre und Rückwechsel fokussieren den Umschalter', async () => {
    const saveRatingNote = vi.fn(async (_client: string, _check: string, _unit: string, _item: string,
      _quality: string, note: CheckRatingNote) => ({ item: { ...sheet.units[0].items[0], ratings: [
        { qualityElementType: 'bestückt', value: null, state: note.notRated ? 'REASONED' : 'MISSING',
          reason: note.notRated ? note.comment : null, reasonLevel: note.notRated ? 'RATING' : null, comment: note.comment }, sheet.units[0].items[0].ratings[1],
      ] } }));
    const view = renderCapture({ saveRatingNote });
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    const selectReason = screen.getByRole('button', { name: 'bestückt: nicht bewertet' });
    await userEvent.click(selectReason);
    expect(selectReason).toHaveFocus();
    const value = screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    expect(value).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'Alles ok' })[0]).toBeDisabled();
    const reason = screen.getByRole('textbox', { name: 'Begründung für bestückt' });
    await userEvent.click(reason);
    await userEvent.tab();
    expect(await screen.findByText('Begründung eintragen.')).toBeInTheDocument();
    expect(saveRatingNote).not.toHaveBeenCalled();
    await userEvent.type(reason, 'Nicht zugänglich');
    fireEvent.blur(reason);
    await waitFor(() => expect(saveRatingNote).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', { notRated: true, comment: 'Nicht zugänglich' }));
    expect(screen.queryByText('Begründet nicht bewertet: Nicht zugänglich')).not.toBeInTheDocument();
    expect(within(reason.closest('.check-capture__rating') as HTMLElement).getAllByText('Begründung')).toHaveLength(1);
    expect(reason).toHaveValue('Nicht zugänglich');
    const updatedRating: CheckStructure['units'][number]['items'][number]['ratings'][number] = {
      qualityElementType: 'bestückt', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING', comment: 'Nicht zugänglich' };
    const reload = vi.fn(async (_client: string, _check: string): Promise<CheckStructure> => ({ ...structuredClone(sheet), units: [{ ...sheet.units[0], items: [{
      ...sheet.units[0].items[0], ratings: [updatedRating, sheet.units[0].items[0].ratings[1]],
    }] }, sheet.units[1]] }));
    view.unmount();
    const nextView = renderCapture({ load: reload, saveRatingNote });
    await screen.findByRole('button', { name: 'bestückt: nicht bewertet' });
    const rated = screen.getByRole('button', { name: 'bestückt: bewertet' });
    await userEvent.click(rated);
    // Der Text bleibt beim Wechsel zu bewertet als Kommentar erhalten (US-F1.1 AC9), er wird nicht mehr verworfen.
    await waitFor(() => expect(saveRatingNote).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', { notRated: false, comment: 'Nicht zugänglich' }));
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Kommentar (optional) zu bestückt' })).toHaveValue('Nicht zugänglich');
    expect(await runAxe(nextView.container)).toEqual([]);
  });

  it('fragt beim Verlassen mit nicht bewerteter Zeile ohne Begründung nach und verwirft erst nach Bestätigung', async () => {
    const view = renderCapture();
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.click(screen.getByRole('button', { name: 'bestückt: nicht bewertet' }));
    const overview = screen.getByRole('link', { name: 'Übersicht' });
    await userEvent.click(overview);

    const dialog = screen.getByRole('dialog', { name: 'Eingaben verwerfen?' });
    expect(dialog).toHaveTextContent('Ihre Angaben zu bestückt sind noch nicht vollständig: eine Begründung fehlt.');
    expect(screen.getByRole('button', { name: 'Auf der Seite bleiben' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Auf der Seite bleiben' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(view.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');
    expect(overview).toHaveFocus();

    await userEvent.click(overview);
    await userEvent.click(screen.getByRole('button', { name: 'Angaben verwerfen' }));
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/my-clients/Demo/checks/private-check'));
  });

  it('fragt bei gespeicherten oder lokal gesicherten Eingaben nicht nach', async () => {
    const cleanView = renderCapture();
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.click(screen.getByRole('link', { name: 'Übersicht' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    cleanView.unmount();

    const saved: CheckStructure = structuredClone(sheet);
    saved.units[0].items[0].ratings[0] = {
      qualityElementType: 'bestückt', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING',
    };
    const savedView = renderCapture({ load: async () => saved });
    await screen.findByRole('textbox', { name: 'Begründung für bestückt' });
    await userEvent.click(screen.getByRole('link', { name: 'Übersicht' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    savedView.unmount();

    const store = new MemoryDraftStore();
    await store.put({ id: 'stored-rating', client: 'Demo', check: 'private-check', username: 'anna',
      unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt', kind: 'rating', value: 1, enteredAt: 1 });
    const localView = renderCapture({ username: 'anna', draftStore: store,
      saveRating: vi.fn().mockRejectedValue(new ApiError(0, 'BACKEND_UNREACHABLE')) });
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).toHaveValue('1'));
    await userEvent.click(screen.getByRole('link', { name: 'Übersicht' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    localView.unmount();
  });

  it('blockiert Browser-Zurück bei einer aktiven nicht bewerteten Zeile', async () => {
    const deps: CheckCaptureDeps = { client: 'Demo', canonicalClient: 'Demo', check: 'private-check', unit: 'WC 1', item: 'Mülleimer',
      membership: 'member', load: async () => structuredClone(sheet) };
    const router = createMemoryRouter([{ path: '*', element: <CheckCapture deps={deps} /> }], {
      initialEntries: ['/my-clients/Demo/checks/private-check', '/my-clients/Demo/checks/private-check/units/WC%201/items/M%C3%BClleimer'],
      initialIndex: 1,
    });
    const view = renderWithI18n(<RouterProvider router={router} />);
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.click(screen.getByRole('button', { name: 'bestückt: nicht bewertet' }));
    await router.navigate(-1);
    expect(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Angaben verwerfen' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/Demo/checks/private-check'));
    view.unmount(); router.dispose();
  });

  it('fragt bei einem nicht sendbaren ungültigen Wert mit Feldfehler nach', async () => {
    renderCapture();
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, 'abc');
    fireEvent.blur(rating);
    expect(await screen.findByText('Mit Komma schreiben, z. B. 1,5')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('link', { name: 'Übersicht' }));
    expect(await screen.findByRole('dialog', { name: 'Eingaben verwerfen?' })).toHaveTextContent('Ihre Eingabe zu bestückt ist ungültig und kann nicht gespeichert werden.');
  });

  it('registriert beforeunload nur solange eine nicht gespeicherte Eingabe vorliegt', async () => {
    const addListener = vi.spyOn(window, 'addEventListener');
    const removeListener = vi.spyOn(window, 'removeEventListener');
    const view = renderCapture();
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    expect(addListener.mock.calls.some(([event]) => event === 'beforeunload')).toBe(false);

    await userEvent.click(screen.getByRole('button', { name: 'bestückt: nicht bewertet' }));
    await waitFor(() => expect(addListener.mock.calls.some(([event]) => event === 'beforeunload')).toBe(true));
    view.unmount();
    expect(removeListener.mock.calls.some(([event]) => event === 'beforeunload')).toBe(true);
  });

  it('Alles ok setzt nur den Zeilenwert und fordert bei fehlender Menge diese am Mengenfeld an', async () => {
    const saveRating = vi.fn(async () => undefined);
    const view = renderCapture({ saveRating });
    expect(await screen.findAllByRole('button', { name: 'Alles ok' })).toHaveLength(2);
    await userEvent.click(view.container.querySelector('[data-quality="bestückt"] .check-capture__everything-ok') as HTMLButtonElement);
    await waitFor(() => expect(saveRating).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', 3));
    expect(view.deps.saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 3);

    view.unmount();
    const missingQuantity = renderCapture({
      load: vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].defaultQuantity = null; return data; }),
    });
    expect(await screen.findAllByRole('button', { name: 'Alles ok' })).toHaveLength(2);
    await userEvent.click(missingQuantity.container.querySelector('[data-quality="bestückt"] .check-capture__everything-ok') as HTMLButtonElement);
    expect(await screen.findByText('Menge eintragen', { selector: '#capture-quantity-error' })).toBeInTheDocument();
    expect(screen.getByLabelText('Menge (Stück)')).toHaveFocus();
    expect(missingQuantity.deps.saveRating).not.toHaveBeenCalled();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('ordnet Alles ok vor Eingabe und Modusgruppe in DOM und Tabfolge; Enter führt zur nächsten Bewertung', async () => {
    const sheetWithQuantity = structuredClone(sheet);
    sheetWithQuantity.units[0].items[0].quantity = 3;
    renderCapture({ load: async () => sheetWithQuantity });
    const firstRow = await screen.findByRole('group', { name: 'Bewertung für bestückt' });
    const row = firstRow.closest('.check-capture__rating') as HTMLElement;
    const everythingOk = within(row).getByRole('button', { name: 'Alles ok' });
    const rating = within(row).getByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    const modeGroup = within(row).getByRole('group', { name: 'Bewertung für bestückt' });
    const modeButton = within(modeGroup).getByRole('button', { name: 'bestückt: bewertet' });

    expect(everythingOk.compareDocumentPosition(rating) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(rating.compareDocumentPosition(modeGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    everythingOk.focus();
    await userEvent.tab();
    expect(rating).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('textbox', { name: 'geleert, erfüllt, von 3' })).toHaveFocus();
    expect(modeButton).toBeInTheDocument();
  });

  it('speichert eine Zeilenbegründung als abgelehnten Entwurf, der mit Feldfehler erhalten bleibt', async () => {
    const store = new MemoryDraftStore();
    const saveRatingNote = vi.fn(async () => { throw new ApiError(422, 'VALIDATION_FAILED',
      [{ field: 'comment', code: 'REASON_REQUIRED' }]); });
    const view = renderCapture({ username: 'anna', draftStore: store, saveRatingNote });
    const toggle = await screen.findByRole('button', { name: 'bestückt: nicht bewertet' });
    await userEvent.click(toggle);
    const field = screen.getByRole('textbox', { name: 'Begründung für bestückt' });
    await userEvent.type(field, 'Unerreichbar');
    fireEvent.blur(field);
    expect(await screen.findByText('Begründung eintragen.')).toBeInTheDocument();
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveFocus();
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toMatchObject([
      { kind: 'ratingNote', quality: 'bestückt', value: { notRated: true, comment: 'Unerreichbar' } },
    ]);
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('stellt eine lokal gespeicherte Zeilenbegründung wieder her und sendet den Typ mit der API-Antwort', async () => {
    const store = new MemoryDraftStore();
    await store.put({ id: 'local-rating-reason', client: 'Demo', check: 'private-check', username: 'anna',
      unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt', kind: 'ratingReason', value: 'Nicht zugänglich', enteredAt: 4 });
    const saveRatingNote = vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    renderCapture({ username: 'anna', draftStore: store, saveRatingNote });
    const reason = await screen.findByRole('textbox', { name: 'Begründung für bestückt' });
    await waitFor(() => expect(reason).toHaveValue('Nicht zugänglich'));
    expect(await screen.findByText('nur auf diesem Gerät gespeichert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'bestückt: nicht bewertet' })).toHaveAttribute('aria-pressed', 'true');
    const draft = await store.listByCheck('Demo', 'private-check', 'anna');
    expect(draft).toHaveLength(1);
    expect(draft[0]).toMatchObject({ kind: 'ratingReason', quality: 'bestückt', value: 'Nicht zugänglich' });
  });

  describe('Kommentar je Zeile (US-F1.1)', () => {
    function commentBackend(comment: string | null = null) {
      const backend = new FakeCheckBackend();
      const structure = structuredClone(sheet);
      structure.units[1].items[0].ratings[0].comment = comment;
      backend.replaceStructure('private-check', structure);
      const saveRatingNote = vi.fn((...args: Parameters<FakeCheckBackend['saveRatingNote']>) => backend.saveRatingNote(...args));
      return { backend, saveRatingNote, options: { unit: 'WC 2', load: () => backend.getStructure('Demo', 'private-check'), saveRatingNote } satisfies Partial<CheckCaptureDeps> };
    }

    it('klappt auf (Fokus ins Feld), speichert Zustand und Text beim Verlassen, Einklappen lässt den Fokus am Schalter und den Text stehen', async () => {
      const { backend, options } = commentBackend();
      const view = renderCapture(options);
      const toggle = await screen.findByRole('button', { name: 'Kommentar zu sauber' });
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('textbox', { name: /Kommentar/u })).not.toBeInTheDocument();
      await userEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const field = screen.getByRole('textbox', { name: 'Kommentar (optional) zu sauber' });
      await waitFor(() => expect(field).toHaveFocus());
      await userEvent.type(field, '  Spiegel gesprungen ');
      await userEvent.tab();
      await waitFor(() => expect(backend.ratingNoteCalls).toHaveLength(1));
      expect(backend.ratingNoteCalls[0]).toMatchObject({ unit: 'WC 2', item: 'Mülleimer', quality: 'sauber', notRated: false, comment: 'Spiegel gesprungen' });
      const filled = await screen.findByRole('button', { name: 'Kommentar zu sauber, Kommentar eingetragen' });
      expect(screen.getByRole('textbox', { name: 'sauber, erfüllt, von 2' })).toHaveValue('1');
      expect(await runAxe(view.container)).toEqual([]);
      await userEvent.click(filled);
      expect(filled).toHaveAttribute('aria-expanded', 'false');
      expect(filled).toHaveFocus();
      expect(screen.queryByRole('textbox', { name: /Kommentar/u })).not.toBeInTheDocument();
      await userEvent.click(filled);
      expect(screen.getByRole('textbox', { name: 'Kommentar (optional) zu sauber' })).toHaveValue('Spiegel gesprungen');
    });

    it('zeigt einen gespeicherten Kommentar ausgeklappt und entfernt ihn beim Leeren ohne Pflichthinweis, der Wert bleibt', async () => {
      const { backend, options } = commentBackend('Alter Kommentar');
      renderCapture(options);
      const toggle = await screen.findByRole('button', { name: 'Kommentar zu sauber, Kommentar eingetragen' });
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      const field = screen.getByRole('textbox', { name: 'Kommentar (optional) zu sauber' });
      expect(field).toHaveValue('Alter Kommentar');
      await userEvent.clear(field);
      await userEvent.type(field, '   ');
      await userEvent.tab();
      await waitFor(() => expect(backend.ratingNoteCalls).toHaveLength(1));
      expect(backend.ratingNoteCalls[0]).toMatchObject({ quality: 'sauber', notRated: false, comment: null });
      expect(screen.queryByText('Begründung eintragen.')).not.toBeInTheDocument();
      expect(field).not.toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByRole('textbox', { name: 'sauber, erfüllt, von 2' })).toHaveValue('1');
      await screen.findByRole('button', { name: 'Kommentar zu sauber' });
    });

    it('nimmt genau 500 Zeichen an und lehnt 501 am Feld ab: Fehler, Fokus im Feld, Text bleibt, nichts gesendet', async () => {
      const { backend, options } = commentBackend();
      renderCapture(options);
      await userEvent.click(await screen.findByRole('button', { name: 'Kommentar zu sauber' }));
      const field = screen.getByRole('textbox', { name: 'Kommentar (optional) zu sauber' });
      fireEvent.change(field, { target: { value: 'a'.repeat(501) } });
      await userEvent.tab();
      await screen.findByText('Höchstens 500 Zeichen.', { selector: '.check-capture__error' });
      expect(field).toHaveAttribute('aria-invalid', 'true');
      await waitFor(() => expect(field).toHaveFocus());
      expect(field).toHaveValue('a'.repeat(501));
      expect(backend.ratingNoteCalls).toHaveLength(0);
      fireEvent.change(field, { target: { value: 'a'.repeat(500) } });
      await userEvent.tab();
      await waitFor(() => expect(backend.ratingNoteCalls).toHaveLength(1));
      expect(backend.ratingNoteCalls[0].comment).toBe('a'.repeat(500));
      expect(field).not.toHaveAttribute('aria-invalid', 'true');
    });

    it('zeigt die Ablehnung des Servers (Feld comment, REASON_TOO_LONG) am Feld und behält Text und Fokus', async () => {
      const { backend, options } = commentBackend();
      backend.failRatingNoteWith(422, 'REASON_TOO_LONG');
      renderCapture(options);
      await userEvent.click(await screen.findByRole('button', { name: 'Kommentar zu sauber' }));
      const field = screen.getByRole('textbox', { name: 'Kommentar (optional) zu sauber' });
      await userEvent.type(field, 'Spiegel gesprungen');
      await userEvent.tab();
      await screen.findByText('Höchstens 500 Zeichen.', { selector: '.check-capture__error' });
      expect(field).toHaveAttribute('aria-invalid', 'true');
      expect(field).toHaveValue('Spiegel gesprungen');
      await waitFor(() => expect(field).toHaveFocus());
    });

    it('503 behält den Text, meldet "Nicht gespeichert." und der Fokus bleibt im Feld', async () => {
      const saveRatingNote = vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
      renderCapture({ unit: 'WC 2', saveRatingNote });
      await userEvent.click(await screen.findByRole('button', { name: 'Kommentar zu sauber' }));
      const field = screen.getByRole('textbox', { name: 'Kommentar (optional) zu sauber' });
      await userEvent.type(field, 'Spiegel gesprungen');
      await userEvent.tab();
      await waitFor(() => expect(saveRatingNote).toHaveBeenCalledTimes(1));
      expect((await screen.findAllByText('Nicht gespeichert.')).length).toBeGreaterThan(0);
      expect(field).toHaveValue('Spiegel gesprungen');
      await waitFor(() => expect(field).toHaveFocus());
    });

    it('der Text bleibt beim Wechsel bewertet / nicht bewertet / bewertet erhalten (Wert entfällt, Kommentar bleibt)', async () => {
      const { backend, options } = commentBackend('Spiegel gesprungen');
      renderCapture(options);
      await userEvent.click(await screen.findByRole('button', { name: 'sauber: nicht bewertet' }));
      const reason = await screen.findByRole('textbox', { name: 'Begründung für sauber' });
      expect(reason).toHaveValue('Spiegel gesprungen');
      await waitFor(() => expect(backend.ratingNoteCalls).toHaveLength(1));
      expect(backend.ratingNoteCalls[0]).toMatchObject({ quality: 'sauber', notRated: true, comment: 'Spiegel gesprungen' });
      expect(screen.getByRole('textbox', { name: 'sauber, erfüllt, von 2' })).toBeDisabled();
      await userEvent.click(screen.getByRole('button', { name: 'sauber: bewertet' }));
      const comment = await screen.findByRole('textbox', { name: 'Kommentar (optional) zu sauber' });
      expect(comment).toHaveValue('Spiegel gesprungen');
      await waitFor(() => expect(backend.ratingNoteCalls).toHaveLength(2));
      expect(backend.ratingNoteCalls[1]).toMatchObject({ quality: 'sauber', notRated: false, comment: 'Spiegel gesprungen' });
      expect(screen.getByRole('textbox', { name: 'sauber, erfüllt, von 2' })).toHaveValue('');
      expect(screen.getByRole('textbox', { name: 'sauber, erfüllt, von 2' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Kommentar zu sauber, Kommentar eingetragen' })).toHaveAttribute('aria-expanded', 'true');
    });

    it('zeigt in der Lesesicht einer abgeschlossenen Prüfung den Kommentar schreibgeschützt, Zeilen ohne Kommentar ohne Kommentarbereich', async () => {
      const structure = structuredClone(sheet);
      structure.state = 'COMPLETED';
      structure.units[1].items[0].ratings = [
        { qualityElementType: 'sauber', value: 1, state: 'RATED', reason: null, reasonLevel: null, comment: 'Spiegel gesprungen' },
        { qualityElementType: 'glänzend', value: 2, state: 'RATED', reason: null, reasonLevel: null, comment: null },
      ];
      const view = renderCapture({ unit: 'WC 2', load: async () => structuredClone(structure) });
      expect(await screen.findByText('Kommentar: Spiegel gesprungen')).toBeInTheDocument();
      expect(view.container.textContent?.match(/Kommentar/gu)).toHaveLength(1);
      expect(screen.queryByRole('button', { name: /Kommentar/u })).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: /Kommentar/u })).not.toBeInTheDocument();
      expect(await runAxe(view.container)).toEqual([]);
    });

    it('sendet einen Altentwurf der Art ratingReason weiter: Text als nicht bewertet, null als bewertet ohne Kommentar', async () => {
      const store = new MemoryDraftStore();
      await store.put({ id: 'legacy-reason', client: 'Demo', check: 'private-check', username: 'anna',
        unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt', kind: 'ratingReason', value: 'Nicht zugänglich', enteredAt: 4 });
      await store.put({ id: 'legacy-null', client: 'Demo', check: 'private-check', username: 'anna',
        unit: 'WC 1', item: 'Mülleimer', quality: 'geleert', kind: 'ratingReason', value: null, enteredAt: 5 });
      const saveRatingNote = vi.fn(async () => undefined);
      renderCapture({ username: 'anna', draftStore: store, saveRatingNote });
      await waitFor(() => expect(saveRatingNote).toHaveBeenCalledTimes(2));
      expect(saveRatingNote).toHaveBeenNthCalledWith(1, 'Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', { notRated: true, comment: 'Nicht zugänglich' });
      expect(saveRatingNote).toHaveBeenNthCalledWith(2, 'Demo', 'private-check', 'WC 1', 'Mülleimer', 'geleert', { notRated: false, comment: null });
      await waitFor(async () => expect(await store.listByCheck('Demo', 'private-check', 'anna')).toEqual([]));
    });

    it('sendet und zeigt eine lokale Notiz (ratingNote) nach Eingabezeit gemeinsam mit dem Wert', async () => {
      const store = new MemoryDraftStore();
      await store.put({ id: 'note', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt',
        kind: 'ratingNote', value: { notRated: false, comment: 'Spiegel gesprungen' }, enteredAt: 5 });
      await store.put({ id: 'value', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt',
        kind: 'rating', value: 1, enteredAt: 3 });
      const offline = new ApiError(503, 'SERVICE_UNAVAILABLE');
      const view = renderCapture({ username: 'anna', draftStore: store, saveRating: vi.fn().mockRejectedValue(offline), saveRatingNote: vi.fn().mockRejectedValue(offline) });
      const toggle = await screen.findByRole('button', { name: 'Kommentar zu bestückt, Kommentar eingetragen' });
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByRole('textbox', { name: 'Kommentar (optional) zu bestückt' })).toHaveValue('Spiegel gesprungen');
      expect(await screen.findByText('nur auf diesem Gerät gespeichert')).toBeInTheDocument();
      expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(2);
      view.unmount();
      const saveRating = vi.fn(async () => undefined);
      const saveRatingNote = vi.fn(async () => undefined);
      renderCapture({ username: 'anna', draftStore: store, saveRating, saveRatingNote });
      await waitFor(() => expect(saveRatingNote).toHaveBeenCalledTimes(1));
      expect(saveRating).toHaveBeenCalledTimes(1);
      expect(saveRating.mock.invocationCallOrder[0]).toBeLessThan(saveRatingNote.mock.invocationCallOrder[0]);
      expect(saveRatingNote).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', { notRated: false, comment: 'Spiegel gesprungen' });
    });
  });

  it('sammelt leere Bewertungen in einem PUT, speichert zuerst die Standardmenge und wechselt weiter', async () => {
    const saveQuantity = vi.fn(async () => undefined);
    const saveRatings = vi.fn(async () => undefined);
    const view = renderCapture({ saveQuantity, saveRatings });
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.click(screen.getByRole('button', { name: 'Alle 3 erfüllt, weiter' }));
    await waitFor(() => expect(view.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer'));
    expect(saveQuantity).toHaveBeenCalledTimes(1);
    expect(saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 3);
    expect(saveRatings).toHaveBeenCalledTimes(1);
    expect(saveRatings).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', { bestückt: 3, geleert: 3 });
  });

  it('meldet fehlende Menge am Feld und belässt Sammelklick sowie Fokus dort', async () => {
    const view = renderCapture({ load: vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].defaultQuantity = null; return data; }) });
    const button = await screen.findByRole('button', { name: 'Alle 2 erfüllt, weiter' });
    await userEvent.click(button);
    const quantity = screen.getByLabelText('Menge (Stück)');
    expect(await screen.findByText('Menge eintragen', { selector: '#capture-quantity-error' })).toBeInTheDocument();
    await waitFor(() => expect(quantity).toHaveFocus());
    expect(view.deps.saveQuantity).not.toHaveBeenCalled();
    expect(view.deps.saveRating).not.toHaveBeenCalled();
  });

  it('speichert eine Begründung und zeigt nach Entfernen wieder fehlende Bewertungen', async () => {
    const saveReason = vi.fn(async () => ({ item: { ...sheet.units[0].items[0], reason: 'Tür verschlossen', ratings: sheet.units[0].items[0].ratings.map((rating) => ({ ...rating, state: 'REASONED' })) } }));
    const view = renderCapture({ saveReason });
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.click(screen.getByRole('button', { name: 'bestückt: nicht bewertet' }));
    const reason = await screen.findByRole('textbox', { name: 'Begründung für bestückt' });
    await userEvent.type(reason, 'Tür verschlossen');
    fireEvent.blur(reason);
    await waitFor(() => expect(saveReason).not.toHaveBeenCalled());
    await waitFor(() => expect(reason).toHaveValue('Tür verschlossen'));
    expect(screen.queryByText('Begründet nicht bewertet: Tür verschlossen')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Doch bewerten' })).not.toBeInTheDocument();
    expect(saveReason).not.toHaveBeenCalled();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('sendet beim Sammelklick nur leere Felder und ignoriert den Doppelklick', async () => {
    const load = vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].ratings[0].value = 1; data.units[0].items[0].ratings[0].state = 'RATED'; return data; });
    let resolve!: () => void;
    const saveRatings = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const view = renderCapture({ load, saveRatings });
    const button = await screen.findByRole('button', { name: 'Rest erfüllt, weiter' });
    await userEvent.dblClick(button);
    await waitFor(() => expect(saveRatings).toHaveBeenCalledTimes(1));
    expect(saveRatings).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', { geleert: 3 });
    resolve();
    await waitFor(() => expect(view.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer'));
  });

  it('zeigt beim Sammelklick die Werte sofort in den Feldern, auch solange die Speicherung noch läuft', async () => {
    let resolve!: () => void;
    const saveRatings = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const view = renderCapture({ saveRatings });
    const button = await screen.findByRole('button', { name: 'Alle 3 erfüllt, weiter' });
    const fields = await screen.findAllByRole('textbox', { name: /erfüllt, von 3/u }) as HTMLInputElement[];
    expect(fields).toHaveLength(2);
    expect(fields.map((field) => field.value)).toEqual(['', '']);

    await userEvent.click(button);
    await waitFor(() => expect(saveRatings).toHaveBeenCalledTimes(1));
    expect(fields.map((field) => field.value)).toEqual(['3', '3']);
    expect(view.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');

    resolve();
    await waitFor(() => expect(view.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer'));
  });

  it('wartet bei direktem Weiter-Klick auf die bereits laufende Feldspeicherung', async () => {
    let resolveRating!: () => void;
    const pendingRatings: Array<() => void> = [];
    const saveQuantity = vi.fn(async () => ({ item: { ...sheet.units[0].items[0], quantity: 3 } }));
    const saveRating = vi.fn(() => new Promise<{ item: CheckStructure['units'][number]['items'][number] }>((resolve) => {
      resolveRating = () => resolve({ item: { ...sheet.units[0].items[0], ratings: [
        { ...sheet.units[0].items[0].ratings[0], value: 1, state: 'RATED' }, sheet.units[0].items[0].ratings[1],
      ] } });
      pendingRatings.push(resolveRating);
    }));
    const saveRatings = vi.fn(async () => ({ item: { ...sheet.units[0].items[0], ratings: [
      { ...sheet.units[0].items[0].ratings[0], value: 1, state: 'RATED' as const },
      { ...sheet.units[0].items[0].ratings[1], value: 3, state: 'RATED' as const },
    ] } }));
    const view = renderCapture({ saveQuantity, saveRating, saveRatings });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    const next = await screen.findByRole('button', { name: 'Alle 3 erfüllt, weiter' });
    await userEvent.type(rating, '1');

    // Der Pointer-Klick auf Weiter löst zuerst Blur/Speichern des Felds aus.
    await userEvent.click(next);
    await waitFor(() => expect(saveRating).toHaveBeenCalledTimes(1));
    expect(view.container.querySelector('.check-capture__action-error')).toBeEmptyDOMElement();
    expect(view.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');
    await act(async () => { pendingRatings.shift()!(); });
    // Die Weiter-Aktion wartet die laufende Speicherung ab; ein evtl. folgender Wiederholungsaufruf wird ebenfalls beantwortet.
    await waitFor(() => {
      while (pendingRatings.length > 0) pendingRatings.shift()!();
      expect(view.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer');
    });
    expect(saveQuantity).toHaveBeenCalledTimes(1);
    expect(saveRatings).toHaveBeenCalledTimes(1);
    expect(view.container.querySelector('.check-capture__action-error')).not.toHaveTextContent('Die Bewertungen konnten nicht gespeichert werden');
  }, 10000);

  it('lässt einen fehlgeschlagenen Sammel-PUT am Prüfmerkmal mit Fokus auf der Aktion', async () => {
    const view = renderCapture({ saveRatings: vi.fn(async () => { throw new ApiError(503, 'SERVICE_UNAVAILABLE'); }) });
    const button = await screen.findByRole('button', { name: 'Alle 3 erfüllt, weiter' });
    await userEvent.click(button);
    expect(await screen.findByText('Die Bewertungen konnten nicht gespeichert werden. Prüfen Sie die Eingaben und versuchen Sie es erneut.')).toBeInTheDocument();
    await waitFor(() => expect(button).toHaveFocus());
    expect(view.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');
  });

  it('verlangt eine nicht leere Begründung, bevor der Bildschirm verlassen wird', async () => {
    const view = renderCapture();
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.click(screen.getByRole('button', { name: 'bestückt: nicht bewertet' }));
    const reason = await screen.findByRole('textbox', { name: 'Begründung für bestückt' });
    await userEvent.click(screen.getByRole('button', { name: 'Rest erfüllt, weiter' }));
    expect(await screen.findByText('Begründung eintragen.')).toBeInTheDocument();
    await waitFor(() => expect(reason).toHaveFocus());
    expect(view.deps.saveRating).not.toHaveBeenCalled();
  });

  it('zeigt Menge 0 lokal als Feldfehler und sendet weder beim Verlassen noch beim Sammelklick', async () => {
    const view = renderCapture({ saveQuantity: vi.fn(async () => undefined), saveRatings: vi.fn(async () => undefined) });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '0');
    const error = 'Menge 0 ist nicht möglich. Ist nichts zu bewerten, wählen Sie „WC 1 Mülleimer nicht bewerten“ und geben Sie eine Begründung ein.';
    expect(await screen.findByText(error, { selector: '#capture-quantity-error' })).toBeInTheDocument();
    expect(quantity).toHaveValue('0');
    expect(quantity).toHaveAttribute('aria-invalid', 'true');
    expect(quantity).toHaveAttribute('aria-describedby', expect.stringContaining('capture-quantity-error'));
    expect(screen.getByRole('button', { name: 'WC 1 Mülleimer nicht bewerten' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Alle 3 erfüllt, weiter' }));
    expect(quantity).toHaveFocus();
    expect(view.deps.saveQuantity).not.toHaveBeenCalled();
    expect(view.deps.saveRatings).not.toHaveBeenCalled();
    expect(view.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');
  });

  it('akzeptiert und sendet die Bewertung 0 ohne Feldfehler', async () => {
    const saveRating = vi.fn(async () => undefined);
    renderCapture({ saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, '0');
    fireEvent.blur(rating);

    await waitFor(() => expect(saveRating).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', 0));
    expect(rating).not.toHaveAttribute('aria-invalid');
    expect(screen.queryByText('Mit Komma schreiben, z. B. 1,5')).not.toBeInTheDocument();
  });

  it('zeigt QUANTITY_MUST_BE_POSITIVE aus der realen 422-Fehlerform am Mengenfeld und blockiert den Wechsel', async () => {
    const view = renderCapture({ saveQuantity: vi.fn(async () => { throw new ApiError(422, 'VALIDATION_FAILED', [
      { field: 'quantity', code: 'QUANTITY_MUST_BE_POSITIVE' },
    ]); }) });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '2');
    await userEvent.click(screen.getByRole('link', { name: 'Als Nächstes: WC 2, Mülleimer' }));
    const error = 'Menge 0 ist nicht möglich. Ist nichts zu bewerten, wählen Sie „WC 1 Mülleimer nicht bewerten“ und geben Sie eine Begründung ein.';
    expect(await screen.findByText(error, { selector: '#capture-quantity-error' })).toBeInTheDocument();
    expect(quantity).toHaveValue('2');
    expect(quantity).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(quantity).toHaveFocus());
    expect(view.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');
  });

  it('aktualisiert nach Speicherantwort den Fortschritt und bietet keinen Knopf Nächste offene Bewertung', async () => {
    const saveRating = vi.fn(async () => ({ item: { ...sheet.units[0].items[0], quantity: 3,
      ratings: [{ qualityElementType: 'bestückt', value: 2, state: 'RATED' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] } }));
    const refreshing = renderCapture({ load: vi.fn(async () => structuredClone(sheet)), saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    expect(screen.queryByRole('button', { name: 'Nächste offene Bewertung' })).not.toBeInTheDocument();
    await userEvent.type(rating, '2');
    await userEvent.tab();
    await waitFor(() => expect(saveRating).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('2 von 3 Bewertungen')).toBeInTheDocument());
    expect(await runAxe(refreshing.container)).toEqual([]);
  });

  it('zeigt mit gespeicherter Begründung weder Sammelklick noch Weiter-Knopf an (Weg weiter: Link "Als Nächstes")', async () => {
    const load = vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].reason = 'Tür verschlossen'; data.units[0].items[0].ratings.forEach((rating) => { rating.state = 'REASONED'; }); return data; });
    renderCapture({ load });
    await screen.findByText('Begründet nicht bewertet: Tür verschlossen');
    expect(screen.queryByRole('button', { name: 'Weiter' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /erfüllt, weiter/u })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Als Nächstes: WC 2, Mülleimer' })).toBeInTheDocument();
  });

  it('Prüfmerkmal-Begründung leert Menge und Rating-Felder, blockiert Sammelklick und lässt Weiter bedienbar', async () => {
    const updated = { ...sheet.units[0].items[0], quantity: null, reason: 'Baustelle', ratings: sheet.units[0].items[0].ratings.map((rating) => ({
      ...rating, value: null, reason: 'Baustelle', reasonLevel: 'ITEM' as const, state: 'REASONED',
    })) };
    const saveReason = vi.fn(async (_client: string, _check: string, _unit: string, _item: string, reason: string | null) => ({ item: { ...updated, reason } }));
    const view = renderCapture({ saveReason });
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    const toggle = screen.getByRole('button', { name: 'WC 1 Mülleimer nicht bewerten' });
    await userEvent.click(toggle);
    const reason = screen.getByRole('textbox', { name: 'Begründung' });
    await userEvent.type(reason, 'Baustelle');
    fireEvent.blur(reason);
    await waitFor(() => expect(saveReason).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'Baustelle'));
    await waitFor(() => expect(screen.getByLabelText('Menge (Stück)')).toBeDisabled());
    expect(screen.getByLabelText('Menge (Stück)')).toBeDisabled();
    expect(screen.getByLabelText('Menge (Stück)')).toHaveValue('');
    expect(view.container.querySelector('.check-capture__ratings')).toHaveAttribute('hidden');
    for (const quality of ['bestückt', 'geleert']) {
      expect(screen.queryByRole('textbox', { name: `${quality}, erfüllt, von 0` })).not.toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: `${quality}, erfüllt, von 0`, hidden: true })).toBeDisabled();
      expect(screen.getByRole('textbox', { name: `${quality}, erfüllt, von 0`, hidden: true })).toHaveValue('');
      expect(screen.getByRole('button', { name: `${quality}: bewertet`, hidden: true })).toBeDisabled();
      expect(screen.getByRole('button', { name: `${quality}: nicht bewertet`, hidden: true })).toBeDisabled();
      expect(view.container.querySelector(`[data-quality="${quality}"] .check-capture__everything-ok`)).toBeDisabled();
      expect(screen.queryByRole('textbox', { name: `Begründung für ${quality}` })).not.toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Rest erfüllt, weiter' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Weiter' })).not.toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('nimmt eine gespeicherte Prüfmerkmal-Begründung ohne Rückfrage zurück und zeigt leere, bedienbare Felder', async () => {
    const reasoned = structuredClone(sheet);
    reasoned.units[0].items[0] = { ...reasoned.units[0].items[0], quantity: null, reason: 'Baustelle', ratings: reasoned.units[0].items[0].ratings.map((rating) => ({
      ...rating, value: null, reason: 'Baustelle', reasonLevel: 'ITEM', state: 'REASONED',
    })) };
    const load = vi.fn(async () => structuredClone(reasoned));
    const cleared = { ...reasoned.units[0].items[0], reason: null, ratings: reasoned.units[0].items[0].ratings.map((rating) => ({
      ...rating, value: null, reason: null, reasonLevel: null, state: 'MISSING',
    })) };
    const saveReason = vi.fn(async () => ({ item: cleared }));
    renderCapture({ load, saveReason });
    const toggle = await screen.findByRole('button', { name: 'WC 1 Mülleimer nicht bewerten' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.pointerDown(toggle);
    await userEvent.click(toggle);
    await waitFor(() => expect(saveReason).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', null));
    expect(screen.getByLabelText('Menge (Stück)')).toBeEnabled();
    expect(screen.getByLabelText('Menge (Stück)')).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 0' })).toBeEnabled();
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 0' })).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Alle 3 erfüllt, weiter' })).toBeEnabled();
  });

  it('hält den Prüfmerkmal-Umschalter bei der Antwort fokussierbar, aber aria-deaktiviert', async () => {
    let finish!: (value: { item: CheckStructure['units'][number]['items'][number] }) => void;
    const saveReason = vi.fn(() => new Promise<{ item: CheckStructure['units'][number]['items'][number] }>((resolve) => { finish = resolve; }));
    const reasoned = structuredClone(sheet);
    reasoned.units[0].items[0] = { ...reasoned.units[0].items[0], reason: 'Baustelle', quantity: null, ratings: reasoned.units[0].items[0].ratings.map((rating) => ({
      ...rating, value: null, reason: 'Baustelle', reasonLevel: 'ITEM', state: 'REASONED',
    })) };
    renderCapture({ load: async () => reasoned, saveReason });
    const toggle = await screen.findByRole('button', { name: 'WC 1 Mülleimer nicht bewerten' });
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    fireEvent.pointerDown(toggle);
    await userEvent.click(toggle);
    expect(saveReason).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', null);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-disabled', 'true'));
    expect(toggle).toBeEnabled();
    expect(toggle).toHaveFocus();
    finish({ item: { ...sheet.units[0].items[0], quantity: null, reason: 'Baustelle', ratings: sheet.units[0].items[0].ratings.map((rating) => ({
      ...rating, value: null, reason: 'Baustelle', reasonLevel: 'ITEM', state: 'REASONED',
    })) } });
    await waitFor(() => expect(toggle).toHaveAttribute('aria-pressed', 'true'));
  });

  it('verwirft ITEM_NOT_RATED-Eingaben und meldet die Zahl am Erfassungsbildschirm', async () => {
    const store = new MemoryDraftStore();
    await Promise.all([
      store.put({ id: 'item-quantity', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', kind: 'quantity', value: 4, enteredAt: 1 }),
      store.put({ id: 'item-rating', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt', kind: 'rating', value: 2, enteredAt: 2 }),
      store.put({ id: 'item-rating-reason', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', quality: 'geleert', kind: 'ratingReason', value: 'nicht möglich', enteredAt: 3 }),
    ]);
    const reasoned = structuredClone(sheet);
    reasoned.units[0].items[0] = { ...reasoned.units[0].items[0], quantity: null, reason: 'Baustelle', ratings: reasoned.units[0].items[0].ratings.map((rating) => ({
      ...rating, value: null, reason: 'Baustelle', reasonLevel: 'ITEM', state: 'REASONED',
    })) };
    const load = vi.fn(async () => structuredClone(reasoned));
    renderCapture({ username: 'anna', draftStore: store, load,
      saveQuantity: vi.fn().mockRejectedValue(new ApiError(409, 'ITEM_NOT_RATED')) });
    expect(await screen.findByText('3 Eingaben wurden nicht übernommen, weil dieses Prüfmerkmal inzwischen begründet nicht bewertet ist.')).toHaveAttribute('role', 'status');
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toEqual([]);
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(screen.getByLabelText('Menge (Stück)')).toBeDisabled();
  });

  it('verwirft UNIT_EXCLUDED-Eingaben und meldet die Zahl, ITEM_NOT_RATED bleibt davon getrennt', async () => {
    const store = new MemoryDraftStore();
    await Promise.all([
      store.put({ id: 'excluded-quantity', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', kind: 'quantity', value: 4, enteredAt: 1 }),
      store.put({ id: 'excluded-rating', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', quality: 'bestückt', kind: 'rating', value: 2, enteredAt: 2 }),
      store.put({ id: 'excluded-reason', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer', quality: 'geleert', kind: 'ratingReason', value: 'nicht zugänglich', enteredAt: 3 }),
    ]);
    const load = vi.fn(async () => {
      const current = structuredClone(sheet);
      current.units[0].reason = 'Wiederverschmutzung';
      return current;
    });
    renderCapture({ username: 'anna', draftStore: store, load,
      saveQuantity: vi.fn().mockRejectedValue(new ApiError(409, 'UNIT_EXCLUDED')) });
    expect(await screen.findByText('WC 1 wurde inzwischen aus der Wertung genommen. 3 Eingaben wurden nicht übernommen.')).toHaveAttribute('role', 'status');
    await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toEqual([]);
  });

  it('UNIT_EXCLUDED-Schutz betrifft exakt die Sperrung der Erfassungsfelder', async () => {
    const excluded = structuredClone(sheet);
    excluded.units[0].reason = 'Wiederverschmutzung';
    excluded.units[0].items[0].quantity = null;
    excluded.units[0].items[0].ratings = excluded.units[0].items[0].ratings.map((rating) => ({ ...rating,
      value: null, reason: 'Wiederverschmutzung', reasonLevel: 'UNIT', state: 'REASONED' }));
    const view = renderCapture({ load: async () => excluded });
    await screen.findAllByText('Nicht bewertet: Wiederverschmutzung');
    expect(screen.getByLabelText('Menge (Stück)')).toBeDisabled();
    expect(screen.getByLabelText('Menge (Stück)')).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 0' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'bestückt: bewertet' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'bestückt: nicht bewertet' })).toBeDisabled();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('speichert Vorbelegung vor Bewertung, verhindert Wert über Menge und setzt Fokus auf Fehlerfeld', async () => {
    const user = userEvent.setup();
    const view = renderCapture({ saveRating: vi.fn(async () => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY', params: { quantity: 3 } }]); }) });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await user.type(rating, '4');
    await user.tab();
    expect(await screen.findByText('Höchstens 3 möglich, die Menge ist 3.')).toBeInTheDocument();
    expect(document.getElementById('capture-rating-error-0')).toHaveTextContent('Höchstens 3 möglich, die Menge ist 3.');
    expect(rating).toHaveAttribute('aria-describedby', expect.stringContaining('capture-rating-error-0'));
    await waitFor(() => expect(rating).toHaveFocus());
    expect(view.deps.saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 3);
    expect(view.deps.saveRating).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', 4);
    expect(rating).toHaveValue('4');
    view.unmount();
  });

  it('markiert bei zu kleiner Menge nur die zu hohen Bewertungen mit Text, die Menge nur mit rotem Rand', async () => {
    const load = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].ratings = [
        { qualityElementType: 'Sichtbar', value: 1.5, state: 'RATED' },
        { qualityElementType: 'Geruch', value: 3, state: 'RATED' },
        { qualityElementType: 'Vollständig', value: null, state: 'MISSING' },
      ];
      return data;
    });
    const saveQuantity = vi.fn(async () => {
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_BELOW_VALUES' }]);
    });
    const view = renderCapture({ load, saveQuantity });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '2,5');
    fireEvent.blur(quantity);

    expect(await screen.findByText('Höchstens 2,5 möglich, die Menge ist 2,5.')).toBeInTheDocument();
    expect(screen.getAllByText('Höchstens 2,5 möglich, die Menge ist 2,5.')).toHaveLength(1);
    expect(screen.getByRole('textbox', { name: /^Geruch, erfüllt/ })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: /^Sichtbar, erfüllt/ })).not.toHaveAttribute('aria-invalid', 'true');
    expect(quantity).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById('capture-quantity-error')).toBeEmptyDOMElement();
    expect(saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 2.5);
    view.unmount();
  });

  it('zeigt die serverseitig abgelehnte zu kleine Menge (Warteschlange) nur mit rotem Rand und ohne Text', async () => {
    const store = new MemoryDraftStore();
    const load = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].ratings = [
        { qualityElementType: 'Geruch', value: 3, state: 'RATED' },
        { qualityElementType: 'Sichtbar', value: 1, state: 'RATED' },
      ];
      return data;
    });
    const saveQuantity = vi.fn(async () => {
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_BELOW_VALUES' }]);
    });
    const view = renderCapture({ load, username: 'anna', draftStore: store, saveQuantity });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '2');
    fireEvent.blur(quantity);

    await waitFor(() => expect(saveQuantity).toHaveBeenCalled());
    await waitFor(() => expect(view.container.querySelector('.check-capture__status')).not.toHaveTextContent('Speichert'));
    expect(quantity).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById('capture-quantity-error')).toBeEmptyDOMElement();
    expect(screen.getByRole('textbox', { name: /^Geruch, erfüllt/ })).toHaveAttribute('aria-invalid', 'true');
    view.unmount();
  });

  it('markiert bei gleichem Höchstwert alle gleich hohen Bewertungen', async () => {
    const load = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].ratings = [
        { qualityElementType: 'Geruch', value: 3, state: 'RATED' },
        { qualityElementType: 'Sichtbar', value: 3, state: 'RATED' },
      ];
      return data;
    });
    const view = renderCapture({ load, saveQuantity: vi.fn(async () => {
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_BELOW_VALUES' }]);
    }) });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '2');
    fireEvent.blur(quantity);

    await waitFor(() => expect(screen.getByRole('textbox', { name: /^Geruch, erfüllt/ })).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByRole('textbox', { name: /^Sichtbar, erfüllt/ })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getAllByText('Höchstens 2 möglich, die Menge ist 2.')).toHaveLength(2);
    view.unmount();
  });

  it('nimmt die Markierung zurück, sobald Menge und Bewertungen wieder zusammenpassen', async () => {
    const load = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].ratings = [
        { qualityElementType: 'Geruch', value: 3, state: 'RATED' },
        { qualityElementType: 'Sichtbar', value: 1, state: 'RATED' },
      ];
      return data;
    });
    const view = renderCapture({ load, saveQuantity: vi.fn(async () => {
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_BELOW_VALUES' }]);
    }) });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '2');
    expect(await screen.findByText('Höchstens 2 möglich, die Menge ist 2.')).toBeInTheDocument();
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '3');
    await waitFor(() => expect(screen.queryByText(/Höchstens \d+ möglich/)).not.toBeInTheDocument());
    expect(quantity).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('textbox', { name: /^Geruch, erfüllt/ })).not.toHaveAttribute('aria-invalid', 'true');
    view.unmount();
  });

  it('markiert beim Erhöhen einer Bewertung über die Menge Bewertung und Menge, nennt den Text aber nur an der Bewertung', async () => {
    const view = renderCapture({ saveRating: vi.fn(async () => {
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY' }]);
    }) });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.clear(rating);
    await userEvent.type(rating, '4');

    expect(await screen.findByText('Höchstens 3 möglich, die Menge ist 3.')).toBeInTheDocument();
    expect(rating).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Menge (Stück)')).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById('capture-quantity-error')).toBeEmptyDOMElement();
    await userEvent.clear(rating);
    await userEvent.type(rating, '3');
    await waitFor(() => expect(rating).not.toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByLabelText('Menge (Stück)')).not.toHaveAttribute('aria-invalid', 'true');
    view.unmount();
  });

  it('bezieht einen lokal gespeicherten Ratingwert in die Markierung ein', async () => {
    const store = new MemoryDraftStore();
    await store.put({ id: 'local-maximum', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer',
      quality: 'Vollständig', kind: 'rating', value: 4, enteredAt: 1 });
    let online = false;
    vi.spyOn(window.navigator, 'onLine', 'get').mockImplementation(() => online);
    const load = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].ratings = [
        { qualityElementType: 'Geruch', value: 3, state: 'RATED' },
        { qualityElementType: 'Sichtbar', value: 1.5, state: 'RATED' },
        { qualityElementType: 'Vollständig', value: null, state: 'MISSING' },
      ];
      return data;
    });
    const saveRating = vi.fn().mockRejectedValue(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_BELOW_VALUES' }]));
    const view = renderCapture({ load, username: 'anna', draftStore: store, saveRating });
    const local = await screen.findByRole('textbox', { name: 'Vollständig, erfüllt, von 3' });
    expect(local).toHaveValue('4');
    online = true;
    fireEvent(window, new Event('online'));

    await waitFor(() => expect(local).toHaveAttribute('aria-invalid', 'true'));
    expect(screen.getByLabelText('Menge (Stück)')).toHaveAttribute('aria-invalid', 'true');
    expect(document.getElementById('capture-quantity-error')).toBeEmptyDOMElement();
    expect(saveRating).toHaveBeenCalled();
    view.unmount();
  });

  it('leere Menge verhindert Bewertung; Fehler im Mengenfeld und speichern wird nicht aufgerufen', async () => {
    const user = userEvent.setup();
    const view = renderCapture({ load: vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].quantity = null; data.units[0].items[0].defaultQuantity = null; data.units[0].items[0].ratings.forEach((rating) => { rating.value = null; }); return data; }) });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await user.clear(quantity);
    await user.type(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 0' }), '1');
    await user.tab();
    expect(await screen.findByText('Menge eintragen', { selector: '#capture-quantity-error' })).toBeInTheDocument();
    await waitFor(() => expect(quantity).toHaveFocus());
    expect(view.deps.saveRating).not.toHaveBeenCalled();
    expect(view.deps.saveQuantity).not.toHaveBeenCalled();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();
  });

  it('kennzeichnet erledigte Bewertungszeilen (gespeicherter Wert, begründet nicht bewertet) mit grünem Rahmen, offene nicht', async () => {
    const data = structuredClone(sheet);
    data.units[0].items[0].quantity = 3;
    data.units[0].items[0].ratings = [
      { qualityElementType: 'bestückt', value: 2, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'geleert', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
    ];
    const view = renderCapture({ load: async () => data });
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    const rated = view.container.querySelector('[data-quality="bestückt"]') as HTMLElement;
    const reasoned = view.container.querySelector('[data-quality="geleert"]') as HTMLElement;
    expect(rated).toHaveClass('check-capture__rating--rated');
    expect(reasoned).toHaveClass('check-capture__rating--reasoned');
    expect(within(rated).getByText('Bewertet')).toHaveClass('visually-hidden');
    expect(within(reasoned).getByText('Bewertet')).toHaveClass('visually-hidden');
    view.unmount();

    const open = renderCapture();
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    expect(open.container.querySelector('.check-capture__rating--rated, .check-capture__rating--reasoned')).toBeNull();
    expect(screen.queryByText('Bewertet')).not.toBeInTheDocument();
  });

  it('setzt das Mengenfeld in die Zeile der Überschrift, zeigt daneben nur die Einheit und behält den zugänglichen Namen', async () => {
    const view = renderCapture();
    const field = await screen.findByLabelText('Menge (Stück)');
    const row = view.container.querySelector('.check-capture__heading-row') as HTMLElement;
    expect(row).toContainElement(screen.getByRole('heading', { level: 1 }));
    expect(row).toContainElement(field);
    const unit = row.querySelector('.check-capture__unit') as HTMLElement;
    expect(unit).toHaveTextContent('Stück');
    expect(unit).toHaveAttribute('aria-hidden', 'true');
    expect(row.querySelector('label[for="capture-quantity"]')).toHaveClass('visually-hidden');
  });

  it('zeigt oben links "Zurück: ..." (nur mit vorherigem Prüfmerkmal), in der Mitte "Übersicht" und rechts "Als Nächstes"; der Zurück-Knopf unten entfällt', async () => {
    const three = structuredClone(sheet);
    three.units.push({ name: 'WC 3', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: 1, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'sauber', value: null, state: 'MISSING', reason: null, reasonLevel: null }] }] });
    const middle = renderCapture({ unit: 'WC 2', load: async () => structuredClone(three) });
    const back = await screen.findByRole('link', { name: 'Zurück: WC 1, Mülleimer' });
    const bar = middle.container.querySelector('.check-capture__topbar') as HTMLElement;
    expect([...bar.children].map((node) => node.textContent?.trim())).toEqual(['Zurück: WC 1, Mülleimer', 'Übersicht', 'Als Nächstes: WC 3, Mülleimer']);
    expect(screen.queryByRole('button', { name: 'Zurück' })).not.toBeInTheDocument();
    await userEvent.click(back);
    await waitFor(() => expect(middle.router.state.location.pathname).toContain('/units/WC%201/items/'));
    middle.unmount();

    const first = renderCapture();
    await screen.findByRole('link', { name: 'Übersicht' });
    expect(screen.queryByRole('link', { name: /^Zurück:/u })).not.toBeInTheDocument();
    first.unmount();
  });
  it('bietet am letzten Prüfmerkmal dieselbe Sammelaktion als Link zur Zusammenfassung an ("Alle 2 erfüllt, weiter zur Zusammenfassung", "Rest erfüllt ...", sonst "Weiter zur Zusammenfassung")', async () => {
    const last = (ratings: CheckStructure['units'][number]['items'][number]['ratings']) => async () => {
      const data = structuredClone(sheet);
      data.units[1].items[0].quantity = 2;
      data.units[1].items[0].ratings = ratings;
      return data;
    };
    const empty = renderCapture({ unit: 'WC 2', load: last([
      { qualityElementType: 'sauber', value: null, state: 'MISSING', reason: null, reasonLevel: null },
      { qualityElementType: 'trocken', value: null, state: 'MISSING', reason: null, reasonLevel: null }]) });
    expect(await screen.findByRole('link', { name: 'Alle 2 erfüllt, weiter zur Zusammenfassung' })).toHaveAttribute('href', expect.stringContaining('/summary'));
    empty.unmount();

    const some = renderCapture({ unit: 'WC 2', load: last([
      { qualityElementType: 'sauber', value: 1, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'trocken', value: null, state: 'MISSING', reason: null, reasonLevel: null }]) });
    expect(await screen.findByRole('link', { name: 'Rest erfüllt, weiter zur Zusammenfassung' })).toBeInTheDocument();
    some.unmount();

    const reasonedWithMissing = renderCapture({ unit: 'WC 2', load: last([
      { qualityElementType: 'sauber', value: 1, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'trocken', value: null, state: 'MISSING', reason: null, reasonLevel: null },
      { qualityElementType: 'vollständig', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
    ]) });
    const remaining = await screen.findByRole('link', { name: 'Rest erfüllt, weiter zur Zusammenfassung' });
    expect(remaining.textContent).not.toMatch(/\d/u);
    reasonedWithMissing.unmount();

    const emptyAndReasoned = renderCapture({ unit: 'WC 2', load: last([
      { qualityElementType: 'sauber', value: null, state: 'MISSING', reason: null, reasonLevel: null },
      { qualityElementType: 'trocken', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
    ]) });
    expect(await screen.findByRole('link', { name: 'Rest erfüllt, weiter zur Zusammenfassung' })).toBeInTheDocument();
    emptyAndReasoned.unmount();

    const reasonedAndRated = renderCapture({ unit: 'WC 2', load: last([
      { qualityElementType: 'sauber', value: 1, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'trocken', value: 2, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'vollständig', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
    ]) });
    expect(await screen.findByRole('link', { name: 'Weiter zur Zusammenfassung' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Rest erfüllt/u })).not.toBeInTheDocument();
    reasonedAndRated.unmount();

    const savedAndReasoned = renderCapture({ unit: 'WC 2', load: last([
      { qualityElementType: 'sauber', value: 1, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'trocken', value: 2, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'vollständig', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
    ]) });
    expect(await screen.findByRole('link', { name: 'Weiter zur Zusammenfassung' })).toBeInTheDocument();
    savedAndReasoned.unmount();

    const done = renderCapture({ unit: 'WC 2', load: last([
      { qualityElementType: 'sauber', value: 1, state: 'RATED', reason: null, reasonLevel: null },
      { qualityElementType: 'trocken', value: 2, state: 'RATED', reason: null, reasonLevel: null }]) });
    expect(await screen.findByRole('link', { name: 'Weiter zur Zusammenfassung' })).toBeInTheDocument();
    done.unmount();
  });
  it('bietet am letzten Prüfmerkmal oben rechts "Zur Zusammenfassung" als Link an; bei aktivem "Prüfmerkmal nicht bewerten" entfällt der Link unter den Bewertungen', async () => {
    const view = renderCapture({ unit: 'WC 2' });
    const top = await screen.findByRole('link', { name: 'Zur Zusammenfassung' });
    expect(top).toHaveAttribute('href', expect.stringContaining('/summary'));
    expect(top.parentElement).toBe(view.container.querySelector('.check-capture__topbar'));
    expect(view.container.querySelector('.check-capture__primary')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'WC 2 Mülleimer nicht bewerten' }));
    await waitFor(() => expect(view.container.querySelector('.check-capture__primary')).not.toBeInTheDocument());
    expect(screen.getByRole('link', { name: 'Zur Zusammenfassung' })).toBeInTheDocument();
  });
  it('zeigt "Als Nächstes" als Link rechts neben "Übersicht", mit Adresse, und prüft wie bisher der Knopf (Pflichtbegründung hält auf der Seite)', async () => {
    const view = renderCapture();
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    const link = screen.getByRole('link', { name: 'Als Nächstes: WC 2, Mülleimer' });
    expect(link).toHaveAttribute('href', expect.stringContaining('/units/WC%202/items/M%C3%BClleimer'));
    expect(link.parentElement).toBe(view.container.querySelector('.check-capture__topbar'));
    expect(link.parentElement).toContainElement(screen.getByRole('link', { name: 'Übersicht' }));
    expect(screen.queryByRole('button', { name: 'Weiter' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'bestückt: nicht bewertet' }));
    await userEvent.click(link);
    expect(await screen.findByText('Begründung eintragen.')).toBeInTheDocument();
    expect(view.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');
  });

  it('zeigt abgeschlossene Daten lesbar, Fehlerpfad behält Wert, Navigation linear', async () => {
    const failing = renderCapture({ saveQuantity: vi.fn(async () => { throw new ApiError(503, 'SERVICE_UNAVAILABLE'); }) });
    const input = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(input); await userEvent.type(input, '4'); fireEvent.blur(input);
    expect(await screen.findByText('Nicht gespeichert.')).toBeInTheDocument();
    expect(input).toHaveValue('4');
    expect(failing.router.state.location.pathname).toContain('/units/WC%201/items/M%C3%BClleimer');
    failing.unmount();

    const navigating = renderCapture();
    await screen.findByRole('heading', { name: 'WC 1: Mülleimer' });
    await userEvent.click(screen.getByRole('link', { name: 'Als Nächstes: WC 2, Mülleimer' }));
    await waitFor(() => expect(navigating.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer'));
    expect(navigating.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer');
    navigating.unmount();
  });

  it('macht nach CHECK_COMPLETED lesend, erhält Eingaben, fokussiert die Überschrift und sendet nichts mehr', async () => {
    const saveQuantity = vi.fn(async () => { throw new ApiError(409, 'CHECK_COMPLETED'); });
    const saveRating = vi.fn(async () => { throw new ApiError(409, 'CHECK_COMPLETED'); });
    const load = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].ratings = [
        { qualityElementType: 'bestückt', value: 2, state: 'RATED', reason: null, reasonLevel: null },
        { qualityElementType: 'geleert', value: null, state: 'REASONED', reason: 'Nicht zugänglich', reasonLevel: 'RATING' },
      ];
      return data;
    });
    const view = renderCapture({ load, saveQuantity, saveRating });
    const quantity = await screen.findByRole('textbox', { name: 'Menge (Stück)' });
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '4');
    fireEvent.blur(quantity);

    expect(await screen.findByText('Diese Prüfung wurde abgeschlossen. Ihre letzten Eingaben wurden nicht übernommen.')).toHaveAttribute('role', 'status');
    const heading = screen.getByRole('heading', { level: 1, name: 'WC 1: Mülleimer' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(quantity).toHaveAttribute('readonly');
    expect(quantity).toHaveValue('4');
    const rating = screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 4' });
    expect(rating).toHaveAttribute('readonly');
    expect(rating).not.toBeDisabled();
    expect(rating).toHaveValue('2');
    const reason = screen.getByRole('textbox', { name: 'Begründung für geleert' });
    expect(reason).toHaveAttribute('readonly');
    expect(reason).not.toBeDisabled();
    expect(reason).toHaveValue('Nicht zugänglich');
    expect(screen.getByRole('button', { name: 'bestückt: nicht bewertet' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('link', { name: 'Zurück zur Prüfung' })).toHaveAttribute('href', '/my-clients/Demo/checks/private-check');
    expect(screen.queryByRole('link', { name: 'Zur Ansicht der Prüfung' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Übersicht' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zurück zur Prüfung' })).toHaveClass('check-capture__overview-link--back');
    expect(screen.queryByRole('button', { name: 'Weiter' })).not.toBeInTheDocument();

    fireEvent.blur(quantity);
    await userEvent.click(screen.getByRole('link', { name: 'Zurück zur Prüfung' }));
    expect(saveQuantity).toHaveBeenCalledTimes(1);
    expect(saveRating).not.toHaveBeenCalled();
    view.unmount();
  });

  it('meldet beim Speichern eine inzwischen gelöschte Prüfung mit Rückweg zur Liste', async () => {
    const saveQuantity = vi.fn(async () => { throw new ApiError(404, 'CHECK_NOT_FOUND'); });
    const view = renderCapture({ saveQuantity });
    const quantity = await screen.findByRole('textbox', { name: 'Menge (Stück)' });
    await userEvent.clear(quantity); await userEvent.type(quantity, '4'); fireEvent.blur(quantity);
    expect(await screen.findByText('Diese Prüfung existiert nicht mehr.')).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('link', { name: 'Zur Prüfungsliste' })).toHaveAttribute('href', '/my-clients/Demo/checks');
    expect(saveQuantity).toHaveBeenCalledOnce();
    view.unmount();
  });

  it('zeigt den Direktaufruf einer abgeschlossenen Prüfung lesend auf dem Prüfmerkmal', async () => {
    const load = vi.fn(async () => ({ ...sheet, state: 'COMPLETED' as const }));
    const deps: CheckCaptureDeps = { client: 'Demo', canonicalClient: 'Demo', check: 'private-check', unit: 'WC 1', item: 'Mülleimer', membership: 'member', load };
    const router = createMemoryRouter([
      { path: '/my-clients/Demo/checks/private-check/units/:unit/items/:item', element: <CheckCapture deps={deps} /> },
    ], { initialEntries: ['/my-clients/Demo/checks/private-check/units/WC%201/items/M%C3%BClleimer'] });
    const view = renderWithI18n(<RouterProvider router={router} />);
    await screen.findByRole('heading', { level: 1, name: 'WC 1: Mülleimer' });
    expect(screen.queryByText('Diese Prüfung ist abgeschlossen und kann nur gelesen werden.')).not.toBeInTheDocument();
    expect(view.container.querySelector('.check-capture__progress')).not.toBeInTheDocument();
    expect(await screen.findByLabelText('Menge (Stück)')).toHaveAttribute('readonly');
    expect(screen.queryByText('Die Menge wird für die nächste Prüfung vorgeschlagen.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Menge (Stück)')).not.toHaveAttribute('aria-describedby');
    expect(router.state.location.pathname).toBe('/my-clients/Demo/checks/private-check/units/WC%201/items/M%C3%BClleimer');
    expect(load).toHaveBeenCalledTimes(1);
    view.unmount(); router.dispose();
  });

  it('führt die Weiter-Aktion am letzten Bildschirm zur Zusammenfassung', async () => {
    const view = renderCapture({ unit: 'WC 2', item: 'Mülleimer', load: vi.fn(async () => structuredClone(sheet)) });
    await screen.findByRole('textbox', { name: 'sauber, erfüllt, von 2' });
    const link = screen.getByRole('link', { name: 'Weiter zur Zusammenfassung' });
    expect(link).toHaveAttribute('href', '/my-clients/Demo/checks/private-check/summary');
    await userEvent.click(link);
    await waitFor(() => expect(view.router.state.location.pathname).toBe('/my-clients/Demo/checks/private-check/summary'));
  });

  it('nutzt beim Offline-Routenwechsel die zuletzt geladene Prüfungsstruktur mit lokalen Werten', async () => {
    const client = 'Cache-Test';
    const check = 'offline-route-cache';
    const store = new MemoryDraftStore();
    await store.put({ id: 'local-second-rating', client, check, username: 'ben', unit: 'WC 2', item: 'Mülleimer',
      quality: 'sauber', kind: 'rating', value: 2, enteredAt: 1 });
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const load = vi.fn()
      .mockResolvedValueOnce(structuredClone(sheet))
      .mockRejectedValueOnce(new ApiError(0, 'BACKEND_UNREACHABLE'));
    const DynamicCapture = () => {
      const params = useParams();
      return <CheckCapture deps={{ client, canonicalClient: client, check, unit: params.unit ?? '', item: params.item ?? '', membership: 'member',
        load, username: 'ben', draftStore: store }} />;
    };
    const router = createMemoryRouter([{ path: '/my-clients/:client/checks/:check/units/:unit/items/:item', element: <DynamicCapture /> }], { initialEntries: ['/my-clients/Cache-Test/checks/offline-route-cache/units/WC%201/items/M%C3%BClleimer'] });
    const view = renderWithI18n(<RouterProvider router={router} />);

    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await router.navigate('/my-clients/Cache-Test/checks/offline-route-cache/units/WC%202/items/M%C3%BClleimer');

    const rating = await screen.findByRole('textbox', { name: 'sauber, erfüllt, von 2' });
    await waitFor(() => expect(rating).toHaveValue('2'));
    expect(await screen.findByText('nur auf diesem Gerät gespeichert')).toBeInTheDocument();
    expect(screen.getByText('1 Änderung noch nicht gesendet')).toBeInTheDocument();
    expect(view.container.querySelector('.check-capture__save-error')).toBeEmptyDOMElement();
    expect(load).toHaveBeenCalledTimes(2);
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount(); router.dispose();
  });

  it('Netz weg zeigt Zähler und Jetzt senden ohne Banner', async () => {
    const store = new MemoryDraftStore();
    const saveRating = vi.fn().mockRejectedValue(new ApiError(0, 'BACKEND_UNREACHABLE'));
    const view = renderCapture({ username: 'anna', draftStore: store, saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, '1');
    await userEvent.tab();
    expect(await screen.findByText('1 Änderung noch nicht gesendet')).toBeInTheDocument();
    expect(view.container.querySelector('.check-capture__status')).toHaveTextContent('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.');
    expect(screen.getByRole('button', { name: 'Jetzt senden' })).toBeInTheDocument();
    expect(view.container.querySelector('.check-capture__save-error')).not.toHaveTextContent('Nicht gespeichert');
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(1);
    expect(await runAxe(view.container)).toEqual([]);
  });

  describe('Warteschlange: Eingaben warten nicht auf den Server', () => {
    function gatedServer() {
      let release!: () => void;
      const gate = new Promise<void>((resolve) => { release = resolve; });
      const saveQuantity = vi.fn(async () => undefined);
      const saveRating = vi.fn(async () => { await gate; });
      return { saveQuantity, saveRating, release };
    }

    it('nimmt "Alles ok" bei der nächsten Bewertung sofort an, solange die erste noch gesendet wird', async () => {
      const store = new MemoryDraftStore();
      const server = gatedServer();
      renderCapture({ username: 'anna', draftStore: store, saveQuantity: server.saveQuantity, saveRating: server.saveRating });
      const [first, second] = await screen.findAllByRole('button', { name: 'Alles ok' });
      await userEvent.click(first);
      await userEvent.click(second);

      expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).toHaveValue('3');
      expect(screen.getByRole('textbox', { name: 'geleert, erfüllt, von 3' })).toHaveValue('3');
      server.release();
      await waitFor(() => expect(server.saveRating).toHaveBeenCalledTimes(2));
      await waitFor(async () => expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(0));
    });

    it('zweimal "Alles ok" auf dieselbe Bewertung ergibt nur eine Sendung', async () => {
      const store = new MemoryDraftStore();
      const server = gatedServer();
      renderCapture({ username: 'anna', draftStore: store, saveQuantity: server.saveQuantity, saveRating: server.saveRating });
      const [first] = await screen.findAllByRole('button', { name: 'Alles ok' });
      await userEvent.click(first);
      await userEvent.click(first);
      server.release();
      await waitFor(async () => expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(0));
      expect(server.saveRating).toHaveBeenCalledTimes(1);
      expect(server.saveQuantity).toHaveBeenCalledTimes(1);
    });

    it('korrigiert wartende "Alles ok"-Werte, wenn die Menge geändert wird, und sendet den neuen Stand', async () => {
      const store = new MemoryDraftStore();
      const server = gatedServer();
      renderCapture({ username: 'anna', draftStore: store, saveQuantity: server.saveQuantity, saveRating: server.saveRating });
      const [first, second] = await screen.findAllByRole('button', { name: 'Alles ok' });
      await userEvent.click(first);
      await userEvent.click(second);
      const quantity = screen.getByLabelText('Menge (Stück)');
      await userEvent.clear(quantity);
      await userEvent.type(quantity, '2');
      await userEvent.tab();

      await waitFor(() => expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 2' })).toHaveValue('2'));
      expect(screen.getByRole('textbox', { name: 'geleert, erfüllt, von 2' })).toHaveValue('2');
      server.release();
      await waitFor(async () => expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(0));
      const lastRatingValues = new Map<string, unknown>();
      for (const call of server.saveRating.mock.calls as unknown as unknown[][]) lastRatingValues.set(String(call[4]), call[5]);
      expect([...lastRatingValues.entries()]).toEqual([['bestückt', 2], ['geleert', 2]]);
      expect((server.saveQuantity.mock.calls as unknown as unknown[][]).at(-1)?.[3 + 1]).toBe(2);
    });

    it('sendet einen abgelehnten Wert erneut, wenn die Menge erhöht wird, und entfernt die veraltete Meldung', async () => {
      const store = new MemoryDraftStore();
      let serverQuantity = 3;
      const saveQuantity = vi.fn(async (...args: unknown[]) => { serverQuantity = Number(args[4]); });
      const saveRating = vi.fn(async (...args: unknown[]) => {
        if (Number(args[5]) > serverQuantity) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY' }]);
      });
      renderCapture({ username: 'anna', draftStore: store, saveQuantity, saveRating });
      const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
      await userEvent.type(rating, '4'); await userEvent.tab();
      expect(await screen.findByText('Höchstens 3 möglich, die Menge ist 3.')).toBeInTheDocument();

      const quantity = screen.getByLabelText('Menge (Stück)');
      await userEvent.clear(quantity); await userEvent.type(quantity, '4'); await userEvent.tab();

      await waitFor(() => expect(screen.queryByText(/Höchstens \d+ möglich/)).not.toBeInTheDocument());
      expect(saveRating).toHaveBeenLastCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', 4);
      expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 4' })).not.toHaveAttribute('aria-invalid', 'true');
      await waitFor(async () => expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(0));
    });

    it('wartet bei "Weiter" mit der Navigation, bis alle wartenden Eingaben gesendet sind', async () => {
      const store = new MemoryDraftStore();
      const server = gatedServer();
      const view = renderCapture({ username: 'anna', draftStore: store, saveQuantity: server.saveQuantity, saveRating: server.saveRating });
      const [first, second] = await screen.findAllByRole('button', { name: 'Alles ok' });
      await userEvent.click(first);
      await userEvent.click(second);
      await userEvent.click(await screen.findByRole('button', { name: 'Weiter' }));
      expect(view.router.state.location.pathname).toContain('/units/WC%201/items/');
      server.release();
      await waitFor(() => expect(view.router.state.location.pathname).toContain('/units/WC%202/items/'));
      expect(server.saveRating).toHaveBeenCalledTimes(2);
    });
    it('wartet vor dem Verlassen der Seite, bis alle Eingaben gesendet sind', async () => {
      const store = new MemoryDraftStore();
      const server = gatedServer();
      const view = renderCapture({ username: 'anna', draftStore: store, saveQuantity: server.saveQuantity, saveRating: server.saveRating });
      const [first, second] = await screen.findAllByRole('button', { name: 'Alles ok' });
      await userEvent.click(first);
      await userEvent.click(second);
      await userEvent.click(screen.getByRole('link', { name: 'Übersicht' }));
      expect(view.router.state.location.pathname).toContain('/units/WC%201/items/');
      server.release();
      await waitFor(() => expect(view.router.state.location.pathname).toBe('/my-clients/Demo/checks/private-check'));
      expect(server.saveRating).toHaveBeenCalledTimes(2);
    });
  });
  it('echter Offline-Zustand bleibt als lokaler Entwurf statt als fehlgeschlagen markiert', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const store = new MemoryDraftStore();
    const saveRating = vi.fn();
    const view = renderCapture({ username: 'anna', draftStore: store, saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });

    await userEvent.type(rating, '1');
    await userEvent.tab();

    expect(await screen.findByText('2 Änderungen noch nicht gesendet')).toBeInTheDocument();
    expect(screen.getByText('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.')).toHaveAttribute('role', 'status');
    expect(view.container.querySelector('.check-capture__save-error')).not.toHaveTextContent('Nicht gespeichert');
    expect(saveRating).not.toHaveBeenCalled();
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(2);
  });

  it('Jetzt senden stellt zu und entfernt nach Bestätigung den lokalen Eintrag', async () => {
    const store = new MemoryDraftStore();
    const saveRating = vi.fn().mockRejectedValueOnce(new ApiError(0, 'BACKEND_UNREACHABLE')).mockResolvedValue(undefined);
    renderCapture({ username: 'anna', draftStore: store, saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, '1'); await userEvent.tab();
    const action = await screen.findByRole('button', { name: 'Jetzt senden' });
    await userEvent.click(action);
    await waitFor(() => expect(screen.queryByText('1 Änderung noch nicht gesendet')).not.toBeInTheDocument());
    expect(screen.getByText('Gespeichert', { selector: '.check-capture__status' })).toHaveAttribute('role', 'status');
    expect(saveRating).toHaveBeenCalledTimes(2);
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(0);
  });

  it('Sitzung abgelaufen: Link, Eingaben bleiben und Rückkehradresse bleibt erhalten', async () => {
    const store = new MemoryDraftStore();
    const saveRating = vi.fn().mockRejectedValue(new ApiError(401, 'SESSION_EXPIRED'));
    const view = renderCapture({ username: 'anna', draftStore: store, saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, '1'); await userEvent.tab();
    expect(await screen.findByText('Sitzung abgelaufen. Melden Sie sich an, die Eingaben bleiben erhalten.')).toBeInTheDocument();
    expect(rating).toHaveValue('1');
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(1);
    await userEvent.click(screen.getByRole('link', { name: 'Anmelden' }));
    expect(view.router.state.location.pathname).toBe('/login');
    expect(view.router.state.location.state).toEqual({ from: '/my-clients/Demo/checks/private-check/units/WC%201/items/M%C3%BClleimer', sessionExpired: true });
  });

  it('Wiederaufnahme zeigt lokale Werte mit Hinweis vor den Serverwerten', async () => {
    const store = new MemoryDraftStore();
    await store.put({ id: 'local-rating', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer',
      quality: 'bestückt', kind: 'rating', value: 2, enteredAt: 1 });
    renderCapture({ username: 'anna', draftStore: store, saveRating: vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE')) });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await waitFor(() => expect(rating).toHaveValue('2'));
    expect(screen.getByText('nur auf diesem Gerät gespeichert', { selector: '.check-capture__local-hint' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Jetzt senden' })).toBeInTheDocument();
  });

  it('abgelehnte Eingabe bleibt sichtbar und ist mit dem Feldfehler verknüpft', async () => {
    const store = new MemoryDraftStore();
    const saveRating = vi.fn().mockRejectedValue(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY' }]));
    renderCapture({ username: 'anna', draftStore: store, saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, '4'); await userEvent.tab();
    await waitFor(() => expect(rating).toHaveValue('4'));
    expect(await screen.findByText('Höchstens 3 möglich, die Menge ist 3.')).toBeInTheDocument();
    expect(rating).toHaveAttribute('aria-invalid', 'true');
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(1);
  });

  it('behält einen offline gespeicherten Menge-0-Entwurf bei 422 als Feldfehler', async () => {
    const store = new MemoryDraftStore();
    await store.put({ id: 'legacy-zero-quantity', client: 'Demo', check: 'private-check', username: 'anna',
      unit: 'WC 1', item: 'Mülleimer', kind: 'quantity', value: 0, enteredAt: 1 });
    const saveQuantity = vi.fn(async () => { throw new ApiError(422, 'VALIDATION_FAILED', [
      { field: 'quantity', code: 'QUANTITY_MUST_BE_POSITIVE' },
    ]); });
    const view = renderCapture({ username: 'anna', draftStore: store, saveQuantity });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    const error = 'Menge 0 ist nicht möglich. Ist nichts zu bewerten, wählen Sie „WC 1 Mülleimer nicht bewerten“ und geben Sie eine Begründung ein.';
    expect(await screen.findByText(error, { selector: '#capture-quantity-error' })).toBeInTheDocument();
    expect(quantity).toHaveValue('0');
    expect(quantity).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(quantity).toHaveFocus());
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toMatchObject([
      { kind: 'quantity', value: 0 },
    ]);
    expect(view.container.querySelector('.check-capture__status')).toHaveTextContent('Gespeichert');
    expect(saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 0);
  });

  it('CHECK_COMPLETED mit mehreren verworfenen Eingaben nennt die Zahl', async () => {
    const store = new MemoryDraftStore();
    await Promise.all(['bestückt', 'geleert', 'sauber'].map((quality, index) => store.put({ id: `draft-${index}`, client: 'Demo', check: 'private-check',
      username: 'anna', unit: 'WC 1', item: 'Mülleimer', quality, kind: 'rating', value: 1, enteredAt: index })));
    renderCapture({ username: 'anna', draftStore: store, saveRating: vi.fn().mockRejectedValue(new ApiError(409, 'CHECK_COMPLETED')) });
    expect(await screen.findByText('Diese Prüfung wurde abgeschlossen. 3 Eingaben wurden nicht übernommen.')).toHaveAttribute('role', 'status');
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(0);
  });

  it('zeigt ohne lokalen Speicher den bleibenden Hinweis und erfasst weiterhin', async () => {
    const store = new MemoryDraftStore();
    renderCapture({ draftStore: store });
    expect(await screen.findByText('Dieses Gerät kann Eingaben nicht lokal sichern. Bei Netzausfall gehen ungesendete Eingaben verloren.')).toBeInTheDocument();
    const quantity = screen.getByLabelText('Menge (Stück)');
    await userEvent.clear(quantity); await userEvent.type(quantity, '4'); await userEvent.tab();
    expect(screen.getByLabelText('Menge (Stück)')).toHaveValue('4');
  });

  it('stellt Namen, lokalen Hinweis, Fehler, Eingabefeld und Fortschritt in dieser Reihenfolge dar', async () => {
    const store = new MemoryDraftStore();
    await store.put({ id: 'local-rating', client: 'Demo', check: 'private-check', username: 'anna', unit: 'WC 1', item: 'Mülleimer',
      quality: 'bestückt', kind: 'rating', value: 4, enteredAt: 1 });
    const view = renderCapture({ username: undefined, draftStore: store,
      saveRating: vi.fn(async () => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY' }]); }) });
    const field = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(field, '4');
    await userEvent.tab();
    const error = await screen.findByText('Höchstens 3 möglich, die Menge ist 3.');
    const row = field.closest('.check-capture__rating')!;
    const label = row.querySelector('label')!;
    expect(row.firstElementChild).toBe(row.querySelector('.check-capture__rating-heading'));
    expect(label.parentElement).toBe(row.querySelector('.check-capture__rating-heading'));
    expect(row.contains(error)).toBe(true);
    expect(row.querySelector('.check-capture__rating-controls')).toBeInTheDocument();
    expect(field.closest('.check-capture__rating-input')!.compareDocumentPosition(error) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByText('4 von 3 erfüllt')).not.toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt den Toast bei erfolgreicher Serverantwort, aber nicht bei lokalem Speichern', async () => {
    const success = renderCapture();
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, '1');
    await userEvent.tab();
    const announcement = success.container.querySelector('.visually-hidden[role="status"]')!;
    await waitFor(() => expect(announcement).toHaveTextContent('Gespeichert'));
    expect(success.container.querySelector('.check-capture__toast')).toBeInTheDocument();
    expect(success.container.querySelector('.check-capture__toast')).toHaveAttribute('aria-hidden', 'true');
    expect(success.container.querySelector('.check-capture__toast')).toHaveClass('check-capture__toast');
    success.unmount();

    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const store = new MemoryDraftStore();
    renderCapture({ username: 'anna', draftStore: store, saveRating: vi.fn().mockRejectedValue(new ApiError(0, 'BACKEND_UNREACHABLE')) });
    const offlineRating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(offlineRating, '1');
    await userEvent.tab();
    await screen.findByText('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.', { selector: '.check-capture__status' });
    expect(screen.queryByText('Gespeichert')).not.toBeInTheDocument();
    expect(document.querySelector('.check-capture__toast')).not.toBeInTheDocument();
  });

  it('zeigt bei fehlendem IndexedDB und Serverfehler keinen gespeicherten Zustand', async () => {
    vi.stubGlobal('indexedDB', undefined);
    try {
      const view = renderCapture({ username: 'anna', saveQuantity: vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE')) });
      const quantity = await screen.findByLabelText('Menge (Stück)');
      await userEvent.clear(quantity); await userEvent.type(quantity, '4'); fireEvent.blur(quantity);
      expect(await screen.findByText('Dieses Gerät kann Eingaben nicht lokal sichern. Bei Netzausfall gehen ungesendete Eingaben verloren.')).toBeInTheDocument();
      expect(view.container.querySelector('.check-capture__status')).toBeEmptyDOMElement();
      expect(view.container.querySelector('.check-capture__save-error')).toHaveTextContent('Erneut versuchen');
      expect(view.container.querySelector('.check-capture__status')).not.toHaveTextContent('Gespeichert');
    } finally { vi.unstubAllGlobals(); }
  });
});

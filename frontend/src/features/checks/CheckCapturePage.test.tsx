import 'fake-indexeddb/auto';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useParams } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { CheckStructure } from '../../api/checks';
import { runAxe } from '../../test/axe';
import { renderWithI18n } from '../../test/render';
import { CheckCapture, type CheckCaptureDeps } from './CheckCapturePage';
import { CheckOverview } from './CheckOverviewPlaceholder';
import { MemoryDraftStore } from './localDraft/LocalDraftStore';

const sheet: CheckStructure = {
  check: 'private-check', profile: 'Standard', releaseNumber: 1, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
  summary: { total: 3, rated: 1, recorded: 1, missing: 2, reasonedItems: 0, zeroQuantityItems: 0, missingRatings: [] }, counts: { units: 2, items: 2, ratings: 3 },
  units: [
    { name: 'WC 1', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: 3, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] }] },
    { name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: null, quantity: 2, reason: null,
      ratings: [{ qualityElementType: 'sauber', value: 1, state: 'RATED' }] }] },
  ],
};

function renderCapture(overrides: Partial<CheckCaptureDeps> = {}) {
  const deps: CheckCaptureDeps = { client: 'Demo', canonicalClient: 'Demo', check: 'private-check', unit: 'WC 1', item: 'Mülleimer', membership: 'member',
    load: vi.fn(async () => structuredClone(sheet)), saveQuantity: vi.fn(async () => undefined), saveRating: vi.fn(async () => undefined), ...overrides };
  const router = createMemoryRouter([{ path: '*', element: <CheckCapture deps={deps} /> }], { initialEntries: ['/my-clients/Demo/checks/private-check/units/WC%201/items/M%C3%BClleimer'] });
  const view = renderWithI18n(<RouterProvider router={router} />);
  return { ...view, deps, router };
}

describe('CheckCapture', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('zeigt Standardmenge nur als Vorbelegung, benannte Felder und persistente Statuszeile', async () => {
    const view = renderCapture();
    const heading = await screen.findByRole('heading', { level: 1, name: 'WC 1: Mülleimer' });
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() => expect(screen.getByLabelText('Menge (Stück)')).toHaveValue('3'));
    expect(screen.getByText('Standardmenge 3, hier 3')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 3' })).toHaveValue('');
    expect(view.container.querySelector('.check-capture__status')).toHaveTextContent('Gespeichert');
    expect(screen.getByText('1 von 3 bewertet')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' })).toHaveAttribute('value', '1');
    expect(screen.getByRole('button', { name: 'Nächste offene Bewertung' })).toBeInTheDocument();
    expect(view.deps.saveQuantity).not.toHaveBeenCalled();
    expect(await runAxe(view.container)).toEqual([]);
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
    const button = await screen.findByRole('button', { name: /Alle/u });
    await userEvent.click(button);
    const quantity = screen.getByLabelText('Menge (Stück)');
    expect(await screen.findByText('Menge eintragen')).toBeInTheDocument();
    await waitFor(() => expect(quantity).toHaveFocus());
    expect(view.deps.saveQuantity).not.toHaveBeenCalled();
    expect(view.deps.saveRating).not.toHaveBeenCalled();
  });

  it('speichert eine Begründung und zeigt nach Entfernen wieder fehlende Bewertungen', async () => {
    const saveReason = vi.fn(async () => ({ item: { ...sheet.units[0].items[0], reason: 'Tür verschlossen', ratings: sheet.units[0].items[0].ratings.map((rating) => ({ ...rating, state: 'REASONED' })) } }));
    const view = renderCapture({ saveReason });
    await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.click(screen.getByRole('checkbox', { name: 'Nicht bewertet' }));
    const reason = await screen.findByRole('textbox', { name: 'Begründung' });
    await userEvent.type(reason, 'Tür verschlossen');
    await userEvent.tab();
    await waitFor(() => expect(saveReason).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'Tür verschlossen'));
    expect(screen.getByText('Begründet nicht bewertet: Tür verschlossen')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Doch bewerten' })).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('sendet beim Sammelklick nur leere Felder und ignoriert den Doppelklick', async () => {
    const load = vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].ratings[0].value = 1; data.units[0].items[0].ratings[0].state = 'RATED'; return data; });
    let resolve!: () => void;
    const saveRatings = vi.fn(() => new Promise<void>((done) => { resolve = done; }));
    const view = renderCapture({ load, saveRatings });
    const button = await screen.findByRole('button', { name: 'Übrige 1 erfüllt, weiter' });
    await userEvent.dblClick(button);
    await waitFor(() => expect(saveRatings).toHaveBeenCalledTimes(1));
    expect(saveRatings).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', { geleert: 3 });
    resolve();
    await waitFor(() => expect(view.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer'));
  });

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
    await userEvent.click(screen.getByRole('checkbox', { name: 'Nicht bewertet' }));
    const reason = await screen.findByRole('textbox', { name: 'Begründung' });
    await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(await screen.findByText('Begründung eintragen.')).toBeInTheDocument();
    await waitFor(() => expect(reason).toHaveFocus());
    expect(view.deps.saveRating).not.toHaveBeenCalled();
  });

  it('bietet bei Menge 0 keinen Sammelklick und spart den Begründungsschalter aus', async () => {
    const saveQuantity = vi.fn(async () => undefined);
    const saveRatings = vi.fn(async () => undefined);
    renderCapture({ load: vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].defaultQuantity = null; return data; }), saveQuantity, saveRatings });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.type(quantity, '0');
    expect(await screen.findByText('Menge 0: Die Merkmale gelten als begründet nicht bewertet. Eine Begründung ist nicht nötig.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Nicht bewertet' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Keine Gegenstände, weiter' }));
    expect(saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 0);
    expect(saveRatings).not.toHaveBeenCalled();
  });

  it('springt zur nächsten fehlenden Bewertung in Server-Reihenfolge und aktualisiert nach Speicherantwort den Fortschritt', async () => {
    const saveRating = vi.fn(async () => ({ item: { ...sheet.units[0].items[0], quantity: 3,
      ratings: [{ qualityElementType: 'bestückt', value: 2, state: 'RATED' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] } }));
    const navigationLoad = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[1].items[0].ratings[0].state = 'MISSING';
      data.units[1].items[0].ratings[0].value = null;
      return data;
    });
    const view = renderCapture({ load: navigationLoad, saveRating });
    const next = await screen.findByRole('button', { name: 'Nächste offene Bewertung' });
    await userEvent.click(next);
    await waitFor(() => expect(view.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer'));
    view.unmount();

    const refreshing = renderCapture({ load: vi.fn(async () => structuredClone(sheet)), saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(rating, '2');
    await userEvent.tab();
    await waitFor(() => expect(saveRating).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText('2 von 3 bewertet')).toBeInTheDocument());
    expect(await runAxe(refreshing.container)).toEqual([]);
  });

  it('bietet mit gespeicherter Begründung nur Weiter statt Sammelklick an', async () => {
    const load = vi.fn(async () => { const data = structuredClone(sheet); data.units[0].items[0].reason = 'Tür verschlossen'; data.units[0].items[0].ratings.forEach((rating) => { rating.state = 'REASONED'; }); return data; });
    renderCapture({ load });
    await screen.findByText('Begründet nicht bewertet: Tür verschlossen');
    expect(screen.getByRole('button', { name: 'Weiter' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /erfüllt, weiter/u })).not.toBeInTheDocument();
  });

  it('speichert Vorbelegung vor Bewertung, verhindert Wert über Menge und setzt Fokus auf Fehlerfeld', async () => {
    const user = userEvent.setup();
    const view = renderCapture({ saveRating: vi.fn(async () => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY', params: { quantity: 3 } }]); }) });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await user.type(rating, '4');
    await user.tab();
    expect(await screen.findByText('Höchstens 3 möglich, die Menge ist 3.')).toBeInTheDocument();
    await waitFor(() => expect(rating).toHaveFocus());
    expect(view.deps.saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 3);
    expect(view.deps.saveRating).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 'bestückt', 4);
    expect(rating).toHaveValue('4');
    view.unmount();
  });

  it('nennt bei zu kleiner Menge die Zeile mit dem größten Wert und formatiert Dezimalwerte', async () => {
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

    expect(await screen.findByText('Die Menge kann nicht unter 3 liegen: bei „Geruch“ sind 3 erfüllt eingetragen. Zuerst die erfüllte Anzahl korrigieren.')).toBeInTheDocument();
    expect(saveQuantity).toHaveBeenCalledWith('Demo', 'private-check', 'WC 1', 'Mülleimer', 2.5);
    view.unmount();
  });

  it('nennt bei gleichem Höchstwert die erste Zeile in Prüfobjekt-Reihenfolge', async () => {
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

    expect(await screen.findByText('Die Menge kann nicht unter 3 liegen: bei „Geruch“ sind 3 erfüllt eingetragen. Zuerst die erfüllte Anzahl korrigieren.')).toBeInTheDocument();
    view.unmount();
  });

  it('formatiert das Maximum mit Dezimalkomma', async () => {
    const load = vi.fn(async () => {
      const data = structuredClone(sheet);
      data.units[0].items[0].ratings = [
        { qualityElementType: 'Geruch', value: 1.5, state: 'RATED' },
        { qualityElementType: 'Sichtbar', value: 1, state: 'RATED' },
      ];
      return data;
    });
    const view = renderCapture({ load, saveQuantity: vi.fn(async () => {
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_BELOW_VALUES' }]);
    }) });
    const quantity = await screen.findByLabelText('Menge (Stück)');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '1');
    fireEvent.blur(quantity);

    expect(await screen.findByText('Die Menge kann nicht unter 1,5 liegen: bei „Geruch“ sind 1,5 erfüllt eingetragen. Zuerst die erfüllte Anzahl korrigieren.')).toBeInTheDocument();
    view.unmount();
  });

  it('bezieht einen lokal gespeicherten Ratingwert in den angezeigten Höchstwert ein', async () => {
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
    expect(await screen.findByRole('textbox', { name: 'Vollständig, erfüllt, von 3' })).toHaveValue('4');
    online = true;
    fireEvent(window, new Event('online'));

    expect(await screen.findByText('Die Menge kann nicht unter 4 liegen: bei „Vollständig“ sind 4 erfüllt eingetragen. Zuerst die erfüllte Anzahl korrigieren.')).toBeInTheDocument();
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
    expect(await screen.findByText('Menge eintragen')).toBeInTheDocument();
    await waitFor(() => expect(quantity).toHaveFocus());
    expect(view.deps.saveRating).not.toHaveBeenCalled();
    expect(view.deps.saveQuantity).not.toHaveBeenCalled();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();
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
    await userEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    await waitFor(() => expect(navigating.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer'));
    expect(navigating.router.state.location.pathname).toContain('/units/WC%202/items/M%C3%BClleimer');
    navigating.unmount();
  });

  it('macht nach CHECK_COMPLETED lesend, erhält Eingaben, fokussiert die Überschrift und sendet nichts mehr', async () => {
    const saveQuantity = vi.fn(async () => { throw new ApiError(409, 'CHECK_COMPLETED'); });
    const saveRating = vi.fn(async () => { throw new ApiError(409, 'CHECK_COMPLETED'); });
    const view = renderCapture({ saveQuantity, saveRating });
    const quantity = await screen.findByRole('textbox', { name: 'Menge (Stück)' });
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '4');
    fireEvent.blur(quantity);

    expect(await screen.findByText('Diese Prüfung wurde abgeschlossen. Ihre letzten Eingaben wurden nicht übernommen.')).toHaveAttribute('role', 'status');
    const heading = screen.getByRole('heading', { level: 1, name: 'WC 1: Mülleimer' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(quantity).toHaveAttribute('readonly');
    expect(quantity).toHaveValue('4');
    expect(screen.getByRole('textbox', { name: 'bestückt, erfüllt, von 4' })).toHaveAttribute('readonly');
    expect(screen.queryByRole('checkbox', { name: 'Nicht bewertet' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Ansicht der Prüfung' })).toHaveAttribute('href', '/my-clients/Demo/checks/private-check');
    expect(screen.queryByRole('button', { name: 'Weiter' })).not.toBeInTheDocument();

    fireEvent.blur(quantity);
    await userEvent.click(screen.getByRole('link', { name: 'Zur Ansicht der Prüfung' }));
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

  it('leitet den Direktaufruf einer abgeschlossenen Prüfung zur Übersicht und fokussiert deren h1', async () => {
    const load = vi.fn(async () => ({ ...sheet, state: 'COMPLETED' as const }));
    const deps: CheckCaptureDeps = { client: 'Demo', canonicalClient: 'Demo', check: 'private-check', unit: 'WC 1', item: 'Mülleimer', membership: 'member', load };
    const overviewDeps = { client: 'Demo', canonicalClient: 'Demo', check: 'private-check', membership: 'member' as const, load };
    const router = createMemoryRouter([
      { path: '/my-clients/Demo/checks/private-check/units/:unit/items/:item', element: <CheckCapture deps={deps} /> },
      { path: '/my-clients/Demo/checks/private-check', element: <CheckOverview deps={overviewDeps} /> },
    ], { initialEntries: ['/my-clients/Demo/checks/private-check/units/WC%201/items/M%C3%BClleimer'] });
    const view = renderWithI18n(<RouterProvider router={router} />);
    const heading = await screen.findByRole('heading', { level: 1, name: 'Standard – Version 1' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/Demo/checks/private-check'));
    await waitFor(() => expect(heading).toHaveFocus());
    expect(load).toHaveBeenCalledTimes(2);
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
    expect(screen.queryByRole('alert')).toBeEmptyDOMElement();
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
    expect(screen.queryByRole('alert')).not.toHaveTextContent('Nicht gespeichert');
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(1);
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('echter Offline-Zustand bleibt als lokaler Entwurf statt als fehlgeschlagen markiert', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const store = new MemoryDraftStore();
    const saveRating = vi.fn();
    renderCapture({ username: 'anna', draftStore: store, saveRating });
    const rating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });

    await userEvent.type(rating, '1');
    await userEvent.tab();

    expect(await screen.findByText('1 Änderung noch nicht gesendet')).toBeInTheDocument();
    expect(screen.getByText('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.')).toHaveAttribute('role', 'status');
    expect(screen.queryByRole('alert')).not.toHaveTextContent('Nicht gespeichert');
    expect(saveRating).not.toHaveBeenCalled();
    expect(await store.listByCheck('Demo', 'private-check', 'anna')).toHaveLength(1);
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
    expect(screen.getByText('nur auf diesem Gerät gespeichert')).toBeInTheDocument();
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
    const elements = [...row.children];
    const label = row.querySelector('label')!;
    expect(row.firstElementChild).toBe(label);
    expect(label.parentElement).toBe(row);
    expect(elements.indexOf(label)).toBeLessThan(elements.indexOf(error));
    expect(elements.indexOf(error)).toBeLessThan(elements.indexOf(field.closest('.check-capture__rating-input')!));
    expect(elements.indexOf(field.closest('.check-capture__rating-input')!)).toBeLessThan(elements.indexOf(screen.getByText('4 von 3 erfüllt')));
    expect(screen.getByText('4 von 3 erfüllt')).toHaveClass('check-capture__hint');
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
    renderCapture({ username: 'anna', draftStore: store, saveRating: vi.fn() });
    const offlineRating = await screen.findByRole('textbox', { name: 'bestückt, erfüllt, von 3' });
    await userEvent.type(offlineRating, '1');
    await userEvent.tab();
    await screen.findByText('nur auf diesem Gerät gespeichert');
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
      expect(screen.getByRole('alert')).toHaveTextContent('Erneut versuchen');
      expect(view.container.querySelector('.check-capture__status')).not.toHaveTextContent('Gespeichert');
    } finally { vi.unstubAllGlobals(); }
  });
});

import 'fake-indexeddb/auto';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import { IndexedDbDraftStore, MemoryDraftStore, type LocalDraft } from './LocalDraftStore';
import { AUTOSAVE_RETRY_DELAYS_MS, useCheckAutosave } from './useCheckAutosave';

const context = { client: 'Mandant', check: 'check-1', username: 'anna' };
const valueDraft = { unit: 'WC 1', item: 'Mülleimer', quality: 'sauber', kind: 'rating' as const, value: 2 };

function makeDraft(overrides: Partial<LocalDraft> = {}): LocalDraft {
  return { ...context, ...valueDraft, id: 'existing', enteredAt: 1, ...overrides };
}

describe('localDraft', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  function fakeVisibility(initial: DocumentVisibilityState = 'visible') {
    let visibility = initial;
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    return (next: DocumentVisibilityState) => {
      visibility = next;
      document.dispatchEvent(new Event('visibilitychange'));
    };
  }

  async function advanceTime(milliseconds: number) {
    await act(async () => { await vi.advanceTimersByTimeAsync(milliseconds); });
  }

  it('erst lokal dann senden', async () => {
    const store = new MemoryDraftStore();
    const order: string[] = [];
    const put = vi.spyOn(store, 'put').mockImplementation(async (draft) => { order.push('put'); await Promise.resolve(); await Reflect.apply(MemoryDraftStore.prototype.put, store, [draft]); });
    const send = vi.fn(async () => { order.push('send'); });
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await result.current.persistAndSend(valueDraft); });
    expect(put).toHaveBeenCalledOnce();
    expect(order).toEqual(['put', 'send']);
  });

  it('Wiederholung sendet nicht erneut', async () => {
    const store = new MemoryDraftStore();
    let confirm!: () => void;
    const send = vi.fn(() => new Promise<void>((resolve) => { confirm = resolve; }));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    let saving!: Promise<unknown>;
    act(() => { saving = result.current.persistAndSend(valueDraft); });
    await waitFor(async () => expect(await store.listByCheck(context.client, context.check, context.username)).toHaveLength(1));
    expect(await store.listByCheck(context.client, context.check, context.username)).toHaveLength(1);
    await act(async () => { confirm(); await saving; });
    expect(await store.listByCheck(context.client, context.check, context.username)).toHaveLength(0);
    expect(send).toHaveBeenCalledOnce();
  });

  it('Sitzungsablauf erhält Eingaben und sendet nach Anmeldung', async () => {
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValueOnce(new ApiError(401, 'SESSION_EXPIRED')).mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ username }: { username: string }) => useCheckAutosave({ ...context, username, store, send }), { initialProps: { username: 'anna' } });
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toMatchObject({ code: 'SESSION_EXPIRED' }); });
    expect(await store.listByCheck(context.client, context.check, 'anna')).toHaveLength(1);
    rerender({ username: 'anna' });
    act(() => { window.dispatchEvent(new Event('checkit:session-changed')); });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(await store.listByCheck(context.client, context.check, 'anna')).toHaveLength(0);
  });

  it.each([new ApiError(503, 'SERVICE_UNAVAILABLE'), new ApiError(0, 'BACKEND_UNREACHABLE')])('offline bleibt lokal ohne Banner (%s)', async (error) => {
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: vi.fn().mockRejectedValue(error) }));
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toMatchObject({ code: error.code }); });
    expect(result.current.status).toBe('offline');
    expect(result.current.pendingCount).toBe(1);
    expect(await store.listByCheck(context.client, context.check, context.username)).toHaveLength(1);
  });

  it('navigator offline erhält den lokalen Entwurf und meldet den Netzfehler als persistiert', async () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    const store = new MemoryDraftStore();
    const send = vi.fn();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));

    await act(async () => {
      await expect(result.current.persistAndSend(valueDraft)).rejects.toMatchObject({
        code: 'BACKEND_UNREACHABLE',
        persisted: true,
      });
    });

    expect(send).not.toHaveBeenCalled();
    expect(result.current.status).toBe('offline');
    expect(result.current.pendingCount).toBe(1);
    expect(await store.listByCheck(context.client, context.check, context.username)).toHaveLength(1);
  });

  it('online-Ereignis sendet in Reihenfolge, letzter Stand gewinnt', async () => {
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValue(new ApiError(0, 'BACKEND_UNREACHABLE'));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => {
      await expect(result.current.persistAndSend({ ...valueDraft, kind: 'quantity', quality: undefined, value: 3 })).rejects.toBeDefined();
      await expect(result.current.persistAndSend(valueDraft)).rejects.toBeDefined();
    });
    send.mockReset().mockResolvedValue(undefined);
    await act(async () => { window.dispatchEvent(new Event('online')); await Promise.resolve(); });
    await waitFor(() => expect(result.current.pendingCount).toBe(0));
    expect(send.mock.calls.map(([draft]) => draft.kind)).toEqual(['quantity', 'rating']);
    expect(result.current.status).toBe('saved');
  });

  it('online-Ereignis während eines Sendens wiederholt nach Netzfehler', async () => {
    const store = new MemoryDraftStore();
    let failFirst!: (error: Error) => void;
    const send = vi.fn()
      .mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { failFirst = reject; }))
      .mockResolvedValue(undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    let saving!: Promise<unknown>;
    act(() => { saving = result.current.persistAndSend(valueDraft); });
    await waitFor(() => expect(send).toHaveBeenCalledOnce());

    act(() => { window.dispatchEvent(new Event('online')); });
    await act(async () => {
      failFirst(new ApiError(0, 'BACKEND_UNREACHABLE'));
      await expect(saving).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' });
    });

    await waitFor(() => expect(result.current.pendingCount).toBe(0));
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('saved');
  });

  it('online-Ereignis während eines Sendens überschreibt CHECK_COMPLETED nicht', async () => {
    const store = new MemoryDraftStore();
    let failFirst!: (error: Error) => void;
    const send = vi.fn(() => new Promise<void>((_resolve, reject) => { failFirst = reject; }));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    let saving!: Promise<unknown>;
    act(() => { saving = result.current.persistAndSend(valueDraft); });
    await waitFor(() => expect(send).toHaveBeenCalledOnce());

    act(() => { window.dispatchEvent(new Event('online')); });
    await act(async () => {
      failFirst(new ApiError(409, 'CHECK_COMPLETED'));
      await expect(saving).rejects.toMatchObject({ code: 'CHECK_COMPLETED' });
    });

    expect(send).toHaveBeenCalledOnce();
    expect(result.current.status).toBe('completed');
  });

  it('bewahrt einen während des Sendens neu eingegebenen Stand', async () => {
    const store = new MemoryDraftStore();
    let finishOld!: () => void;
    const send = vi.fn((draft: LocalDraft) => draft.value === 2
      ? new Promise<void>((resolve) => { finishOld = resolve; })
      : Promise.resolve());
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    let first!: Promise<unknown>;
    act(() => { first = result.current.persistAndSend(valueDraft); });
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    let second!: Promise<unknown>;
    act(() => { second = result.current.persistAndSend({ ...valueDraft, value: 4 }); });
    await waitFor(async () => expect((await store.listByCheck(context.client, context.check, context.username))[0].value).toBe(4));
    await act(async () => { finishOld(); await first; await second; });
    expect(send.mock.calls.map(([draft]) => draft.value)).toEqual([2, 4]);
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
  });

  it('Jetzt senden sendet nicht doppelt', async () => {
    const store = new MemoryDraftStore();
    await store.put(makeDraft());
    let finish!: () => void;
    const send = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await waitFor(() => expect(send).toHaveBeenCalledOnce());
    act(() => { void result.current.sendNow(); void result.current.sendNow(); });
    expect(send).toHaveBeenCalledOnce();
    await act(async () => { finish(); await Promise.resolve(); });
  });

  it('Sammelklick wird als einzelne Werte vorgemerkt', async () => {
    const store = new MemoryDraftStore();
    const send = vi.fn(async () => { throw new ApiError(0, 'BACKEND_UNREACHABLE'); });
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistManyAndSend([
      { ...valueDraft, quality: 'sauber' }, { ...valueDraft, quality: 'gefüllt' },
    ])).rejects.toBeDefined(); });
    const entries = await store.listByCheck(context.client, context.check, context.username);
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.quality).sort()).toEqual(['gefüllt', 'sauber']);
  });

  it('Wiederaufnahme laedt lokale Eintraege des Benutzers', async () => {
    const store = new MemoryDraftStore();
    await store.put(makeDraft());
    const send = vi.fn(async () => { throw new ApiError(0, 'BACKEND_UNREACHABLE'); });
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await waitFor(() => expect(result.current.localDrafts).toHaveLength(1));
    send.mockRejectedValue(new ApiError(0, 'BACKEND_UNREACHABLE'));
    expect(['local', 'sending']).toContain(result.current.fields['WC 1/Mülleimer/rating/sauber']);
  });

  it('ein anderer Benutzer sieht und sendet fremde Eintraege nie', async () => {
    const store = new MemoryDraftStore();
    await store.put(makeDraft({ username: 'ben' }));
    const send = vi.fn(async () => undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await waitFor(() => expect(result.current.localDrafts).toEqual([]));
    expect(send).not.toHaveBeenCalled();
    expect(await store.listByCheck(context.client, context.check, 'ben')).toHaveLength(1);
  });

  it('422 bleibt als abgelehnt, Rest wird gesendet', async () => {
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValueOnce(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY' }])).mockResolvedValue(undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistManyAndSend([
      { ...valueDraft, quality: 'sauber' }, { ...valueDraft, quality: 'gefüllt' },
    ])).rejects.toMatchObject({ code: 'VALIDATION_FAILED' }); });
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.fields['WC 1/Mülleimer/rating/sauber']).toEqual({ rejected: 'VALUE_ABOVE_QUANTITY' });
    expect(result.current.pendingCount).toBe(1);
  });

  it('CHECK_COMPLETED verwirft mit Zahl', async () => {
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValue(new ApiError(409, 'CHECK_COMPLETED'));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toMatchObject({ code: 'CHECK_COMPLETED' }); });
    expect(result.current.status).toBe('completed');
    expect(result.current.pendingCount).toBe(0);
    expect(await store.listByCheck(context.client, context.check, context.username)).toHaveLength(0);
  });

  it('CHECK_COMPLETED verwirft Kommentar-Entwürfe (ratingNote) mit Zahl', async () => {
    const store = new MemoryDraftStore();
    await store.put(makeDraft({ id: 'note', kind: 'ratingNote', value: { notRated: false, comment: 'Spiegel gesprungen' } }));
    const send = vi.fn().mockRejectedValue(new ApiError(409, 'CHECK_COMPLETED'));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await waitFor(() => expect(result.current.status).toBe('completed'));
    expect(result.current.unacceptedCount).toBe(1);
    expect(result.current.pendingCount).toBe(0);
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
  });

  it('Sitzungsablauf erhält einen Kommentar-Entwurf (ratingNote) und sendet ihn nach Anmeldung unverändert', async () => {
    const store = new MemoryDraftStore();
    const note = { unit: 'WC 1', item: 'Mülleimer', quality: 'sauber', kind: 'ratingNote' as const, value: { notRated: false, comment: 'Spiegel gesprungen' } };
    const send = vi.fn().mockRejectedValueOnce(new ApiError(401, 'SESSION_EXPIRED')).mockResolvedValue(undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistAndSend(note)).rejects.toMatchObject({ code: 'SESSION_EXPIRED' }); });
    expect(await store.listByCheck(context.client, context.check, context.username)).toMatchObject([{ kind: 'ratingNote', value: note.value }]);
    act(() => { window.dispatchEvent(new Event('checkit:session-changed')); });
    await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
    expect(send.mock.calls[1][0]).toMatchObject({ kind: 'ratingNote', quality: 'sauber', value: { notRated: false, comment: 'Spiegel gesprungen' } });
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
  });

  it('ITEM_NOT_RATED und UNIT_EXCLUDED beim direkten Senden ohne Zwischenspeicher zählen Kommentar-Entwürfe mit', async () => {
    const note = { unit: 'WC 1', item: 'Mülleimer', quality: 'sauber', kind: 'ratingNote' as const, value: { notRated: false, comment: 'x' } };
    const onItemNotRated = vi.fn();
    const onUnitExcluded = vi.fn();
    const send = vi.fn().mockRejectedValueOnce(new ApiError(409, 'ITEM_NOT_RATED')).mockRejectedValueOnce(new ApiError(409, 'UNIT_EXCLUDED'));
    const { result } = renderHook(() => useCheckAutosave({ client: context.client, check: context.check, send, onItemNotRated, onUnitExcluded }));
    await act(async () => { await result.current.persistAndSend(note); });
    expect(onItemNotRated).toHaveBeenCalledWith(1);
    await act(async () => { await result.current.persistAndSend(note); });
    expect(onUnitExcluded).toHaveBeenCalledWith(1);
  });
  it('ITEM_NOT_RATED verwirft alle Entwürfe des Prüfmerkmals, meldet die Zahl und sendet andere weiter', async () => {
    const store = new MemoryDraftStore();
    const matching = [
      makeDraft({ id: 'excluded-quantity', kind: 'quantity', quality: undefined, value: 3 }),
      makeDraft({ id: 'excluded-rating', kind: 'rating', value: 2 }),
      makeDraft({ id: 'excluded-reason', kind: 'ratingReason', value: 'nicht zugänglich' }),
      makeDraft({ id: 'excluded-note', kind: 'ratingNote', quality: 'geleert', value: { notRated: false, comment: 'Spiegel gesprungen' } }),
    ];
    const unrelated = makeDraft({ id: 'other-item', item: 'Waschbecken' });
    await Promise.all([...matching, unrelated].map((draft) => store.put(draft)));
    const onItemNotRated = vi.fn();
    const send = vi.fn(async (draft: LocalDraft) => {
      if (draft.item === 'Mülleimer') throw new ApiError(409, 'ITEM_NOT_RATED');
    });
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send, onItemNotRated }));

    await waitFor(() => expect(result.current.pendingCount).toBe(0));

    expect(onItemNotRated).toHaveBeenCalledWith(4);
    expect(send.mock.calls.map(([draft]) => draft.item)).toEqual(['Mülleimer', 'Waschbecken']);
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
    expect(result.current.fields['WC 1/Mülleimer/quantity/']).toBeUndefined();
    expect(result.current.fields['WC 1/Mülleimer/rating/sauber']).toBeUndefined();
  });

  it('UNIT_EXCLUDED verwirft alle niedrigeren Entwürfe des Prüfobjekts und sendet andere weiter', async () => {
    const store = new MemoryDraftStore();
    const stale = [
      makeDraft({ id: 'excluded-quantity', kind: 'quantity', value: 3 }),
      makeDraft({ id: 'excluded-rating', kind: 'rating', value: 2 }),
      makeDraft({ id: 'excluded-reason', kind: 'ratingReason', value: 'nicht zugänglich' }),
      makeDraft({ id: 'excluded-item-reason', kind: 'reason', value: 'Baustelle' }),
      makeDraft({ id: 'excluded-note', kind: 'ratingNote', quality: 'geleert', value: { notRated: false, comment: 'Spiegel gesprungen' } }),
    ];
    const unrelated = makeDraft({ id: 'other-unit', unit: 'WC 2' });
    await Promise.all([...stale, unrelated].map((draft) => store.put(draft)));
    const onUnitExcluded = vi.fn();
    const send = vi.fn(async (draft: LocalDraft) => {
      if (draft.unit === 'WC 1') throw new ApiError(409, 'UNIT_EXCLUDED');
    });
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send, onUnitExcluded }));

    await waitFor(() => expect(result.current.pendingCount).toBe(0));
    expect(onUnitExcluded).toHaveBeenCalledWith(5);
    expect(send.mock.calls.map(([draft]) => draft.unit)).toEqual(['WC 1', 'WC 2']);
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
  });

  it('CHECK_NOT_FOUND', async () => {
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: vi.fn().mockRejectedValue(new ApiError(404, 'CHECK_NOT_FOUND')) }));
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toMatchObject({ code: 'CHECK_NOT_FOUND' }); });
    expect(result.current.status).toBe('gone');
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
  });

  it('ohne IndexedDB funktioniert die Erfassung', async () => {
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: vi.fn(async () => undefined) }));
    await act(async () => { await result.current.persistAndSend(valueDraft); });
    expect(result.current.status).toBe('saved');
  });

  it('Speicher enthaelt keine Nachweise, Eintraege werden entfernt', async () => {
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: vi.fn(async () => undefined) }));
    await act(async () => { await result.current.persistAndSend(valueDraft); });
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
    const dbStore = new IndexedDbDraftStore();
    const draft = { ...makeDraft({ id: 'idb-test' }), value: 5 };
    await dbStore.put(draft);
    expect(await dbStore.listByCheck(context.client, context.check, context.username)).toEqual([draft]);
    await dbStore.remove(draft);
    expect(await dbStore.listByCheck(context.client, context.check, context.username)).toEqual([]);
    expect(Object.keys(draft).sort()).toEqual(['check', 'client', 'enteredAt', 'id', 'item', 'kind', 'quality', 'unit', 'username', 'value'].sort());
  });

  it('IndexedDB bindet Einträge an den angemeldeten Benutzer', async () => {
    const store = new IndexedDbDraftStore();
    const draft = makeDraft({ id: 'owner-bound' });
    await store.put(draft);
    expect(await store.listByCheck(context.client, context.check, 'ben')).toEqual([]);
    const send = vi.fn(async () => undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, username: 'ben', store, send }));
    await waitFor(() => expect(result.current.localDrafts).toEqual([]));
    expect(send).not.toHaveBeenCalled();
    expect(await store.listByCheck(context.client, context.check, 'anna')).toEqual([draft]);
  });

  it('löscht einen inzwischen ersetzten Eintrag beim Compare-and-Delete nicht', async () => {
    const store = new MemoryDraftStore();
    const original = makeDraft({ id: 'compare', enteredAt: 1 });
    await store.put(original);
    await store.put({ ...original, value: 4, enteredAt: 2 });
    expect(await store.removeIfUnchanged(original)).toBe(false);
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([{ ...original, value: 4, enteredAt: 2 }]);
  });

  it('AC1: sendet nach einem Netzfehler automatisch ohne Klick und leert den offenen Stand', async () => {
    vi.useFakeTimers();
    fakeVisibility();
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValueOnce(new ApiError(0, 'BACKEND_UNREACHABLE')).mockResolvedValue(undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));

    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' }); });
    expect(result.current.pendingCount).toBe(1);
    await advanceTime(AUTOSAVE_RETRY_DELAYS_MS[0]);

    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('saved');
    expect(result.current.pendingCount).toBe(0);
    expect(result.current.localDrafts).toEqual([]);
    expect(await store.listByCheck(context.client, context.check, context.username)).toEqual([]);
  });

  it('AC2: verwendet die Abstände 5, 10 und anschließend wieder 30 Sekunden', async () => {
    vi.useFakeTimers();
    fakeVisibility();
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValue(new ApiError(0, 'BACKEND_UNREACHABLE'));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toBeDefined(); });
    expect(send).toHaveBeenCalledTimes(1);

    await advanceTime(4_999);
    expect(send).toHaveBeenCalledTimes(1);
    await advanceTime(1);
    expect(send).toHaveBeenCalledTimes(2);
    await advanceTime(9_999);
    expect(send).toHaveBeenCalledTimes(2);
    await advanceTime(1);
    expect(send).toHaveBeenCalledTimes(3);
    await advanceTime(29_999);
    expect(send).toHaveBeenCalledTimes(3);
    await advanceTime(1);
    expect(send).toHaveBeenCalledTimes(4);
    await advanceTime(30_000);
    expect(send).toHaveBeenCalledTimes(5);
  });

  it('AC3: Zeit-, Online- und Sichtbarkeitsversuche laufen nicht parallel zu sendNow', async () => {
    vi.useFakeTimers();
    const changeVisibility = fakeVisibility();
    const store = new MemoryDraftStore();
    let finish!: () => void;
    let successfulSends = 0;
    const send = vi.fn()
      .mockRejectedValueOnce(new ApiError(0, 'BACKEND_UNREACHABLE'))
      .mockImplementation(() => new Promise<void>((resolve) => {
        finish = () => { successfulSends += 1; resolve(); };
      }));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' }); });

    let manualSend!: Promise<void>;
    act(() => { manualSend = result.current.sendNow(); });
    await act(async () => { await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2)); });

    await advanceTime(AUTOSAVE_RETRY_DELAYS_MS[0]);
    act(() => { window.dispatchEvent(new Event('online')); });
    act(() => { changeVisibility('hidden'); changeVisibility('visible'); });
    expect(send).toHaveBeenCalledTimes(2);

    await act(async () => {
      finish();
      await manualSend;
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(send).toHaveBeenCalledTimes(2);
    expect(successfulSends).toBe(1);
    expect(result.current.pendingCount).toBe(0);
  });

  it('AC4: stoppt nach Sitzungsablauf und beim Unmount; erledigte oder gelöschte Prüfungen bleiben terminal', async () => {
    vi.useFakeTimers();
    fakeVisibility();
    const sessionStore = new MemoryDraftStore();
    const sessionSend = vi.fn().mockRejectedValue(new ApiError(401, 'SESSION_EXPIRED'));
    const session = renderHook(() => useCheckAutosave({ ...context, store: sessionStore, send: sessionSend }));
    await act(async () => { await expect(session.result.current.persistAndSend(valueDraft)).rejects.toMatchObject({ code: 'SESSION_EXPIRED' }); });
    await advanceTime(60_000);
    expect(sessionSend).toHaveBeenCalledOnce();
    expect(session.result.current.pendingCount).toBe(1);
    session.unmount();
    await advanceTime(60_000);
    expect(sessionSend).toHaveBeenCalledOnce();

    for (const [error, terminalStatus] of [
      [new ApiError(409, 'CHECK_COMPLETED'), 'completed'],
      [new ApiError(404, 'CHECK_NOT_FOUND'), 'gone'],
    ] as const) {
      const store = new MemoryDraftStore();
      const send = vi.fn().mockRejectedValue(error);
      const hook = renderHook(() => useCheckAutosave({ ...context, store, send }));
      await act(async () => { await expect(hook.result.current.persistAndSend(valueDraft)).rejects.toBeDefined(); });
      expect(hook.result.current.status).toBe(terminalStatus);
      await advanceTime(60_000);
      expect(send).toHaveBeenCalledOnce();
      hook.unmount();
    }
  });

  it('AC5: versucht beim Wechsel zurück auf sichtbar sofort erneut zu senden', async () => {
    vi.useFakeTimers();
    const changeVisibility = fakeVisibility();
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValueOnce(new ApiError(0, 'BACKEND_UNREACHABLE')).mockResolvedValue(undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toBeDefined(); });
    act(() => { changeVisibility('hidden'); });
    act(() => { changeVisibility('visible'); });

    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.pendingCount).toBe(0);
  });

  it('AC6: pausiert Zeitversuche im Hintergrund, bis die Seite wieder sichtbar ist', async () => {
    vi.useFakeTimers();
    const changeVisibility = fakeVisibility();
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValue(new TypeError('network failed'));
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send }));
    await act(async () => { await expect(result.current.persistAndSend(valueDraft)).rejects.toBeInstanceOf(TypeError); });
    act(() => { changeVisibility('hidden'); });
    await advanceTime(60_000);
    expect(send).toHaveBeenCalledOnce();

    act(() => { changeVisibility('visible'); });
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('AC7: entfernt nach erfolgreichem Senden lokale Hinweise und den ausstehenden Zähler', async () => {
    vi.useFakeTimers();
    fakeVisibility();
    const store = new MemoryDraftStore();
    const send = vi.fn().mockRejectedValueOnce(new ApiError(0, 'BACKEND_UNREACHABLE')).mockResolvedValue(undefined);
    let initialSend!: Promise<unknown>;
    function DraftHintHarness() {
      const autosave = useCheckAutosave({ ...context, store, send });
      return <>
        <button onClick={() => { initialSend = autosave.persistAndSend(valueDraft); }}>Eingabe speichern</button>
        <output data-testid="pending-count">{autosave.pendingCount}</output>
        {autosave.localDrafts.length > 0 && <p>nur auf diesem Gerät gespeichert</p>}
      </>;
    }
    render(<DraftHintHarness />);

    fireEvent.click(screen.getByRole('button', { name: 'Eingabe speichern' }));
    await act(async () => { await expect(initialSend).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' }); });
    expect(screen.getByText('nur auf diesem Gerät gespeichert')).toBeInTheDocument();
    expect(screen.getByTestId('pending-count')).toHaveTextContent('1');
    await advanceTime(AUTOSAVE_RETRY_DELAYS_MS[0]);

    expect(screen.queryByText('nur auf diesem Gerät gespeichert')).not.toBeInTheDocument();
    expect(screen.getByTestId('pending-count')).toHaveTextContent('0');
  });
});

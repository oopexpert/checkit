import 'fake-indexeddb/auto';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/client';
import { MemoryDraftStore, type LocalDraft } from './LocalDraftStore';
import { useCheckAutosave } from './useCheckAutosave';

const context = { client: 'Mandant', check: 'check-1', username: 'anna' };
const base = { unit: 'WC 1', item: 'Tür' };
const fill = (quality: string, value: number) => ({ ...base, quality, kind: 'rating' as const, value, fill: true });
const quantity = (value: number) => ({ ...base, kind: 'quantity' as const, value });

/** Kleiner Server-Nachbau mit denselben Ablehnungen wie das Backend (Menge unter erfassten Werten, Wert über Menge). */
function makeServer(initialQuantity: number) {
  const state = { quantity: initialQuantity, ratings: {} as Record<string, number>, calls: [] as string[] };
  const gate: { open?: () => void; wait?: Promise<void> } = {};
  const send = vi.fn(async (draft: LocalDraft) => {
    state.calls.push(`${draft.kind}${draft.quality ? `:${draft.quality}` : ''}=${String(draft.value)}`);
    if (gate.wait && state.calls.length === 1) await gate.wait;
    if (draft.kind === 'quantity') {
      const value = draft.value as number;
      if (Object.values(state.ratings).some((rated) => rated > value)) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_BELOW_VALUES' }]);
      state.quantity = value;
    } else if (draft.kind === 'rating') {
      const value = draft.value as number;
      if (value > state.quantity) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: draft.quality ?? '', code: 'VALUE_ABOVE_QUANTITY' }]);
      state.ratings[draft.quality!] = value;
    }
  });
  const holdFirstSend = () => { gate.wait = new Promise<void>((resolve) => { gate.open = resolve; }); };
  return { state, send, holdFirstSend, release: () => gate.open?.() };
}

describe('Warteschlange der Erfassung', () => {
  it('trägt im Hintergrund nur lokal ein und wartet nicht auf den Server', async () => {
    const server = makeServer(3);
    server.holdFirstSend();
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    let returned = false;
    await act(async () => { await result.current.persistManyAndSend([fill('a', 3)], false, { background: true }); returned = true; });
    expect(returned).toBe(true);
    expect(server.state.ratings).toEqual({});
    expect(server.send).toHaveBeenCalledTimes(1);
    await act(async () => { server.release(); await result.current.flush(); });
    expect(server.state.ratings).toEqual({ a: 3 });
  });

  it('zweimal "Alles ok" auf dieselbe Bewertung ergibt nur eine Sendung', async () => {
    const server = makeServer(3);
    server.holdFirstSend();
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => {
      await result.current.persistManyAndSend([fill('a', 3)], false, { background: true });
      await result.current.persistManyAndSend([fill('a', 3)], false, { background: true });
    });
    await act(async () => { server.release(); await result.current.flush(); });
    expect(server.send).toHaveBeenCalledTimes(1);
    expect(result.current.pendingCount).toBe(0);
  });

  it('senkt die Menge, während "Alles ok" wartet: Werte werden korrigiert und die Menge folgt nach den Werten', async () => {
    const server = makeServer(3);
    server.holdFirstSend();
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => {
      await result.current.persistManyAndSend([fill('a', 3)], false, { background: true });
      await result.current.persistManyAndSend([fill('b', 3)], false, { background: true });
      await result.current.persistManyAndSend([quantity(2)], false, { background: true });
    });
    await act(async () => { server.release(); await result.current.flush(); });
    expect(server.state.quantity).toBe(2);
    expect(server.state.ratings).toEqual({ a: 2, b: 2 });
    expect(Object.values(result.current.fields).some((state) => typeof state === 'object')).toBe(false);
    expect(result.current.pendingCount).toBe(0);
  });

  it('erhöht die Menge, während "Alles ok" wartet: Menge geht zuerst, die Werte folgen der neuen Menge', async () => {
    const server = makeServer(3);
    server.holdFirstSend();
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => {
      await result.current.persistManyAndSend([fill('a', 3)], false, { background: true });
      await result.current.persistManyAndSend([fill('b', 3)], false, { background: true });
      await result.current.persistManyAndSend([quantity(5)], false, { background: true });
    });
    await act(async () => { server.release(); await result.current.flush(); });
    expect(server.state.quantity).toBe(5);
    expect(server.state.ratings).toEqual({ a: 5, b: 5 });
    expect(Object.values(result.current.fields).some((state) => typeof state === 'object')).toBe(false);
  });

  it('lässt einen ausdrücklich eingegebenen Wert bei Mengenänderung unverändert und meldet nur diesen als abgelehnt', async () => {
    const server = makeServer(3);
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => {
      await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 3 }], false, { background: true });
      await result.current.flush();
    });
    await act(async () => {
      await result.current.persistManyAndSend([fill('a', 3)], false, { background: true });
      await result.current.flush();
    });
    await act(async () => { await result.current.persistManyAndSend([quantity(2)], false, { background: true }); await result.current.flush(); });
    expect(server.state.quantity).toBe(3);
    expect(result.current.fields['WC 1/Tür/quantity/']).toEqual({ rejected: 'QUANTITY_BELOW_VALUES' });
  });

  it('versucht einen wegen zu kleiner Menge abgelehnten Wert erneut, sobald die Menge erhöht wird, und die Ablehnung verschwindet', async () => {
    const server = makeServer(1);
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 2 }], false, { background: true }); await result.current.flush(); });
    expect(result.current.fields['WC 1/Tür/rating/typed']).toEqual({ rejected: 'VALUE_ABOVE_QUANTITY' });
    expect(result.current.pendingCount).toBe(1);

    await act(async () => { await result.current.persistManyAndSend([quantity(2)], false, { background: true }); await result.current.flush(); });
    expect(server.state.quantity).toBe(2);
    expect(server.state.ratings).toEqual({ typed: 2 });
    expect(Object.values(result.current.fields).some((state) => typeof state === 'object')).toBe(false);
    expect(result.current.pendingCount).toBe(0);
  });

  it('meldet den Wert weiter als abgelehnt (neu, mit der aktuellen Menge), wenn er auch nach der Mengenänderung zu groß ist', async () => {
    const server = makeServer(1);
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 5 }], false, { background: true }); await result.current.flush(); });
    await act(async () => { await result.current.persistManyAndSend([quantity(2)], false, { background: true }); await result.current.flush(); });
    expect(server.state.quantity).toBe(2);
    expect(server.state.ratings).toEqual({});
    expect(result.current.fields['WC 1/Tür/rating/typed']).toEqual({ rejected: 'VALUE_ABOVE_QUANTITY' });
  });

  it('versucht eine wegen zu kleiner Menge abgelehnte Menge erneut, sobald der erfasste Wert gesenkt wird (Wert zuerst, dann Menge)', async () => {
    const server = makeServer(3);
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 3 }], false, { background: true }); await result.current.flush(); });
    await act(async () => { await result.current.persistManyAndSend([quantity(2)], false, { background: true }); await result.current.flush(); });
    expect(result.current.fields['WC 1/Tür/quantity/']).toEqual({ rejected: 'QUANTITY_BELOW_VALUES' });

    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 2 }], false, { background: true }); await result.current.flush(); });
    expect(server.state.ratings).toEqual({ typed: 2 });
    expect(server.state.quantity).toBe(2);
    expect(Object.values(result.current.fields).some((state) => typeof state === 'object')).toBe(false);
    expect(result.current.pendingCount).toBe(0);
  });

  it('bleibt nach zurückgestellter Menge nicht hängen: kommt keine Bewertung durch, gilt die Menge als abgelehnt', async () => {
    const server = makeServer(3);
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'saved', kind: 'rating', value: 3 }], false, { background: true }); await result.current.flush(); });
    await act(async () => {
      await result.current.persistManyAndSend([{ ...base, quality: 'invalid', kind: 'rating', value: 9 }, quantity(2)], false, { background: true });
      await result.current.flush();
    });
    expect(result.current.fields['WC 1/Tür/quantity/']).toEqual({ rejected: 'QUANTITY_BELOW_VALUES' });
    expect(result.current.fields['WC 1/Tür/rating/invalid']).toEqual({ rejected: 'VALUE_ABOVE_QUANTITY' });
    expect(result.current.status).not.toBe('saving');
    // gespeicherte Bewertung, dann Menge und ungueltiger Wert je genau einmal: kein dritter Versuch der Menge
    expect(server.send).toHaveBeenCalledTimes(3);
  });

  it('versucht eine verspätet eingetroffene Ablehnung erneut, wenn die Menge inzwischen erhöht wurde', async () => {
    const server = makeServer(3);
    server.holdFirstSend();
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 5 }], false, { background: true }); });
    expect(server.send).toHaveBeenCalledTimes(1);
    await act(async () => { await result.current.persistManyAndSend([quantity(5)], false, { background: true }); });
    await act(async () => { server.release(); await result.current.flush(); });

    expect(server.state.quantity).toBe(5);
    expect(server.state.ratings).toEqual({ typed: 5 });
    expect(Object.values(result.current.fields).some((state) => typeof state === 'object')).toBe(false);
    expect(result.current.pendingCount).toBe(0);
  });

  it('versucht eine zu kleine Menge, die verspätet abgelehnt wird, erneut, wenn der Wert inzwischen gesenkt wurde', async () => {
    const server = makeServer(3);
    const store = new MemoryDraftStore();
    const { result } = renderHook(() => useCheckAutosave({ ...context, store, send: server.send }));
    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 3 }], false, { background: true }); await result.current.flush(); });
    server.holdFirstSend();
    server.state.calls.length = 0;
    await act(async () => { await result.current.persistManyAndSend([quantity(2)], false, { background: true }); });
    await act(async () => { await result.current.persistManyAndSend([{ ...base, quality: 'typed', kind: 'rating', value: 2 }], false, { background: true }); });
    await act(async () => { server.release(); await result.current.flush(); });

    expect(server.state.ratings).toEqual({ typed: 2 });
    expect(server.state.quantity).toBe(2);
    expect(Object.values(result.current.fields).some((state) => typeof state === 'object')).toBe(false);
    expect(result.current.pendingCount).toBe(0);
  });

  it('ohne Zwischenspeicher-Betrieb wartet die Eingabe wie bisher auf den Server', async () => {
    const send = vi.fn(async () => undefined);
    const { result } = renderHook(() => useCheckAutosave({ ...context, username: '', persist: false, send }));
    expect(result.current.canQueue).toBe(false);
    await act(async () => { await result.current.persistManyAndSend([fill('a', 3)], false, { background: true }); });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('meldet canQueue nur mit Benutzer und Zwischenspeicher', () => {
    const send = vi.fn(async () => undefined);
    const store = new MemoryDraftStore();
    expect(renderHook(() => useCheckAutosave({ ...context, store, send })).result.current.canQueue).toBe(true);
    expect(renderHook(() => useCheckAutosave({ ...context, username: undefined, store, send })).result.current.canQueue).toBe(false);
  });
});

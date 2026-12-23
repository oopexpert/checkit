import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../api/client';
import { createDraftStore, draftId, isRatingNoteKind, type LocalDraft, type LocalDraftStore, MemoryDraftStore } from './LocalDraftStore';
import { reconcileDrafts } from './draftReconcile';

export type DraftFieldState = 'idle' | 'local' | 'sending' | 'saved' | { rejected: string };
export type AutosaveStatus = 'saving' | 'saved' | 'offline' | 'sessionExpired' | 'completed' | 'gone';

export const AUTOSAVE_RETRY_DELAYS_MS = [5_000, 10_000, 30_000] as const;

export interface AutosaveDependencies {
  client: string;
  check: string;
  username?: string;
  store?: LocalDraftStore;
  send: (draft: LocalDraft) => Promise<unknown>;
  sendRatingsBatch?: (drafts: LocalDraft[]) => Promise<unknown>;
  persist?: boolean;
  persistentAvailable?: boolean;
  onConfirmed?: (draft: LocalDraft, response: unknown) => void;
  onItemNotRated?: (count: number) => void;
  onUnitExcluded?: (count: number) => void;
}

export interface PersistOptions { background?: boolean }

export interface CheckAutosaveState {
  fields: Record<string, DraftFieldState>;
  pendingCount: number;
  status: AutosaveStatus;
  localDrafts: LocalDraft[];
  persistentAvailable: boolean;
  unacceptedCount: number;
  persistAndSend: (draft: Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>) => Promise<unknown>;
  /** options.background: Nur lokal eintragen und die Warteschlange im Hintergrund abarbeiten, ohne auf den Server zu warten. */
  persistManyAndSend: (drafts: Array<Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>>, batchRatings?: boolean, options?: PersistOptions) => Promise<unknown>;
  /** true, wenn Eingaben im lokalen Zwischenspeicher eingereiht werden koennen (sonst wird direkt gesendet). */
  canQueue: boolean;
  /** Wartet, bis die Warteschlange abgearbeitet ist (oder nicht weiterkommt, z. B. ohne Netz). */
  flush: () => Promise<void>;
  sendNow: () => Promise<void>;
}

// Teil-2-Vertrag: fields enthält den Feldzustand, pendingCount die ungesendete Zahl,
// status den aggregierten Zustand und localDrafts wiederaufgenommene Werte. persist*
// speichert immer zuerst lokal; sendNow/online/auth-Wechsel starten dieselbe serielle Queue.
export function useCheckAutosave(deps: AutosaveDependencies): CheckAutosaveState {
  const [fields, setFields] = useState<Record<string, DraftFieldState>>({});
  const [localDrafts, setLocalDrafts] = useState<LocalDraft[]>([]);
  const [status, setStatus] = useState<AutosaveStatus>('saved');
  const [persistentAvailable, setPersistentAvailable] = useState(() => typeof indexedDB !== 'undefined');
  const [unacceptedCount, setUnacceptedCount] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const activeSend = useRef<Promise<unknown> | undefined>(undefined);
  const retryAfterNetworkFailure = useRef(false);
  const retryDelayIndex = useRef(0);
  const rejected = useRef(new Set<string>());
  const groupedRatings = useRef(new Set<string>());
  const deferredQuantity = useRef(false);
  const current = useRef(deps);
  current.current = deps;
  const statusRef = useRef(status);
  statusRef.current = status;
  const pendingCountRef = useRef(localDrafts.length);
  pendingCountRef.current = localDrafts.length;
  const fallback = useRef(new MemoryDraftStore());
  const defaultStore = useRef<Promise<LocalDraftStore> | undefined>(undefined);
  if (!defaultStore.current) defaultStore.current = createDraftStore().then((store) => store ?? fallback.current).catch(() => fallback.current);
  useEffect(() => {
    if (deps.persistentAvailable !== undefined) { setPersistentAvailable(deps.persistentAvailable); return; }
    if (deps.store) { setPersistentAvailable(!(deps.store instanceof MemoryDraftStore)); return; }
    void defaultStore.current!.then((store) => setPersistentAvailable(!(store instanceof MemoryDraftStore)));
  }, [deps.persistentAvailable, deps.store]);

  const keyOf = (draft: LocalDraft) => `${draft.unit}/${draft.item}/${draft.kind}/${draft.quality ?? ''}`;
  const getStore = () => current.current.store ? Promise.resolve(current.current.store) : defaultStore.current!;

  const sendPending = useCallback(async () => {
    const { client, check, username, send } = current.current;
    if (!username || current.current.persist === false) return;
    const store = await getStore();
    let validationFailure: unknown;
    let networkError: unknown;
    let response: unknown;
    let responseCount = 0;
    let networkFailure = false;
    for (let pass = 0; pass < 20; pass += 1) {
      const drafts = await store.listByCheck(client, check, username);
      setLocalDrafts(drafts);
      drafts.sort((a, b) => draftOrder(a, b, drafts));
      const processed = new Set<string>();
      const deferred = new Map<string, { draft: LocalDraft; error: ApiError }>();
      let madeProgress = false;
      for (const draft of drafts) {
      if (processed.has(draft.id) || rejected.current.has(draft.id)) continue;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        networkFailure = true;
        networkError = new ApiError(0, 'BACKEND_UNREACHABLE');
        break;
      }
      const batch = draft.kind === 'rating' && current.current.sendRatingsBatch && groupedRatings.current.has(draft.id)
        ? drafts.filter((entry) => groupedRatings.current.has(entry.id) && entry.kind === 'rating' && entry.unit === draft.unit && entry.item === draft.item)
        : [draft];
      if (!batch.length) batch.push(draft);
      batch.forEach((entry) => processed.add(entry.id));
      setFields((previous) => batch.reduce((next, entry) => ({ ...next, [keyOf(entry)]: 'sending' as const }), previous));
      setStatus('saving');
      try {
        response = current.current.sendRatingsBatch && groupedRatings.current.has(draft.id)
          ? await current.current.sendRatingsBatch(batch)
          : await send(draft);
        responseCount += 1;
        // Store removal follows only a successful server response.
        const confirmed: LocalDraft[] = [];
        for (const entry of batch) {
          const removed = await store.removeIfUnchanged(entry);
          if (removed) {
            confirmed.push(entry);
            current.current.onConfirmed?.(entry, response);
          } else madeProgress = true;
        }
        batch.forEach((entry) => groupedRatings.current.delete(entry.id));
        setFields((previous) => confirmed.reduce((next, entry) => ({ ...next, [keyOf(entry)]: 'saved' as const }), previous));
        madeProgress = true;
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && error.code === 'CHECK_COMPLETED') {
          const count = drafts.length;
          await store.clearByCheck(client, check, username);
          setLocalDrafts([]); setStatus('completed');
          setUnacceptedCount(count);
          throw error;
        }
        if (error instanceof ApiError && error.status === 409 && error.code === 'ITEM_NOT_RATED') {
          const discarded = drafts.filter((entry) => entry.unit === draft.unit && entry.item === draft.item
            && (entry.kind === 'quantity' || entry.kind === 'rating' || isRatingNoteKind(entry.kind)));
          const removed: LocalDraft[] = [];
          for (const entry of discarded) if (await store.removeIfUnchanged(entry)) removed.push(entry);
          removed.forEach((entry) => { processed.add(entry.id); rejected.current.delete(entry.id); groupedRatings.current.delete(entry.id); });
          current.current.onItemNotRated?.(removed.length);
          setFields((previous) => {
            const next = { ...previous };
            removed.forEach((entry) => { delete next[keyOf(entry)]; });
            return next;
          });
          madeProgress = true;
          continue;
        }
        if (error instanceof ApiError && error.status === 409 && error.code === 'UNIT_EXCLUDED') {
          const discarded = drafts.filter((entry) => entry.unit === draft.unit
            && (entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratings' || isRatingNoteKind(entry.kind) || entry.kind === 'reason'));
          const removed: LocalDraft[] = [];
          for (const entry of discarded) if (await store.removeIfUnchanged(entry)) removed.push(entry);
          removed.forEach((entry) => { processed.add(entry.id); rejected.current.delete(entry.id); groupedRatings.current.delete(entry.id); });
          current.current.onUnitExcluded?.(removed.length);
          setLocalDrafts((previous) => previous.filter((entry) => !removed.some((removedEntry) => removedEntry.id === entry.id)));
          setFields((previous) => {
            const next = { ...previous };
            removed.forEach((entry) => { delete next[keyOf(entry)]; });
            return next;
          });
          madeProgress = true;
          continue;
        }
        if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') {
          await store.clearByCheck(client, check, username);
          setLocalDrafts([]); setStatus('gone'); throw error;
        }
        if (error instanceof ApiError && error.status === 401 && (error.code === 'SESSION_EXPIRED' || error.code === 'NOT_AUTHENTICATED')) { setStatus('sessionExpired'); throw markPersisted(error, true); }
        if ((error instanceof ApiError && (error.status === 0 || error.status === 503 || error.code === 'BACKEND_UNREACHABLE')) || error instanceof TypeError) { networkFailure = true; networkError = error; break; }
        if (error instanceof ApiError && error.status === 422 && error.code === 'VALIDATION_FAILED') {
          const code = error.fieldErrors[0]?.code ?? error.code;
          // Sinkende Menge: Liegen noch wartende Bewertungen desselben Pruefmerkmals vor (z. B. korrigierte 'Alles ok'-Werte oder ein gesenkter
          // Wert), kommen diese zuerst; die Menge wird im naechsten Durchgang erneut versucht, statt sofort abgelehnt zu werden.
          if (draft.kind === 'quantity' && code === 'QUANTITY_BELOW_VALUES' && drafts.some((entry) => entry.kind === 'rating'
            && entry.unit === draft.unit && entry.item === draft.item && !processed.has(entry.id) && !rejected.current.has(entry.id))) {
            deferred.set(draft.id, { draft, error }); deferredQuantity.current = true;
            continue;
          }
          rejected.current.add(draft.id);
          batch.forEach((entry) => rejected.current.add(entry.id));
          setFields((previous) => batch.reduce((next, entry) => ({ ...next, [keyOf(entry)]: { rejected: code } as const }), previous));
          validationFailure ??= error;
          continue;
        }
        throw markPersisted(error, true);
      }
      }
      // Kam trotz zurueckgestellter Menge keine Bewertung durch, gilt die Ablehnung der Menge endgueltig.
      if (deferred.size && !madeProgress) {
        for (const [deferredId, entry] of deferred) {
          rejected.current.add(deferredId);
          setFields((previous) => ({ ...previous, [keyOf(entry.draft)]: { rejected: 'QUANTITY_BELOW_VALUES' } as const }));
          validationFailure ??= entry.error;
        }
        deferredQuantity.current = false;
      }
      if (validationFailure && !deferredQuantity.current && !networkFailure) {
        // Die Ablehnung kann eingetroffen sein, nachdem der Nutzer die Gegenseite (Menge bzw. Wert) schon geaendert hat: dann gilt sie als
        // ueberholt und der abgelehnte Eintrag wird mit dem neuen Stand erneut gesendet.
        const latest = await store.listByCheck(client, check, username);
        const isPair = (entry: LocalDraft) => entry.kind === 'quantity' || entry.kind === 'rating';
        const overtaken = latest.filter((entry) => rejected.current.has(entry.id) && isPair(entry) && latest.some((other) => !rejected.current.has(other.id)
          && isPair(other) && other.kind !== entry.kind && other.unit === entry.unit && other.item === entry.item && other.enteredAt >= entry.enteredAt));
        if (overtaken.length) {
          overtaken.forEach((entry) => rejected.current.delete(entry.id));
          setFields((previous) => overtaken.reduce((next, entry) => ({ ...next, [keyOf(entry)]: 'local' as const }), previous));
          validationFailure = undefined;
          continue;
        }
      }
      if (networkFailure || (validationFailure && !deferredQuantity.current) || !madeProgress) break;
      deferredQuantity.current = false;
    }
    const remaining = await store.listByCheck(client, check, username);
    setLocalDrafts(remaining);
    setStatus(networkFailure ? 'offline' : remaining.some((entry) => !rejected.current.has(entry.id)) ? 'saving' : 'saved');
    if (!networkFailure && remaining.length === 0) retryDelayIndex.current = 0;
    if (networkFailure) throw markPersisted(networkError, true);
    if (validationFailure) throw markPersisted(validationFailure, true);
    return responseCount === 1 ? response : undefined;
  }, []);

  const enqueueSend = useCallback(() => {
    if (activeSend.current) { retryAfterNetworkFailure.current = true; return activeSend.current; }
    const operation = queue.current.then(sendPending, sendPending);
    let settled: Promise<unknown>;
    settled = operation.then((response) => {
      if (activeSend.current === settled) activeSend.current = undefined;
      retryAfterNetworkFailure.current = false;
      return response;
    }, (error) => {
      if (activeSend.current === settled) activeSend.current = undefined;
      const shouldRetry = retryAfterNetworkFailure.current && isNetworkError(error);
      retryAfterNetworkFailure.current = false;
      if (shouldRetry) void enqueueSend().catch(() => undefined);
      throw error;
    });
    activeSend.current = settled;
    queue.current = settled.catch(() => undefined);
    return settled;
  }, [sendPending]);

  const persistManyAndSend = useCallback(async (inputs: Parameters<CheckAutosaveState['persistManyAndSend']>[0], batchRatings = false, options: PersistOptions = {}) => {
    const { client, check, username } = current.current;
    if (!username || current.current.persist === false) {
      const drafts = inputs.map((input) => ({ ...input, client, check, username: '', enteredAt: Date.now(), id: '' }));
      if (batchRatings && drafts.length > 0 && drafts.every((draft) => draft.kind === 'rating')) drafts.forEach((draft) => groupedRatings.current.add(draft.id));
      return sendDirect(drafts as LocalDraft[]);
    }
    const store = await getStore();
    if (store instanceof MemoryDraftStore && !current.current.store) {
      setPersistentAvailable(false);
      const drafts = inputs.map((input) => ({ ...input, client, check, username: '', enteredAt: Date.now(), id: '' })) as LocalDraft[];
      return sendDirect(drafts);
    }
    const storedEntries = await store.listByCheck(client, check, username);
    const excludedUnits = inputs.filter((input) => input.kind === 'unitReason' && input.value !== null).map((input) => input.unit);
    if (excludedUnits.length) {
      const superseded = storedEntries.filter((entry) => excludedUnits.includes(entry.unit)
        && (entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratings' || entry.kind === 'reason' || isRatingNoteKind(entry.kind)));
      for (const entry of superseded) await store.removeIfUnchanged(entry);
    }
    const incoming = inputs.map((input) => {
      const draft = { ...input, client, check, username, enteredAt: Date.now(), id: '' } as LocalDraft;
      const id = draftId(draft);
      const previous = storedEntries.find((entry) => entry.id === id);
      return { ...draft, id, enteredAt: Math.max(Date.now(), (previous?.enteredAt ?? 0) + 1) };
    });
    // Abstimmung mit der Warteschlange: Dubletten entfallen, wartende 'Alles ok'-Werte folgen einer geaenderten Menge.
    const { drafts, retry } = reconcileDrafts(incoming, storedEntries, rejected.current);
    // Abgelehnte Eintraege, die durch die neue Eingabe wieder zutreffen koennen, werden erneut gesendet (Meldung verschwindet oder entsteht neu).
    retry.forEach((entry) => rejected.current.delete(entry.id));
    if (retry.length) setFields((previous) => retry.reduce((next, entry) => ({ ...next, [keyOf(entry)]: 'local' as const }), previous));
    const drainQueue = async () => {
      for (let round = 0; round < 3; round += 1) {
        // Nach Netz-, Sitzungs- oder Abschlussfehlern nicht erneut versuchen (das uebernehmen Wiederholung und Jetzt senden);
        // nur nach Ablehnung einzelner Felder (422) mit dem Rest der Warteschlange weitermachen.
        try { await enqueueSend(); } catch (error) { if (!(error instanceof ApiError && error.status === 422)) return; }
        const remaining = await store.listByCheck(client, check, username);
        const stopped = statusRef.current === 'offline' || statusRef.current === 'sessionExpired' || statusRef.current === 'completed' || statusRef.current === 'gone';
        if (stopped || !remaining.some((entry) => !rejected.current.has(entry.id))) return;
      }
    };
    if (drafts.length === 0) {
      if (options.background) { void drainQueue(); return undefined; }
      try { return await enqueueSend(); } catch (error) { throw markPersisted(error, true); }
    }
    if (batchRatings && inputs.length > 0 && inputs.every((input) => input.kind === 'rating') && current.current.sendRatingsBatch) drafts.forEach((draft) => groupedRatings.current.add(draft.id));
    // Persist every field independently before any request is queued.
    try {
      for (const draft of drafts) await store.put(draft);
    } catch {
      setPersistentAvailable(false);
      await Promise.all(drafts.map((draft) => store.removeIfUnchanged(draft).catch(() => false)));
      if (batchRatings && drafts.every((draft) => draft.kind === 'rating')) drafts.forEach((draft) => groupedRatings.current.add(draft.id));
      return sendDirect(drafts);
    }
    drafts.forEach((draft) => rejected.current.delete(draft.id));
    setLocalDrafts((previous) => [...previous.filter((entry) => !drafts.some((draft) => draft.id === entry.id)), ...drafts]);
    setFields((previous) => drafts.reduce((next, draft) => ({ ...next, [keyOf(draft)]: 'local' as const }), previous));
    setStatus('saving');
    if (options.background) { void drainQueue(); return undefined; }
    try {
      const response = await enqueueSend();
      const remaining = await store.listByCheck(client, check, username);
      if (remaining.some((entry) => !rejected.current.has(entry.id)) && status !== 'offline' && status !== 'sessionExpired') {
        return await enqueueSend();
      }
      return response;
    }
    catch (error) { throw markPersisted(error, true); }
  }, [enqueueSend]);

  const sendDirect = async (drafts: LocalDraft[]) => {
    try {
      const batchRatings = drafts.length > 0 && drafts.every((draft) => draft.kind === 'rating') && drafts.some((draft) => groupedRatings.current.has(draft.id));
      const response = batchRatings && current.current.sendRatingsBatch
        ? await current.current.sendRatingsBatch(drafts)
        : drafts.length === 1
          ? await current.current.send(drafts[0])
          : await Promise.all(drafts.map((draft) => current.current.send(draft)));
      for (const draft of drafts) current.current.onConfirmed?.(draft, response);
      return response;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'ITEM_NOT_RATED') {
        const discarded = drafts.filter((entry) => entry.kind === 'quantity' || entry.kind === 'rating' || isRatingNoteKind(entry.kind));
        current.current.onItemNotRated?.(discarded.length);
        return undefined;
      }
      if (error instanceof ApiError && error.status === 409 && error.code === 'UNIT_EXCLUDED') {
        const discarded = drafts.filter((entry) => entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratings'
          || isRatingNoteKind(entry.kind) || entry.kind === 'reason');
        current.current.onUnitExcluded?.(discarded.length);
        return undefined;
      }
      throw markPersisted(error, false);
    }
  };

  const persistAndSend = useCallback(async (input: Parameters<CheckAutosaveState['persistAndSend']>[0]) => persistManyAndSend([input]), [persistManyAndSend]);

  const flush = useCallback(async () => {
    for (let round = 0; round < 20 && activeSend.current; round += 1) await activeSend.current.catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    const { client, check, username } = current.current;
    if (!username || current.current.persist === false) return;
    void getStore().then((store) => store.listByCheck(client, check, username)).then((entries) => {
      if (!active) return;
      setLocalDrafts(entries);
      setFields(entries.reduce((result, draft) => ({ ...result, [keyOf(draft)]: 'local' as const }), {}));
      if (entries.length) void enqueueSend().catch(() => undefined);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [deps.client, deps.check, deps.username, deps.store, enqueueSend]);

  useEffect(() => {
    const retry = () => {
      rejected.current.clear();
      void enqueueSend().catch(() => undefined);
    };
    window.addEventListener('online', retry);
    window.addEventListener('checkit:session-changed', retry);
    return () => { window.removeEventListener('online', retry); window.removeEventListener('checkit:session-changed', retry); };
  }, [enqueueSend]);

  useEffect(() => {
    const terminal = status === 'sessionExpired' || status === 'completed' || status === 'gone';
    if (localDrafts.length === 0 || status !== 'offline' || terminal) return;

    let timer: ReturnType<typeof setTimeout> | undefined;
    const clearTimer = () => {
      if (timer !== undefined) clearTimeout(timer);
      timer = undefined;
    };
    const schedule = () => {
      clearTimer();
      if (document.visibilityState !== 'visible' || statusRef.current !== 'offline' || pendingCountRef.current === 0) return;
      const delay = AUTOSAVE_RETRY_DELAYS_MS[Math.min(retryDelayIndex.current, AUTOSAVE_RETRY_DELAYS_MS.length - 1)];
      timer = setTimeout(() => {
        timer = undefined;
        if (document.visibilityState !== 'visible' || statusRef.current !== 'offline' || pendingCountRef.current === 0) return;
        retryDelayIndex.current = Math.min(retryDelayIndex.current + 1, AUTOSAVE_RETRY_DELAYS_MS.length - 1);
        void enqueueSend().catch(() => undefined).finally(schedule);
      }, delay);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState !== 'visible') {
        clearTimer();
        return;
      }
      if (statusRef.current === 'offline' && pendingCountRef.current > 0) {
        retryDelayIndex.current = 0;
        void enqueueSend().catch(() => undefined);
      }
      schedule();
    };

    schedule();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      clearTimer();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [localDrafts.length, status, enqueueSend]);

  const canQueue = Boolean(deps.username) && deps.persist !== false && (Boolean(deps.store) || persistentAvailable);
  return { fields, pendingCount: localDrafts.length, status, localDrafts, persistentAvailable, unacceptedCount, persistAndSend, persistManyAndSend, canQueue, flush, sendNow: async () => { rejected.current.clear(); await enqueueSend(); } };
}

function markPersisted(error: unknown, persisted: boolean): unknown {
  if (error && typeof error === 'object') Object.assign(error, { persisted });
  return error;
}

function isNetworkError(error: unknown): boolean {
  return error instanceof TypeError || (error instanceof ApiError && (
    error.status === 0 || error.status === 503 || error.code === 'BACKEND_UNREACHABLE'
  ));
}

function draftOrder(a: LocalDraft, b: LocalDraft, drafts: LocalDraft[]): number {
  const effectiveTime = (draft: LocalDraft) => {
    if (draft.kind !== 'quantity') return draft.enteredAt;
    const earliestRating = drafts.filter((entry) => entry.unit === draft.unit && entry.item === draft.item
      && entry.kind === 'rating')
      .reduce((earliest, entry) => Math.min(earliest, entry.enteredAt), Number.POSITIVE_INFINITY);
    return Math.min(draft.enteredAt, earliestRating);
  };
  return effectiveTime(a) - effectiveTime(b)
    || Number(b.kind === 'quantity' && a.unit === b.unit && a.item === b.item)
      - Number(a.kind === 'quantity' && a.unit === b.unit && a.item === b.item)
    || a.enteredAt - b.enteredAt;
}

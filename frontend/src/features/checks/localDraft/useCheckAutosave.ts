import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../api/client';
import { createDraftStore, draftId, type LocalDraft, type LocalDraftStore, MemoryDraftStore } from './LocalDraftStore';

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

export interface CheckAutosaveState {
  fields: Record<string, DraftFieldState>;
  pendingCount: number;
  status: AutosaveStatus;
  localDrafts: LocalDraft[];
  persistentAvailable: boolean;
  unacceptedCount: number;
  persistAndSend: (draft: Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>) => Promise<unknown>;
  persistManyAndSend: (drafts: Array<Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>>, batchRatings?: boolean) => Promise<unknown>;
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
            && (entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratingReason'));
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
            && (entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratings' || entry.kind === 'ratingReason' || entry.kind === 'reason'));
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
          rejected.current.add(draft.id);
          batch.forEach((entry) => rejected.current.add(entry.id));
          setFields((previous) => batch.reduce((next, entry) => ({ ...next, [keyOf(entry)]: { rejected: code } as const }), previous));
          validationFailure ??= error;
          continue;
        }
        throw markPersisted(error, true);
      }
      }
      if (networkFailure || validationFailure || !madeProgress) break;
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

  const persistManyAndSend = useCallback(async (inputs: Parameters<CheckAutosaveState['persistManyAndSend']>[0], batchRatings = false) => {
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
        && (entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratings' || entry.kind === 'reason' || entry.kind === 'ratingReason'));
      for (const entry of superseded) await store.removeIfUnchanged(entry);
    }
    const drafts = inputs.map((input) => {
      const draft = { ...input, client, check, username, enteredAt: Date.now(), id: '' } as LocalDraft;
      const id = draftId(draft);
      const previous = storedEntries.find((entry) => entry.id === id);
      return { ...draft, id, enteredAt: Math.max(Date.now(), (previous?.enteredAt ?? 0) + 1) };
    });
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
        const discarded = drafts.filter((entry) => entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratingReason');
        current.current.onItemNotRated?.(discarded.length);
        return undefined;
      }
      if (error instanceof ApiError && error.status === 409 && error.code === 'UNIT_EXCLUDED') {
        const discarded = drafts.filter((entry) => entry.kind === 'quantity' || entry.kind === 'rating' || entry.kind === 'ratings'
          || entry.kind === 'ratingReason' || entry.kind === 'reason');
        current.current.onUnitExcluded?.(discarded.length);
        return undefined;
      }
      throw markPersisted(error, false);
    }
  };

  const persistAndSend = useCallback(async (input: Parameters<CheckAutosaveState['persistAndSend']>[0]) => persistManyAndSend([input]), [persistManyAndSend]);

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

  return { fields, pendingCount: localDrafts.length, status, localDrafts, persistentAvailable, unacceptedCount, persistAndSend, persistManyAndSend, sendNow: async () => { rejected.current.clear(); await enqueueSend(); } };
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

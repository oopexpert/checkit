import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCheckStructure, updateCheckQuantity, updateCheckRating, updateCheckRatingNote, updateCheckRatings, updateCheckReason, updateCheckUnitReason, type CheckItemUpdate, type CheckRatingNote, type CheckStructure, type CheckStructureItem, type CheckStructureRating, type CheckStructureUnit } from '../../api/checks';
import { useOptionalAuth } from '../../auth/AuthProvider';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { RatingProgress, countReasonedRatings } from '../../components/RatingProgress';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { compareText } from '../../i18n/textCompare';
import { SaveToast } from './SaveToast';
import { useSaveToast } from './useSaveToast';
import { CaptureRatingRow } from './CaptureRatingRow';
import { formatQuantity } from '../../lib/quantity';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';
import { findNextMissingItem } from './checkProgress';
import { useCheckAutosave } from './localDraft/useCheckAutosave';
import { isRatingNoteKind, type LocalDraft, type LocalDraftStore, type RatingNoteValue } from './localDraft/LocalDraftStore';

export interface CheckCaptureDeps {
  client: string;
  canonicalClient: string;
  check: string;
  unit: string;
  item: string;
  membership: MemberClientState;
  load?(client: string, check: string): Promise<CheckStructure>;
  saveQuantity?(client: string, check: string, unit: string, item: string, quantity: number | null): Promise<unknown>;
  saveRating?(client: string, check: string, unit: string, item: string, quality: string, value: number | null): Promise<unknown>;
  saveRatings?(client: string, check: string, unit: string, item: string, values: Record<string, number>): Promise<unknown>;
  saveReason?(client: string, check: string, unit: string, item: string, reason: string | null): Promise<unknown>;
  saveRatingNote?(client: string, check: string, unit: string, item: string, quality: string, note: CheckRatingNote): Promise<unknown>;
  saveUnitReason?(client: string, check: string, unit: string, reason: string | null): Promise<unknown>;
  username?: string;
  draftStore?: LocalDraftStore;
  persistentDrafts?: boolean;
}

export function CheckCapturePage() {
  const { routeClient, canonicalClient, membership } = useMemberClient();
  const { check = '', unit = '', item = '' } = useParams();
  return <CheckCapture deps={{ client: routeClient, canonicalClient, check, unit, item, membership,
    load: fetchCheckStructure, saveQuantity: updateCheckQuantity, saveRating: updateCheckRating,
    saveRatingNote: updateCheckRatingNote, saveUnitReason: updateCheckUnitReason }} />;
}

type FieldErrors = Record<string, string>;
type SaveState = 'saved' | 'saving' | 'failed';

const checkStructureCache = new Map<string, CheckStructure>();

function structureCacheKey(client: string, check: string): string {
  return JSON.stringify([client, check]);
}

function isNetworkFailure(error: unknown): boolean {
  return error instanceof TypeError || (error instanceof ApiError
    && (error.status === 0 || error.status === 503 || error.code === 'BACKEND_UNREACHABLE'));
}

function parseValue(text: string): number | null | 'invalid' | 'negative' | 'too-large' | 'decimals' {
  if (!text.trim()) return null;
  if (text.includes('.')) return 'invalid';
  if (text.trim().startsWith('-')) return 'negative';
  if (/^\d+,\d{7,}$/u.test(text.trim())) return 'decimals';
  if (!/^\d+(,\d{1,6})?$/u.test(text.trim())) return 'invalid';
  const value = Number(text.trim().replace(',', '.'));
  if (value > 1_000_000) return 'too-large';
  return value;
}

function parseQuantity(text: string): ReturnType<typeof parseValue> | 'zero' {
  const value = parseValue(text);
  return value === 0 ? 'zero' : value;
}

type ParsedValue = number | null | 'invalid' | 'negative' | 'zero' | 'too-large' | 'decimals';

function isInputIssue(value: ParsedValue): value is 'invalid' | 'negative' | 'zero' | 'too-large' | 'decimals' {
  return value === 'invalid' || value === 'negative' || value === 'zero' || value === 'too-large' || value === 'decimals';
}

export function CheckCapture({ deps }: { deps: CheckCaptureDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const [detail, setDetail] = useState<CheckStructure>();
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const username = auth?.state.status === 'authenticated' ? auth.state.user.username : deps.username;
  const hasDraftOwner = Boolean(auth) || Boolean(deps.username);
  const canSendDrafts = hasDraftOwner && (!auth || auth.state.status === 'authenticated');
  const saveToast = useSaveToast();
  const itemNotRatedReconciled = useRef(false);
  const unitExcludedReconciled = useRef(false);
  const { client, canonicalClient, check, unit: routeUnit, item: routeItem, membership } = deps;
  const clientName = canonicalClient || client;
  const autosave = useCheckAutosave({
    client: clientName, check, username, persist: Boolean(auth) || Boolean(deps.username), store: deps.draftStore, persistentAvailable: deps.persistentDrafts,
    send: (draft) => sendDraft(deps, clientName, check, draft),
    sendRatingsBatch: (drafts) => (deps.saveRatings ?? updateCheckRatings)(clientName, check, drafts[0].unit, drafts[0].item,
      Object.fromEntries(drafts.map((draft) => [draft.quality!, draft.value as number]))),
    onConfirmed: (draft, response) => {
      saveToast.announceSaved();
      const updatedItem = (response as { item?: CheckItemUpdate } | undefined)?.item;
      if (updatedItem && detail) setDetail(applyItemUpdate(detail, draft.unit, updatedItem));
      const updatedUnit = (response as { unit?: CheckStructureUnit } | undefined)?.unit;
      const updatedStructure = updatedUnit && detail ? applyUnitUpdate(detail, updatedUnit, language) : undefined;
      if (updatedStructure) setDetail(updatedStructure);
      if (draft.kind === 'unitReason' && draft.value !== null) {
        if (updatedStructure) {
          setUnitExcludedDiscardedCount(0);
          checkStructureCache.set(structureCacheKey(clientName, check), updatedStructure);
          const nextTarget = findNextUnitItem(updatedStructure, draft.unit);
          window.requestAnimationFrame(() => navigateTo(nextTarget));
        }
      }
    },
    onItemNotRated: (count) => {
      if (itemNotRatedReconciled.current) return;
      itemNotRatedReconciled.current = true;
      setItemNotRatedDiscardedCount(count);
      setErrors({}); setReasonError(''); setActionError(''); setRetrySave(undefined);
      checkStructureCache.delete(structureCacheKey(clientName, check));
      setLoadKey((key) => key + 1);
    },
    onUnitExcluded: (count) => {
      if (unitExcludedReconciled.current) return;
      unitExcludedReconciled.current = true;
      setUnitExcludedDiscardedCount(count);
      setErrors({}); setReasonError(''); setActionError(''); setRetrySave(undefined);
      checkStructureCache.delete(structureCacheKey(clientName, check));
      setLoadKey((key) => key + 1);
    },
  });
  const saveDraft = (draft: Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>) => autosave.persistAndSend(draft);
  const saveDrafts = (drafts: Array<Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>>) => autosave.persistManyAndSend(drafts, true);
  // Warteschlangenmodus: Eingaben werden nur lokal eingetragen; die Warteschlange sendet im Hintergrund (in Reihenfolge, korrigiert
  // bei Mengenaenderung, ohne Dubletten). Die Seite wartet nicht auf den Server. Schlaegt schon das Eintragen fehl, gilt der bisherige Weg.
  const enqueueDrafts = async (drafts: Array<Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>>, errorField: string): Promise<boolean> => {
    if (completedConflictRef.current || checkNotFoundRef.current) return false;
    try { await autosave.persistManyAndSend(drafts, false, { background: true }); return true; }
    catch (error) { return save(() => Promise.reject(error), errorField); }
  };
  const [failedLoad, setFailedLoad] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [checkNotFound, setCheckNotFound] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const loadedIdentity = useRef('');
  const focusedRejections = useRef(new Set<string>());
  const rejectionMessages = useRef(new Map<string, string>());
  const [quantityText, setQuantityText] = useState('');
  const [ratingTexts, setRatingTexts] = useState<Record<string, string>>({});
  const [ratingModes, setRatingModes] = useState<Record<string, boolean>>({});
  const [ratingReasonTexts, setRatingReasonTexts] = useState<Record<string, string>>({});
  const [commentOpen, setCommentOpen] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [belowRejected, setBelowRejected] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [completedConflict, setCompletedConflict] = useState(false);
  const [retrySave, setRetrySave] = useState<(() => Promise<unknown>) | undefined>();
  const [quantityDirty, setQuantityDirty] = useState(false);
  const [reasonText, setReasonText] = useState('');
  const [reasonSelected, setReasonSelected] = useState<boolean | undefined>(undefined);
  const [reasonError, setReasonError] = useState('');
  const [itemNotRatedDiscardedCount, setItemNotRatedDiscardedCount] = useState(0);
  const [unitExcludedDiscardedCount, setUnitExcludedDiscardedCount] = useState(0);
  const [actionError, setActionError] = useState('');
  const [sendPending, setSendPending] = useState(false);
  const busy = useRef(false);
  const saveInFlight = useRef<Promise<boolean> | null>(null);
  const primaryActionRef = useRef<(() => Promise<void>) | undefined>(undefined);
  const completedConflictRef = useRef(false);
  const checkNotFoundRef = useRef(false);
  const completedEntryCount = useRef(0);
  const quantitySaved = useRef(false);
  const quantityRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const actionRef = useRef<HTMLElement>(null);
  const stayOnCaptureNavigation = useRef(false);
  const overviewLinkRef = useRef<HTMLAnchorElement>(null);
  const discardConfirmRef = useRef<HTMLButtonElement>(null);
  const { pending: actionPending, submit } = useSubmit(actionRef);
  const ratingRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const ratingReasonRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const load = useRef(deps.load ?? fetchCheckStructure);
  load.current = deps.load ?? fetchCheckStructure;

  useEffect(() => {
    if (membership !== 'member') return;
    itemNotRatedReconciled.current = false;
    unitExcludedReconciled.current = false;
    let active = true;
    // Beim Wechsel zu einem anderen Pruefmerkmal derselben Pruefung bleiben die vorhandenen Daten stehen und werden im Hintergrund
    // nachgeladen; nur bei anderer Pruefung/anderem Mandanten oder ausdruecklichem Neuladen wird zurueckgesetzt (sonst flackert die Seite
    // bei jedem "Weiter" kurz auf "Pruefmerkmal wird geladen").
    const loadIdentity = `${clientName}/${check}/${loadKey}`;
    if (loadedIdentity.current !== loadIdentity) { loadedIdentity.current = loadIdentity; setDetail(undefined); }
    setFailedLoad(false); setNotFound(false); setCheckNotFound(false);
    void load.current(clientName, check).then((result) => {
      if (!active) return;
      const cacheKey = structureCacheKey(clientName, check);
      if (result.state === 'COMPLETED') checkStructureCache.delete(cacheKey);
      checkStructureCache.set(cacheKey, result);
      setDetail(result);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') {
        checkStructureCache.delete(structureCacheKey(clientName, check));
        setNotFound(true); setCheckNotFound(true);
      }
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_ITEM_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setFailedLoad(true);
      else if (isNetworkFailure(error)) {
        const cached = checkStructureCache.get(structureCacheKey(clientName, check));
        if (cached) setDetail(cached);
        else setFailedLoad(true);
      } else setFailedLoad(true);
    });
    return () => { active = false; };
  }, [check, clientName, loadKey, membership, navigate, routeUnit, routeItem]);

  const displayDetail = useMemo(() => detail ? applyLocalDrafts(detail, autosave.localDrafts) : undefined, [detail, autosave.localDrafts]);
  const items = useMemo(() => displayDetail?.units.flatMap((entry) => entry.items.map((candidate) => ({ unit: entry, item: candidate }))) ?? [], [displayDetail]);
  const position = items.findIndex(({ unit: entry, item: candidate }) => entry.name === routeUnit && candidate.checkElementType === routeItem);
  const current = position >= 0 ? items[position] : undefined;
  const previous = position > 0 ? items[position - 1] : undefined;
  const next = position >= 0 && position < items.length - 1 ? items[position + 1] : undefined;
  const readOnly = detail?.state === 'COMPLETED' || completedConflict;
  const basePath = `/my-clients/${encodeURIComponent(clientName)}/checks`;
  const overviewPath = `${basePath}/${encodeURIComponent(check)}`;
  const summaryPath = `${overviewPath}/summary`;
  const nextMissing = displayDetail && current ? findNextMissingItem(displayDetail, current.unit.name, current.item.checkElementType) : undefined;
  const unitExcluded = Boolean(current?.unit.reason);
  // Widerspruch zwischen Menge und Bewertungen: wird nur aus den angezeigten Werten abgeleitet (Menge sinkt oder Bewertung steigt).
  // Die zu hohen Bewertungen zeigen den Text, die Menge nur den roten Rand; ihre eigenen Fehler (leer, 0, Format) bleiben unberuehrt.
  const conflictQualities = current && !readOnly && !unitExcluded && !itemReasoned(current.item, reasonSelected)
    ? findQuantityConflict(quantityText, ratingTexts, current.item.ratings, ratingModes) : [];
  const quantityRejectedBelow = current !== undefined && typeof autosave.fields[`${current.unit.name}/${current.item.checkElementType}/quantity/`] === 'object'
    && (autosave.fields[`${current.unit.name}/${current.item.checkElementType}/quantity/`] as { rejected?: string }).rejected === 'QUANTITY_BELOW_VALUES';
  const quantityConflict = conflictQualities.length > 0 || quantityRejectedBelow || belowRejected;
  const shownErrors: FieldErrors = { ...errors };
  for (const quality of conflictQualities) shownErrors[quality] = validationMessage('VALUE_ABOVE_QUANTITY', current?.item, quantityText, t);
  const nextAfterUnit = displayDetail && current ? findNextUnitItem(displayDetail, current.unit.name) : undefined;

  const unfinishedInput = current && !readOnly ? findUnfinishedCaptureInput({
    current, quantityText, quantityDirty, errors: shownErrors, reasonError, reasonText, reasonSelected,
    ratingModes, ratingReasonTexts, localDrafts: autosave.localDrafts, saveFailed: saveState === 'failed',
  }) : undefined;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => Boolean(unfinishedInput)
    && !stayOnCaptureNavigation.current && currentLocation.pathname !== nextLocation.pathname);
  const hasUnfinishedInput = Boolean(unfinishedInput);

  useEffect(() => {
    stayOnCaptureNavigation.current = false;
  }, [location.pathname]);

  useEffect(() => {
    if (!hasUnfinishedInput) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnfinishedInput]);

  useEffect(() => {
    if (!current) return;
    setQuantityText(current.item.reason ? '' : current.item.quantity === null
      ? (current.item.defaultQuantity === null ? '' : formatQuantity(current.item.defaultQuantity)) : formatQuantity(current.item.quantity));
    quantitySaved.current = current.item.quantity !== null;
    setRatingTexts(Object.fromEntries(current.item.ratings.map((rating) => [rating.qualityElementType,
      current.item.reason || rating.value === null ? '' : formatQuantity(rating.value)])));
    setRatingModes({});
    setRatingReasonTexts(Object.fromEntries(current.item.ratings.filter((rating) => noteText(rating) !== '')
      .map((rating) => [rating.qualityElementType, noteText(rating)])));
    setCommentOpen({});
    setReasonText(current.item.reason ?? ''); setReasonSelected(undefined); setReasonError('');
    setActionError('');
    setErrors({}); setQuantityDirty(false); setSaveState('saved'); setRetrySave(undefined);
  }, [current?.unit.name, current?.item.checkElementType, loadKey]);

  useEffect(() => {
    if (autosave.status === 'completed') {
      checkStructureCache.delete(structureCacheKey(clientName, check));
      completedConflictRef.current = true;
      setCompletedConflict(true);
      setErrors({}); setReasonError(''); setActionError('');
      window.requestAnimationFrame(() => document.querySelector<HTMLElement>('.check-capture h1')?.focus());
    } else if (autosave.status === 'gone') {
      checkNotFoundRef.current = true;
      setNotFound(true); setCheckNotFound(true);
    }
  }, [autosave.status, clientName, check]);

  useEffect(() => {
    if (!current) return;
    const restoredErrors: FieldErrors = {};
    const rejectedRatings: string[] = [];
    // Der Text einer Ablehnung wird beim ersten Auftreten festgehalten (nicht mit der inzwischen geaenderten Menge neu gebaut) und
    // entfaellt, sobald die Ablehnung nicht mehr besteht, z. B. weil die Warteschlange den Eintrag nach einer Mengenaenderung neu sendet.
    const rejectedKeys = new Set<string>();
    const frozen = (key: string, build: () => string): string => {
      rejectedKeys.add(key);
      if (!rejectionMessages.current.has(key)) rejectionMessages.current.set(key, build());
      return rejectionMessages.current.get(key) ?? '';
    };
    const quantityState = autosave.fields[`${current.unit.name}/${current.item.checkElementType}/quantity/`];
    if (typeof quantityState === 'object' && 'rejected' in quantityState && quantityState.rejected !== 'QUANTITY_BELOW_VALUES') {
      restoredErrors.quantity = frozen('quantity', () => validationMessage(quantityState.rejected, current.item, quantityText, t, current.unit.name));
    }
    for (const rating of current.item.ratings) {
      const field = `${current.unit.name}/${current.item.checkElementType}/rating/${rating.qualityElementType}`;
      const state = autosave.fields[field];
      if (typeof state === 'object' && 'rejected' in state) {
        restoredErrors[rating.qualityElementType] = frozen(rating.qualityElementType, () => validationMessage(state.rejected, current.item, quantityText, t, current.unit.name));
        rejectedRatings.push(rating.qualityElementType);
      }
      const reasonField = `${current.unit.name}/${current.item.checkElementType}/ratingNote/${rating.qualityElementType}`;
      const reasonState = autosave.fields[reasonField] ?? autosave.fields[reasonField.replace('/ratingNote/', '/ratingReason/')];
      if (typeof reasonState === 'object' && 'rejected' in reasonState) {
        restoredErrors[ratingNoteErrorKey(rating.qualityElementType)] = frozen(ratingNoteErrorKey(rating.qualityElementType), () => reasonState.rejected === 'REASON_TOO_LONG'
          ? t('checks.capture.reasonTooLong') : t('checks.capture.reasonRequired'));
      }
    }
    const staleKeys = [...rejectionMessages.current.keys()].filter((key) => !rejectedKeys.has(key));
    staleKeys.forEach((key) => rejectionMessages.current.delete(key));
    if (staleKeys.length) setErrors((previous) => { const next = { ...previous }; staleKeys.forEach((key) => { delete next[key]; }); return next; });
    // Eine spaeter eingetroffene Ablehnung (Warteschlange) setzt den Fokus einmalig auf das fehlerhafte Bewertungsfeld, wie es der direkte
    // Speicherweg tat; wer gerade in einem Begruendungsfeld schreibt, wird nicht unterbrochen.
    for (const known of [...focusedRejections.current]) if (!rejectedRatings.includes(known)) focusedRejections.current.delete(known);
    const newlyRejected = rejectedRatings.find((quality) => !focusedRejections.current.has(quality));
    if (newlyRejected !== undefined) {
      focusedRejections.current.add(newlyRejected);
      if (!(document.activeElement instanceof HTMLTextAreaElement)) window.requestAnimationFrame(() => ratingRefs.current[newlyRejected]?.focus());
    }
    if (Object.keys(restoredErrors).length) {
      setErrors((previous) => ({ ...previous, ...restoredErrors }));
      if (quantityState && typeof quantityState === 'object' && 'rejected' in quantityState && quantityState.rejected !== 'QUANTITY_BELOW_VALUES') {
        window.requestAnimationFrame(() => quantityRef.current?.focus());
      }
    }
  }, [autosave.fields, current, quantityText, t]);

  useDocumentTitle('checks.capture.documentTitle', { item: current?.item.checkElementType ?? '', unit: current?.unit.name ?? '', client: clientName });

  const itemPath = (target: { unit: string; item: string }) => `${basePath}/${encodeURIComponent(check)}/units/${encodeURIComponent(target.unit)}/items/${encodeURIComponent(target.item)}`;
  const save = async (action: () => Promise<unknown>, errorField = 'quantity'): Promise<boolean> => {
    if (busy.current || completedConflictRef.current || checkNotFoundRef.current) return false;
    busy.current = true; setSaveState('saving'); setRetrySave(undefined);
    const run = (async (): Promise<boolean> => {
    try {
      await action();
      setSaveState('saved'); setErrors({});
      return true;
    }
    catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'CHECK_COMPLETED') {
        completedEntryCount.current = Math.max(completedEntryCount.current, autosave.pendingCount);
        completedConflictRef.current = true;
        setCompletedConflict(true);
        setSaveState('saved');
        setRetrySave(undefined);
        setErrors({});
        setReasonError('');
        setActionError('');
      } else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') {
        checkNotFoundRef.current = true;
        setNotFound(true); setCheckNotFound(true);
        setSaveState('failed');
        setRetrySave(undefined);
        window.requestAnimationFrame(() => actionRef.current?.focus());
      } else if (error instanceof ApiError && error.status === 422) {
        setSaveState('saved');
        const code = error.fieldErrors[0]?.code ?? error.code;
        // Eine zu kleine Menge zeigt keinen Text (der Widerspruch wird an den zu hohen Bewertungen erklaert), nur den roten Rand.
        const quantityBelow = code === 'QUANTITY_BELOW_VALUES';
        const field = errorField === 'reason' ? 'reason' : quantityBelow || error.fieldErrors[0]?.field === 'quantity' ? 'quantity' : errorField;
        const isRatingNote = field.startsWith('ratingNote:');
        const message = field === 'reason' || isRatingNote
          ? code === 'REASON_TOO_LONG' ? t('checks.capture.reasonTooLong') : t('checks.capture.reasonRequired')
          : validationMessage(code, current?.item, quantityText, t, current?.unit.name);
        if (!quantityBelow) setErrors((previousErrors) => ({ ...previousErrors, [field]: message }));
        else setBelowRejected(true);
        window.requestAnimationFrame(() => (quantityBelow ? null : field === 'quantity' ? quantityRef.current : field === 'reason' ? reasonRef.current
          : errorField.startsWith('ratingNote:') ? ratingReasonRefs.current[errorField.slice('ratingNote:'.length)]
            : ratingRefs.current[errorField])?.focus());
      } else {
        if (hasDraftOwner && (error as { persisted?: boolean } | null)?.persisted === true && error instanceof ApiError && (error.code === 'SESSION_EXPIRED' || error.code === 'NOT_AUTHENTICATED' || error.code === 'BACKEND_UNREACHABLE' || error.status === 503)) {
          setSaveState('saved');
          setRetrySave(undefined);
          return true;
        }
        if (hasDraftOwner && autosave.status === 'offline' && error instanceof ApiError && error.code === 'BACKEND_UNREACHABLE') {
          setSaveState('saved');
          setRetrySave(undefined);
          return true;
        }
        setSaveState('failed');
        setRetrySave(() => action);
        window.requestAnimationFrame(() => (errorField === 'reason' ? reasonRef.current
          : errorField.startsWith('ratingNote:') ? ratingReasonRefs.current[errorField.slice('ratingNote:'.length)]
            : ratingRefs.current[errorField])?.focus());
      }
      return false;
    } finally { busy.current = false; }
    })();
    saveInFlight.current = run;
    return run;
  };

  const quantityValue = parseQuantity(quantityText);
  const commitQuantity = async () => {
    if (!current || readOnly || completedConflictRef.current || itemReasoned(current.item, reasonSelected)) return true;
    if (isInputIssue(quantityValue)) {
      setErrors((previousErrors) => ({ ...previousErrors, quantity: validationMessage(quantityValue, current.item, quantityText, t, current.unit.name) }));
      quantityRef.current?.focus(); return false;
    }
    if (!quantityDirty) return true;
    if (quantityValue === current.item.quantity) { setQuantityDirty(false); return true; }
    const quantityDraft = { unit: current.unit.name, item: current.item.checkElementType, kind: 'quantity' as const, value: quantityValue };
    const saved = autosave.canQueue ? await enqueueDrafts([quantityDraft], 'quantity') : await save(() => saveDraft(quantityDraft));
    if (saved) { setQuantityDirty(false); quantitySaved.current = quantityValue !== null; }
    if (saved && autosave.canQueue && typeof quantityValue === 'number') {
      // Wartende "Alles ok"-Werte folgen der neuen Menge (die Warteschlange korrigiert sie); die Felder zeigen denselben Wert.
      const followers = autosave.localDrafts.filter((draft) => draft.kind === 'rating' && draft.fill
        && draft.unit === current.unit.name && draft.item === current.item.checkElementType).map((draft) => draft.quality ?? '');
      if (followers.length) setRatingTexts((previous) => ({ ...previous, ...Object.fromEntries(followers.map((quality) => [quality, formatQuantity(quantityValue)])) }));
    }
    return saved;
  };

  const commitRating = async (quality: string, valueText?: string, fill = false) => {
    if (!current || readOnly || completedConflictRef.current || itemReasoned(current.item, reasonSelected)) return true;
    if (isInputIssue(quantityValue)) {
      setErrors((previousErrors) => ({ ...previousErrors, quantity: validationMessage(quantityValue, current.item, quantityText, t, current.unit.name) }));
      quantityRef.current?.focus(); return false;
    }
    const existingRating = current.item.ratings.find((rating) => rating.qualityElementType === quality);
    if (ratingIsReasoned(quality, current.item.ratings, ratingModes)) {
      setRatingTexts((values) => ({ ...values, [quality]: '' }));
      return true;
    }
    const parsed = parseValue(valueText ?? ratingTexts[quality] ?? '');
    if (isInputIssue(parsed)) {
      setErrors((previousErrors) => ({ ...previousErrors, [quality]: validationMessage(parsed, current.item, ratingTexts[quality] ?? '', t) }));
      ratingRefs.current[quality]?.focus(); return false;
    }
    const existing = existingRating?.value ?? null;
    if (parsed === existing && !quantityDirty) return true;
    if (quantityValue === null && parsed !== null && current.item.quantity === null && current.item.defaultQuantity === null) {
      setErrors((previousErrors) => ({ ...previousErrors, quantity: t('checks.capture.quantityRequired') }));
      quantityRef.current?.focus(); return false;
    }
    if (autosave.canQueue) {
      const drafts: Array<Omit<LocalDraft, 'id' | 'client' | 'check' | 'username' | 'enteredAt'>> = [];
      if (!quantitySaved.current) {
        const quantityToSave = quantityValue ?? current.item.defaultQuantity;
        if (quantityToSave === null) return save(() => Promise.reject(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_REQUIRED' }])), quality);
        drafts.push({ unit: current.unit.name, item: current.item.checkElementType, kind: 'quantity', value: quantityToSave });
      }
      drafts.push({ unit: current.unit.name, item: current.item.checkElementType, quality, kind: 'rating', value: parsed, ...(fill ? { fill: true } : {}) });
      const queued = await enqueueDrafts(drafts, quality);
      if (queued && drafts.length > 1) { setQuantityDirty(false); quantitySaved.current = true; }
      return queued;
    }
    const action = async () => {
      if (!quantitySaved.current) {
        const quantityToSave = quantityValue ?? current.item.defaultQuantity;
        if (quantityToSave === null) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_REQUIRED' }]);
        await saveDraft({ unit: current.unit.name, item: current.item.checkElementType, kind: 'quantity', value: quantityToSave });
        setQuantityDirty(false); quantitySaved.current = true;
      }
      const response = await saveDraft({ unit: current.unit.name, item: current.item.checkElementType, quality, kind: 'rating', value: parsed });
      const updatedItem = (response as { item?: CheckItemUpdate } | undefined)?.item;
      if (updatedItem) setDetail((previous) => previous ? applyItemUpdate(previous, current.unit.name, updatedItem) : previous);
    };
    return save(action, quality);
  };

  const setRatingMode = async (rating: CheckStructureRating, evaluated: boolean) => {
    if (!current || readOnly || completedConflictRef.current || saveState === 'saving' || itemReasoned(current.item, reasonSelected)) return;
    const quality = rating.qualityElementType;
    // Der Text bleibt beim Wechsel erhalten: Begruendung (nicht bewertet) und Kommentar (bewertet) sind dasselbe Feld.
    const text = ratingReasonTexts[quality] ?? noteText(rating);
    setRatingModes((previous) => ({ ...previous, [quality]: evaluated }));
    setRatingReasonTexts((previous) => ({ ...previous, [quality]: text }));
    setErrors((previous) => ({ ...previous, [ratingNoteErrorKey(quality)]: '' }));
    if (!evaluated) {
      setRatingTexts((previous) => ({ ...previous, [quality]: '' }));
      // Mit Text wird der Zustand sofort gesendet; ohne Text fehlt noch die Pflicht-Begruendung, dann bleibt es lokal.
      if (text.trim()) await saveRatingNote(quality, true, text);
      return;
    }
    setRatingTexts((previous) => ({ ...previous, [quality]: rating.value === null ? '' : formatQuantity(rating.value) }));
    if (text.trim()) setCommentOpen((previous) => ({ ...previous, [quality]: true }));
    await saveRatingNote(quality, false, text);
  };

  const saveRatingNote = async (quality: string, notRated: boolean, comment: string, focusInvalid = true) => {
    if (!current || readOnly || completedConflictRef.current) return false;
    const stored = current.item.ratings.find((rating) => rating.qualityElementType === quality);
    const text = comment.trim();
    if (stored && (stored.reasonLevel === 'RATING') === notRated && noteText(stored).trim() === text
      && !hasLocalRatingNote(autosave.localDrafts, current.unit.name, current.item.checkElementType, quality)) return true;
    const errorKey = ratingNoteErrorKey(quality);
    if (notRated && !text) {
      setErrors((previous) => ({ ...previous, [errorKey]: t('checks.capture.reasonRequired') }));
      if (focusInvalid) ratingReasonRefs.current[quality]?.focus();
      return true;
    }
    if (text.length > 500) {
      setErrors((previous) => ({ ...previous, [errorKey]: t('checks.capture.reasonTooLong') }));
      if (focusInvalid) ratingReasonRefs.current[quality]?.focus();
      return true;
    }
    const note: RatingNoteValue = { notRated, comment: text || null };
    const saved = await save(() => saveDraft({ unit: current.unit.name, item: current.item.checkElementType,
      quality, kind: 'ratingNote', value: note }), errorKey);
    if (saved) {
      setRatingReasonTexts((previous) => ({ ...previous, [quality]: text }));
      setRatingModes((previous) => ({ ...previous, [quality]: !notRated }));
      if (notRated) setRatingTexts((previous) => ({ ...previous, [quality]: '' }));
      setErrors((previous) => ({ ...previous, [errorKey]: '' }));
    }
    return saved;
  };

  const toggleComment = (quality: string, open: boolean) => {
    setCommentOpen((previous) => ({ ...previous, [quality]: !open }));
    if (!open) window.requestAnimationFrame(() => ratingReasonRefs.current[quality]?.focus());
  };

  const fillRating = async (quality: string) => {
    if (!current || readOnly || saveState === 'saving' || itemReasoned(current.item, reasonSelected)
      || ratingIsReasoned(quality, current.item.ratings, ratingModes)) return;
    if (isInputIssue(quantityValue)) {
      setErrors((previous) => ({ ...previous, quantity: validationMessage(quantityValue, current.item, quantityText, t, current.unit.name) }));
      quantityRef.current?.focus();
      return;
    }
    if (quantityValue === null && current.item.quantity === null && current.item.defaultQuantity === null) {
      setErrors((previous) => ({ ...previous, quantity: t('checks.capture.quantityRequired') }));
      quantityRef.current?.focus();
      return;
    }
    const quantity = quantityValue ?? current.item.quantity ?? current.item.defaultQuantity;
    if (quantity === null) return;
    setRatingTexts((previous) => ({ ...previous, [quality]: formatQuantity(quantity) }));
    await commitRating(quality, formatQuantity(quantity), true);
  };

  const goTo = async (target?: { unit: CheckStructure['units'][number]; item: CheckStructureItem }) => {
    if (completedConflictRef.current) return;
    if (current && itemReasoned(current.item, reasonSelected)) {
      if (reasonSelected === true && !current.item.reason) {
        if (!reasonText.trim()) { setReasonError(t('checks.capture.reasonRequired')); reasonRef.current?.focus(); return; }
        if (reasonText.trim().length > 500) { setReasonError(t('checks.capture.reasonTooLong')); reasonRef.current?.focus(); return; }
        if (!await saveReason(reasonText)) return;
      }
      if (target) await navigateWithUnfinishedInputBypass(itemPath({ unit: target.unit.name, item: target.item.checkElementType }));
      else await navigateWithUnfinishedInputBypass(summaryPath);
      return;
    }
    if (!readOnly) {
      for (const rating of current?.item.ratings ?? []) {
        if (!current || !ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes)) continue;
        const reason = ratingReasonTexts[rating.qualityElementType] ?? noteText(rating);
        if (!reason.trim()) {
          setErrors((previous) => ({ ...previous, [ratingNoteErrorKey(rating.qualityElementType)]: t('checks.capture.reasonRequired') }));
          ratingReasonRefs.current[rating.qualityElementType]?.focus();
          return;
        }
        if (!await saveRatingNote(rating.qualityElementType, true, reason, false)) return;
      }
      if (!await commitQuantity()) return;
      for (const rating of current?.item.ratings ?? []) if (!await commitRating(rating.qualityElementType)) return;
    }
    if (target) await navigateWithUnfinishedInputBypass(itemPath({ unit: target.unit.name, item: target.item.checkElementType }));
    else await navigateWithUnfinishedInputBypass(summaryPath);
  };

  const navigateWithUnfinishedInputBypass = async (path: string) => {
    await autosave.flush();
    stayOnCaptureNavigation.current = true;
    void navigate(path);
  };

  const saveReason = async (reason: string | null) => {
    if (!current || readOnly || completedConflictRef.current) return true;
    if (reason !== null && !reason.trim()) {
      setReasonError(t('checks.capture.reasonRequired')); reasonRef.current?.focus(); return false;
    }
    if (reason !== null && reason.trim().length > 500) {
      setReasonError(t('checks.capture.reasonTooLong')); reasonRef.current?.focus(); return false;
    }
    let updatedItem: CheckItemUpdate | undefined;
    const saved = await save(async () => {
      const response = await saveDraft({ unit: current.unit.name, item: current.item.checkElementType, kind: 'reason', value: reason?.trim() ?? null });
      updatedItem = (response as { item?: CheckItemUpdate } | undefined)?.item;
    }, 'reason');
    if (saved) {
      setReasonText(reason?.trim() ?? ''); setReasonSelected(undefined); setReasonError('');
      if (updatedItem) setDetail((previous) => previous ? applyItemUpdate(previous, current.unit.name, updatedItem!) : previous);
    }
    return saved;
  };

  const primaryAction = async (): Promise<void> => {
    if (actionPending) return;
    // Ein Klick auf "Weiter" direkt nach der Eingabe trifft die noch laufende Speicherung des Feldes (Blur):
    // deren Ende abwarten und die Aktion mit dem danach aktuellen Zustand erneut starten, statt sie zu verwerfen.
    if (busy.current && saveInFlight.current) {
      await saveInFlight.current.catch(() => false);
      await new Promise((resolve) => { window.setTimeout(resolve, 0); });
      await primaryActionRef.current?.();
      return;
    }
    if (unitExcluded) { navigateTo(nextAfterUnit); return; }
    if (!current || readOnly || completedConflictRef.current || itemReasoned(current.item, reasonSelected)) { await goTo(next); return; }
    await submit(async () => {
      setActionError('');
      for (const rating of current.item.ratings) {
        if (ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes)
          && !(ratingReasonTexts[rating.qualityElementType] ?? noteText(rating)).trim()) {
          setErrors((previous) => ({ ...previous, [ratingNoteErrorKey(rating.qualityElementType)]: t('checks.capture.reasonRequired') }));
          ratingReasonRefs.current[rating.qualityElementType]?.focus();
          return;
        }
        if (ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes)
          && !await saveRatingNote(rating.qualityElementType, true,
            ratingReasonTexts[rating.qualityElementType] ?? noteText(rating), false)) return;
      }
      if (current.item.ratings.every((rating) => ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes))) {
        await navigateWithUnfinishedInputBypass(next ? itemPath({ unit: next.unit.name, item: next.item.checkElementType }) : summaryPath);
        return;
      }
      const needsQuantity = current.item.ratings.some((rating) => !ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes));
      if (needsQuantity && (isInputIssue(quantityValue) || quantityValue === null && current.item.quantity === null && current.item.defaultQuantity === null)) {
        setErrors((previousErrors) => ({ ...previousErrors, quantity: isInputIssue(quantityValue)
          ? validationMessage(quantityValue, current.item, quantityText, t, current.unit.name) : t('checks.capture.quantityRequired') }));
        quantityRef.current?.focus();
        return;
      }
      if (quantityValue === 'zero') {
        setErrors((previousErrors) => ({ ...previousErrors,
          quantity: validationMessage(quantityValue, current.item, quantityText, t, current.unit.name) }));
        quantityRef.current?.focus(); return;
      }
      if (isInputIssue(quantityValue)) {
        setErrors((previousErrors) => ({ ...previousErrors, quantity: validationMessage(quantityValue, current.item, quantityText, t, current.unit.name) }));
        quantityRef.current?.focus(); return;
      }
      if (!await commitQuantity()) return;
      if (reasonSelected || current.item.reason) {
        if (reasonSelected) {
          if (!reasonText.trim()) { setReasonError(t('checks.capture.reasonRequired')); reasonRef.current?.focus(); return; }
          if (reasonText.trim().length > 500) { setReasonError(t('checks.capture.reasonTooLong')); reasonRef.current?.focus(); return; }
          if (reasonText.trim() !== current.item.reason && !await saveReason(reasonText)) return;
        }
        await goTo(next); return;
      }
      const quantity = quantityValue ?? current.item.quantity ?? current.item.defaultQuantity;
      if (quantity === null) {
        setErrors((previousErrors) => ({ ...previousErrors, quantity: t('checks.capture.quantityRequired') }));
        quantityRef.current?.focus(); return;
      }
      if (!quantitySaved.current) {
        const quantityStored = await save(() => saveDraft({ unit: current.unit.name, item: current.item.checkElementType, kind: 'quantity', value: quantity }));
         if (!quantityStored) {
           if (!completedConflictRef.current) { actionRef.current?.focus(); setActionError(t('checks.capture.actionFailed')); }
           return;
         }
        quantitySaved.current = true; setQuantityDirty(false);
      }
      const evaluatedRatings = current.item.ratings.filter((rating) => !ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes));
      const emptyRatings = evaluatedRatings.filter((rating) => !ratingTexts[rating.qualityElementType]?.trim());
      for (const rating of evaluatedRatings.filter((entry) => !emptyRatings.includes(entry))) {
        if (!await commitRating(rating.qualityElementType)) return;
      }
      if (emptyRatings.length) {
        const values = Object.fromEntries(emptyRatings.map((rating) => [rating.qualityElementType, quantity]));
        // Die Zahlen sofort in den Feldern zeigen, nicht erst nach der Speicherung (sonst sind die Felder gruen umrahmt, aber leer).
        setRatingTexts((previous) => ({ ...previous, ...Object.fromEntries(emptyRatings.map((rating) => [rating.qualityElementType, formatQuantity(quantity)])) }));
        const saved = await save(() => saveDrafts(Object.entries(values).map(([quality, value]) => ({ unit: current.unit.name, item: current.item.checkElementType, quality, kind: 'rating' as const, value }))));
        if (!saved) {
          if (!completedConflictRef.current) { actionRef.current?.focus(); setActionError(t('checks.capture.actionFailed')); }
          return;
        }
      }
      await navigateWithUnfinishedInputBypass(next ? itemPath({ unit: next.unit.name, item: next.item.checkElementType }) : summaryPath);
    });
  };
  primaryActionRef.current = primaryAction;

  const navigateTo = (target?: { unit: CheckStructure['units'][number]; item: CheckStructureItem }) => {
    void navigate(target ? itemPath({ unit: target.unit.name, item: target.item.checkElementType }) : summaryPath);
  };

  const retryPending = async () => {
    if (sendPending || autosave.pendingCount === 0) return;
    setSendPending(true);
    try { await autosave.sendNow(); } catch { /* The persistent status row describes this state. */ }
    finally { setSendPending(false); }
  };

  const onEnter = async (event: KeyboardEvent<HTMLInputElement>, nextField?: HTMLInputElement | null, quality?: string) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const ok = quality ? await commitRating(quality) : await commitQuantity();
    if (!ok) return;
    if (nextField) nextField.focus();
    else if (quality) navigateTo(next);
    else { const first = current?.item.ratings[0]?.qualityElementType; if (first) ratingRefs.current[first]?.focus(); }
  };

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found') return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checks.capture.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'member') return <section className="page"><p role="status">{t('categories.loadingMembership')}</p></section>;
  if (notFound) return <section className="page"><BackLink to={checkNotFound ? basePath : overviewPath}>{t(checkNotFound ? 'checks.delete.backToList' : 'checks.capture.overview')}</BackLink><PageHeading focusOnMount>{t('checks.capture.heading')}</PageHeading><p role="alert">{t(checkNotFound ? 'checks.capture.checkNotFound' : 'checks.capture.itemNotFound')}</p></section>;

  const evaluatedRatings = current
    ? current.item.ratings.filter((rating) => !ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes))
    : [];
  const reasonedRatingCount = (current?.item.ratings.length ?? 0) - evaluatedRatings.length;
  const emptyCount = evaluatedRatings.filter((rating) => !ratingTexts[rating.qualityElementType]?.trim()).length;
  const filledCount = evaluatedRatings.length - emptyCount;
  const allQuantity = quantityValue === 'zero' ? current?.item.defaultQuantity || current?.item.ratings.length
    : quantityText || current?.item.defaultQuantity || current?.item.ratings.length;
  const toSummary = !next;
  const primaryLabel = !current ? '' : emptyCount === 0
        ? t(toSummary ? 'checks.capture.toSummary' : 'checks.capture.next')
        : filledCount > 0 || reasonedRatingCount > 0
          ? t(toSummary ? 'checks.capture.remainingNextSummary' : 'checks.capture.remainingNext')
          : t(toSummary ? 'checks.capture.allNextSummary' : 'checks.capture.allNext', { count: emptyCount, quantity: allQuantity });
  const primaryButton = readOnly || unitExcluded || !current || itemReasoned(current.item, reasonSelected) ? null : (
    next
      ? <button ref={(element) => { actionRef.current = element; }} className="button check-capture__primary" type="button" onClick={() => void primaryAction()}>{primaryLabel}</button>
      : <Link ref={(element) => { actionRef.current = element; }} className="button check-capture__primary" to={summaryPath} onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        void primaryAction();
      }}>{primaryLabel}</Link>
  );

  return <section className="page check-capture">
    <SaveToast visible={saveToast.visible} announced={saveToast.announced} label={t('checks.capture.status.saved')} />
    <div className="check-capture__topbar">
      {current && !readOnly && !unitExcluded && previous && <Link className="check-capture__prev-link" to={itemPath({ unit: previous.unit.name, item: previous.item.checkElementType })}
        onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); void goTo(previous); }}>
        {t('checks.capture.previousTarget', { unit: previous.unit.name, item: previous.item.checkElementType })}</Link>}
      <Link ref={overviewLinkRef} className={`check-capture__overview-link${readOnly ? ' check-capture__overview-link--back' : ''}`} to={overviewPath}
        onClick={(event) => {
          // Noch wartende Eingaben zuerst senden lassen, damit die Uebersicht nicht den alten Stand zeigt.
          if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !autosave.canQueue || autosave.pendingCount === 0) return;
          event.preventDefault();
          void autosave.flush().then(() => navigate(overviewPath));
        }}>{t(readOnly ? 'checks.capture.backToCheck' : 'checks.capture.overview')}</Link>
      {current && !readOnly && !unitExcluded && (next
        ? <Link className="check-capture__next-link" to={itemPath({ unit: next.unit.name, item: next.item.checkElementType })}
          onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); void goTo(next); }}>
          {t('checks.capture.nextTarget', { unit: next.unit.name, item: next.item.checkElementType })}</Link>
        : <Link className="check-capture__next-link" to={summaryPath}
          onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); void goTo(); }}>
          {t('checks.capture.summaryTarget')}</Link>)}
    </div>
    <div className="check-capture__heading-row">
        <PageHeading focusOnMount focusKey={`${check}:${routeUnit}:${routeItem}:${completedConflict}`}>{current ? t('checks.capture.title', { unit: current.unit.name, item: current.item.checkElementType }) : t('checks.capture.heading')}</PageHeading>
      {detail && current && <div className={readOnly ? 'check-capture__quantity-field' : 'check-capture__quantity-field check-capture__quantity-field--hint'}>
        {!readOnly && <p id="capture-quantity-hint" className="check-capture__hint check-capture__quantity-hint">{t('checks.capture.quantityHint')}</p>}
        <label htmlFor="capture-quantity" className="visually-hidden">{t('checks.capture.quantityLabel', { unit: current.item.unit ? `(${current.item.unit})` : '' })}</label>
        <input ref={quantityRef} id="capture-quantity" type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" value={readOnly ? completedConflict ? quantityText : current.item.quantity === null ? '' : formatQuantity(current.item.quantity) : unitExcluded || itemReasoned(current.item, reasonSelected) ? '' : quantityText} readOnly={readOnly} disabled={!readOnly && (unitExcluded || itemReasoned(current.item, reasonSelected))}
                aria-invalid={Boolean(errors.quantity) || quantityConflict}
                aria-describedby={[readOnly ? '' : 'capture-quantity-hint', errors.quantity ? 'capture-quantity-error' : conflictQualities.length ? `capture-rating-error-${current.item.ratings.findIndex((rating) => rating.qualityElementType === conflictQualities[0])}` : ''].filter(Boolean).join(' ') || undefined}
                onFocus={(event) => event.currentTarget.select()} onClick={(event) => event.currentTarget.select()} onChange={(event) => {
                  const value = event.target.value;
                  setQuantityText(value); setQuantityDirty(true); setBelowRejected(false);
                  setErrors((previous) => ({ ...previous, quantity: parseQuantity(value) === 'zero'
                    ? validationMessage('QUANTITY_MUST_BE_POSITIVE', current.item, value, t, current.unit.name) : '' }));
                }}
                onBlur={() => { void commitQuantity(); }} onKeyDown={(event) => { void onEnter(event, current.item.ratings[0] ? ratingRefs.current[current.item.ratings[0].qualityElementType] : null); if (event.key === 'Escape') { setQuantityText(current.item.quantity === null ? (current.item.defaultQuantity === null ? '' : formatQuantity(current.item.defaultQuantity)) : formatQuantity(current.item.quantity)); setQuantityDirty(false); setErrors({}); setBelowRejected(false); } }} />
        <p id="capture-quantity-error" className="check-capture__error" aria-live="polite">{errors.quantity}</p>
        {current.item.unit && <span className="check-capture__unit" aria-hidden="true">{current.item.unit}</span>}
      </div>}
    </div>
    <div className="check-capture__body">
      {!detail && !failedLoad && <p role="status">{t('checks.capture.loading')}</p>}
      {failedLoad && <div role="alert"><ErrorNotice code="GENERIC"/><button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('checks.capture.retry')}</button></div>}
      {detail && !current && !notFound && <p role="alert">{t('checks.capture.itemNotFound')}</p>}
      {detail && current && <>
        {!readOnly && <section className="check-capture__progress">
          <RatingProgress rated={displayDetail!.summary.rated} total={displayDetail!.summary.total} reasoned={countReasonedRatings(displayDetail!.units)} label={t('checks.overview.progressLabel')} />
          <p className="check-capture__progress-text">{t(countReasonedRatings(displayDetail!.units) > 0 ? 'checks.overview.progressWithReasoned' : 'checks.overview.progress', { rated: displayDetail!.summary.rated, total: displayDetail!.summary.total, reasoned: countReasonedRatings(displayDetail!.units) })}</p>
        </section>}
        {!readOnly && !nextMissing && <p className="check-capture__all-done">{t('checks.overview.allDone')} <Link to={summaryPath}>{t('checks.capture.toSummary')}</Link></p>}
        {unitExcluded && <p className="check-capture__reason" role="status">{t('checks.capture.unitReasonSaved', { reason: current.unit.reason })}</p>}
        <div className="check-capture__quantity">
          <p className="check-capture__quantity-local-hint">{!unitExcluded && !itemReasoned(current.item, reasonSelected) && hasLocalDraft(autosave.localDrafts, current.unit.name, current.item.checkElementType, 'quantity') ? t('checks.capture.localValue') : ''}</p>
        </div>
          {!readOnly && !unitExcluded && <div className="check-capture__reason">
            <button id="capture-item-not-rated" type="button" className="button button--secondary check-capture__reason-toggle"
             aria-pressed={itemReasoned(current.item, reasonSelected)} aria-disabled={readOnly || saveState === 'saving'}
             aria-controls="capture-reason-field" onClick={() => {
                if (readOnly || saveState === 'saving' || busy.current) return;
               const active = itemReasoned(current.item, reasonSelected);
               setReasonError('');
               if (active && current.item.reason) {
                 setQuantityText(''); setQuantityDirty(false);
                 setRatingTexts(Object.fromEntries(current.item.ratings.map((rating) => [rating.qualityElementType, ''])));
                 void saveReason(null); return;
               }
               setReasonSelected(!active);
               if (active && !current.item.reason) {
                 setQuantityText(current.item.quantity === null ? (current.item.defaultQuantity === null ? '' : formatQuantity(current.item.defaultQuantity)) : formatQuantity(current.item.quantity));
                 setRatingTexts(Object.fromEntries(current.item.ratings.map((rating) => [rating.qualityElementType, rating.value === null ? '' : formatQuantity(rating.value)])));
               }
                if (!active) {
                  setQuantityText(''); setQuantityDirty(false);
                  setRatingTexts(Object.fromEntries(current.item.ratings.map((rating) => [rating.qualityElementType, ''])));
                  setReasonText('');
                  window.requestAnimationFrame(() => reasonRef.current?.focus());
                }
             }}>{t('checks.capture.itemNotRatedAction', { unit: current.unit.name, item: current.item.checkElementType })}</button>
           {current.item.reason && itemReasoned(current.item, reasonSelected) && <p className="check-capture__hint">{t('checks.capture.reasonSaved', { reason: current.item.reason })}</p>}
           <div id="capture-reason-field" className="check-capture__reason-field" hidden={!itemReasoned(current.item, reasonSelected)}>
               <label htmlFor="capture-reason">{t('checks.capture.reasonLabel')}</label>
                <textarea ref={reasonRef} id="capture-reason" maxLength={500} required value={reasonText} readOnly={readOnly} aria-invalid={Boolean(reasonError || errors.reason)} aria-describedby={`capture-reason-hint${reasonError || errors.reason ? ' capture-reason-error' : ''}`}
                  onChange={(event) => { setReasonText(event.target.value); setReasonError(''); }}
                   onBlur={(event) => {
                     if ((event.relatedTarget as HTMLElement | null)?.id === 'capture-item-not-rated') return;
                     if (!reasonText.trim()) { setReasonError(t('checks.capture.reasonRequired')); return; }
                     void saveReason(reasonText);
                   }} />
               <p id="capture-reason-hint" className="check-capture__hint">{t('checks.capture.reasonCount', { count: reasonText.length })}</p>
               <p id="capture-reason-error" className="check-capture__error" aria-live="polite">{reasonError || errors.reason}</p>
           </div>
         </div>}
         <div className={`check-capture__ratings${readOnly && !completedConflict ? ' check-capture__ratings--readonly' : ''}`} hidden={!readOnly && itemReasoned(current.item, reasonSelected)}><p className="check-capture__column-heading">{t('checks.capture.ratingsHeading')}</p>
            {current.item.ratings.map((rating, index) => <CaptureRatingRow key={rating.qualityElementType} rating={rating} index={index}
              quantityText={unitExcluded ? '' : quantityText} valueText={ratingTexts[rating.qualityElementType] ?? ''}
              reasonText={ratingReasonTexts[rating.qualityElementType] ?? noteText(rating)}
              reasonError={errors[ratingNoteErrorKey(rating.qualityElementType)] ?? errors.reason ?? ''}
              valueError={shownErrors[rating.qualityElementType] ?? ''}
              error={saveState === 'failed' ? t('checks.capture.status.failed') : ''}
               local={!itemReasoned(current.item, reasonSelected) && (hasLocalRating(autosave.localDrafts, current.unit.name, current.item.checkElementType, rating.qualityElementType)
                 || hasLocalRatingNote(autosave.localDrafts, current.unit.name, current.item.checkElementType, rating.qualityElementType))}
                 readOnly={readOnly} showReadOnlyControls={completedConflict} busy={saveState === 'saving'} itemNotRated={itemReasoned(current.item, reasonSelected)} unitExcluded={unitExcluded} unitReason={current.unit.reason ?? ''}
                evaluated={!ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes)}
              valueRef={(element) => { ratingRefs.current[rating.qualityElementType] = element; }}
              reasonRef={(element) => { ratingReasonRefs.current[rating.qualityElementType] = element; }}
              onValueChange={(value) => { setRatingTexts((values) => ({ ...values, [rating.qualityElementType]: value })); setErrors((prev) => ({ ...prev, [rating.qualityElementType]: '' })); }}
              onValueBlur={() => { void commitRating(rating.qualityElementType); }}
              onValueEnter={() => { const nextQuality = current.item.ratings[index + 1]?.qualityElementType; if (nextQuality) ratingRefs.current[nextQuality]?.focus(); else navigateTo(next); }}
              onValueEscape={() => { const latest = current.item.ratings.find((entry) => entry.qualityElementType === rating.qualityElementType);
                setRatingTexts((values) => ({ ...values, [rating.qualityElementType]: latest?.value === null || latest?.value === undefined ? '' : formatQuantity(latest.value) }));
                setErrors((previous) => ({ ...previous, [rating.qualityElementType]: '' })); }}
              onReasonChange={(value) => { setRatingReasonTexts((values) => ({ ...values, [rating.qualityElementType]: value }));
                // Wer im Kommentar schreibt, behaelt den Bereich offen, auch wenn der Text ganz geleert wird.
                if (!ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes)) setCommentOpen((previous) => previous[rating.qualityElementType] === undefined ? { ...previous, [rating.qualityElementType]: true } : previous); setErrors((prev) => ({ ...prev, [ratingNoteErrorKey(rating.qualityElementType)]: '' })); }}
              onReasonBlur={() => { void saveRatingNote(rating.qualityElementType, ratingIsReasoned(rating.qualityElementType, current.item.ratings, ratingModes),
                ratingReasonTexts[rating.qualityElementType] ?? noteText(rating)); }}
              commentOpen={commentOpen[rating.qualityElementType] ?? noteText(rating).trim() !== ''}
              onCommentToggle={() => toggleComment(rating.qualityElementType, commentOpen[rating.qualityElementType] ?? noteText(rating).trim() !== '')}
              onModeChange={(evaluated) => { void setRatingMode(rating, evaluated); }}
              onEverythingOk={() => { void fillRating(rating.qualityElementType); }}
              text={(key, params) => String(t(key, params as never))} />)}
        </div>
        {primaryButton}
        <p className="check-capture__pending-count check-capture__after-form-message" role="status" aria-live="polite">
          {autosave.pendingCount > 0 ? t('checks.capture.unsent', { count: autosave.pendingCount }) : ''}
        </p>
        <p className="check-capture__storage-warning check-capture__after-form-message" role="status" aria-live="polite">
          {!autosave.persistentAvailable ? t('checks.capture.localStorageUnavailable') : ''}
        </p>
          <p className="check-capture__error check-capture__after-form-message" role="status" aria-live="polite">
            {unitExcludedDiscardedCount > 0 ? t(unitExcludedDiscardedCount === 1 ? 'checks.capture.unitExcludedDiscarded_one' : 'checks.capture.unitExcludedDiscarded_other', { count: unitExcludedDiscardedCount, unit: routeUnit }) : ''}
          </p>
          <p className="check-capture__error check-capture__after-form-message" role="status" aria-live="polite">
            {itemNotRatedDiscardedCount > 0 ? t(itemNotRatedDiscardedCount === 1 ? 'checks.capture.itemNotRatedDiscarded_one' : 'checks.capture.itemNotRatedDiscarded_other', { count: itemNotRatedDiscardedCount }) : ''}
          </p>
          {readOnly && !unitExcluded && reasonText && <p className="check-capture__reason" role="status">{t('checks.capture.readOnlyItemReason', { reason: reasonText })}</p>}
      <p className="check-capture__save-error check-capture__after-form-message" role="alert">{saveState === 'failed' ? <>{t('checks.capture.status.failed')} <button className="button button--secondary" type="button" onClick={() => { if (retrySave) void save(retrySave); }}>{t('checks.capture.retrySave')}</button></> : ''}</p>
         <p className="check-capture__error check-capture__action-error check-capture__after-form-message" aria-live="assertive">{actionError}</p>
        <p className="check-capture__status check-capture__after-form-message" role="status" aria-live="polite">{statusMessage({
           t, completedConflict, count: Math.max(autosave.unacceptedCount, completedEntryCount.current), autosaveStatus: autosave.status,
            pendingCount: autosave.pendingCount, canSendDrafts, sendPending, saveState, location: `${location.pathname}${location.search}${location.hash}`, readOnly,
           onSend: () => void retryPending(),
         })}</p>
       {!readOnly && <div className="check-capture__actions">
             {unitExcluded
               ? <button className="button" type="button" onClick={() => navigateTo(nextAfterUnit)}>{t('checks.capture.next')}</button>
               : <>
              </>}
         </div>}
       </>}
    </div>
     <ConfirmDialog open={blocker.state === 'blocked'} title={t('checks.capture.discardTitle')}
       description={unfinishedInput?.reason === 'missing'
         ? t('checks.capture.discardReasonMissing', { item: unfinishedInput.item })
         : unfinishedInput?.reason === 'invalid'
           ? t('checks.capture.discardInvalid', { item: unfinishedInput.item })
           : t('checks.capture.discardUnsaved', { item: unfinishedInput?.item ?? '' })}
       cancelLabel={t('checks.capture.stayOnPage')} confirmLabel={t('checks.capture.discard')}
       confirmButtonRef={discardConfirmRef} returnFocusRef={overviewLinkRef}
       onCancel={() => blocker.reset?.()}
       onConfirm={() => { stayOnCaptureNavigation.current = true; blocker.proceed?.(); }} />
   </section>;
}

function findUnfinishedCaptureInput({ current, quantityText, quantityDirty, errors, reasonError, reasonText, reasonSelected,
  ratingModes, ratingReasonTexts, localDrafts, saveFailed }: {
  current: { unit: CheckStructureUnit; item: CheckStructureItem };
  quantityText: string;
  quantityDirty: boolean;
  errors: FieldErrors;
  reasonError: string;
  reasonText: string;
  reasonSelected: boolean | undefined;
  ratingModes: Record<string, boolean>;
  ratingReasonTexts: Record<string, string>;
  localDrafts: LocalDraft[];
  saveFailed: boolean;
}): { item: string; reason: 'missing' | 'invalid' | 'unsaved' } | undefined {
  const itemReasonActive = reasonSelected ?? current.item.reason !== null;
  if (itemReasonActive && !current.item.reason && !reasonText.trim()) return { item: current.item.checkElementType, reason: 'missing' };
  if (itemReasonActive && !current.item.reason && reasonText.trim() && !localDraftMatches(localDrafts, current.unit.name,
    current.item.checkElementType, 'reason', undefined, reasonText.trim())) return { item: current.item.checkElementType, reason: 'unsaved' };
  if (reasonError || errors.reason) return { item: current.item.checkElementType, reason: 'invalid' };

  for (const rating of current.item.ratings) {
    const quality = rating.qualityElementType;
    const reasonActive = ratingModes[quality] === false || ratingModes[quality] === undefined && rating.reasonLevel === 'RATING';
    if (reasonActive && rating.reasonLevel !== 'RATING' && !ratingReasonTexts[quality]?.trim()) return { item: quality, reason: 'missing' };
    const reason = ratingReasonTexts[quality]?.trim();
    if (reasonActive && reason && !(rating.reasonLevel === 'RATING' && noteText(rating) === reason)
      && !localNoteMatches(localDrafts, current.unit.name, current.item.checkElementType, quality, reason)) {
      return { item: quality, reason: 'unsaved' };
    }
    if (errors[ratingNoteErrorKey(quality)] || errors[quality]) return { item: quality, reason: 'invalid' };
  }

  const quantityInvalid = Boolean(errors.quantity) || quantityDirty && isInputIssue(parseQuantity(quantityText));
  if (quantityInvalid) return { item: current.item.checkElementType, reason: 'invalid' };
  if (saveFailed) return { item: current.item.checkElementType, reason: 'unsaved' };
  return undefined;
}

function localDraftMatches(drafts: LocalDraft[], unit: string, item: string, kind: LocalDraft['kind'], quality: string | undefined, value: string): boolean {
  return drafts.some((draft) => draft.unit === unit && draft.item === item && draft.kind === kind
    && draft.quality === quality && String(draft.value ?? '').trim() === value);
}

/** Wartender Notiz-Eintrag (neu oder Altbestand) mit demselben Text im Zustand nicht bewertet. */
function localNoteMatches(drafts: LocalDraft[], unit: string, item: string, quality: string, text: string): boolean {
  return drafts.some((draft) => draft.unit === unit && draft.item === item && draft.quality === quality && isRatingNoteKind(draft.kind)
    && (draft.kind === 'ratingReason' ? String(draft.value ?? '').trim() === text : (draft.value as RatingNoteValue).notRated && (draft.value as RatingNoteValue).comment?.trim() === text));
}

function applyItemUpdate(structure: CheckStructure, unitName: string, updatedItem: CheckItemUpdate): CheckStructure {
  const units = structure.units.map((unit) => unit.name !== unitName ? unit : {
    ...unit,
    items: unit.items.map((item) => item.checkElementType === updatedItem.checkElementType ? { ...updatedItem } : item),
  });
  const items = units.flatMap((unit) => unit.items);
  const ratings = items.flatMap((item) => item.ratings);
  return {
    ...structure,
    units,
    summary: {
      ...structure.summary,
      total: ratings.length,
      rated: ratings.filter((rating) => rating.state === 'RATED' || rating.state === 'REASONED').length,
      recorded: ratings.filter((rating) => rating.value !== null).length,
      missing: ratings.filter((rating) => rating.state === 'MISSING').length,
      reasonedItems: items.filter((item) => item.reason !== null || item.ratings.some((rating) => rating.reasonLevel === 'ITEM')).length,
      notRatedRatings: ratings.filter((rating) => rating.reasonLevel === 'RATING').length,
    },
    counts: { units: units.length, items: items.length, ratings: ratings.length },
  };
}

function applyUnitUpdate(structure: CheckStructure, updatedUnit: CheckStructureUnit, language: string | undefined): CheckStructure {
  const units = structure.units.map((unit) => unit.name === updatedUnit.name ? { ...updatedUnit } : unit);
  const items = units.flatMap((unit) => unit.items);
  const ratings = items.flatMap((item) => item.ratings);
  const excludedUnitNames = units.filter((unit) => unit.reason).map((unit) => unit.name).sort((a, b) => compareText(a, b, language, { numeric: true }));
  return { ...structure, units, summary: { ...structure.summary, total: ratings.length,
    rated: ratings.filter((rating) => rating.state === 'RATED' || rating.state === 'REASONED').length,
    recorded: ratings.filter((rating) => rating.value !== null).length,
    missing: ratings.filter((rating) => rating.state === 'MISSING').length,
    reasonedItems: items.filter((item) => item.reason !== null || item.ratings.some((rating) => rating.reasonLevel === 'ITEM')).length,
    notRatedRatings: ratings.filter((rating) => rating.reasonLevel === 'RATING').length,
    excludedUnits: excludedUnitNames.length, excludedUnitNames } };
}

function findNextUnitItem(structure: CheckStructure, unitName: string): { unit: CheckStructure['units'][number]; item: CheckStructureItem } | undefined {
  const currentIndex = structure.units.findIndex((unit) => unit.name === unitName);
  for (let offset = 1; offset <= structure.units.length; offset += 1) {
    const unit = structure.units[(currentIndex + offset) % structure.units.length];
    if (!unit || unit.reason) continue;
    const item = unit.items[0];
    if (item) return { unit, item };
  }
  return undefined;
}

function statusMessage({ t, completedConflict, count, autosaveStatus, pendingCount, canSendDrafts, sendPending, saveState, location, readOnly, onSend }: {
  t: TFunction; completedConflict: boolean; count: number; autosaveStatus: string; pendingCount: number;
  canSendDrafts: boolean; sendPending: boolean; saveState: SaveState; location: string; readOnly: boolean; onSend: () => void;
}) {
  if (saveState === 'failed') return null;
  if (completedConflict) return count > 1 ? t('checks.capture.completedDuringEntry_other', { count }) : t('checks.capture.completedDuringEntry');
  if (autosaveStatus === 'sessionExpired') return <>{t('checks.capture.sessionExpired')} <Link to="/login" state={{ from: location, sessionExpired: true }}>{t('auth.login.submit')}</Link></>;
  if (canSendDrafts && autosaveStatus === 'offline' && pendingCount > 0) {
    return <>{t('checks.capture.status.offline')} <button className="button button--secondary" type="button" aria-disabled={sendPending} onClick={onSend}>{sendPending ? t('checks.capture.status.sending') : t('checks.capture.sendNow')}</button></>;
  }
  // In der Ansicht (abgeschlossene Prüfung) wird nichts gespeichert: keine Zeile "Gespeichert".
  if (readOnly) return null;
  if (saveState === 'saving' || autosaveStatus === 'saving') return t('checks.capture.status.saving');
  return t('checks.capture.status.saved');
}

async function sendDraft(deps: CheckCaptureDeps, client: string, check: string, draft: LocalDraft): Promise<unknown> {
  if (draft.kind === 'quantity') return (deps.saveQuantity ?? updateCheckQuantity)(client, check, draft.unit, draft.item, draft.value as number | null);
  if (draft.kind === 'unitReason') return (deps.saveUnitReason ?? updateCheckUnitReason)(client, check, draft.unit, draft.value as string | null);
  if (draft.kind === 'reason') return (deps.saveReason ?? updateCheckReason)(client, check, draft.unit, draft.item, draft.value as string | null);
  if (draft.kind === 'ratingNote') return (deps.saveRatingNote ?? updateCheckRatingNote)(client, check, draft.unit, draft.item, draft.quality ?? '', draft.value as RatingNoteValue);
  // Altbestand vor US-F1.1: Wert = Begruendung (nicht bewertet) oder null (Begruendung entfaellt), wie die alte Route.
  if (draft.kind === 'ratingReason') {
    const legacyReason = draft.value as string | null;
    return (deps.saveRatingNote ?? updateCheckRatingNote)(client, check, draft.unit, draft.item, draft.quality ?? '', { notRated: legacyReason !== null, comment: legacyReason });
  }
  if (draft.kind === 'ratings') return (deps.saveRatings ?? updateCheckRatings)(client, check, draft.unit, draft.item, draft.value as Record<string, number>);
  return (deps.saveRating ?? updateCheckRating)(client, check, draft.unit, draft.item, draft.quality ?? '', draft.value as number | null);
}

function applyLocalDrafts(structure: CheckStructure, drafts: LocalDraft[]): CheckStructure {
  const orderedDrafts = [...drafts].sort((a, b) => draftOrder(a, b, drafts));
  const units = structure.units.map((unit) => {
    const unitDraft = orderedDrafts.find((draft) => draft.unit === unit.name && draft.kind === 'unitReason');
    const unitReason = unitDraft ? unitDraft.value as string | null : unit.reason;
    return { ...unit, ...(unitReason ? { reason: unitReason } : {}), items: unit.items.map((item) => {
      const matching = orderedDrafts.filter((draft) => draft.unit === unit.name && draft.item === item.checkElementType);
      if (unitDraft && !unitReason) return item;
      if (unitReason) {
        const reason = unitReason;
        return { ...item, quantity: null, reason: null, ratings: item.ratings.map((rating) => ({ ...rating, value: null,
          reason, reasonLevel: 'UNIT' as const, comment: null, state: 'REASONED' })) };
      }
      if (!matching.length) return item;
      const quantity = matching.find((draft) => draft.kind === 'quantity');
      const reason = matching.find((draft) => draft.kind === 'reason');
      const ratings = item.ratings.map((rating): CheckStructureRating => {
        const batch = matching.find((entry) => entry.kind === 'ratings');
        const batchValues = batch?.value && typeof batch.value === 'object' ? batch.value as Record<string, number | null> : undefined;
        const batchValue = batchValues?.[rating.qualityElementType];
        if (batch && batchValue !== undefined) return { ...rating, value: batchValue, state: batchValue === null ? 'MISSING' : 'RATED' };
        // Wert und Notiz sind unabhaengig: die wartenden Eintraege der Zeile werden in Eingabereihenfolge nacheinander angewendet.
        return matching.filter((entry) => (entry.kind === 'rating' || isRatingNoteKind(entry.kind)) && entry.quality === rating.qualityElementType)
          .sort((a, b) => a.enteredAt - b.enteredAt)
          .reduce<CheckStructureRating>((line, entry) => applyLineDraft(line, entry, Boolean(item.reason)), rating);
      });
      return { ...item, ...(quantity ? { quantity: quantity.value as number | null } : {}), ...(reason ? { reason: reason.value as string | null } : {}), ratings };
    }) };
  });
  return { ...structure, units };
}

/** Wendet einen wartenden Wert- oder Notizeintrag auf eine Zeile an; der Text einer nicht bewerteten Zeile bleibt als Kommentar, wenn ein Wert folgt. */
function applyLineDraft(rating: CheckStructureRating, draft: LocalDraft, itemReasoned: boolean): CheckStructureRating {
  const wasNotRated = rating.reasonLevel === 'RATING';
  const keptComment = rating.comment ?? (wasNotRated ? rating.reason ?? null : null);
  if (draft.kind === 'rating') {
    return { ...rating, value: draft.value as number | null, reason: null, reasonLevel: null, comment: keptComment,
      state: draft.value === null ? 'MISSING' : 'RATED' };
  }
  if (draft.kind === 'ratingReason') {
    const legacyReason = draft.value as string | null;
    return legacyReason
      ? { ...rating, value: null, reason: legacyReason, reasonLevel: 'RATING', comment: legacyReason, state: 'REASONED' }
      : { ...rating, value: null, reason: null, reasonLevel: null, comment: null, state: itemReasoned ? 'REASONED' : 'MISSING' };
  }
  const note = draft.value as RatingNoteValue;
  if (note.notRated) return { ...rating, value: null, reason: note.comment, reasonLevel: 'RATING', comment: note.comment, state: 'REASONED' };
  return { ...rating, reason: wasNotRated ? null : rating.reason, reasonLevel: wasNotRated ? null : rating.reasonLevel, comment: note.comment,
    state: wasNotRated ? itemReasoned ? 'REASONED' : 'MISSING' : rating.state };
}

function hasLocalDraft(drafts: LocalDraft[], unit: string, item: string, kind: LocalDraft['kind']): boolean {
  return drafts.some((draft) => draft.unit === unit && draft.item === item && draft.kind === kind);
}

function hasLocalRating(drafts: LocalDraft[], unit: string, item: string, quality: string): boolean {
  return drafts.some((draft) => draft.unit === unit && draft.item === item && draft.kind === 'rating' && draft.quality === quality);
}

function hasLocalRatingNote(drafts: LocalDraft[], unit: string, item: string, quality: string): boolean {
  return drafts.some((draft) => draft.unit === unit && draft.item === item && isRatingNoteKind(draft.kind) && draft.quality === quality);
}

/** Text der Zeile: Begruendung (nicht bewertet) oder Kommentar (bewertet); aeltere Strukturen ohne `comment` fallen auf die Begruendung zurueck. */
function noteText(rating: CheckStructureRating): string {
  return rating.comment ?? (rating.reasonLevel === 'RATING' ? rating.reason ?? '' : '');
}

function ratingNoteErrorKey(quality: string): string { return `ratingNote:${quality}`; }

function ratingIsReasoned(quality: string, ratings: CheckStructureRating[], modes: Record<string, boolean>): boolean {
  return modes[quality] === false || modes[quality] === undefined
    && ratings.find((rating) => rating.qualityElementType === quality)?.reasonLevel === 'RATING';
}

function itemReasoned(item: CheckStructureItem, selected: boolean | undefined): boolean {
  return selected ?? item.reason != null;
}

/** Bewertungen (Qualitaetsmerkmaltypen), deren angezeigter Wert die angezeigte Menge uebersteigt. */
function findQuantityConflict(quantityText: string, ratingTexts: Record<string, string>, ratings: CheckStructureRating[], modes: Record<string, boolean>): string[] {
  const quantity = parseQuantity(quantityText);
  if (typeof quantity !== 'number') return [];
  return ratings.filter((rating) => {
    if (ratingIsReasoned(rating.qualityElementType, ratings, modes)) return false;
    const value = parseValue(ratingTexts[rating.qualityElementType] ?? '');
    return typeof value === 'number' && value > quantity;
  }).map((rating) => rating.qualityElementType);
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

function validationMessage(code: string, item: CheckStructureItem | undefined, quantityText: string, t: TFunction, unitName = ''): string {
  if (code === 'QUANTITY_MUST_BE_POSITIVE' || code === 'zero') return t('checks.capture.errors.QUANTITY_MUST_BE_POSITIVE', {
    action: t('checks.capture.itemNotRatedAction', { unit: unitName, item: item?.checkElementType ?? '' }),
  });
  if (code === 'VALUE_ABOVE_QUANTITY') return t('checks.capture.errors.VALUE_ABOVE_QUANTITY', { quantity: quantityText || item?.quantity || item?.defaultQuantity || 0 });
  if (code === 'QUANTITY_NEGATIVE' || code === 'VALUE_NEGATIVE') return t('checks.capture.errors.NEGATIVE');
  if (code === 'TOO_MANY_DECIMALS') return t('checks.capture.errors.TOO_MANY_DECIMALS');
  if (code === 'QUANTITY_TOO_LARGE') return t('checks.capture.errors.QUANTITY_TOO_LARGE');
  if (code === 'VALUE_NOT_A_NUMBER') return t('checks.capture.errors.VALUE_NOT_A_NUMBER');
  if (code === 'QUANTITY_REQUIRED') return t('checks.capture.quantityRequired');
  if (code === 'invalid' || code === 'decimals') return t('checks.capture.errors.format');
  if (code === 'negative') return t('checks.capture.errors.NEGATIVE');
  if (code === 'too-large') return t('checks.capture.errors.QUANTITY_TOO_LARGE');
  return t('checks.capture.errors.generic');
}

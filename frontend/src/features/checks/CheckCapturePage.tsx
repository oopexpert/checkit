import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCheckStructure, updateCheckQuantity, updateCheckRating, updateCheckRatings, updateCheckReason, type CheckItemUpdate, type CheckStructure, type CheckStructureItem } from '../../api/checks';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { formatQuantity } from '../../lib/quantity';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';
import { findNextMissingItem } from './checkProgress';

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
}

export function CheckCapturePage() {
  const { routeClient, canonicalClient, membership } = useMemberClient();
  const { check = '', unit = '', item = '' } = useParams();
  return <CheckCapture deps={{ client: routeClient, canonicalClient, check, unit, item, membership,
    load: fetchCheckStructure, saveQuantity: updateCheckQuantity, saveRating: updateCheckRating }} />;
}

type FieldErrors = Record<string, string>;
type SaveState = 'saved' | 'saving' | 'failed';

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

type ParsedValue = number | null | 'invalid' | 'negative' | 'too-large' | 'decimals';

function isInputIssue(value: ParsedValue): value is 'invalid' | 'negative' | 'too-large' | 'decimals' {
  return value === 'invalid' || value === 'negative' || value === 'too-large' || value === 'decimals';
}

export function CheckCapture({ deps }: { deps: CheckCaptureDeps }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { client, canonicalClient, check, unit: routeUnit, item: routeItem, membership } = deps;
  const clientName = canonicalClient || client;
  const [detail, setDetail] = useState<CheckStructure>();
  const [failedLoad, setFailedLoad] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [checkNotFound, setCheckNotFound] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const [quantityText, setQuantityText] = useState('');
  const [ratingTexts, setRatingTexts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [completedConflict, setCompletedConflict] = useState(false);
  const [retrySave, setRetrySave] = useState<(() => Promise<unknown>) | undefined>();
  const [quantityDirty, setQuantityDirty] = useState(false);
  const [reasonText, setReasonText] = useState('');
  const [reasonSelected, setReasonSelected] = useState(false);
  const [reasonError, setReasonError] = useState('');
  const [actionError, setActionError] = useState('');
  const busy = useRef(false);
  const completedConflictRef = useRef(false);
  const quantitySaved = useRef(false);
  const quantityRef = useRef<HTMLInputElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const actionRef = useRef<HTMLElement>(null);
  const { pending: actionPending, submit } = useSubmit(actionRef);
  const ratingRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const load = useRef(deps.load ?? fetchCheckStructure);
  load.current = deps.load ?? fetchCheckStructure;

  useEffect(() => {
    if (membership !== 'member') return;
    let active = true;
    setDetail(undefined); setFailedLoad(false); setNotFound(false); setCheckNotFound(false);
    void load.current(clientName, check).then((result) => {
      if (!active) return;
      if (result.state === 'COMPLETED') {
        navigate(`/my-clients/${encodeURIComponent(clientName)}/checks/${encodeURIComponent(check)}`, { replace: true });
        return;
      }
      setDetail(result);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') { setNotFound(true); setCheckNotFound(true); }
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_ITEM_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setFailedLoad(true);
      else setFailedLoad(true);
    });
    return () => { active = false; };
  }, [check, clientName, loadKey, membership, navigate]);

  const items = useMemo(() => detail?.units.flatMap((entry) => entry.items.map((candidate) => ({ unit: entry, item: candidate }))) ?? [], [detail]);
  const position = items.findIndex(({ unit: entry, item: candidate }) => entry.name === routeUnit && candidate.checkElementType === routeItem);
  const current = position >= 0 ? items[position] : undefined;
  const previous = position > 0 ? items[position - 1] : undefined;
  const next = position >= 0 && position < items.length - 1 ? items[position + 1] : undefined;
  const readOnly = detail?.state === 'COMPLETED' || completedConflict;
  const basePath = `/my-clients/${encodeURIComponent(clientName)}/checks`;
  const overviewPath = `${basePath}/${encodeURIComponent(check)}`;
  const summaryPath = `${overviewPath}/summary`;
  const nextMissing = detail && current ? findNextMissingItem(detail, current.unit.name, current.item.checkElementType) : undefined;

  useEffect(() => {
    if (!current) return;
    setQuantityText(current.item.quantity === null ? (current.item.defaultQuantity === null ? '' : formatQuantity(current.item.defaultQuantity)) : formatQuantity(current.item.quantity));
    quantitySaved.current = current.item.quantity !== null;
    setRatingTexts(Object.fromEntries(current.item.ratings.map((rating) => [rating.qualityElementType, rating.value === null ? '' : formatQuantity(rating.value)])));
    setReasonText(current.item.reason ?? ''); setReasonSelected(false); setReasonError('');
    setActionError('');
    setErrors({}); setQuantityDirty(false); setSaveState('saved'); setRetrySave(undefined);
  }, [current?.unit.name, current?.item.checkElementType, current?.item.quantity, current?.item.ratings]);

  useDocumentTitle('checks.capture.documentTitle', { item: current?.item.checkElementType ?? '', unit: current?.unit.name ?? '', client: clientName });

  const itemPath = (target: { unit: string; item: string }) => `${basePath}/${encodeURIComponent(check)}/units/${encodeURIComponent(target.unit)}/items/${encodeURIComponent(target.item)}`;
  const save = async (action: () => Promise<unknown>, errorField = 'quantity'): Promise<boolean> => {
    if (busy.current || completedConflictRef.current) return false;
    busy.current = true; setSaveState('saving'); setRetrySave(undefined);
    try {
      const result = await action();
      setSaveState('saved'); setErrors({});
      const updatedItem = (result as { item?: CheckItemUpdate } | undefined)?.item;
      if (updatedItem && current) setDetail((previous) => previous ? applyItemUpdate(previous, current.unit.name, updatedItem) : previous);
      return true;
    }
    catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'CHECK_COMPLETED') {
        completedConflictRef.current = true;
        setCompletedConflict(true);
        setSaveState('saved');
        setRetrySave(undefined);
        setErrors({});
        setReasonError('');
        setActionError('');
      } else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') {
        setNotFound(true); setCheckNotFound(true);
        setSaveState('failed');
        setRetrySave(undefined);
        window.requestAnimationFrame(() => actionRef.current?.focus());
      } else if (error instanceof ApiError && error.status === 422) {
        const code = error.fieldErrors[0]?.code ?? error.code;
        const field = errorField === 'reason' ? 'reason' : code === 'QUANTITY_BELOW_VALUES' || error.fieldErrors[0]?.field === 'quantity' ? 'quantity' : errorField;
        const message = field === 'reason' ? code === 'REASON_TOO_LONG' ? t('checks.capture.reasonTooLong') : t('checks.capture.reasonRequired') : validationMessage(code, current?.item, quantityText, t);
        setErrors((previousErrors) => ({ ...previousErrors, [field]: message }));
        window.requestAnimationFrame(() => (field === 'quantity' ? quantityRef.current : field === 'reason' ? reasonRef.current : ratingRefs.current[errorField])?.focus());
      } else {
        setSaveState('failed');
        setRetrySave(() => action);
        window.requestAnimationFrame(() => (errorField === 'reason' ? reasonRef.current : ratingRefs.current[errorField])?.focus());
      }
      return false;
    } finally { busy.current = false; }
  };

  const quantityValue = parseValue(quantityText);
  const commitQuantity = async () => {
    if (!current || readOnly || completedConflictRef.current || !quantityDirty) return true;
    if (isInputIssue(quantityValue)) {
      setErrors((previousErrors) => ({ ...previousErrors, quantity: validationMessage(quantityValue, current.item, quantityText, t) }));
      quantityRef.current?.focus(); return false;
    }
    if (quantityValue === current.item.quantity) { setQuantityDirty(false); return true; }
    const saved = await save(() => (deps.saveQuantity ?? updateCheckQuantity)(clientName, check, current.unit.name, current.item.checkElementType, quantityValue));
    if (saved) { setQuantityDirty(false); quantitySaved.current = quantityValue !== null; }
    return saved;
  };

  const commitRating = async (quality: string) => {
    if (!current || readOnly || completedConflictRef.current) return true;
    const parsed = parseValue(ratingTexts[quality] ?? '');
    if (isInputIssue(parsed)) {
      setErrors((previousErrors) => ({ ...previousErrors, [quality]: validationMessage(parsed, current.item, ratingTexts[quality] ?? '', t) }));
      ratingRefs.current[quality]?.focus(); return false;
    }
    const existing = current.item.ratings.find((rating) => rating.qualityElementType === quality)?.value ?? null;
    if (parsed === existing && !quantityDirty) return true;
    if (quantityValue === null && parsed !== null && current.item.quantity === null && current.item.defaultQuantity === null) {
      setErrors((previousErrors) => ({ ...previousErrors, quantity: t('checks.capture.quantityRequired') }));
      quantityRef.current?.focus(); return false;
    }
    const action = async () => {
      if (!quantitySaved.current) {
        const quantityToSave = quantityValue === 'invalid' || quantityValue === 'negative' || quantityValue === 'too-large' || quantityValue === 'decimals'
          ? null : quantityValue ?? current.item.defaultQuantity;
        if (quantityToSave === null) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_REQUIRED' }]);
        await (deps.saveQuantity ?? updateCheckQuantity)(clientName, check, current.unit.name, current.item.checkElementType, quantityToSave);
        setQuantityDirty(false); quantitySaved.current = true;
      }
      return (deps.saveRating ?? updateCheckRating)(clientName, check, current.unit.name, current.item.checkElementType, quality, parsed);
    };
    return save(action, quality);
  };

  const goTo = async (target?: { unit: CheckStructure['units'][number]; item: CheckStructureItem }) => {
    if (completedConflictRef.current) return;
    if (!readOnly) {
      if (!await commitQuantity()) return;
      for (const rating of current?.item.ratings ?? []) if (!await commitRating(rating.qualityElementType)) return;
    }
    if (target) navigate(itemPath({ unit: target.unit.name, item: target.item.checkElementType }));
    else navigate(summaryPath);
  };

  const saveReason = async (reason: string | null) => {
    if (!current || readOnly || completedConflictRef.current) return true;
    if (reason !== null && !reason.trim()) {
      setReasonError(t('checks.capture.reasonRequired')); reasonRef.current?.focus(); return false;
    }
    if (reason !== null && reason.trim().length > 500) {
      setReasonError(t('checks.capture.reasonTooLong')); reasonRef.current?.focus(); return false;
    }
    let updatedItem: { item: CheckStructureItem } | undefined;
    const saved = await save(async () => { updatedItem = await (deps.saveReason ?? updateCheckReason)(clientName, check, current.unit.name, current.item.checkElementType, reason?.trim() ?? null) as { item: CheckStructureItem }; }, 'reason');
    if (saved) {
      setReasonText(reason?.trim() ?? ''); setReasonSelected(false); setReasonError('');
      if (updatedItem) setDetail((previous) => previous ? applyItemUpdate(previous, current.unit.name, updatedItem!.item) : previous);
    }
    return saved;
  };

  const primaryAction = async () => {
    if (actionPending) return;
    if (!current || readOnly || completedConflictRef.current) { await goTo(next); return; }
    await submit(async () => {
      setActionError('');
      if (quantityValue === null && current.item.quantity === null && current.item.defaultQuantity === null) {
        setErrors((previousErrors) => ({ ...previousErrors, quantity: t('checks.capture.quantityRequired') }));
        quantityRef.current?.focus(); return;
      }
      if (isInputIssue(quantityValue)) {
        setErrors((previousErrors) => ({ ...previousErrors, quantity: validationMessage(quantityValue, current.item, quantityText, t) }));
        quantityRef.current?.focus(); return;
      }
      if (!await commitQuantity()) return;
      if (current.item.quantity === 0 || quantityValue === 0 || reasonSelected || current.item.reason) {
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
       const quantityStored = await save(() => (deps.saveQuantity ?? updateCheckQuantity)(clientName, check, current.unit.name, current.item.checkElementType, quantity));
         if (!quantityStored) {
           if (!completedConflictRef.current) { actionRef.current?.focus(); setActionError(t('checks.capture.actionFailed')); }
           return;
         }
        quantitySaved.current = true; setQuantityDirty(false);
      }
      const emptyRatings = current.item.ratings.filter((rating) => !ratingTexts[rating.qualityElementType]?.trim());
      for (const rating of current.item.ratings.filter((entry) => !emptyRatings.includes(entry))) {
        if (!await commitRating(rating.qualityElementType)) return;
      }
      if (emptyRatings.length) {
        const values = Object.fromEntries(emptyRatings.map((rating) => [rating.qualityElementType, quantity]));
        const saved = await save(() => (deps.saveRatings ?? updateCheckRatings)(clientName, check, current.unit.name, current.item.checkElementType, values));
        if (!saved) {
          if (!completedConflictRef.current) { actionRef.current?.focus(); setActionError(t('checks.capture.actionFailed')); }
          return;
        }
      }
      navigateTo(next);
    });
  };

  const navigateTo = (target?: { unit: CheckStructure['units'][number]; item: CheckStructureItem }) => {
    navigate(target ? itemPath({ unit: target.unit.name, item: target.item.checkElementType }) : summaryPath);
  };

  const onEnter = async (event: KeyboardEvent<HTMLInputElement>, nextField?: HTMLInputElement | null, quality?: string) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const ok = quality ? await commitRating(quality) : await commitQuantity();
    if (!ok) return;
    if (nextField) { nextField.focus(); nextField.scrollIntoView?.({ block: 'center' }); }
    else if (quality) navigateTo(next);
    else { const first = current?.item.ratings[0]?.qualityElementType; if (first) { ratingRefs.current[first]?.focus(); ratingRefs.current[first]?.scrollIntoView?.({ block: 'center' }); } }
  };

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found') return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checks.capture.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'member') return <section className="page"><p role="status">{t('categories.loadingMembership')}</p></section>;
  if (notFound) return <section className="page"><PageHeading focusOnMount>{t('checks.capture.heading')}</PageHeading><p role="alert">{t(checkNotFound ? 'checks.capture.checkNotFound' : 'checks.capture.itemNotFound')}</p><Link to={checkNotFound ? basePath : overviewPath}>{t(checkNotFound ? 'checks.delete.backToList' : 'checks.capture.overview')}</Link></section>;

  return <section className="page check-capture">
    <Link to={overviewPath}>{t('checks.capture.overview')}</Link>
    <PageHeading focusOnMount focusKey={`${check}:${routeUnit}:${routeItem}:${completedConflict}`}>{current ? t('checks.capture.title', { unit: current.unit.name, item: current.item.checkElementType }) : t('checks.capture.heading')}</PageHeading>
    <div className="check-capture__body">
      {!detail && !failedLoad && <p role="status">{t('checks.capture.loading')}</p>}
      {failedLoad && <div role="alert"><ErrorNotice code="GENERIC"/><button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('checks.capture.retry')}</button></div>}
      {detail && !current && !notFound && <p role="alert">{t('checks.capture.itemNotFound')}</p>}
      {detail && current && <>
        {readOnly && <p className="check-capture__readonly">{t('checks.capture.completed')}</p>}
        <section className="check-capture__progress">
          <p role="status" aria-live="polite">{t('checks.overview.progress', { rated: detail.summary.rated, total: detail.summary.total })}</p>
          <progress max={detail.summary.total || 1} value={detail.summary.rated} aria-label={t('checks.overview.progressLabel')} />
        </section>
        {!readOnly && (nextMissing
          ? <button className="button button--secondary check-capture__next-missing" type="button" onClick={() => void goTo(nextMissing)}>{t('checks.capture.nextMissing')}</button>
          : <p className="check-capture__all-done" role="status">{t('checks.overview.allDone')} <Link to={summaryPath}>{t('checks.capture.toSummary')}</Link></p>)}
        <p className="check-capture__context">{t('checks.capture.context', { category: current.unit.category, unit: detail.units.findIndex((entry) => entry.name === current.unit.name) + 1, unitCount: detail.units.length, item: current.unit.items.findIndex((entry) => entry.checkElementType === current.item.checkElementType) + 1, itemCount: current.unit.items.length })}</p>
        <div className="check-capture__quantity">
          <label htmlFor="capture-quantity">{t('checks.capture.quantityLabel', { unit: current.item.unit ? `(${current.item.unit})` : '' })}</label>
          <input ref={quantityRef} id="capture-quantity" type="text" inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder={current.item.defaultQuantity === null ? t('checks.capture.quantityPlaceholder') : undefined} value={quantityText} readOnly={readOnly}
            aria-invalid={Boolean(errors.quantity)} aria-describedby={`capture-quantity-hint${errors.quantity ? ' capture-quantity-error' : ''}`}
            onFocus={(event) => event.currentTarget.select()} onClick={(event) => event.currentTarget.select()} onChange={(event) => { setQuantityText(event.target.value); setQuantityDirty(true); setErrors((prev) => ({ ...prev, quantity: '' })); }}
            onBlur={() => { void commitQuantity(); }} onKeyDown={(event) => { void onEnter(event, current.item.ratings[0] ? ratingRefs.current[current.item.ratings[0].qualityElementType] : null); if (event.key === 'Escape') { setQuantityText(current.item.quantity === null ? (current.item.defaultQuantity === null ? '' : formatQuantity(current.item.defaultQuantity)) : formatQuantity(current.item.quantity)); setQuantityDirty(false); setErrors({}); } }} />
           <p id="capture-quantity-hint" className="check-capture__hint">{current.item.defaultQuantity === null ? t('checks.capture.noDefault') : t('checks.capture.defaultHint', { value: formatQuantity(current.item.defaultQuantity), current: quantityText })}</p>
            {(quantityValue === 0 || current.item.quantity === 0) && <p className="check-capture__hint">{t('checks.capture.quantityZeroHint')}</p>}
          <p id="capture-quantity-error" className="check-capture__error" aria-live="polite">{errors.quantity}</p>
        </div>
        <div className="check-capture__ratings"><p className="check-capture__column-heading">{t('checks.capture.fulfilled')}</p>
          {current.item.ratings.map((rating, index) => <div className="check-capture__rating" key={rating.qualityElementType}>
            <label htmlFor={`capture-rating-${index}`}>{rating.qualityElementType}</label>
            <input ref={(element) => { ratingRefs.current[rating.qualityElementType] = element; }} id={`capture-rating-${index}`} type="text" inputMode="decimal" enterKeyHint={index === current.item.ratings.length - 1 ? 'done' : 'next'} autoComplete="off"
              value={ratingTexts[rating.qualityElementType] ?? ''} readOnly={readOnly} aria-label={t('checks.capture.ratingLabel', { quality: rating.qualityElementType, quantity: quantityText || '0' })}
              aria-invalid={Boolean(errors[rating.qualityElementType])} aria-describedby={`capture-rating-hint-${index}${errors[rating.qualityElementType] ? ` capture-rating-error-${index}` : ''}`}
              onChange={(event) => { setRatingTexts((values) => ({ ...values, [rating.qualityElementType]: event.target.value })); setErrors((prev) => ({ ...prev, [rating.qualityElementType]: '' })); }}
              onFocus={(event) => { event.currentTarget.scrollIntoView?.({ block: 'center' }); }} onBlur={() => { void commitRating(rating.qualityElementType); }}
              onKeyDown={(event) => { const nextQuality = current.item.ratings[index + 1]?.qualityElementType; void onEnter(event, nextQuality ? ratingRefs.current[nextQuality] : null, rating.qualityElementType); if (event.key === 'Escape') { setRatingTexts((values) => ({ ...values, [rating.qualityElementType]: rating.value === null ? '' : formatQuantity(rating.value) })); setErrors((prev) => ({ ...prev, [rating.qualityElementType]: '' })); } }} />
            <span>{t('checks.capture.ofQuantity', { quantity: quantityText || '0' })}</span>
            <p id={`capture-rating-hint-${index}`} className="check-capture__hint">{t('checks.capture.ratingProgress', { value: ratingTexts[rating.qualityElementType] || '0', quantity: quantityText || '0' })}</p>
            <p id={`capture-rating-error-${index}`} className="check-capture__error" aria-live="polite">{errors[rating.qualityElementType]}</p>
          </div>)}
        </div>
        {!readOnly && quantityValue !== 0 && current.item.quantity !== 0 && <div className="check-capture__reason">
          {current.item.reason && !reasonSelected
            ? <p>{t('checks.capture.reasonSaved', { reason: current.item.reason })} <button type="button" className="button button--secondary" onClick={() => { void saveReason(null); }}>{t('checks.capture.rateAnyway')}</button></p>
            : <>
              <label className="check-capture__reason-toggle"><input type="checkbox" aria-describedby="capture-reason-description" checked={reasonSelected} onChange={(event) => {
                const checked = event.target.checked; setReasonSelected(checked); setReasonError('');
                if (!checked && current.item.reason) void saveReason(null);
                if (checked) window.requestAnimationFrame(() => reasonRef.current?.focus());
              }} />{t('checks.capture.notRatedAction')}</label>
              <p id="capture-reason-description" className="check-capture__hint">{t('checks.capture.reasonDescription')}</p>
              {reasonSelected && <div className="check-capture__reason-field">
                <label htmlFor="capture-reason">{t('checks.capture.reasonLabel')}</label>
                <textarea ref={reasonRef} id="capture-reason" maxLength={500} value={reasonText} aria-invalid={Boolean(reasonError || errors.reason)} aria-describedby={`capture-reason-hint${reasonError || errors.reason ? ' capture-reason-error' : ''}`}
                  onChange={(event) => { setReasonText(event.target.value); setReasonError(''); }}
                  onBlur={() => { if (!reasonText.trim()) { setReasonError(t('checks.capture.reasonRequired')); return; } void saveReason(reasonText); }} />
                <p id="capture-reason-hint" className="check-capture__hint">{t('checks.capture.reasonCount', { count: reasonText.length })}</p>
                <p id="capture-reason-error" className="check-capture__error" aria-live="polite">{reasonError || errors.reason}</p>
              </div>}
            </>}
        </div>}
        {readOnly && reasonText && <p className="check-capture__reason">{t('checks.capture.reasonSaved', { reason: reasonText })}</p>}
        <p className="check-capture__save-error" role="alert">{saveState === 'failed' ? <>{t('checks.capture.saveFailed')} <button className="button button--secondary" type="button" onClick={() => { if (retrySave) void save(retrySave); }}>{t('checks.capture.retrySave')}</button></> : ''}</p>
        {actionError && <p className="check-capture__error" role="alert">{actionError}</p>}
        <p className="check-capture__status" role="status">{completedConflict ? t('checks.capture.completedDuringEntry') : saveState === 'saved' ? t('checks.capture.status.saved') : saveState === 'saving' ? t('checks.capture.status.saving') : t('checks.capture.status.failed')}</p>
      <div className="check-capture__actions">
           {readOnly
             ? <Link className="button" to={overviewPath}>{t('checks.capture.viewCheck')}</Link>
             : <>
               <p>{next ? t('checks.capture.nextTarget', { unit: next.unit.name, item: next.item.checkElementType }) : t('checks.capture.lastTarget')}</p>
               {next
                 ? <button ref={(element) => { actionRef.current = element; }} className="button" type="button" onClick={() => void primaryAction()}>{reasonSelected || current.item.reason ? t('checks.capture.next') : quantityValue === 0 || current.item.quantity === 0 ? t('checks.capture.zeroNext') : current.item.ratings.every((rating) => Boolean(ratingTexts[rating.qualityElementType]?.trim())) ? t('checks.capture.next') : t(current.item.ratings.some((rating) => Boolean(ratingTexts[rating.qualityElementType]?.trim())) ? 'checks.capture.remainingNext' : 'checks.capture.allNext', { count: current.item.ratings.filter((rating) => !ratingTexts[rating.qualityElementType]?.trim()).length, quantity: quantityText || current.item.defaultQuantity || current.item.ratings.length })}</button>
                 : <Link ref={(element) => { actionRef.current = element; }} className="button" to={summaryPath} onClick={(event) => {
                   if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                   event.preventDefault();
                   void primaryAction();
                 }}>{t('checks.capture.toSummary')}</Link>}
               {!reasonSelected && !current.item.reason && quantityValue !== 0 && current.item.quantity !== 0 && current.item.ratings.some((rating) => !ratingTexts[rating.qualityElementType]?.trim()) && next && <button className="button button--secondary" type="button" onClick={() => void goTo(next)}>{t('checks.capture.next')}</button>}
               <div className="check-capture__back">{previous && <button className="button button--secondary" type="button" onClick={() => void goTo(previous)}>{t('checks.capture.previous')}</button>}</div>
             </>}
        </div>
      </>}
    </div>
  </section>;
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
      rated: ratings.filter((rating) => rating.state === 'RATED' || rating.state === 'REASONED' || rating.state === 'QUANTITY_ZERO').length,
      recorded: ratings.filter((rating) => rating.value !== null).length,
      missing: ratings.filter((rating) => rating.state === 'MISSING').length,
      reasonedItems: items.filter((item) => item.ratings.some((rating) => rating.state === 'REASONED')).length,
      zeroQuantityItems: items.filter((item) => item.quantity === 0).length,
    },
    counts: { units: units.length, items: items.length, ratings: ratings.length },
  };
}

function validationMessage(code: string, item: CheckStructureItem | undefined, quantityText: string, t: TFunction): string {
  if (code === 'VALUE_ABOVE_QUANTITY') return t('checks.capture.errors.VALUE_ABOVE_QUANTITY', { quantity: quantityText || item?.quantity || item?.defaultQuantity || 0 });
  if (code === 'QUANTITY_BELOW_VALUES') return t('checks.capture.errors.QUANTITY_BELOW_VALUES', { value: Math.max(...(item?.ratings.map((rating) => rating.value ?? 0) ?? [0])), quality: item?.ratings.find((rating) => rating.value !== null)?.qualityElementType ?? '' });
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

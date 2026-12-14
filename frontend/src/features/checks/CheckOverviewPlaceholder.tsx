import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { deleteCheck, fetchCheckStructure, reopenCheck, updateCheckUnitReason, type CheckStructure, type CheckStructureUnit } from '../../api/checks';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { ReasonDialog } from '../../components/ReasonDialog';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { formatDate, formatDateTime } from '../../lib/formatDate';
import { formatQuantity } from '../../lib/quantity';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';
import { findFirstMissingItem } from './checkProgress';
import { ItemStatusSymbol } from './ItemStatusSymbol';

export interface CheckOverviewDeps {
  client: string;
  canonicalClient: string;
  check: string;
  membership: MemberClientState;
  role?: 'MANAGER' | 'INSPECTOR';
  load?(client: string, check: string): Promise<CheckStructure>;
  reopen?(client: string, check: string): Promise<CheckStructure>;
  setUnitReason?(client: string, check: string, unit: string, reason: string | null): Promise<{ unit: CheckStructureUnit }>;
  remove?(client: string, check: string): Promise<void>;
}

export function CheckOverviewPlaceholder() {
  const { routeClient, canonicalClient, membership, role } = useMemberClient();
  const { check = '' } = useParams();
  return <CheckOverview deps={{ client: routeClient, canonicalClient, check, membership, role, load: fetchCheckStructure, reopen: reopenCheck, setUnitReason: updateCheckUnitReason, remove: deleteCheck }} />;
}

/** Read-only structure overview for one check. */
export function CheckOverview({ deps }: { deps: CheckOverviewDeps }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { client, canonicalClient, check, membership } = deps;
  const clientName = canonicalClient || client;
  const [detail, setDetail] = useState<CheckStructure>();
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const [alreadyOpen, setAlreadyOpen] = useState(false);
  const [reopenError, setReopenError] = useState(false);
  const [reopenForbidden, setReopenForbidden] = useState(false);
  const actionRef = useRef<HTMLButtonElement>(null);
  const unitHeadingRefs = useRef<Record<string, HTMLHeadingElement | null>>({});
  const { pending, submit } = useSubmit(actionRef);
  const [reasonUnit, setReasonUnit] = useState<string>();
  const [reasonText, setReasonText] = useState('');
  const [reasonError, setReasonError] = useState('');
  const [reasonPending, setReasonPending] = useState(false);
  const reasonFieldRef = useRef<HTMLTextAreaElement>(null);
  const reasonConfirmRef = useRef<HTMLButtonElement>(null);
  const reasonReturnRef = useRef<HTMLElement | null>(null);
  const { pending: reasonSubmitting, submit: submitReason } = useSubmit(reasonConfirmRef);
  const [query, setQuery] = useState('');
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const load = useRef(deps.load ?? fetchCheckStructure);
  load.current = deps.load ?? fetchCheckStructure;

  useEffect(() => {
    if (membership !== 'member') return;
    let active = true;
    setDetail(undefined);
    setFailed(false);
    setNotFound(false);
    setClientNotFound(false);
    void load.current(clientName, check).then((result) => {
      if (active) setDetail(result);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [check, clientName, loadKey, membership]);

  useDocumentTitle('checks.overview.documentTitle', { profile: detail?.profile ?? '', number: detail?.releaseNumber ?? '', client: clientName });
  const listPath = `/my-clients/${encodeURIComponent(clientName)}/checks`;
  const deletionDate = detail ? formatDate(detail.createdAt, i18n.resolvedLanguage) : '';
  const capturePath = (unit: string, item: string) => `${listPath}/${encodeURIComponent(check)}/units/${encodeURIComponent(unit)}/items/${encodeURIComponent(item)}`;
  const searchTerms = query.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const visibleUnits = useMemo(() => detail?.units.filter((unit) => {
    const searchable = `${unit.name} ${unit.category}`.toLocaleLowerCase();
    return searchTerms.length === 0 || searchTerms.some((term) => searchable.includes(term));
  }) ?? [], [detail, query]);
  const firstMissing = detail ? findFirstMissingItem(detail) : undefined;
  const reopen = async () => {
    if (pending) return;
    setAlreadyOpen(false); setReopenError(false); setReopenForbidden(false);
    await submit(async () => {
      try {
        const updated = await (deps.reopen ?? reopenCheck)(clientName, check);
        setDetail(updated);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && error.code === 'CHECK_NOT_COMPLETED') {
          setAlreadyOpen(true);
          setDetail(undefined);
          setLoadKey((key) => key + 1);
        } else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') {
          setNotFound(true); setDetail(undefined);
        } else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') {
          setReopenForbidden(true);
        } else {
          setReopenError(true);
          window.requestAnimationFrame(() => actionRef.current?.focus());
        }
      }
    });
  };
  const includeUnit = async (unitName: string) => {
    if (pending || detail?.state !== 'OPEN') return;
    await submit(async () => {
      try {
        const response = await (deps.setUnitReason ?? updateCheckUnitReason)(clientName, check, unitName, null);
        setDetail((previous) => previous ? applyUnitUpdate(previous, response.unit) : previous);
        window.requestAnimationFrame(() => unitHeadingRefs.current[unitName]?.focus());
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && error.code === 'CHECK_COMPLETED') {
          setDetail((previous) => previous ? { ...previous, state: 'COMPLETED' } : previous);
        } else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') {
          setNotFound(true); setDetail(undefined);
        } else {
          setReopenError(true);
          window.requestAnimationFrame(() => unitHeadingRefs.current[unitName]?.focus());
        }
      }
    });
  };
  const openReason = (unitName: string, trigger: HTMLElement) => {
    reasonReturnRef.current = trigger;
    setReasonText(''); setReasonError(''); setReasonUnit(unitName);
  };
  const closeReason = () => {
    if (reasonPending) return;
    setReasonUnit(undefined); setReasonText(''); setReasonError('');
  };
  const confirmReason = async () => {
    const unitName = reasonUnit;
    if (!unitName || reasonSubmitting || detail?.state !== 'OPEN') return;
    const reason = reasonText.trim();
    if (!reason) { setReasonError(t('checks.capture.reasonRequired')); reasonFieldRef.current?.focus(); return; }
    if (reason.length > 500) { setReasonError(t('checks.capture.reasonTooLong')); reasonFieldRef.current?.focus(); return; }
    await submitReason(async () => {
      setReasonPending(true); setReasonError('');
      try {
        const response = await (deps.setUnitReason ?? updateCheckUnitReason)(clientName, check, unitName, reason);
        setDetail((previous) => previous ? applyUnitUpdate(previous, response.unit) : previous);
        reasonReturnRef.current = unitHeadingRefs.current[unitName] ?? null;
        setReasonUnit(undefined); setReasonText('');
      } catch (error) {
        if (error instanceof ApiError && error.status === 422) {
          const code = error.fieldErrors[0]?.code ?? error.code;
          setReasonError(code === 'REASON_TOO_LONG' ? t('checks.capture.reasonTooLong') : t('checks.capture.reasonRequired'));
          window.requestAnimationFrame(() => reasonFieldRef.current?.focus());
        } else if (error instanceof ApiError && error.status === 409 && error.code === 'CHECK_COMPLETED') {
          setDetail((previous) => previous ? { ...previous, state: 'COMPLETED' } : previous);
          setReasonUnit(undefined); setReasonText('');
        } else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') {
          setReasonUnit(undefined); setNotFound(true); setDetail(undefined);
        } else {
          setReasonError(t('errors.action.GENERIC'));
        }
      } finally { setReasonPending(false); }
    });
  };
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page">
    <BackLink className="check-overview__back" to={listPath}>{t('checks.backToChecks')}</BackLink>
    <PageHeading focusOnMount>{t('checks.overview.heading')}</PageHeading>
    <p role="alert">{t('checks.overview.notFound')}</p>
  </section>;
  if (membership === 'failed') return <section className="page">
    <PageHeading focusOnMount>{t('checks.overview.heading')}</PageHeading><ErrorNotice code="GENERIC" />
  </section>;
  if (membership !== 'member') return <section className="page">
    <p className="status-loading" role="status">{t('categories.loadingMembership')}</p>
  </section>;

  const heading = detail ? t('checks.overview.title', { profile: detail.profile, number: detail.releaseNumber }) : t('checks.overview.heading');
  return <section className="page">
    <BackLink className="check-overview__back" to={listPath}>{t('checks.backToChecks')}</BackLink>
    <div className="check-overview__header">
      <PageHeading focusOnMount focusKey={`${clientName}:${check}:${detail?.profile ?? ''}:${detail?.state ?? ''}`}>{heading}</PageHeading>
      {detail && (deps.role === 'MANAGER' || (deps.role === 'INSPECTOR' && detail.state === 'OPEN')) && <DeleteEntityAction
        name={detail.profile}
        labels={{ action: 'checks.delete.action', accessible: 'checks.delete.accessible', title: 'checks.delete.title', cancel: 'checks.delete.cancel',
          confirm: 'checks.delete.confirm', pending: 'checks.delete.pending', notFound: 'checks.delete.notFound' }}
        description={t(detail.summary.recorded === 0 ? 'checks.delete.descriptionEmpty' : 'checks.delete.descriptionWithCount', {
          profile: detail.profile, date: deletionDate, count: detail.summary.recorded,
        })}
        remove={() => (deps.remove ?? deleteCheck)(clientName, check)}
        onDeleted={() => navigate(listPath, { state: { deletedCheckDate: deletionDate } })}
        onGone={() => navigate(listPath)}
        notFoundLink={{ to: listPath, label: 'checks.delete.backToList' }} compact className="check-overview__delete-action" />}
    </div>
    <div className="check-overview__content">
      {!detail && !failed && <p className="check-overview__loading status-loading" role="status" aria-live="polite">{t('checks.overview.loading')}</p>}
      {failed && <div className="check-overview__error"><ErrorNotice code="GENERIC" />
        <button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('checks.overview.retry')}</button>
      </div>}
      {alreadyOpen && <p role="alert">{t('checks.overview.errors.CHECK_NOT_COMPLETED')}</p>}
      {reopenForbidden && <p role="alert">{t('errors.forbidden.explanation')}</p>}
      {reopenError && <ErrorNotice code="GENERIC" />}
      {detail && <>
        <dl className="check-overview__metadata">
          {deps.role === 'MANAGER' && detail.createdBy && <div className="check-overview__creator"><dt>{t('checks.overview.creatorLabel')}</dt><dd>{detail.createdBy}</dd></div>}
          <div className={!detail.createdBy || deps.role !== 'MANAGER' ? 'check-overview__created-at--grows' : ''}><dt>{t('checks.overview.createdAt')}</dt><dd><time dateTime={detail.createdAt}>{formatDateTime(detail.createdAt, i18n.resolvedLanguage)}</time></dd></div>
          <div className="check-overview__completed">
            <dt>{t('checks.overview.completedLabel')}</dt>
            {detail.state === 'COMPLETED'
              ? <dd>{detail.completedAt && <time dateTime={detail.completedAt}>{formatDateTime(detail.completedAt, i18n.resolvedLanguage)}</time>}</dd>
              : <dd><span className="visually-hidden">{t('checks.overview.notCompleted')}</span></dd>}
            {detail.state === 'COMPLETED'
              ? deps.role === 'MANAGER' && <dd><button ref={actionRef} className="button check-overview__reopen" type="button" aria-busy={pending} onClick={() => void reopen()}>
                {pending ? t('checks.overview.reopenPending') : t('checks.overview.reopen')}
              </button></dd>
              : <dd><Link className="button check-overview__complete" to={`${listPath}/${encodeURIComponent(check)}/summary`}>{t('checks.summary.complete')}</Link></dd>}
          </div>
        </dl>
        {detail.state === 'OPEN' && <section className="check-overview__progress">
          <progress max={detail.summary.total || 1} value={detail.summary.rated} aria-label={t('checks.overview.progressLabel')} />
          <p className="check-overview__progress-text" role="status" aria-live="polite">{t('checks.overview.progressRatings', { rated: detail.summary.rated, total: detail.summary.total })}</p>
        </section>}
        {detail.state === 'COMPLETED' && (detail.summary.missing > 0 || detail.summary.zeroQuantityItems > 0 || (detail.summary.excludedUnits ?? 0) > 0) && <ul className="check-overview__summary">
          {detail.summary.missing > 0 && <li>{t('checks.overview.missingSummary', { count: detail.summary.missing })}</li>}
          {detail.summary.zeroQuantityItems > 0 && <li>{t('checks.overview.zeroSummary', { count: detail.summary.zeroQuantityItems })}</li>}
          {(detail.summary.excludedUnits ?? 0) > 0 && <li>{t((detail.summary.excludedUnits ?? 0) === 1 ? 'checks.summary.excludedUnits_one' : 'checks.summary.excludedUnits_other', {
            count: detail.summary.excludedUnits, names: (detail.summary.excludedUnitNames ?? []).join(', '),
          })}</li>}
        </ul>}
        {detail.state === 'OPEN' && (firstMissing
          ? <Link className="button check-overview__continue" to={capturePath(firstMissing.unit.name, firstMissing.item.checkElementType)}>{t('checks.overview.continue', { unit: firstMissing.unit.name })}</Link>
          : <p className="check-overview__all-done" role="status">{t('checks.overview.allDone')}</p>)}
        {detail.units.length > 0 && <div className="check-overview__search">
          <label htmlFor="check-overview-search">{t('checks.overview.searchLabel')}</label>
          <input id="check-overview-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>}
        {detail.units.length === 0
          ? <p className="check-overview__empty">{t('checks.overview.empty')}</p>
          : visibleUnits.length === 0
            ? <div className="check-overview__no-results" role="status"><p>{t('checks.overview.noResults')}</p>
              <button className="button button--secondary" type="button" onClick={() => setQuery('')}>{t('checks.overview.resetSearch')}</button>
            </div>
            : <ul className="check-overview__units" aria-label={t('checks.overview.unitsLabel')}>
            {visibleUnits.map((unit) => <li className="check-overview__unit" key={unit.name}>
              <div className="check-overview__unit-heading">
                <h2 ref={(element) => { unitHeadingRefs.current[unit.name] = element; }} tabIndex={-1}>{unit.category ? t('checks.overview.unitHeading', { name: unit.name, category: unit.category }) : unit.name}</h2>
                {unit.reason && <ReasonedHint label={t('checks.capture.unitReasonSaved', { reason: unit.reason })} id={`check-overview-unit-hint-${encodeURIComponent(unit.name)}`} />}
              </div>
              {detail.state === 'OPEN' && !unit.reason && <button className="button button--secondary check-overview__exclude" type="button"
                onClick={(event) => openReason(unit.name, event.currentTarget)}>{t('checks.capture.unitReasonAction', { unit: unit.name })}</button>}
              {detail.state === 'OPEN' && unit.reason && <button className="button button--secondary" type="button" aria-busy={pending}
                onClick={() => void includeUnit(unit.name)}>{t('checks.overview.includeUnit')}</button>}
              <table className="check-overview__items">
                <caption className="visually-hidden">{t('checks.overview.itemsLabel', { unit: unit.name })}</caption>
                <colgroup><col /><col /><col /><col /></colgroup>
                <thead className="visually-hidden"><tr>
                  <th scope="col">{t('checks.overview.itemNameColumn')}</th>
                  <th scope="col">{t('checks.overview.itemQuantityColumn')}</th>
                  <th scope="col">{t('checks.overview.itemHintColumn')}</th>
                  <th scope="col">{t('checks.overview.itemStatusColumn')}</th>
                </tr></thead>
                <tbody>
                  {unit.items.map((item) => {
                    const key = `${unit.name}:${item.checkElementType}`;
                    const quantity = item.quantity ?? item.defaultQuantity;
                    const expanded = detail.state === 'COMPLETED' && !unit.reason && Boolean(expandedItems[key]);
                    const itemReasoned = Boolean(item.reason) || item.ratings.some((rating) => rating.reasonLevel === 'ITEM');
                    const reasonedRatingCount = item.ratings.filter((rating) => rating.reasonLevel === 'RATING').length;
                    const hint = itemReasoned
                      ? t('checks.overview.itemReasoned')
                      : reasonedRatingCount > 0
                        ? t(reasonedRatingCount === 1 ? 'checks.overview.reasonedRatings_one' : 'checks.overview.reasonedRatings_other', { count: reasonedRatingCount })
                        : undefined;
                    const hintId = `check-overview-hint-${encodeURIComponent(unit.name)}-${encodeURIComponent(item.checkElementType)}`;
                    return <Fragment key={item.checkElementType}>
                      <tr className="check-overview__item">
                        <th scope="row" className="check-overview__item-cell">
                          {unit.reason
                            ? <span className="check-overview__item-name">{item.checkElementType}</span>
                            : detail.state === 'OPEN'
                            ? <Link className="check-overview__item-name" to={`${listPath}/${encodeURIComponent(check)}/units/${encodeURIComponent(unit.name)}/items/${encodeURIComponent(item.checkElementType)}`}>{item.checkElementType}</Link>
                            : <button className="check-overview__item-name check-overview__disclosure" type="button" aria-expanded={expanded}
                              onClick={() => setExpandedItems((previous) => ({ ...previous, [key]: !previous[key] }))}>{item.checkElementType}</button>}
                        </th>
                        <td className="check-overview__item-quantity">{quantity !== null && (item.unit
                            ? t('checks.overview.itemQuantity', { value: formatQuantity(quantity), unit: item.unit })
                            : t('checks.overview.itemQuantityNoUnit', { value: formatQuantity(quantity) }))}</td>
                        <td className="check-overview__item-hint">{hint && !unit.reason && <ReasonedHint label={hint} id={hintId} />}</td>
                        <td className="check-overview__item-status">{(() => {
                          const done = !item.ratings.some((rating) => rating.state === 'MISSING');
                          return <ItemStatusSymbol done={done} label={t(done ? 'checks.overview.itemDone' : 'checks.overview.itemOpen')} />;
                        })()}</td>
                      </tr>
                      {expanded && <tr className="check-overview__item-details"><td colSpan={4}><ul className="check-overview__ratings">
                        {item.ratings.map((rating) => <li key={rating.qualityElementType}>{rating.qualityElementType}: {rating.reasonLevel === 'UNIT' ? t('checks.capture.unitReasonSaved', { reason: rating.reason ?? '' }) : rating.state === 'RATED'
                          ? t('checks.overview.completedRated', { value: rating.value, quantity: item.quantity ?? item.defaultQuantity ?? 0 })
                          : rating.state === 'REASONED' ? t('checks.overview.completedReasoned', { reason: item.reason ?? '' })
                            : t('checks.overview.completedMissing')}</li>)}
                        {item.quantity === 0 && <li>{t('checks.overview.completedQuantityZero')}</li>}
                      </ul></td></tr>}
                    </Fragment>;
                  })}
                </tbody>
              </table>
            </li>)}
          </ul>}
      </>}
    </div>
    <ReasonDialog open={reasonUnit !== undefined} unit={reasonUnit ?? ''} value={reasonText} error={reasonError} pending={reasonPending || reasonSubmitting}
      fieldRef={reasonFieldRef} confirmRef={reasonConfirmRef} returnFocusRef={reasonReturnRef}
      text={(key, params) => String(t(key, params as never))} onChange={(value) => { setReasonText(value); setReasonError(''); }}
      onCancel={closeReason} onConfirm={() => void confirmReason()} />
  </section>;
}

function ReasonedHint({ label, id }: { label: string; id: string }) {
  return <span className="check-overview__reasoned-hint" role="img" tabIndex={0}
    aria-label={label} aria-describedby={id} title={label} data-tooltip={label}>
    <TriangleAlert className="check-overview__reasoned-icon" aria-hidden="true" focusable={false} strokeWidth={2.5} />
    <span id={id} className="visually-hidden">{label}</span>
  </span>;
}

function applyUnitUpdate(structure: CheckStructure, updatedUnit: CheckStructureUnit): CheckStructure {
  const units = structure.units.map((unit) => unit.name === updatedUnit.name ? { ...updatedUnit } : unit);
  const items = units.flatMap((unit) => unit.items);
  const ratings = items.flatMap((item) => item.ratings);
  const excludedUnitNames = units.filter((unit) => unit.reason).map((unit) => unit.name).sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  return { ...structure, units, summary: { ...structure.summary, total: ratings.length,
    rated: ratings.filter((rating) => ['RATED', 'REASONED', 'QUANTITY_ZERO'].includes(rating.state)).length,
    recorded: ratings.filter((rating) => rating.value !== null).length,
    missing: ratings.filter((rating) => rating.state === 'MISSING').length,
    reasonedItems: items.filter((item) => item.reason !== null || item.ratings.some((rating) => rating.reasonLevel === 'ITEM')).length,
    zeroQuantityItems: items.filter((item) => item.quantity === 0).length,
    notRatedRatings: ratings.filter((rating) => rating.reasonLevel === 'RATING').length,
    excludedUnits: excludedUnitNames.length, excludedUnitNames } };
}

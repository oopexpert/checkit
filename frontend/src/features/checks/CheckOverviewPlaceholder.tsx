import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { deleteCheck, fetchCheckStructure, reopenCheck, type CheckStructure } from '../../api/checks';
import { ClientNotFound } from '../../components/ClientNotFound';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { formatDate, formatDateTime } from '../../lib/formatDate';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';
import { countDoneRatings, findFirstMissingItem } from './checkProgress';

export interface CheckOverviewDeps {
  client: string;
  canonicalClient: string;
  check: string;
  membership: MemberClientState;
  role?: 'MANAGER' | 'INSPECTOR';
  load?(client: string, check: string): Promise<CheckStructure>;
  reopen?(client: string, check: string): Promise<CheckStructure>;
  remove?(client: string, check: string): Promise<void>;
}

export function CheckOverviewPlaceholder() {
  const { routeClient, canonicalClient, membership, role } = useMemberClient();
  const { check = '' } = useParams();
  return <CheckOverview deps={{ client: routeClient, canonicalClient, check, membership, role, load: fetchCheckStructure, reopen: reopenCheck, remove: deleteCheck }} />;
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
  const { pending, submit } = useSubmit(actionRef);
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
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page">
    <PageHeading focusOnMount>{t('checks.overview.heading')}</PageHeading>
    <p role="alert">{t('checks.overview.notFound')}</p>
    <Link className="manager-back-link" to={listPath}>{t('checks.back')}</Link>
  </section>;
  if (membership === 'failed') return <section className="page">
    <PageHeading focusOnMount>{t('checks.overview.heading')}</PageHeading><ErrorNotice code="GENERIC" />
  </section>;
  if (membership !== 'member') return <section className="page">
    <p className="status-loading" role="status">{t('categories.loadingMembership')}</p>
  </section>;

  const heading = detail ? t('checks.overview.title', { profile: detail.profile, number: detail.releaseNumber }) : t('checks.overview.heading');
  return <section className="page">
    <PageHeading focusOnMount focusKey={`${clientName}:${check}:${detail?.profile ?? ''}:${detail?.state ?? ''}`}>{heading}</PageHeading>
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
          <div><dt>{t('checks.overview.createdAt')}</dt><dd><time dateTime={detail.createdAt}>{formatDateTime(detail.createdAt, i18n.resolvedLanguage)}</time></dd></div>
          <div><dt>{t('checks.overview.stateLabel')}</dt><dd>{detail.state === 'OPEN' ? t('checks.state.open') : t('checks.state.completed')}</dd></div>
          {deps.role === 'MANAGER' && detail.createdBy && <div><dt>{t('checks.overview.creatorLabel')}</dt><dd>{detail.createdBy}</dd></div>}
        </dl>
        {detail.units.length > 0 && <div className="check-overview__search">
          <label htmlFor="check-overview-search">{t('checks.overview.searchLabel')}</label>
          <input id="check-overview-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>}
        <p className="check-overview__counts" aria-live="polite">{query.trim()
          ? t('checks.overview.filteredCount', { count: visibleUnits.length, total: detail.counts.units })
          : t('checks.overview.unitCount', { count: detail.counts.units })}{t('checks.overview.countSeparator')}{[
          t('checks.overview.itemCount', { count: detail.counts.items }),
          t('checks.overview.ratingCount', { count: detail.counts.ratings }),
        ].join(t('checks.overview.countSeparator'))}</p>
        {detail.state === 'OPEN' && <section className="check-overview__progress">
          <p role="status" aria-live="polite">{t('checks.overview.progress', { rated: detail.summary.rated, total: detail.summary.total })}</p>
          <ul className="check-overview__summary">
            <li>{t('checks.overview.missingSummary', { count: detail.summary.missing })}</li>
            <li>{t('checks.overview.reasonedSummary', { count: detail.summary.reasonedItems })}</li>
            <li>{t('checks.overview.zeroSummary', { count: detail.summary.zeroQuantityItems })}</li>
          </ul>
          <progress max={detail.summary.total || 1} value={detail.summary.rated} aria-label={t('checks.overview.progressLabel')} />
        </section>}
        {detail.state === 'COMPLETED' && <>
          {detail.completedAt && <p className="check-overview__completed-at">{t('checks.overview.completedAt', { date: formatDateTime(detail.completedAt, i18n.resolvedLanguage) })}</p>}
          <ul className="check-overview__summary">
            <li>{detail.summary.missing === 0 ? t('checks.summary.noMissing') : t('checks.overview.missingSummary', { count: detail.summary.missing })}</li>
            {detail.summary.reasonedItems > 0 && <li>{t('checks.overview.reasonedSummary', { count: detail.summary.reasonedItems })}</li>}
            {detail.summary.zeroQuantityItems > 0 && <li>{t('checks.overview.zeroSummary', { count: detail.summary.zeroQuantityItems })}</li>}
          </ul>
          {deps.role === 'MANAGER' && <button ref={actionRef} className="button" type="button" aria-busy={pending} onClick={() => void reopen()}>
            {pending ? t('checks.overview.reopenPending') : t('checks.overview.reopen')}
          </button>}
        </>}
        {detail.state === 'OPEN' && (firstMissing
          ? <Link className="button check-overview__continue" to={capturePath(firstMissing.unit.name, firstMissing.item.checkElementType)}>{t('checks.overview.continue', { unit: firstMissing.unit.name })}</Link>
          : <p className="check-overview__all-done" role="status">{t('checks.overview.allDone')}</p>)}
        {(deps.role === 'MANAGER' || (deps.role === 'INSPECTOR' && detail.state === 'OPEN')) && <DeleteEntityAction
          name={detail.profile}
          labels={{ action: 'checks.delete.action', accessible: 'checks.delete.accessible', title: 'checks.delete.title', cancel: 'checks.delete.cancel',
            confirm: 'checks.delete.confirm', pending: 'checks.delete.pending', notFound: 'checks.delete.notFound' }}
          description={t(detail.summary.recorded === 0 ? 'checks.delete.descriptionEmpty' : 'checks.delete.descriptionWithCount', {
            profile: detail.profile, date: deletionDate, count: detail.summary.recorded,
          })}
          remove={() => (deps.remove ?? deleteCheck)(clientName, check)}
          onDeleted={() => navigate(listPath, { state: { deletedCheckDate: deletionDate } })}
          onGone={() => navigate(listPath)}
          notFoundLink={{ to: listPath, label: 'checks.delete.backToList' }} compact />}
        {detail.units.length === 0
          ? <p className="check-overview__empty">{t('checks.overview.empty')}</p>
          : visibleUnits.length === 0
            ? <div className="check-overview__no-results" role="status"><p>{t('checks.overview.noResults')}</p>
              <button className="button button--secondary" type="button" onClick={() => setQuery('')}>{t('checks.overview.resetSearch')}</button>
            </div>
            : <ul className="check-overview__units" aria-label={t('checks.overview.unitsLabel')}>
            {visibleUnits.map((unit) => <li className="check-overview__unit" key={unit.name}>
          <h2>{unit.name}</h2>
              <p className="check-overview__category">{unit.category}</p>
              {detail.state === 'OPEN' && <p className="check-overview__unit-count">{t('checks.overview.unitProgress', { rated: unit.items.reduce((total, item) => total + countDoneRatings(item), 0), total: unit.items.reduce((total, item) => total + item.ratings.length, 0) })}</p>}
              <ul className="check-overview__items">
                {unit.items.map((item) => <li className="check-overview__item" key={item.checkElementType}>
                   {detail.state === 'OPEN'
                     ? <Link className="check-overview__item-name" to={`${listPath}/${encodeURIComponent(check)}/units/${encodeURIComponent(unit.name)}/items/${encodeURIComponent(item.checkElementType)}`}>{item.checkElementType}</Link>
                     : <button className="check-overview__item-name check-overview__disclosure" type="button" aria-expanded={Boolean(expandedItems[`${unit.name}:${item.checkElementType}`])}
                       onClick={() => setExpandedItems((previous) => ({ ...previous, [`${unit.name}:${item.checkElementType}`]: !previous[`${unit.name}:${item.checkElementType}`] }))}>{item.checkElementType}</button>}
                   {detail.state === 'OPEN' && <p className="check-overview__item-progress">{item.ratings.some((rating) => rating.state === 'MISSING') ? t('checks.overview.itemOpen') : t('checks.overview.itemProgress', { rated: countDoneRatings(item), total: item.ratings.length })}</p>}
                  {item.unit && <p className="check-overview__item-unit">{t('checks.overview.unit', { unit: item.unit })}</p>}
                  {item.defaultQuantity !== null && <p className="check-overview__default">{t('checks.overview.defaultQuantity', { value: item.defaultQuantity })}</p>}
                   {detail.state === 'OPEN' && <ul className="check-overview__ratings">
                      {item.ratings.map((rating) => <li key={rating.qualityElementType}>{rating.qualityElementType}: {rating.state === 'RATED' ? t('checks.capture.stateRated', { value: rating.value, quantity: item.quantity ?? item.defaultQuantity ?? 0 }) : rating.state === 'REASONED' ? t('checks.capture.stateReasoned', { reason: item.reason ?? '' }) : rating.state === 'QUANTITY_ZERO' ? t('checks.capture.stateZero') : t('checks.capture.stateMissing')}</li>)}
                   </ul>}
                   {detail.state === 'COMPLETED' && expandedItems[`${unit.name}:${item.checkElementType}`] && <ul className="check-overview__ratings">
                     {item.ratings.map((rating) => <li key={rating.qualityElementType}>{rating.qualityElementType}: {rating.state === 'RATED'
                       ? t('checks.overview.completedRated', { value: rating.value, quantity: item.quantity ?? item.defaultQuantity ?? 0 })
                        : rating.state === 'REASONED' ? t('checks.overview.completedReasoned', { reason: item.reason ?? '' })
                          : t('checks.overview.completedMissing')}</li>)}
                      {item.quantity === 0 && <li>{t('checks.overview.completedQuantityZero')}</li>}
                   </ul>}
                   {detail.state === 'OPEN' && item.quantity !== null && <p className="check-overview__item-unit">{t('checks.capture.quantitySummary', { value: item.quantity, unit: item.unit })}</p>}
                </li>)}
              </ul>
            </li>)}
          </ul>}
      </>}
    </div>
    <Link className="manager-back-link" to={listPath}>{t('checks.back')}</Link>
  </section>;
}

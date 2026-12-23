import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { completeCheck, fetchCheckStructure, type CheckStructure, type MissingRating } from '../../api/checks';
import type { ClientRole } from '../../api/myClients';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';

export interface CheckSummaryDeps {
  client: string;
  canonicalClient: string;
  check: string;
  membership: MemberClientState;
  role?: ClientRole;
  load?(client: string, check: string): Promise<CheckStructure>;
  complete?(client: string, check: string): Promise<CheckStructure>;
}

export function CheckSummaryPage() {
  const { routeClient, canonicalClient, membership, role } = useMemberClient();
  const { check = '' } = useParams();
  return <CheckSummary deps={{ client: routeClient, canonicalClient, check, membership, role, load: fetchCheckStructure, complete: completeCheck }} />;
}

export function CheckSummary({ deps }: { deps: CheckSummaryDeps }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { client, canonicalClient, check, membership } = deps;
  const clientName = canonicalClient || client;
  const basePath = `/my-clients/${encodeURIComponent(clientName)}/checks`;
  const overviewPath = `${basePath}/${encodeURIComponent(check)}`;
  const [detail, setDetail] = useState<CheckStructure>();
  const [loadingError, setLoadingError] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const actionRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(actionRef);
  const load = useRef(deps.load ?? fetchCheckStructure);
  load.current = deps.load ?? fetchCheckStructure;

  useEffect(() => {
    if (membership !== 'member') return;
    let active = true;
    setDetail(undefined); setLoadingError(false); setNotFound(false);
    void load.current(clientName, check).then((result) => {
      if (!active) return;
      if (result.state === 'COMPLETED') void navigate(overviewPath, { replace: true });
      else setDetail(result);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setLoadingError(true);
      else setLoadingError(true);
    });
    return () => { active = false; };
  }, [check, clientName, loadKey, membership, navigate, overviewPath]);

  useDocumentTitle('checks.summary.documentTitle', { client: clientName });
  const listPath = basePath;
  const capturePath = (unit: string, item: string) => `${basePath}/${encodeURIComponent(check)}/units/${encodeURIComponent(unit)}/items/${encodeURIComponent(item)}`;
  const excludedUnitNames = detail?.summary.excludedUnitNames ?? detail?.units.filter((unit) => unit.reason).map((unit) => unit.name) ?? [];
  const groupedRatings = groupMissingRatings(detail?.summary.missingRatings ?? []);
  const comments = detail ? collectComments(detail) : [];

  const finish = async () => {
    if (pending) return;
    setAlreadyCompleted(false); setSubmitError(false);
    await submit(async () => {
      try {
        await (deps.complete ?? completeCheck)(clientName, check);
        void navigate(overviewPath);
      } catch (error) {
        if (error instanceof ApiError && error.status === 409 && error.code === 'CHECK_COMPLETED') setAlreadyCompleted(true);
        else if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_NOT_FOUND') { setNotFound(true); setDetail(undefined); }
        else setSubmitError(true);
        window.requestAnimationFrame(() => actionRef.current?.focus());
      }
    });
  };

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found') return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checks.summary.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'member') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  return <section className="page check-summary">
    <BackLink to={listPath}>{t(notFound ? 'checks.summary.backToList' : 'checks.backToChecks')}</BackLink>
    <PageHeading focusOnMount focusKey={`${clientName}:${check}:${detail?.profile ?? ''}`}>{t('checks.summary.heading')}</PageHeading>
    <div className="check-summary__content">
      {!detail && !loadingError && !notFound && <p role="status">{t('checks.summary.loading')}</p>}
      {loadingError && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('checks.summary.retry')}</button></div>}
      {notFound && <p role="alert">{t('checks.summary.notFound')}</p>}
      {detail && <>
        <p className="check-summary__missing" role="status">{detail.summary.missing === 0
          ? t('checks.summary.noMissing') : t('checks.summary.missing', { count: detail.summary.missing })}</p>
        {groupedRatings.length > 0 && <ul className="check-summary__units" aria-label={t('checks.summary.missingListLabel')}>
          {groupedRatings.map(({ unit, items }) => <li key={unit}>
            <h2>{unit}</h2>
            <ul>{items.map(({ item, qualities }) => <li key={item}>
              <h3>{item}</h3>
              <ul>{qualities.map((quality) => <li key={quality}>
                <Link to={capturePath(unit, item)}>{t('checks.summary.missingLink', { unit, item, quality })}</Link>
              </li>)}</ul>
            </li>)}</ul>
          </li>)}
        </ul>}
        {detail.summary.reasonedItems > 0 && <p>{t('checks.summary.reasoned', { count: detail.summary.reasonedItems })}</p>}
        {(detail.summary.notRatedRatings ?? 0) > 0 && <p>{t('checks.summary.reasonedRatings', { count: detail.summary.notRatedRatings ?? 0 })}</p>}
        {comments.length > 0 && <section className="check-summary__comments" aria-labelledby="check-summary-comments-heading">
          <h2 id="check-summary-comments-heading">{t('checks.summary.commentsHeading', { count: comments.length })}</h2>
          <ul>{comments.map((entry) => <li key={`${entry.unit}/${entry.item}/${entry.quality}`}>{t('checks.summary.commentEntry', entry)}</li>)}</ul>
        </section>}
        {excludedUnitNames.length > 0 && <p>{t(excludedUnitNames.length === 1 ? 'checks.summary.excludedUnits_one' : 'checks.summary.excludedUnits_other', {
          count: excludedUnitNames.length, names: excludedUnitNames.join(', '),
        })} <Link to={overviewPath} aria-label={t('checks.summary.viewExcludedUnits')}>{t('checks.summary.viewCheck')}</Link></p>}
        <p>{deps.role === 'MANAGER' ? t('checks.summary.managerHint') : t('checks.summary.inspectorHint')}</p>
        {alreadyCompleted && <p role="alert">{t('checks.summary.errors.CHECK_COMPLETED')} <Link to={overviewPath}>{t('checks.summary.viewCheck')}</Link></p>}
        {submitError && <ErrorNotice code="GENERIC" />}
        {detail.summary.missing > 0 && <Link className="button check-summary__fill" to={capturePath(groupedRatings[0]?.unit ?? '', groupedRatings[0]?.items[0]?.item ?? '')}>{t('checks.summary.fillMissing')}</Link>}
        <button ref={actionRef} className={detail.summary.missing > 0 ? 'button button--secondary' : 'button'} type="button" aria-busy={pending} onClick={() => void finish()}>
          {pending ? t('checks.summary.pending') : detail.summary.missing > 0 ? t('checks.summary.completeWithMissing', { count: detail.summary.missing }) : t('checks.summary.complete')}
        </button>
      </>}
    </div>
  </section>;
}

type CommentEntry = { unit: string; item: string; quality: string; comment: string };

/** Kommentare bewerteter Zeilen in Reihenfolge der Struktur; nicht bewertete Zeilen zeigen ihren Text als Begruendung und zaehlen dort. */
function collectComments(structure: CheckStructure): CommentEntry[] {
  return structure.units.flatMap((unit) => unit.items.flatMap((item) => item.ratings
    .filter((rating) => rating.state !== 'REASONED' && rating.reasonLevel !== 'RATING' && (rating.comment ?? '').trim() !== '')
    .map((rating) => ({ unit: unit.name, item: item.checkElementType, quality: rating.qualityElementType, comment: (rating.comment ?? '').trim() }))));
}

function groupMissingRatings(ratings: MissingRating[]): Array<{ unit: string; items: Array<{ item: string; qualities: string[] }> }> {
  const units = new Map<string, Map<string, string[]>>();
  ratings.forEach(({ unit, checkElementType, qualityElementType }) => {
    const items = units.get(unit) ?? new Map<string, string[]>();
    const qualities = items.get(checkElementType) ?? [];
    qualities.push(qualityElementType);
    items.set(checkElementType, qualities);
    units.set(unit, items);
  });
  return [...units].map(([unit, items]) => ({ unit, items: [...items].map(([item, qualities]) => ({ item, qualities })) }));
}

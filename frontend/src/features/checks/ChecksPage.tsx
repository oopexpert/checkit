import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { fetchCheckStructure, fetchChecks, type CheckRecord, type CheckStructure } from '../../api/checks';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatDateTime } from '../../lib/formatDate';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';

export interface ChecksDeps {
  client: string;
  canonicalClient: string;
  membership: MemberClientState;
  role?: 'MANAGER' | 'INSPECTOR';
  load?(client: string): Promise<{ checks: CheckRecord[] }>;
  loadStructure?(client: string, check: string): Promise<CheckStructure>;
}

export function ChecksPage() {
  const { routeClient, canonicalClient, membership, role } = useMemberClient();
  return <Checks deps={{ client: routeClient, canonicalClient, membership, role, load: fetchChecks }} />;
}

/** Prüfungsliste für den aktuellen Mandanten. */
export function Checks({ deps }: { deps: ChecksDeps }) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { client, canonicalClient, membership } = deps;
  const role = deps.role;
  const clientName = canonicalClient || client;
  const params = new URLSearchParams(location.search);
  const selectedState = params.get('state') ?? '';
  const selectedProfile = params.get('profile') ?? '';
  const [checks, setChecks] = useState<CheckRecord[]>();
  const [resumeTargets, setResumeTargets] = useState<Record<string, { unit: string; item: string } | null>>({});
  const [failed, setFailed] = useState(false);
  const [loadKey, setLoadKey] = useState(0);
  const deletedCheckDate = typeof location.state === 'object' && location.state !== null && 'deletedCheckDate' in location.state
    ? String(location.state.deletedCheckDate) : undefined;
  const [deletionMarker] = useState(deletedCheckDate);
  const load = useRef(deps.load ?? fetchChecks);
  load.current = deps.load ?? fetchChecks;
  const loadStructure = useRef(deps.loadStructure ?? fetchCheckStructure);
  loadStructure.current = deps.loadStructure ?? fetchCheckStructure;
  useEffect(() => {
    if (membership !== 'member') return;
    let active = true;
    setChecks(undefined); setFailed(false);
    void load.current(clientName).then((result) => {
      const sorted = [...result.checks].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
      if (active) setChecks(sorted);
      const openChecks = sorted.filter((check) => check.state === 'OPEN');
      if (openChecks.length === 0) { if (active) setResumeTargets({}); return; }
      void Promise.all(openChecks.map(async (check) => {
        try {
          const structure = await loadStructure.current(clientName, check.check);
          const target = structure.units.flatMap((unit) => unit.items.map((item) => ({ unit: unit.name, item })))
            .find(({ item }) => item.ratings.some((rating) => rating.state === 'MISSING'));
          return [check.check, target ? { unit: target.unit, item: target.item.checkElementType } : null] as const;
        } catch { return [check.check, null] as const; }
      })).then((entries) => { if (active) setResumeTargets(Object.fromEntries(entries)); });
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [clientName, membership, loadKey]);
  useDocumentTitle('checks.documentTitle', { client: clientName });

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found') return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checks.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'member') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const clientPath = `/my-clients/${encodeURIComponent(clientName)}`;
  const visibleChecks = checks?.filter((check) => (!selectedState || check.state === selectedState)
    && (!selectedProfile || check.profile === selectedProfile));
  const updateFilter = (key: 'state' | 'profile', value: string) => {
    const next = new URLSearchParams(location.search);
    if (value) next.set(key, value); else next.delete(key);
    void navigate({ search: next.toString() ? `?${next.toString()}` : '' }, { replace: true });
  };
  return <section className="page">
    <BackLink to={clientPath}>{t('checks.back')}</BackLink>
    <p className="category-context">{clientName}</p>
    <PageHeading focusOnMount focusKey={clientName}>{t('checks.heading')}</PageHeading>
    <div className="clients-actions"><Link className="button users-create-link" to={`${clientPath}/checks/new`}>{t('checks.newAction')}</Link></div>
    {deletionMarker && <p role="status" aria-live="polite">{t('checks.deleted', { date: deletionMarker })}</p>}
    <section className="categories-results">
      {checks === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('checks.loading')}</p>}
      {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('checks.retry')}</button></div>}
      {checks && checks.length > 0 && <div className="checks-filters">
        <label>{t('checks.filter.state')}<select value={selectedState} onChange={(event) => updateFilter('state', event.target.value)}>
          <option value="">{t('checks.filter.all')}</option>
          <option value="OPEN">{t('checks.state.open')}</option>
          <option value="COMPLETED">{t('checks.state.completed')}</option>
        </select></label>
        <label>{t('checks.filter.profile')}<select value={selectedProfile} onChange={(event) => updateFilter('profile', event.target.value)}>
          <option value="">{t('checks.filter.all')}</option>
          {[...new Set(checks.map((check) => check.profile))].sort((a, b) => a.localeCompare(b, 'de')).map((profile) => <option key={profile} value={profile}>{profile}</option>)}
        </select></label>
      </div>}
      {checks?.length === 0 && <p role="status" aria-live="polite">{t('checks.empty')}</p>}
      {visibleChecks && checks && checks.length > 0 && visibleChecks.length === 0 && <div role="status" aria-live="polite">
        <p>{t('checks.filter.noResults')}</p>
        <button className="button button--secondary" type="button" onClick={() => navigate({ search: '' }, { replace: true })}>{t('checks.filter.reset')}</button>
      </div>}
      {visibleChecks && visibleChecks.length > 0 && checks && <>
        <p className="list-count">{selectedState || selectedProfile
          ? t('checks.filteredCount', { count: visibleChecks.length, total: checks.length })
          : t('checks.count', { count: checks.length })}</p>
        <ul className="checks-list">
          {visibleChecks.map((check) => <li className="checks-list__item" key={check.check}>
             <Link to={`${clientPath}/checks/${encodeURIComponent(check.check)}`} aria-label={t('checks.open', { profile: check.profile, date: formatDateTime(check.createdAt, i18n.resolvedLanguage) })}>
              <span className="checks-list__profile">{check.profile}</span>
              <span>{t('checks.version', { number: check.releaseNumber })}</span>
              <time dateTime={check.createdAt}>{formatDateTime(check.createdAt, i18n.resolvedLanguage)}</time>
              <span>{check.state === 'OPEN' ? t('checks.state.open') : t('checks.state.completed')}</span>
              {role === 'MANAGER' && check.createdBy && <span>{t('checks.creator', { name: check.createdBy })}</span>}
             </Link>
             {check.state === 'OPEN' && resumeTargets[check.check] && <Link className="checks-list__continue button button--secondary" to={`${clientPath}/checks/${encodeURIComponent(check.check)}/units/${encodeURIComponent(resumeTargets[check.check]!.unit)}/items/${encodeURIComponent(resumeTargets[check.check]!.item)}`}>{t('checks.overview.continue', { unit: resumeTargets[check.check]!.unit })}</Link>}
           </li>)}
        </ul>
      </>}
    </section>
  </section>;
}

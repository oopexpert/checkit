import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchMyClient } from '../../api/myClients';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { AssignmentPanel } from './AssignmentPanel';
import { useInspectorAssignmentData } from './useInspectorAssignmentData';

type MembershipState = 'loading' | 'manager' | 'forbidden' | 'not-found' | 'failed';

export function InspectorsPage() {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const { client: routeClient = '' } = useParams();
  const [membership, setMembership] = useState<MembershipState>('loading');
  const [canonicalClient, setCanonicalClient] = useState(routeClient);
  const [checkedRouteClient, setCheckedRouteClient] = useState('');
  useDocumentTitle('inspectors.documentTitle', { client: canonicalClient });

  useEffect(() => {
    let active = true;
    setMembership('loading');
    setCanonicalClient(routeClient);
    void fetchMyClient(routeClient).then((result) => {
      if (!active) return;
      setCanonicalClient(result.name);
      setCheckedRouteClient(routeClient);
      setMembership(result.role === 'MANAGER' ? 'manager' : 'forbidden');
    }).catch((error: unknown) => {
      if (!active) return;
      setCheckedRouteClient(routeClient);
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setMembership('not-found');
      else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setMembership('forbidden');
      else setMembership('failed');
    });
    return () => { active = false; };
  }, [routeClient]);

  const currentMembership = checkedRouteClient === routeClient ? membership : 'loading';
  if (currentMembership === 'forbidden') return <ForbiddenPage />;
  if (currentMembership === 'not-found') return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (currentMembership === 'failed') return <section className="page">
    <PageHeading focusOnMount>{translate('inspectors.heading', { client: canonicalClient })}</PageHeading>
    <ErrorNotice code="GENERIC" />
    <Link className="manager-back-link" to={`/my-clients/${encodeURIComponent(routeClient)}`}>{t('inspectors.back')}</Link>
  </section>;
  if (currentMembership === 'loading') return <section className="page"><p className="status-loading" role="status">{t('inspectors.loading')}</p></section>;
  return <InspectorAssignmentView clientName={canonicalClient} />;
}

function InspectorAssignmentView({ clientName }: { clientName: string }) {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const data = useInspectorAssignmentData(clientName);
  useDocumentTitle('inspectors.documentTitle', { client: data.list?.client.name ?? clientName });
  const canonicalClient = data.list?.client.name ?? clientName;

  if (data.notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (data.failed) return <section className="page">
    <PageHeading focusOnMount>{translate('inspectors.heading', { client: canonicalClient })}</PageHeading>
    <ErrorNotice code="GENERIC" />
    <button className="button button--secondary" type="button" onClick={data.reload}>{t('inspectors.retry')}</button>
    <Link className="manager-back-link" to={`/my-clients/${encodeURIComponent(canonicalClient)}`}>{t('inspectors.back')}</Link>
  </section>;

  const rolesByUsername = Object.fromEntries((data.list?.inspectors ?? []).map(({ username, role }) => [
    username, role === 'MANAGER' ? 'inspectors.managerRole' : 'inspectors.role',
  ])) as Record<string, 'inspectors.role' | 'inspectors.managerRole'>;
  const usernames = data.list?.inspectors.map(({ username }) => username) ?? [];

  return <section className="page">
    <PageHeading focusOnMount focusKey={canonicalClient}>{translate('inspectors.heading', { client: canonicalClient })}</PageHeading>
    {data.loading && <p className="status-loading" role="status" aria-live="polite">{t('inspectors.loading')}</p>}
    {data.list && <AssignmentPanel assignLabelKey="inspectors.assign" assignPendingKey="inspectors.assignPending"
      singularCountKey="inspectors.count_one" pluralCountKey="inspectors.count_other" countNounKey="inspectors.countNoun"
      roleNameKey="inspectors.role" userLabelKey="inspectors.user" emptyKey="inspectors.empty" emptyHintKey="inspectors.emptyHint"
      fieldErrorOverrides={{ ASSIGNMENT_ALREADY_EXISTS: 'assignment.errors.alreadyExists' }}
      unavailableMessageKey="inspectors.errors.userSelectionUnavailable"
       rolesByUsername={rolesByUsername} managerRoleHintKey="inspectors.managerRoleHint"
       canRevoke onRevoke={data.revoke} revokeRole="inspector"
       clientName={canonicalClient}
      usernames={usernames} candidates={data.candidates.filter((username) => !usernames.includes(username))}
      loading={data.loading} failed={data.candidatesFailed} onRetry={data.reload} onAssign={data.assign} />}
    <Link className="manager-back-link" to={`/my-clients/${encodeURIComponent(canonicalClient)}`}>{t('inspectors.back')}</Link>
  </section>;
}

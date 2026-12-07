import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useManagerClient } from '../clients/useManagerClient';
import { AssignmentPanel } from './AssignmentPanel';
import { useInspectorAssignmentData } from './useInspectorAssignmentData';

export function InspectorsPage() {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const { routeClient, canonicalClient, membership } = useManagerClient();
  useDocumentTitle('inspectors.documentTitle', { client: canonicalClient });
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found') return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page">
    <PageHeading focusOnMount>{translate('inspectors.heading', { client: canonicalClient })}</PageHeading>
    <ErrorNotice code="GENERIC" />
    <Link className="manager-back-link" to={`/my-clients/${encodeURIComponent(routeClient)}`}>{t('inspectors.back')}</Link>
  </section>;
  if (membership === 'loading') return <section className="page"><p className="status-loading" role="status">{t('inspectors.loading')}</p></section>;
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

  const rolesByUsername = Object.fromEntries((data.list?.inspectors ?? []).map(({ username, role, manager }) => [
    username, role === 'MANAGER' ? 'inspectors.managerRole'
      : manager ? 'inspectors.inspectorManagerRole' : 'inspectors.role',
  ])) as Record<string, 'inspectors.role' | 'inspectors.managerRole' | 'inspectors.inspectorManagerRole'>;
  const usernames = data.list?.inspectors.map(({ username }) => username) ?? [];
  const explicitlyAssigned = new Set((data.list?.inspectors ?? [])
    .filter(({ role }) => role === 'INSPECTOR').map(({ username }) => username.toLocaleLowerCase('de')));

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
       usernames={usernames} candidates={data.candidates.filter((username) => !explicitlyAssigned.has(username.toLocaleLowerCase('de')))}
      loading={data.loading} failed={data.candidatesFailed} onRetry={data.reload} onAssign={data.assign} />}
    <Link className="manager-back-link" to={`/my-clients/${encodeURIComponent(canonicalClient)}`}>{t('inspectors.back')}</Link>
  </section>;
}

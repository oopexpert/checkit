import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { AssignmentPanel } from './AssignmentPanel';
import { useAssignmentData } from './useAssignmentData';

export function ManagersPage() {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const { client: routeClient = '' } = useParams();
  const clientName = routeClient;
  const data = useAssignmentData(clientName);
  const canonicalClientName = data.list?.client.name ?? clientName;
  useDocumentTitle('managers.documentTitle', { client: canonicalClientName });

  if (data.notFound) return <ClientNotFound backTo="/clients" />;
  if (data.failed) return <section className="page">
    <BackLink to="/clients">{t('clients.backToList')}</BackLink>
    <PageHeading focusOnMount>{translate('managers.heading', { client: clientName })}</PageHeading>
    <ErrorNotice code="GENERIC" />
    <button className="button button--secondary" type="button" onClick={data.reload}>{t('managers.retry')}</button>
  </section>;

  return <section className="page">
    <BackLink to="/clients">{t('clients.backToList')}</BackLink>
    <PageHeading focusOnMount focusKey={canonicalClientName}>{translate('managers.heading', { client: canonicalClientName })}</PageHeading>
    {data.loading && <p className="status-loading" role="status" aria-live="polite">{t('managers.loading')}</p>}
    {data.list && <AssignmentPanel assignLabelKey="managers.assign" assignPendingKey="managers.assignPending"
      singularCountKey="managers.manager_one" pluralCountKey="managers.manager_other" roleNameKey="managers.role"
      usernames={data.list.managers.map(({ username }) => username)}
      candidates={data.candidates.filter((username) => !data.list?.managers.some((manager) => manager.username === username))}
      loading={data.loading} failed={data.candidatesFailed} onRetry={data.reload} onAssign={data.assign}
      canRevoke onRevoke={data.revoke} clientName={canonicalClientName} />}
  </section>;
}

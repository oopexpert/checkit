import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router';
import { BackLink } from '../../components/BackLink';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { AssignmentPanel } from './AssignmentPanel';
import { useAssociateAssignmentData, type AssociateAssignmentBackend } from './useAssociateAssignmentData';

export function AssociatesPage({ deps = {} }: { deps?: { backend?: AssociateAssignmentBackend; clientName?: string } }) {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const { client: routeClient = deps.clientName ?? '' } = useParams();
  const data = useAssociateAssignmentData(routeClient, deps.backend);
  const clientName = data.list?.client.name ?? routeClient;
  useDocumentTitle('associates.documentTitle', { client: clientName });

  if (data.notFound) return <ClientNotFound backTo="/clients" />;
  if (data.failed) return <section className="page">
    <BackLink to="/clients">{t('clients.backToList')}</BackLink>
    <PageHeading focusOnMount>{translate('associates.heading', { client: clientName })}</PageHeading>
    <ErrorNotice code="GENERIC" />
    <button className="button button--secondary" type="button" onClick={data.reload}>{t('associates.retry')}</button>
  </section>;

  return <section className="page">
    <BackLink to="/clients">{t('clients.backToList')}</BackLink>
    <PageHeading focusOnMount focusKey={clientName}>{translate('associates.heading', { client: clientName })}</PageHeading>
    <p className="form-hint">{t('associates.managerHelp')}</p>
    {data.loading && <p className="status-loading" role="status" aria-live="polite">{t('associates.loading')}</p>}
    {data.list && <AssignmentPanel assignLabelKey="associates.assign" assignPendingKey="associates.assignPending"
      singularCountKey="associates.count_one" pluralCountKey="associates.count_other" roleNameKey="associates.role"
      userLabelKey="associates.user"
      emptyKey="associates.empty" emptyHintKey="associates.emptyHint"
      usernames={data.list.associates.map(({ username }) => username)}
      candidates={data.candidates.filter((username) => !data.list?.associates.some((associate) => associate.username === username))}
      loading={data.loading} failed={data.candidatesFailed} onRetry={data.reload} onAssign={data.assign}
      canRevoke revokeRole="associate" onRevoke={data.revoke} clientName={clientName} />}
  </section>;
}

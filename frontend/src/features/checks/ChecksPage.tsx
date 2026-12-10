import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';

export interface ChecksDeps {
  client: string;
  canonicalClient: string;
  membership: MemberClientState;
}

export function ChecksPage() {
  const { routeClient, canonicalClient, membership } = useMemberClient();
  return <Checks deps={{ client: routeClient, canonicalClient, membership }} />;
}

/** Rumpf des Bereichs „Prüfungen“; die Liste der Prüfungen folgt mit US-4.9. */
export function Checks({ deps }: { deps: ChecksDeps }) {
  const { t } = useTranslation();
  const { client, canonicalClient, membership } = deps;
  const clientName = canonicalClient || client;
  useDocumentTitle('checks.documentTitle', { client: clientName });

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found') return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checks.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'member') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const clientPath = `/my-clients/${encodeURIComponent(clientName)}`;
  return <section className="page">
    <p className="category-context">{clientName}</p>
    <PageHeading focusOnMount focusKey={clientName}>{t('checks.heading')}</PageHeading>
    <div className="clients-actions"><Link className="button users-create-link" to={`${clientPath}/checks/new`}>{t('checks.newAction')}</Link></div>
    <section className="categories-results">
      <p role="status" aria-live="polite">{t('checks.empty')}</p>
    </section>
    <Link className="manager-back-link" to={clientPath}>{t('checks.back')}</Link>
  </section>;
}

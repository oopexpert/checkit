import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchMyClient, type MyClient } from '../../api/myClients';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { areasForRole, clientAreas } from './clientAreas';

export function ClientOverviewPage() {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string) => string;
  const { client: routeClient = '' } = useParams();
  const [client, setClient] = useState<MyClient>();
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  useDocumentTitle('clientOverview.documentTitle', { client: client?.name ?? routeClient });

  useEffect(() => {
    let active = true;
    setClient(undefined);
    setFailed(false);
    setNotFound(false);
    void fetchMyClient(routeClient).then((result) => { if (active) setClient(result); }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setNotFound(true);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [routeClient, reloadKey]);

  if (notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (failed) return <section className="page"><PageHeading focusOnMount>{routeClient}</PageHeading>
    <ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('myClients.retry')}</button>
  </section>;
  if (!client) return <section className="page"><p className="status-loading" role="status">{t('clientOverview.loading')}</p></section>;

  const areas = areasForRole(clientAreas, client.role);
  return <section className="page">
    <BackLink to="/my-clients">{t('myClients.heading')}</BackLink>
    <PageHeading focusOnMount focusKey={client.name}>{client.name}</PageHeading>
    <p className="client-overview-role">{t(client.role === 'MANAGER' ? 'myClients.manager' : 'myClients.inspector')}</p>
    {areas.length === 0
      ? <p role="status">{t(client.role === 'INSPECTOR' ? 'clientOverview.noInspectorAreas' : 'clientOverview.noAreas')}</p>
      : <nav className="client-areas" aria-label={t('clientOverview.areas')}>
        {areas.map((area) => <Link key={area.key} to={`/my-clients/${encodeURIComponent(client.name)}/${area.path}`}>{translate(area.titleKey)}</Link>)}
      </nav>}
  </section>;
}

import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { fetchMyClients, type MyClient } from '../../api/myClients';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function MyClientsPage() {
  const { t } = useTranslation();
  const [clients, setClients] = useState<MyClient[]>();
  const [failed, setFailed] = useState(false);
  useDocumentTitle('myClients.documentTitle');

  const load = useCallback(() => {
    setFailed(false);
    setClients(undefined);
    void fetchMyClients().then((result) => setClients(result.clients)).catch(() => setFailed(true));
  }, []);
  useEffect(() => { load(); }, [load]);

  return <section className="page">
    <PageHeading focusOnMount>{t('myClients.heading')}</PageHeading>
    <section className="my-clients-results">
      {clients === undefined && !failed && <p className="status-loading" role="status">{t('myClients.loading')}</p>}
      {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={load}>{t('myClients.retry')}</button></div>}
      {clients && clients.length === 0 && <p role="status">{t('myClients.empty')}</p>}
      {clients && clients.length > 0 && <>
        <p className="clients-count" aria-live="polite">{clients.length === 1 ? t('myClients.count_one', { count: clients.length }) : t('myClients.count_other', { count: clients.length })}</p>
        <div className="users-table-scroll" role="region" aria-label={t('myClients.tableRegion')} tabIndex={0 // NOSONAR typescript:S6845 Scrollbereich muss fuer Tastaturbedienung fokussierbar sein
        }>
          <table className="users-table my-clients-table">
            <thead><tr><th scope="col">{t('clients.name')}</th><th scope="col">{t('myClients.role')}</th></tr></thead>
            <tbody>{clients.map((client) => <tr key={client.name}>
              <td className="clients-name"><Link to={`/my-clients/${encodeURIComponent(client.name)}`}>{client.name}</Link></td>
              <td>{t(client.role === 'MANAGER' ? 'myClients.manager' : 'myClients.inspector')}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </>}
    </section>
  </section>;
}

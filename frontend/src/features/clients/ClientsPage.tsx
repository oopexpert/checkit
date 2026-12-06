import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { fetchClients, type ClientSummary } from '../../api/clients';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export function ClientsPage() {
  const { t } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const [clients, setClients] = useState<ClientSummary[]>();
  const [failed, setFailed] = useState(false);
  const [newName, setNewName] = useState(() => typeof location.state === 'object' && location.state !== null && 'newlyCreated' in location.state
    ? String(location.state.newlyCreated) : undefined);
  const [focusHeading, setFocusHeading] = useState(!newName);
  const newCellRef = useRef<HTMLTableCellElement>(null);
  useDocumentTitle('clients.documentTitle');

  const load = () => {
    setFailed(false);
    setClients(undefined);
    void fetchClients().then((result) => setClients(result.clients)).catch(() => setFailed(true));
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!newName) return;
    navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null });
  }, [location.hash, location.pathname, location.search, navigate, newName]);
  useEffect(() => {
    if (!newName) return;
    if (failed || (clients && !clients.some((client) => client.name === newName))) {
      setFocusHeading(true);
      return;
    }
    if (clients?.some((client) => client.name === newName)) newCellRef.current?.focus();
  }, [clients, failed, newName]);

  const clearNewMarker = () => setNewName(undefined);

  return <section className="page">
    <div>
      <PageHeading focusOnMount={focusHeading}>{t('clients.heading')}</PageHeading>
      <div className="clients-actions"><Link className="button users-create-link" to="/clients/new" onClick={clearNewMarker}>{t('clients.create')}</Link></div>
      <section className="clients-results">
        {clients === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('clients.loading')}</p>}
        {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => { clearNewMarker(); load(); }}>{t('clients.retry')}</button></div>}
        {clients && clients.length === 0 && <div role="status" aria-live="polite"><p>{t('clients.empty')}</p>
          <Link className="button users-create-link" to="/clients/new" onClick={clearNewMarker}>{t('clients.create')}</Link>
        </div>}
        {clients && clients.length > 0 && <>
          <p className="clients-count" aria-live="polite">{clients.length === 1 ? t('clients.count_one', { count: clients.length }) : t('clients.count_other', { count: clients.length })}</p>
          <div className="users-table-scroll" role="region" aria-label={t('clients.tableRegion')} tabIndex={0}>
            <table className="users-table">
              <thead><tr><th scope="col">{t('clients.name')}</th></tr></thead>
              <tbody>{clients.map((client) => {
                const isNew = client.name === newName;
                return <tr key={client.name}>
                  <td ref={isNew ? newCellRef : undefined} className="clients-name" tabIndex={isNew ? -1 : undefined}
                    aria-label={isNew ? `${client.name} ${t('clients.newlyCreated')}` : undefined}>
                    {client.name}{isNew && <span className="users-new"> {t('clients.newlyCreated')}</span>}
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        </>}
      </section>
    </div>
  </section>;
}

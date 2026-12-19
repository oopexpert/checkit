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
  const [resultMarker, setResultMarker] = useState<{ name: string; label: 'clients.newlyCreated' | 'clients.renamed' } | undefined>(() => {
    if (typeof location.state !== 'object' || location.state === null) return undefined;
    if ('newlyCreated' in location.state) return { name: String(location.state.newlyCreated), label: 'clients.newlyCreated' };
    if ('renamed' in location.state) return { name: String(location.state.renamed), label: 'clients.renamed' };
    return undefined;
  });
  const [focusHeading, setFocusHeading] = useState(!resultMarker);
  const resultCellRef = useRef<HTMLTableCellElement>(null);
  useDocumentTitle('clients.documentTitle');

  const load = () => {
    setFailed(false);
    setClients(undefined);
    void fetchClients().then((result) => setClients(result.clients)).catch(() => setFailed(true));
  };

  useEffect(() => { load(); }, []);
  useEffect(() => {
    if (!resultMarker) return;
    void navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null });
  }, [location.hash, location.pathname, location.search, navigate, resultMarker]);
  useEffect(() => {
    if (!resultMarker) return;
    if (failed || (clients && !clients.some((client) => client.name === resultMarker.name))) {
      setFocusHeading(true);
      return;
    }
    if (clients?.some((client) => client.name === resultMarker.name)) {
      setFocusHeading(false);
      resultCellRef.current?.focus();
    }
  }, [clients, failed, resultMarker]);

  const clearNewMarker = () => setResultMarker(undefined);

  return <section className="page">
    <div>
      <PageHeading focusOnMount={focusHeading}>{t('clients.heading')}</PageHeading>
      <div className="clients-actions"><Link className="button users-create-link" to="/clients/new" onClick={clearNewMarker}>{t('clients.create')}</Link></div>
      <section className="clients-results">
        {clients === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('clients.loading')}</p>}
        {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => { clearNewMarker(); load(); }}>{t('clients.retry')}</button></div>}
        {clients && clients.length === 0 && <div role="status" aria-live="polite"><p>{t('clients.empty')}</p></div>}
        {clients && clients.length > 0 && <>
          <p className="clients-count" aria-live="polite">{clients.length === 1 ? t('clients.count_one', { count: clients.length }) : t('clients.count_other', { count: clients.length })}</p>
          <div className="users-table-scroll" role="region" aria-label={t('clients.tableRegion')} tabIndex={0 // NOSONAR typescript:S6845 Scrollbereich muss fuer Tastaturbedienung fokussierbar sein
          }>
            <table className="users-table">
               <thead><tr><th scope="col">{t('clients.name')}</th><th scope="col">{t('clients.actions')}</th></tr></thead>
              <tbody>{clients.map((client) => {
                const hasMarker = client.name === resultMarker?.name;
                return <tr key={client.name}>
                  <td ref={hasMarker ? resultCellRef : undefined} className="clients-name" tabIndex={hasMarker ? -1 : undefined}
                    aria-label={hasMarker && resultMarker ? `${client.name} ${resultMarker.label === 'clients.renamed' ? t('clients.renamed') : t('clients.newlyCreated')}` : undefined}>
                    {client.name}{hasMarker && resultMarker && <span className="users-new"> {t(resultMarker.label)}</span>}
                  </td>
                  <td className="clients-actions-cell">
                    <Link className="clients-rename-link" to={`/clients/${encodeURIComponent(client.name)}/managers`}
                      aria-label={t('clients.managersAccessible', { name: client.name })} onClick={clearNewMarker}>{t('clients.managers')}</Link>
                    <Link className="clients-rename-link" to={`/clients/${encodeURIComponent(client.name)}/associates`}
                      aria-label={t('clients.associatesAccessible', { name: client.name })} onClick={clearNewMarker}>{t('clients.associates')}</Link>
                    <Link className="clients-rename-link" to={`/clients/${encodeURIComponent(client.name)}/rename`}
                      aria-label={t('clients.renameAccessible', { name: client.name })} onClick={clearNewMarker}>{t('clients.rename')}</Link>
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

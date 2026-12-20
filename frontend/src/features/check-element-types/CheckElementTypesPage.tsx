import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCheckElementTypes, type CheckElementTypeSummary } from '../../api/checkElementTypes';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { compareText } from '../../i18n/textCompare';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';

export interface CheckElementTypesDeps { client: string; canonicalClient: string; membership: import('../clients/useManagerClient').ManagerClientState;
  load(client: string): Promise<{ client: { name: string }; checkElementTypes: CheckElementTypeSummary[] }>;
  initialMarker?: string; markerKind?: 'created' | 'changed'; clearMarker(): void }

export function CheckElementTypesPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const location = useLocation(); const navigate = useNavigate();
  const initialMarker = typeof location.state === 'object' && location.state !== null && 'newlyCreated' in location.state
    ? String(location.state.newlyCreated) : typeof location.state === 'object' && location.state !== null && 'changed' in location.state
      ? String(location.state.changed) : undefined;
  const [markerKind] = useState<'created' | 'changed'>(() => typeof location.state === 'object' && location.state !== null && 'changed' in location.state ? 'changed' : 'created');
  const clearMarker = useCallback(() => navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null }),
    [location.hash, location.pathname, location.search, navigate]);
  return <CheckElementTypes deps={{ client: routeClient, canonicalClient, membership, load: fetchCheckElementTypes, initialMarker, markerKind, clearMarker }} />;
}

export function CheckElementTypes({ deps }: { deps: CheckElementTypesDeps }) {
  const { t, i18n } = useTranslation(); const language = i18n.resolvedLanguage ?? i18n.language; const { client, canonicalClient, membership } = deps;
  const [values, setValues] = useState<CheckElementTypeSummary[]>(); const [clientName, setClientName] = useState(canonicalClient);
  const [failed, setFailed] = useState(false); const [notFound, setNotFound] = useState(false); const [reload, setReload] = useState(0);
  const [marker] = useState(deps.initialMarker); const [markerKind] = useState(deps.markerKind ?? 'created'); const [headingFocused, setHeadingFocused] = useState(!marker);
  const [fallback, setFallback] = useState(false); const markerCell = useRef<HTMLTableCellElement>(null);
  const load = useRef(deps.load); load.current = deps.load; useDocumentTitle('checkElementTypes.documentTitle', { client: clientName });
  useEffect(() => { if (!marker || membership !== 'manager') return; deps.clearMarker(); }, [deps.clearMarker, marker, membership]);
  useEffect(() => {
    if (membership !== 'manager') return; let active = true; setValues(undefined); setFailed(false); setNotFound(false);
    void load.current(canonicalClient || client).then((result) => { if (!active) return; setClientName(result.client.name);
      setValues([...result.checkElementTypes].sort((a, b) => compareText(a.name, b.name, language, { sensitivity: 'base' }))); })
      .catch((error: unknown) => { if (!active) return; if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setNotFound(true); else setFailed(true); });
    return () => { active = false; };
  }, [canonicalClient, client, language, membership, reload]);
  useEffect(() => {
    if (!marker || membership !== 'manager') return;
    if (failed || notFound || (values && !values.some(({ name }) => name === marker))) { setHeadingFocused(true); setFallback(true); return; }
    if (values?.some(({ name }) => name === marker)) { setHeadingFocused(false); requestAnimationFrame(() => markerCell.current?.focus()); }
  }, [failed, marker, membership, notFound, values]);
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checkElementTypes.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership === 'loading') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;
  const path = `/my-clients/${encodeURIComponent(canonicalClient)}`;
  return <section className="page"><BackLink to={path}>{t('categories.back')}</BackLink><p className="category-context">{clientName}</p>
    <PageHeading focusOnMount={headingFocused || fallback}>{t('checkElementTypes.heading')}</PageHeading>
    <div className="clients-actions"><Link className="button users-create-link" to={`${path}/check-element-types/new`}>{t('checkElementTypes.create')}</Link></div>
    {values === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('checkElementTypes.loading')}</p>}
    {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReload((n) => n + 1)}>{t('checkElementTypes.retry')}</button></div>}
    {values && values.length === 0 && <p role="status" aria-live="polite">{t('checkElementTypes.empty')} {t('checkElementTypes.emptyHint')}</p>}
    {values && values.length > 0 && <><p className="clients-count" aria-live="polite">{t(values.length === 1 ? 'checkElementTypes.count_one' : 'checkElementTypes.count_other', { count: values.length })}</p>
      <div className="users-table-scroll" role="region" aria-label={t('checkElementTypes.tableRegion')} tabIndex={0 // NOSONAR typescript:S6845 Scrollbereich muss fuer Tastaturbedienung fokussierbar sein
      }><table className="users-table categories-table check-element-types-table">
        <thead><tr><th scope="col">{t('checkElementTypes.name')}</th><th scope="col">{t('checkElementTypes.unit')}</th><th scope="col"><span className="visually-hidden">{t('clients.actions')}</span></th></tr></thead><tbody>
          {values.map(({ name, unit }) => { const isMarker = name === marker; const markerText = markerKind === 'changed' ? t('checkElementTypes.changed') : t('checkElementTypes.newlyCreated');
            const editPath = `${path}/check-element-types/${encodeURIComponent(name)}/edit`;
            return <tr key={name}><td ref={isMarker ? markerCell : undefined} tabIndex={isMarker ? -1 : undefined}
              className="clients-name" aria-label={isMarker ? `${name} ${markerText}` : undefined}>{name}{isMarker && <span className="users-new"> {markerText}</span>}</td>
            <td>{unit ?? <span aria-label={t('checkElementTypes.withoutUnit')}>–</span>}</td>
            <td><Link to={editPath} aria-label={t('checkElementTypes.editAccessName', { name })}>{t('checkElementTypes.edit')}</Link></td></tr>; })}
        </tbody></table></div></>}
    </section>;
}

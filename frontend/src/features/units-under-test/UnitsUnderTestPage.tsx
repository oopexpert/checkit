import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchUnitsUnderTest, type UnitUnderTestSummary } from '../../api/unitsUnderTest';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { compareText, toLowerCaseFor } from '../../i18n/textCompare';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';

export interface UnitsUnderTestDeps { client: string; canonicalClient: string; membership: import('../clients/useManagerClient').ManagerClientState;
  load(client: string): Promise<{ client: { name: string }; unitsUnderTest: UnitUnderTestSummary[] }>;
  initialMarker?: string; markerKind?: 'created' | 'renamed'; clearMarker(): void }
export function UnitsUnderTestPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient(); const location = useLocation(); const navigate = useNavigate();
  const initialMarker = typeof location.state === 'object' && location.state !== null
    ? 'renamed' in location.state ? String(location.state.renamed)
      : 'newlyCreated' in location.state ? String(location.state.newlyCreated) : undefined
    : undefined;
  const [markerKind] = useState<'created' | 'renamed'>(() => typeof location.state === 'object' && location.state !== null && 'renamed' in location.state ? 'renamed' : 'created');
  const clearMarker = useCallback(() => navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null }),
    [location.hash, location.pathname, location.search, navigate]);
  return <UnitsUnderTest deps={{ client: routeClient, canonicalClient, membership, load: fetchUnitsUnderTest, initialMarker, markerKind, clearMarker }} />;
}
export function UnitsUnderTest({ deps }: { deps: UnitsUnderTestDeps }) {
  const { t, i18n } = useTranslation(); const language = i18n.resolvedLanguage ?? i18n.language; const { client, canonicalClient, membership } = deps;
  const [values, setValues] = useState<UnitUnderTestSummary[]>(); const [clientName, setClientName] = useState(canonicalClient);
  const [failed, setFailed] = useState(false); const [notFound, setNotFound] = useState(false); const [reload, setReload] = useState(0);
  const [marker] = useState(deps.initialMarker); const [headingFocused, setHeadingFocused] = useState(!marker); const [fallback, setFallback] = useState(false);
  const markerCell = useRef<HTMLTableCellElement>(null); const load = useRef(deps.load); load.current = deps.load;
  useDocumentTitle('unitsUnderTest.documentTitle', { client: clientName });
  useEffect(() => { if (marker && membership === 'manager') deps.clearMarker(); }, [deps.clearMarker, marker, membership]);
  useEffect(() => { if (membership !== 'manager') return; let active = true; setValues(undefined); setFailed(false); setNotFound(false);
    void load.current(canonicalClient || client).then((result) => { if (!active) return; setClientName(result.client.name);
      setValues([...result.unitsUnderTest].sort((a, b) => compareText(a.name, b.name, language, { sensitivity: 'base' }))); })
      .catch((error: unknown) => { if (!active) return; if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setNotFound(true); else setFailed(true); });
    return () => { active = false; }; }, [canonicalClient, client, language, membership, reload]);
  useEffect(() => { if (!marker || membership !== 'manager') return; const match = values?.find(({ name }) => toLowerCaseFor(name, language) === toLowerCaseFor(marker, language));
    if (failed || notFound || (values && !match)) { setHeadingFocused(true); setFallback(true); return; }
    if (match) { setHeadingFocused(false); requestAnimationFrame(() => markerCell.current?.focus()); }
  }, [failed, language, marker, membership, notFound, values]);
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('unitsUnderTest.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;
  const path = `/my-clients/${encodeURIComponent(canonicalClient)}`;
  return <main className="page"><BackLink to={path}>{t('categories.back')}</BackLink><p className="category-context">{clientName}</p>
    <PageHeading focusOnMount={headingFocused || fallback}>{t('unitsUnderTest.heading')}</PageHeading>
    <div className="clients-actions"><Link className="button users-create-link" to={`${path}/units-under-test/new`}>{t('unitsUnderTest.create')}</Link></div>
    {values === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('unitsUnderTest.loading')}</p>}
    {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReload((n) => n + 1)}>{t('unitsUnderTest.retry')}</button></div>}
    {values && values.length === 0 && <p role="status" aria-live="polite">{t('unitsUnderTest.empty')} {t('unitsUnderTest.emptyHint')}</p>}
    {values && values.length > 0 && <><p className="clients-count" aria-live="polite">{t(values.length === 1 ? 'unitsUnderTest.count_one' : 'unitsUnderTest.count_other', { count: values.length })}</p>
      <div className="users-table-scroll" role="region" aria-label={t('unitsUnderTest.tableRegion')} tabIndex={0 // NOSONAR typescript:S6845 Scrollbereich muss fuer Tastaturbedienung fokussierbar sein
      }><table className="users-table categories-table">
         <thead><tr><th scope="col">{t('unitsUnderTest.name')}</th><th scope="col"><span className="visually-hidden">{t('unitsUnderTest.actions')}</span></th><th scope="col">{t('unitsUnderTest.category')}</th></tr></thead><tbody>
          {values.map(({ name, category }) => { const isMarker = marker !== undefined && toLowerCaseFor(name, language) === toLowerCaseFor(marker, language); return <tr key={name}>
              <td ref={isMarker ? markerCell : undefined} tabIndex={isMarker ? -1 : undefined} className="clients-name"
                 aria-label={isMarker ? `${name} ${t(deps.markerKind === 'renamed' ? 'unitsUnderTest.renamed' : 'unitsUnderTest.newlyCreated')}` : undefined}><Link to={`/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test/${encodeURIComponent(name)}`}>{name}</Link>{isMarker && <span className="users-new"> {t(deps.markerKind === 'renamed' ? 'unitsUnderTest.renamed' : 'unitsUnderTest.newlyCreated')}</span>}</td>
             <td><Link to={`/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test/${encodeURIComponent(name)}/rename`}
               aria-label={t('unitsUnderTest.renameAccessName', { name })}>{t('unitsUnderTest.rename')}</Link></td><td>{category}</td></tr>; })}
        </tbody></table></div></>}
    </main>;
}

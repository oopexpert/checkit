import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCategories, type CategorySummary } from '../../api/categories';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { compareText } from '../../i18n/textCompare';
import { useManagerClient } from '../clients/useManagerClient';

export type CategoryMembership = 'loading' | 'manager' | 'forbidden' | 'not-found' | 'failed';
export interface CategoriesDeps {
  client: string;
  membership: CategoryMembership;
  canonicalClient: string;
  loadCategories(client: string): Promise<{ client: { name: string }; categories: CategorySummary[] }>;
  initialMarker?: string;
  markerKind?: 'created' | 'renamed';
  clearMarker(): void;
}

export function CategoriesPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const location = useLocation();
  const navigate = useNavigate();
  const initialMarker = typeof location.state === 'object' && location.state !== null && 'newlyCreated' in location.state
    ? String(location.state.newlyCreated) : typeof location.state === 'object' && location.state !== null && 'renamed' in location.state
      ? String(location.state.renamed) : undefined;
  // Die Art des Markers wird nur beim Oeffnen gelesen: clearMarker loescht den Router-State sofort, danach
  // wuerde eine Ableitung bei jedem Rendern faelschlich auf 'created' zurueckfallen.
  const [markerKind] = useState<'created' | 'renamed'>(() => typeof location.state === 'object' && location.state !== null && 'renamed' in location.state ? 'renamed' : 'created');
  const clearMarker = useCallback(() => navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null }),
    [location.hash, location.pathname, location.search, navigate]);
  return <Categories deps={{ client: routeClient, membership, canonicalClient, loadCategories: fetchCategories, initialMarker, markerKind, clearMarker }} />;
}

export function Categories({ deps }: { deps: CategoriesDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { client, canonicalClient, membership } = deps;
  const [categories, setCategories] = useState<CategorySummary[]>();
  const [clientName, setClientName] = useState(canonicalClient);
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [markerName, setMarkerName] = useState<string | undefined>(deps.initialMarker);
  const [headingFocused, setHeadingFocused] = useState(!markerName);
  const newCell = useRef<HTMLTableCellElement>(null);
  const [fallbackFocus, setFallbackFocus] = useState(false);
  const loadCategories = useRef(deps.loadCategories);
  loadCategories.current = deps.loadCategories;
  useDocumentTitle('categories.documentTitle', { client: clientName });

  const clearMarker = deps.clearMarker;
  useEffect(() => {
    if (membership !== 'manager') return;
    let active = true;
    setCategories(undefined); setFailed(false); setNotFound(false);
    void loadCategories.current(canonicalClient || client).then((result) => {
      if (!active) return;
      setClientName(result.client.name);
      setCategories([...result.categories].sort((a, b) => compareText(a.name, b.name, language, { sensitivity: 'base' })));
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setNotFound(true);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [canonicalClient, client, language, membership, reloadKey]);

  useEffect(() => {
    if (!markerName || membership !== 'manager') return;
    clearMarker();
  }, [clearMarker, markerName, membership]);
  useEffect(() => {
    if (!markerName || membership !== 'manager') return;
    if (failed || notFound || (categories && !categories.some(({ name }) => name === markerName))) {
      setHeadingFocused(true);
      setFallbackFocus(true);
      return;
    }
    if (categories?.some(({ name }) => name === markerName)) {
      setHeadingFocused(false);
      requestAnimationFrame(() => {
        if (newCell.current) newCell.current.focus();
        else setFallbackFocus(true);
      });
    }
  }, [categories, failed, markerName, membership, notFound]);

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('categories.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership === 'loading') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const createPath = `/my-clients/${encodeURIComponent(canonicalClient)}/categories/new`;
  const overviewPath = `/my-clients/${encodeURIComponent(canonicalClient)}`;
  return <section className="page">
    <BackLink to={overviewPath}>{t('categories.back')}</BackLink>
    <p className="category-context">{clientName}</p>
    <PageHeading focusOnMount={headingFocused || fallbackFocus} focusKey={clientName}>{t('categories.heading')}</PageHeading>
    <div className="clients-actions"><Link className="button users-create-link" to={createPath} onClick={() => setMarkerName(undefined)}>{t('categories.create')}</Link></div>
    <section className="categories-results">
      {categories === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('categories.loading')}</p>}
      {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('categories.retry')}</button></div>}
      {categories && categories.length === 0 && <p role="status" aria-live="polite">{t('categories.empty')} {t('categories.emptyHint')}</p>}
      {categories && categories.length > 0 && <>
        <p className="clients-count" aria-live="polite">{categories.length === 1 ? t('categories.count_one', { count: categories.length }) : t('categories.count_other', { count: categories.length })}</p>
        <div className="users-table-scroll" role="region" aria-label={t('categories.tableRegion')} tabIndex={0 // NOSONAR typescript:S6845 Scrollbereich muss fuer Tastaturbedienung fokussierbar sein
        }>
          <table className="users-table categories-table"><thead><tr><th scope="col">{t('categories.name')}</th><th scope="col"><span className="visually-hidden">{t('categories.actions')}</span></th></tr></thead>
            <tbody>{categories.map(({ name }) => {
              const isNew = name === markerName;
              const renamePath = `/my-clients/${encodeURIComponent(canonicalClient)}/categories/${encodeURIComponent(name)}/rename`;
              return <tr key={name}><td ref={isNew ? newCell : undefined} className="clients-name" tabIndex={isNew ? -1 : undefined}
                aria-label={isNew ? `${name} ${t(deps.markerKind === 'renamed' ? 'categories.renamed' : 'categories.newlyCreated')}` : undefined}><Link to={`/my-clients/${encodeURIComponent(canonicalClient)}/categories/${encodeURIComponent(name)}`} onClick={() => setMarkerName(undefined)}>{name}</Link>{isNew && <span className="users-new"> {t(deps.markerKind === 'renamed' ? 'categories.renamed' : 'categories.newlyCreated')}</span>}</td>
                <td><Link to={renamePath} aria-label={t('categories.renameAccessName', { name })}>{t('categories.rename')}</Link></td></tr>;
            })}</tbody>
          </table>
        </div>
      </>}
    </section>
  </section>;
}

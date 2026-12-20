import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { deleteCategory } from '../../api/categories';
import { assignCategoryType, deleteCategoryType, fetchCategoryTypes, updateCategoryTypeImportance, type CategoryTypesList } from '../../api/categoryTypes';
import { fetchCheckElementTypes, type CheckElementTypeSummary } from '../../api/checkElementTypes';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { compareText } from '../../i18n/textCompare';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import { CategoryTypesSection, type CategoryTypesSectionDeps } from './CategoryTypesSection';

type Membership = import('./CategoriesPage').CategoryMembership;

export interface CategoryDetailDeps extends Omit<CategoryTypesSectionDeps, 'clientName' | 'categoryName' | 'assignments' | 'types' | 'typePath' | 'onChanged' | 'onReload'> {
  client: string;
  canonicalClient: string;
  membership: Membership;
  category: string;
  load(client: string, category: string): Promise<CategoryTypesList>;
  loadTypes(client: string): Promise<{ client: { name: string }; checkElementTypes: CheckElementTypeSummary[] }>;
  deleteCategory(client: string, category: string): Promise<void>;
  onRename(): void;
  onBack(): void;
  onDeleted(): void;
  onGone(): void;
}

export function CategoryDetailPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const { category = '' } = useParams();
  const navigate = useNavigate();
  const base = `/my-clients/${encodeURIComponent(canonicalClient)}/categories`;
  return <CategoryDetail deps={{ client: routeClient, canonicalClient, membership, category,
    load: fetchCategoryTypes, loadTypes: fetchCheckElementTypes, assign: assignCategoryType, updateImportance: updateCategoryTypeImportance, remove: deleteCategoryType,
    deleteCategory, onRename: () => navigate(`${base}/${encodeURIComponent(category)}/rename`), onBack: () => navigate(base),
    onDeleted: () => navigate(base, { replace: true }), onGone: () => window.location.reload() }} />;
}

export function CategoryDetail({ deps }: { deps: CategoryDetailDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { client, canonicalClient, membership, category } = deps;
  const [detail, setDetail] = useState<CategoryTypesList>();
  const [types, setTypes] = useState<CheckElementTypeSummary[]>([]);
  const [clientName, setClientName] = useState(canonicalClient);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadRef = useRef(deps.load);
  const loadTypesRef = useRef(deps.loadTypes);
  loadRef.current = deps.load;
  loadTypesRef.current = deps.loadTypes;
  useDocumentTitle('categories.detailDocumentTitle', { category: detail?.category.name ?? category, client: clientName });

  useEffect(() => {
    if (membership !== 'manager') return;
    let active = true;
    setLoading(true); setFailed(false); setNotFound(false); setClientNotFound(false); setDetail(undefined);
    void Promise.all([loadRef.current(canonicalClient || client, category), loadTypesRef.current(canonicalClient || client)])
      .then(([result, typeList]) => {
        if (!active) return;
        setDetail({ ...result, checkElementTypes: [...result.checkElementTypes].sort((a, b) => compareType(a, b, language)) });
        setTypes([...typeList.checkElementTypes].sort((a, b) => compareType(a, b, language)));
        setClientName(result.client.name);
      }).catch((error: unknown) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 404 && error.code === 'CATEGORY_NOT_FOUND') setNotFound(true);
        else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
        else setFailed(true);
      }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canonicalClient, category, client, language, membership, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/categories`;
  if (notFound) return <section className="page"><BackLink to={listPath}>{t('categories.detailBackToList')}</BackLink><PageHeading focusOnMount>{t('categories.notFound')}</PageHeading></section>;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('categories.detailHeading', { category })}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const categoryName = detail?.category.name ?? category;
  const typePath = `/my-clients/${encodeURIComponent(canonicalClient)}/check-element-types`;
  const heading = t('categories.detailHeading', { category: categoryName });
  return <section className="page">
    <BackLink to={listPath} onClick={(event) => { event.preventDefault(); deps.onBack(); }}>{t('categories.detailBackToList')}</BackLink>
    {detail && <p className="category-context">{clientName}</p>}
    <div className="detail-head">
      <PageHeading focusOnMount focusKey={categoryName}>{heading}</PageHeading>
      {detail && <Link className="button button--secondary" to={`${listPath}/${encodeURIComponent(categoryName)}/rename`}>{t('categories.rename')}</Link>}
    </div>
    {loading && <p className="status-loading" role="status" aria-live="polite">{t('categories.detail.loading')}</p>}
    {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={reload}>{t('categories.retry')}</button></div>}
    {detail && <>
      <CategoryTypesSection deps={{ ...deps, clientName, categoryName, assignments: detail.checkElementTypes, types, onChanged: (assignments) => setDetail((current) => current ? { ...current, checkElementTypes: [...assignments].sort((a, b) => compareType(a, b, language)) } : current), onReload: reload, typePath }} />
      <DeleteEntityAction name={categoryName} labels={{ action: 'categories.delete.action', accessible: 'categories.delete.accessible',
        title: 'categories.delete.title', cancel: 'categories.cancel', confirm: 'categories.delete.confirm', pending: 'categories.delete.pending', notFound: 'categories.delete.notFound' }}
        description={detail.checkElementTypes.length === 0 ? t('categories.delete.description')
          : t('categories.delete.descriptionWithCount', { count: detail.checkElementTypes.length })}
        remove={() => deps.deleteCategory(canonicalClient || client, category)} onDeleted={deps.onDeleted} onGone={deps.onGone}
         blockedCode="CATEGORY_IN_USE" inUse={{ intro: 'categories.delete.inUse.intro', hint: 'categories.delete.inUse.hint' }}
         inUseByKind={{ UNIT_UNDER_TEST: { intro: 'categories.delete.inUse.intro' }, PROFILE: { intro: 'categories.delete.inUse.profiles.intro', hint: 'categories.delete.inUse.profiles.hint' } }} />
    </>}
  </section>;
}

function compareType(a: { name: string }, b: { name: string }, language: string | undefined): number {
  return compareText(a.name, b.name, language, { sensitivity: 'base' });
}

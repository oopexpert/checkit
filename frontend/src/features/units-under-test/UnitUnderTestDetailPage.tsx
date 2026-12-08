import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { createCheckElement, deleteCheckElement, fetchCheckElementTypes, fetchCheckElements, updateCheckElementMaxValue, type CheckElement, type CheckElementsList } from '../../api/checkElements';
import type { CategoryTypeAssignment } from '../../api/categoryTypes';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import { CheckElementsSection } from './CheckElementsSection';

export interface UnitUnderTestDetailDeps {
  client: string; canonicalClient: string; membership: import('../clients/useManagerClient').ManagerClientState; unit: string;
  load(client: string, unit: string): Promise<CheckElementsList>;
  loadTypes(client: string, category: string): Promise<CategoryTypeAssignment[]>;
  create(client: string, unit: string, type: string, maxValue: number | null): Promise<CheckElement>;
  updateMaxValue(client: string, unit: string, type: string, maxValue: number | null, version: number): Promise<CheckElement>;
  remove(client: string, unit: string, type: string): Promise<void>;
  onRename(): void; onBack(): void;
}

export function UnitUnderTestDetailPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const { unit = '' } = useParams();
  const navigate = useNavigate();
  const base = `/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`;
  return <UnitUnderTestDetail deps={{ client: routeClient, canonicalClient, membership, unit,
    load: fetchCheckElements, loadTypes: fetchCheckElementTypes, create: createCheckElement,
    updateMaxValue: updateCheckElementMaxValue, remove: deleteCheckElement,
    onRename: () => navigate(`${base}/${encodeURIComponent(unit)}/rename`), onBack: () => navigate(base) }} />;
}

export function UnitUnderTestDetail({ deps }: { deps: UnitUnderTestDetailDeps }) {
  const { t } = useTranslation();
  const { client, canonicalClient, membership, unit } = deps;
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof deps.load>>>();
  const [clientName, setClientName] = useState(canonicalClient);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadRef = useRef(deps.load);
  loadRef.current = deps.load;
  useDocumentTitle('unitsUnderTest.detailDocumentTitle', { unit: detail?.unitUnderTest.name ?? unit, client: clientName });

  useEffect(() => {
    if (membership !== 'manager') return;
    let active = true;
    setLoading(true); setFailed(false); setNotFound(false); setClientNotFound(false); setDetail(undefined);
    void loadRef.current(canonicalClient || client, unit).then((result) => {
      if (!active) return;
      setDetail({ ...result, checkElements: [...result.checkElements].sort((a, b) => a.checkElementType.localeCompare(b.checkElementType, 'de', { sensitivity: 'base' })) });
      setClientName(result.client.name);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'UNIT_UNDER_TEST_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else setFailed(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canonicalClient, client, membership, reloadKey, unit]);

  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`;
  const heading = t('unitsUnderTest.detailHeading', { unit: detail?.unitUnderTest.name ?? unit });
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page"><PageHeading focusOnMount>{t('unitsUnderTest.notFound')}</PageHeading><Link to={listPath}>{t('unitsUnderTest.backToList')}</Link></section>;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{heading}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const categoryName = detail?.unitUnderTest.category.name ?? '';
  const categoryPath = `/my-clients/${encodeURIComponent(canonicalClient)}/categories/${encodeURIComponent(categoryName)}`;
  return <section className="page">
    {detail && <p className="category-context">{clientName}</p>}
    <PageHeading focusOnMount focusKey={detail?.unitUnderTest.name ?? unit}>{heading}</PageHeading>
    {loading && <p className="status-loading" role="status" aria-live="polite">{t('unitsUnderTest.detail.loading')}</p>}
    {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('unitsUnderTest.reload')}</button></div>}
    {detail && <>
      <p className="unit-under-test-category">{t('unitsUnderTest.detail.category')} <Link to={categoryPath}>{categoryName}</Link></p>
      <div className="clients-actions"><Link className="button button--secondary users-create-link" to={`${listPath}/${encodeURIComponent(detail.unitUnderTest.name)}/rename`} onClick={(event) => { event.preventDefault(); deps.onRename(); }}>{t('unitsUnderTest.rename')}</Link></div>
      <CheckElementsSection deps={{ ...deps, detail, onChanged: (checkElements) => setDetail((current) => current ? { ...current, checkElements: [...checkElements].sort((a, b) => a.checkElementType.localeCompare(b.checkElementType, 'de', { sensitivity: 'base' })) } : current), onReload: () => setReloadKey((key) => key + 1), categoryPath }} />
    </>}
    <Link className="manager-back-link" to={listPath} onClick={(event) => { event.preventDefault(); deps.onBack(); }}>{t('unitsUnderTest.detailBackToList')}</Link>
  </section>;
}

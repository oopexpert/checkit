import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { createCheckElement, deleteCheckElement, fetchCheckElementTypes, fetchCheckElements, updateCheckElementDefaultQuantity, type CheckElement, type CheckElementsList } from '../../api/checkElements';
import { deleteUnitUnderTest } from '../../api/unitsUnderTest';
import type { CategoryTypeAssignment } from '../../api/categoryTypes';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { compareText } from '../../i18n/textCompare';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import { CheckElementsSection } from './CheckElementsSection';

export interface UnitUnderTestDetailDeps {
  client: string; canonicalClient: string; membership: import('../clients/useManagerClient').ManagerClientState; unit: string;
  load(client: string, unit: string): Promise<CheckElementsList>;
  loadTypes(client: string, category: string): Promise<CategoryTypeAssignment[]>;
  create(client: string, unit: string, type: string, defaultQuantity: number | null): Promise<CheckElement>;
  updateDefaultQuantity(client: string, unit: string, type: string, defaultQuantity: number | null, version: number): Promise<CheckElement>;
  remove(client: string, unit: string, type: string): Promise<void>;
  deleteUnit(client: string, unit: string): Promise<void>;
  onRename(): void; onBack(): void; onDeleted(): void; onGone(): void;
}

export function UnitUnderTestDetailPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const { unit = '' } = useParams();
  const navigate = useNavigate();
  const base = `/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`;
  return <UnitUnderTestDetail deps={{ client: routeClient, canonicalClient, membership, unit,
    load: fetchCheckElements, loadTypes: fetchCheckElementTypes, create: createCheckElement,
    updateDefaultQuantity: updateCheckElementDefaultQuantity, remove: deleteCheckElement, deleteUnit: deleteUnitUnderTest,
    onRename: () => navigate(`${base}/${encodeURIComponent(unit)}/rename`), onBack: () => navigate(base),
    onDeleted: () => navigate(base, { replace: true }), onGone: () => undefined }} />;
}

export function UnitUnderTestDetail({ deps }: { deps: UnitUnderTestDetailDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { client, canonicalClient, membership, unit } = deps;
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof deps.load>>>();
  const [clientName, setClientName] = useState(canonicalClient);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [typesSettled, setTypesSettled] = useState(false);
  const loadRef = useRef(deps.load);
  loadRef.current = deps.load;
  useDocumentTitle('unitsUnderTest.detailDocumentTitle', { unit: detail?.unitUnderTest.name ?? unit, client: clientName });

  useEffect(() => {
    if (membership !== 'manager') return;
    let active = true;
    setLoading(true); setFailed(false); setNotFound(false); setClientNotFound(false); setDetail(undefined); setTypesSettled(false);
    void loadRef.current(canonicalClient || client, unit).then((result) => {
      if (!active) return;
      setDetail({ ...result, checkElements: [...result.checkElements].sort((a, b) => compareText(a.checkElementType, b.checkElementType, language, { sensitivity: 'base' })) });
      setClientName(result.client.name);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'UNIT_UNDER_TEST_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else setFailed(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canonicalClient, client, language, membership, reloadKey, unit]);

  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`;
  const onGone = () => deps.onGone();
  const heading = t('unitsUnderTest.detailHeading', { unit: detail?.unitUnderTest.name ?? unit });
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page"><BackLink to={listPath}>{t('unitsUnderTest.backToList')}</BackLink><PageHeading focusOnMount>{t('unitsUnderTest.notFound')}</PageHeading></section>;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{heading}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const categoryName = detail?.unitUnderTest.category.name ?? '';
  const categoryPath = `/my-clients/${encodeURIComponent(canonicalClient)}/categories/${encodeURIComponent(categoryName)}`;
  return <section className="page">
    <BackLink to={listPath} onClick={(event) => { event.preventDefault(); deps.onBack(); }}>{t('unitsUnderTest.detailBackToList')}</BackLink>
    {detail && <p className="category-context">{clientName}</p>}
    <div className="detail-head">
      <PageHeading focusOnMount focusKey={detail?.unitUnderTest.name ?? unit}>{heading}</PageHeading>
      {detail && <Link className="button button--secondary" to={`${listPath}/${encodeURIComponent(detail.unitUnderTest.name)}/rename`} onClick={(event) => { event.preventDefault(); deps.onRename(); }}>{t('unitsUnderTest.rename')}</Link>}
    </div>
    {loading && <p className="status-loading" role="status" aria-live="polite">{t('unitsUnderTest.detail.loading')}</p>}
    {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('unitsUnderTest.reload')}</button></div>}
    {detail && <>
      <p className="unit-under-test-category">{t('unitsUnderTest.detail.category')} <Link to={categoryPath}>{categoryName}</Link></p>
      <CheckElementsSection deps={{ ...deps, detail, onChanged: (checkElements) => setDetail((current) => current ? { ...current, checkElements: [...checkElements].sort((a, b) => compareText(a.checkElementType, b.checkElementType, language, { sensitivity: 'base' })) } : current), onReload: () => setReloadKey((key) => key + 1), categoryPath, onSettled: () => setTypesSettled(true) }} />
      {typesSettled && <DeleteEntityAction name={detail.unitUnderTest.name} labels={{ action: 'unitsUnderTest.delete.action', accessible: 'unitsUnderTest.delete.accessible',
        title: 'unitsUnderTest.delete.title', cancel: 'unitsUnderTest.cancel', confirm: 'unitsUnderTest.delete.confirm', pending: 'unitsUnderTest.delete.pending', notFound: 'unitsUnderTest.delete.notFound' }}
        description={detail.checkElements.length === 0 ? t('unitsUnderTest.delete.description')
          : t(detail.checkElements.length === 1 ? 'unitsUnderTest.delete.descriptionWithCount_one' : 'unitsUnderTest.delete.descriptionWithCount_other', { count: detail.checkElements.length })}
        remove={() => deps.deleteUnit(canonicalClient || client, unit)} onDeleted={deps.onDeleted} onGone={onGone} />}
    </>}
  </section>;
}

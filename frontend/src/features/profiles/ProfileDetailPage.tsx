import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { createQualityElementType, fetchQualityElementTypes } from '../../api/qualityElementTypes';
import { createQualityElement, deleteQualityElement, fetchQualityElements, type QualityElementMatrix as MatrixData } from '../../api/qualityElements';
import { fetchProfile, type ProfileSummary } from '../../api/profiles';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import { QualityElementTypesSection, type QualityElementTypesSectionDeps } from './QualityElementTypesSection';
import { QualityElementMatrix } from './QualityElementMatrix';

type Membership = import('../clients/useManagerClient').ManagerClientState;
export interface ProfileDetailDeps extends Omit<QualityElementTypesSectionDeps, 'types' | 'loading' | 'failed' | 'retry' | 'onChanged' | 'onGone'> {
  canonicalClient: string;
  membership: Membership;
  loadProfile(client: string, profile: string): Promise<ProfileSummary>;
  loadMatrix(client: string, profile: string): Promise<MatrixData>;
  setElement(client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<unknown>;
  removeElement(client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<void>;
  onGone(): void;
  renamedType?: string;
  clearRenameMarker?(): void;
}

export function ProfileDetailPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const { profile = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [renamedType] = useState(() => typeof location.state === 'object' && location.state !== null && 'renamedType' in location.state ? String(location.state.renamedType) : undefined);
  const clearRenameMarker = useCallback(() => navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null }), [location.hash, location.pathname, location.search, navigate]);
  const loadMatrix = useCallback((client: string, profileName: string) => fetchQualityElements(client, profileName), []);
  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/profiles`;
  const gone = useCallback(() => navigate(listPath, { replace: true }), [listPath, navigate]);
  return <ProfileDetail deps={{ client: canonicalClient || routeClient, canonicalClient, membership, profile,
    load: fetchQualityElementTypes, create: createQualityElementType,
    loadProfile: fetchProfile, loadMatrix, setElement: createQualityElement, removeElement: deleteQualityElement,
    onGone: gone, renamedType, clearRenameMarker }} />;
}

export function ProfileDetail({ deps }: { deps: ProfileDetailDeps }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [detail, setDetail] = useState<ProfileSummary>();
  const [types, setTypes] = useState<QualityElementTypesSectionDeps['types']>();
  const [matrix, setMatrix] = useState<MatrixData>();
  const [typesLoading, setTypesLoading] = useState(true);
  const [typesFailed, setTypesFailed] = useState(false);
  const [matrixLoading, setMatrixLoading] = useState(true);
  const [matrixFailed, setMatrixFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadProfileRef = useRef(deps.loadProfile);
  const loadTypesRef = useRef(deps.load);
  const loadMatrixRef = useRef(deps.loadMatrix);
  loadProfileRef.current = deps.loadProfile;
  loadTypesRef.current = deps.load;
  loadMatrixRef.current = deps.loadMatrix;
  const profileName = detail?.name ?? deps.profile;
  const listPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/profiles`;
  useDocumentTitle('profiles.detail.documentTitle', { profile: profileName, client: deps.canonicalClient });

  useEffect(() => {
    if (deps.membership !== 'manager') return;
    let active = true;
    setDetail(undefined); setTypes(undefined); setMatrix(undefined); setTypesLoading(true); setMatrixLoading(true); setTypesFailed(false); setMatrixFailed(false);
    setNotFound(false); setClientNotFound(false); setForbidden(false); setFailed(false);
    void loadProfileRef.current(deps.canonicalClient || deps.client, deps.profile).then((value) => {
      if (active) setDetail(value);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'PROFILE_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else if (error instanceof ApiError && error.status === 403 && ['FORBIDDEN', 'PASSWORD_CHANGE_REQUIRED'].includes(error.code)) setForbidden(true);
      else setFailed(true);
    });
    void loadTypesRef.current(deps.canonicalClient || deps.client, deps.profile).then((result) => {
      if (!active) return;
      setTypes(sortTypes(result.qualityElementTypes));
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'PROFILE_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else if (error instanceof ApiError && error.status === 403 && ['FORBIDDEN', 'PASSWORD_CHANGE_REQUIRED'].includes(error.code)) setForbidden(true);
      else setTypesFailed(true);
    }).finally(() => { if (active) setTypesLoading(false); });
    void loadMatrixRef.current(deps.canonicalClient || deps.client, deps.profile).then((value) => {
      if (active) setMatrix(value);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && ['PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) setNotFound(true);
      else if (error instanceof ApiError && error.status === 403 && ['FORBIDDEN', 'PASSWORD_CHANGE_REQUIRED'].includes(error.code)) setForbidden(true);
      else setMatrixFailed(true);
    }).finally(() => { if (active) setMatrixLoading(false); });
    return () => { active = false; };
  }, [deps.canonicalClient, deps.client, deps.membership, deps.profile, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);
  const selectedCount = matrix?.categories.reduce((count, category) => count + category.rows.reduce((sum, row) => sum + row.selected.length, 0), 0);
  const selectedTab = new URLSearchParams(location.search).get('tab') === 'quality-elements' ? 'quality-elements' : 'quality-element-types';
  const selectTab = (tab: 'quality-element-types' | 'quality-elements') => navigate({ pathname: location.pathname, search: tab === 'quality-elements' ? '?tab=quality-elements' : '' });
  const onTabKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tab = event.key === 'Home' || event.key === 'ArrowLeft' && selectedTab === 'quality-elements'
      || event.key === 'ArrowRight' && selectedTab === 'quality-element-types' ? 'quality-element-types' : 'quality-elements';
    selectTab(tab);
    requestAnimationFrame(() => document.getElementById(tab === 'quality-elements' ? 'profile-tab-elements' : 'profile-tab-types')?.focus());
  };
  useEffect(() => {
    const tab = new URLSearchParams(location.search).get('tab');
    if (location.search && tab !== 'quality-elements' && tab !== 'quality-element-types') {
      navigate({ pathname: location.pathname, search: '' }, { replace: true });
    }
  }, [location.pathname, location.search, navigate]);
  if (deps.membership === 'forbidden' || forbidden) return <ForbiddenPage />;
  if (deps.membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page"><PageHeading focusOnMount>{t('profiles.notFound')}</PageHeading><Link to={listPath}>{t('profiles.detail.backToList')}</Link></section>;
  if (deps.membership === 'failed' || failed) return <section className="page"><PageHeading focusOnMount>{t('profiles.detail.heading', { profile: profileName })}</PageHeading><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={reload}>{t('profiles.retry')}</button></section>;
  if (deps.membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  return <section className="page profile-detail">
    <PageHeading focusOnMount focusKey={profileName}>{t('profiles.detail.heading', { profile: profileName })}</PageHeading>
    {detail && <div className="clients-actions"><Link className="button button--secondary users-create-link" to={`${listPath}/${encodeURIComponent(profileName)}/rename`}>{t('profiles.detail.rename')}</Link></div>}
    {detail && <>
      <div role="tablist" aria-label={t('profiles.detail.tabsLabel')} className="profile-detail__tabs" onKeyDownCapture={onTabKeyDown}>
        <button id="profile-tab-types" role="tab" type="button" aria-selected={selectedTab === 'quality-element-types'} aria-controls="profile-panel-types" tabIndex={selectedTab === 'quality-element-types' ? 0 : -1}
          onClick={() => selectTab('quality-element-types')}>{typesLoading || typesFailed || types === undefined ? t('profiles.detail.typesTabLabel') : t('profiles.detail.typesTab', { count: types.length })}</button>
        <button id="profile-tab-elements" role="tab" type="button" aria-selected={selectedTab === 'quality-elements'} aria-controls="profile-panel-elements" tabIndex={selectedTab === 'quality-elements' ? 0 : -1}
          onClick={() => selectTab('quality-elements')}>{selectedCount === undefined ? t('profiles.detail.elementsTabLabel') : t('profiles.detail.elementsTab', { count: selectedCount })}</button>
      </div>
      <section id="profile-panel-types" role="tabpanel" aria-labelledby="profile-tab-types" hidden={selectedTab !== 'quality-element-types'}>
        <QualityElementTypesSection deps={{ ...deps, types, loading: typesLoading, failed: typesFailed, hideHeading: true,
          retry: reload, onChanged: (next) => {
            setTypes(next);
            setMatrix((current) => current ? { ...current, qualityElementTypes: next.map(({ name }) => name).sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' })) } : current);
          }, onGone: () => setNotFound(true), renamedType: deps.renamedType, clearRenameMarker: deps.clearRenameMarker }} />
      </section>
      <section id="profile-panel-elements" role="tabpanel" aria-labelledby="profile-tab-elements" hidden={selectedTab !== 'quality-elements'}>
        <QualityElementMatrix deps={{ client: deps.canonicalClient || deps.client, profile: deps.profile, data: matrix, loading: matrixLoading, failed: matrixFailed,
          retry: () => { void refreshMatrix(); }, reload: refreshMatrix, onReloaded: setMatrix, set: deps.setElement, remove: deps.removeElement,
          onChanged: (categoryName, rowName, column, selected) => setMatrix((current) => current ? { ...current, categories: current.categories.map((category) => category.name !== categoryName ? category : {
            ...category, rows: category.rows.map((row) => row.checkElementType !== rowName ? row : {
              ...row, selected: selected ? [...row.selected, column].sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' })) : row.selected.filter((name) => name !== column),
            }),
          }) } : current),
          onGone: () => setNotFound(true), onForbidden: () => setForbidden(true), onChooseTypes: () => {
            selectTab('quality-element-types');
            requestAnimationFrame(() => document.getElementById('profile-tab-types')?.focus());
          } }} />
      </section>
    </>}
    {!detail && !failed && <p className="status-loading" role="status">{t('profiles.detail.loading')}</p>}
    <Link className="manager-back-link" to={listPath}>{t('profiles.detail.backToList')}</Link>
  </section>;

  async function refreshMatrix() {
    setMatrixLoading(true); setMatrixFailed(false);
    try {
      const current = await deps.loadMatrix(deps.canonicalClient || deps.client, deps.profile);
      setMatrix(current);
      return current;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && ['PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) setNotFound(true);
      else if (error instanceof ApiError && error.status === 403 && ['FORBIDDEN', 'PASSWORD_CHANGE_REQUIRED'].includes(error.code)) setForbidden(true);
      else setMatrixFailed(true);
      throw error;
    } finally { setMatrixLoading(false); }
  }
}

function sortTypes(items: NonNullable<QualityElementTypesSectionDeps['types']>) {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
}

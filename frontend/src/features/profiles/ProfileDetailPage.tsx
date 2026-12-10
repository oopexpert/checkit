import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { createQualityElementType, deleteQualityElementType, fetchQualityElementTypes } from '../../api/qualityElementTypes';
import { createQualityElement, deleteQualityElement, fetchQualityElements, type QualityElementMatrix as MatrixData } from '../../api/qualityElements';
import { deleteProfile, fetchProfile, type ProfileSummary } from '../../api/profiles';
import { fetchCurrentProfileRelease, releaseProfile } from '../../api/profileReleases';
import { fetchRequiredRatings, type RequiredRatings } from '../../api/requiredRatings';
import { ClientNotFound } from '../../components/ClientNotFound';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import { QualityElementTypesSection, type QualityElementTypesSectionDeps } from './QualityElementTypesSection';
import { QualityElementMatrix } from './QualityElementMatrix';
import { ProfileReleaseSection, type ProfileReleaseSectionDeps } from './ProfileReleaseSection';
import { isRequiredRatingsForbidden, isRequiredRatingsGone, RequiredRatingsPanel } from './RequiredRatingsPanel';

type Membership = import('../clients/useManagerClient').ManagerClientState;
export interface ProfileDetailDeps extends Omit<QualityElementTypesSectionDeps, 'types' | 'loading' | 'failed' | 'retry' | 'onChanged' | 'onGone'> {
  canonicalClient: string;
  membership: Membership;
  loadProfile(client: string, profile: string): Promise<ProfileSummary>;
  loadMatrix(client: string, profile: string): Promise<MatrixData>;
  loadRequiredRatings(client: string, profile: string): Promise<RequiredRatings>;
  deleteProfile(client: string, profile: string): Promise<void>;
  loadRelease?(client: string, profile: string): ReturnType<ProfileReleaseSectionDeps['load']>;
  releaseProfile?(client: string, profile: string, changeToken: string): ReturnType<ProfileReleaseSectionDeps['release']>;
  onDeleted(): void;
  onDeleteGone(): void;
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
    remove: deleteQualityElementType,
    loadProfile: fetchProfile, loadMatrix, setElement: createQualityElement, removeElement: deleteQualityElement,
    loadRequiredRatings: fetchRequiredRatings, deleteProfile,
    loadRelease: fetchCurrentProfileRelease, releaseProfile,
    onDeleted: () => navigate(listPath, { replace: true }),
    onDeleteGone: () => window.location.reload(),
    onGone: gone, renamedType, clearRenameMarker }} />;
}

export function ProfileDetail({ deps }: { deps: ProfileDetailDeps }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [detail, setDetail] = useState<ProfileSummary>();
  const [releaseCount, setReleaseCount] = useState<number | null>(null);
  const [types, setTypes] = useState<QualityElementTypesSectionDeps['types']>();
  const [matrix, setMatrix] = useState<MatrixData>();
  const [requiredRatings, setRequiredRatings] = useState<RequiredRatings>();
  const [requiredRatingsLoading, setRequiredRatingsLoading] = useState(false);
  const [requiredRatingsFailed, setRequiredRatingsFailed] = useState(false);
  const [requiredRatingsRetryKey, setRequiredRatingsRetryKey] = useState(0);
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
  const loadRequiredRatingsRef = useRef(deps.loadRequiredRatings);
  loadProfileRef.current = deps.loadProfile;
  loadTypesRef.current = deps.load;
  loadMatrixRef.current = deps.loadMatrix;
  loadRequiredRatingsRef.current = deps.loadRequiredRatings;
  const profileName = detail?.name ?? deps.profile;
  const listPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/profiles`;
  useDocumentTitle('profiles.detail.documentTitle', { profile: profileName, client: deps.canonicalClient });

  useEffect(() => {
    if (deps.membership !== 'manager') return;
    let active = true;
    setDetail(undefined); setReleaseCount(null); setTypes(undefined); setMatrix(undefined); setTypesLoading(true); setMatrixLoading(true); setTypesFailed(false); setMatrixFailed(false);
    setNotFound(false); setClientNotFound(false); setForbidden(false); setFailed(false);
    void loadProfileRef.current(deps.canonicalClient || deps.client, deps.profile).then((value) => {
      if (active) {
        setDetail(value);
        setReleaseCount(value.currentReleaseNumber ?? null);
      }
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
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const deletionDescription = deletionConsequences(types?.length, selectedCount, releaseCount ?? 0, translate);
  const selectedTab = parseTab(location.search);
  const selectTab = (tab: ProfileTab) => navigate({ pathname: location.pathname, search: tab === 'quality-element-types' ? '' : `?tab=${tab}` });
  const onTabKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const currentIndex = profileTabs.indexOf(selectedTab);
    const tab = event.key === 'Home' ? profileTabs[0] : event.key === 'End' ? profileTabs[profileTabs.length - 1]
      : profileTabs[(currentIndex + (event.key === 'ArrowRight' ? 1 : profileTabs.length - 1)) % profileTabs.length];
    selectTab(tab);
    requestAnimationFrame(() => document.getElementById(tabIds[tab])?.focus());
  };
  useEffect(() => {
    const tab = new URLSearchParams(location.search).get('tab');
    if (location.search && !profileTabs.includes(tab as ProfileTab)) {
      navigate({ pathname: location.pathname, search: '' }, { replace: true });
    }
  }, [location.pathname, location.search, navigate]);
  useEffect(() => {
    if (selectedTab !== 'required-ratings' || !detail) return;
    let active = true;
    setRequiredRatings(undefined); setRequiredRatingsLoading(true); setRequiredRatingsFailed(false);
    void loadRequiredRatingsRef.current(deps.canonicalClient || deps.client, deps.profile).then((result) => {
      if (active) setRequiredRatings(result);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else if (isRequiredRatingsGone(error)) setNotFound(true);
      else if (isRequiredRatingsForbidden(error)) setForbidden(true);
      else setRequiredRatingsFailed(true);
    }).finally(() => { if (active) setRequiredRatingsLoading(false); });
    return () => { active = false; };
  }, [deps.canonicalClient, deps.client, deps.profile, detail, selectedTab, requiredRatingsRetryKey]);
  if (deps.membership === 'forbidden' || forbidden) return <ForbiddenPage />;
  if (deps.membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page"><PageHeading focusOnMount>{t('profiles.notFound')}</PageHeading><Link to={listPath}>{t('profiles.detail.backToList')}</Link></section>;
  if (deps.membership === 'failed' || failed) return <section className="page"><PageHeading focusOnMount>{t('profiles.detail.heading', { profile: profileName })}</PageHeading><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={reload}>{t('profiles.retry')}</button></section>;
  if (deps.membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  return <section className="page profile-detail">
    <PageHeading focusOnMount focusKey={profileName}>{t('profiles.detail.heading', { profile: profileName })}</PageHeading>
    {detail && <div className="clients-actions"><Link className="button button--secondary users-create-link" to={`${listPath}/${encodeURIComponent(profileName)}/rename`}>{t('profiles.detail.rename')}</Link></div>}
    {detail && <>
      <ProfileReleaseSection deps={{ client: deps.canonicalClient || deps.client, profile: deps.profile,
        load: deps.loadRelease ?? fetchCurrentProfileRelease, release: deps.releaseProfile ?? releaseProfile,
         onGone: () => setNotFound(true), onClientGone: () => setClientNotFound(true),
         onReleaseNumberChanged: setReleaseCount }} />
      <div role="tablist" aria-label={t('profiles.detail.tabsLabel')} className="profile-detail__tabs" onKeyDownCapture={onTabKeyDown}>
        <button id="profile-tab-types" role="tab" type="button" aria-selected={selectedTab === 'quality-element-types'} aria-controls="profile-panel-types" tabIndex={selectedTab === 'quality-element-types' ? 0 : -1}
          onClick={() => selectTab('quality-element-types')}>{typesLoading || typesFailed || types === undefined ? t('profiles.detail.typesTabLabel') : t('profiles.detail.typesTab', { count: types.length })}</button>
        <button id="profile-tab-elements" role="tab" type="button" aria-selected={selectedTab === 'quality-elements'} aria-controls="profile-panel-elements" tabIndex={selectedTab === 'quality-elements' ? 0 : -1}
          onClick={() => selectTab('quality-elements')}>{selectedCount === undefined ? t('profiles.detail.elementsTabLabel') : t('profiles.detail.elementsTab', { count: selectedCount })}</button>
        <button id="profile-tab-required-ratings" role="tab" type="button" aria-selected={selectedTab === 'required-ratings'} aria-controls="profile-panel-required-ratings" tabIndex={selectedTab === 'required-ratings' ? 0 : -1}
          onClick={() => selectTab('required-ratings')}>{t('profiles.detail.requiredRatingsTab')}</button>
      </div>
      <section id="profile-panel-types" role="tabpanel" aria-labelledby="profile-tab-types" hidden={selectedTab !== 'quality-element-types'}>
        <QualityElementTypesSection deps={{ ...deps, types, loading: typesLoading, failed: typesFailed, hideHeading: true,
           retry: reload, onChanged: (next) => {
             setTypes(next);
             setMatrix((current) => current ? { ...current, qualityElementTypes: next.map(({ name }) => name).sort((a, b) => a.localeCompare(b, 'de', { sensitivity: 'base' })) } : current);
           }, onGone: reload, renamedType: deps.renamedType, clearRenameMarker: deps.clearRenameMarker }} />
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
      <section id="profile-panel-required-ratings" role="tabpanel" aria-labelledby="profile-tab-required-ratings" hidden={selectedTab !== 'required-ratings'}>
        <RequiredRatingsPanel deps={{ data: requiredRatings, loading: requiredRatingsLoading, failed: requiredRatingsFailed,
          hasQualityElements: matrixLoading || matrixFailed || Boolean(matrix?.categories.some((category) => category.rows.some((row) => row.selected.length > 0))),
          retry: () => setRequiredRatingsRetryKey((key) => key + 1), onChooseElements: () => {
            selectTab('quality-elements');
            requestAnimationFrame(() => document.getElementById('profile-tab-elements')?.focus());
          } }} />
      </section>
    </>}
    {detail && <DeleteEntityAction name={profileName}
      labels={{ action: 'profiles.delete.action', accessible: 'profiles.delete.accessible', title: 'profiles.delete.title',
        cancel: 'profiles.delete.cancel', confirm: 'profiles.delete.confirm', pending: 'profiles.delete.pending', notFound: 'profiles.delete.notFound' }}
      description={deletionDescription}
      remove={() => deps.deleteProfile(deps.canonicalClient || deps.client, deps.profile)}
      onDeleted={deps.onDeleted} onGone={deps.onDeleteGone} />}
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

type ProfileTab = 'quality-element-types' | 'quality-elements' | 'required-ratings';
const profileTabs: ProfileTab[] = ['quality-element-types', 'quality-elements', 'required-ratings'];
const tabIds: Record<ProfileTab, string> = {
  'quality-element-types': 'profile-tab-types',
  'quality-elements': 'profile-tab-elements',
  'required-ratings': 'profile-tab-required-ratings',
};

function parseTab(search: string): ProfileTab {
  const tab = new URLSearchParams(search).get('tab');
  return profileTabs.includes(tab as ProfileTab) ? tab as ProfileTab : 'quality-element-types';
}

function sortTypes(items: NonNullable<QualityElementTypesSectionDeps['types']>) {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
}

function deletionConsequences(typeCount: number | undefined, elementCount: number | undefined, releaseCount: number,
  t: (key: string, options?: Record<string, string | number>) => string): string {
  const hasReleases = releaseCount > 0;
  const versions = hasReleases
    ? t(releaseCount === 1 ? 'profiles.delete.version_one' : 'profiles.delete.version_other', { count: releaseCount })
    : '';
  if (typeCount === undefined || elementCount === undefined) {
    return t(hasReleases ? 'profiles.delete.descriptionUnknownWithVersions' : 'profiles.delete.descriptionUnknown', { versions });
  }
  if (typeCount === 0 && elementCount === 0) {
    return t(hasReleases ? 'profiles.delete.descriptionVersionsOnly' : 'profiles.delete.descriptionEmpty', { versions });
  }
  if (typeCount === 0) {
    const key = hasReleases
      ? elementCount === 1 ? 'profiles.delete.descriptionElementsOnlyWithVersions_one' : 'profiles.delete.descriptionElementsOnlyWithVersions_other'
      : elementCount === 1 ? 'profiles.delete.descriptionElementsOnly_one' : 'profiles.delete.descriptionElementsOnly_other';
    return t(key, { count: elementCount, versions });
  }
  if (elementCount === 0) {
    const key = hasReleases
      ? typeCount === 1 ? 'profiles.delete.descriptionTypesOnlyWithVersions_one' : 'profiles.delete.descriptionTypesOnlyWithVersions_other'
      : typeCount === 1 ? 'profiles.delete.descriptionTypesOnly_one' : 'profiles.delete.descriptionTypesOnly_other';
    return t(key, { count: typeCount, versions });
  }
  return t(hasReleases ? 'profiles.delete.descriptionWithCountAndVersions' : 'profiles.delete.descriptionWithCount', {
    elements: t(elementCount === 1 ? 'profiles.delete.elements_one' : 'profiles.delete.elements_other', { count: elementCount }),
    types: t(typeCount === 1 ? 'profiles.delete.types_one' : 'profiles.delete.types_other', { count: typeCount }),
    versions,
  });
}

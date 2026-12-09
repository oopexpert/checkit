import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { createQualityElementType, fetchQualityElementTypes } from '../../api/qualityElementTypes';
import { fetchProfile, type ProfileSummary } from '../../api/profiles';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import { QualityElementTypesSection, type QualityElementTypesSectionDeps } from './QualityElementTypesSection';

type Membership = import('../clients/useManagerClient').ManagerClientState;
export interface ProfileDetailDeps extends Omit<QualityElementTypesSectionDeps, 'types' | 'loading' | 'failed' | 'retry' | 'onChanged' | 'onGone'> {
  canonicalClient: string;
  membership: Membership;
  loadProfile(client: string, profile: string): Promise<ProfileSummary>;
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
  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/profiles`;
  const gone = useCallback(() => navigate(listPath, { replace: true }), [listPath, navigate]);
  return <ProfileDetail deps={{ client: canonicalClient || routeClient, canonicalClient, membership, profile,
    load: fetchQualityElementTypes, create: createQualityElementType,
    loadProfile: fetchProfile, onGone: gone, renamedType, clearRenameMarker }} />;
}

export function ProfileDetail({ deps }: { deps: ProfileDetailDeps }) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState<ProfileSummary>();
  const [types, setTypes] = useState<QualityElementTypesSectionDeps['types']>();
  const [typesLoading, setTypesLoading] = useState(true);
  const [typesFailed, setTypesFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const loadProfileRef = useRef(deps.loadProfile);
  const loadTypesRef = useRef(deps.load);
  loadProfileRef.current = deps.loadProfile;
  loadTypesRef.current = deps.load;
  const profileName = detail?.name ?? deps.profile;
  const listPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/profiles`;
  useDocumentTitle('profiles.detail.documentTitle', { profile: profileName, client: deps.canonicalClient });

  useEffect(() => {
    if (deps.membership !== 'manager') return;
    let active = true;
    setDetail(undefined); setTypes(undefined); setTypesLoading(true); setTypesFailed(false);
    setNotFound(false); setClientNotFound(false); setForbidden(false); setFailed(false);
    void loadProfileRef.current(deps.canonicalClient || deps.client, deps.profile).then((value) => {
      if (active) setDetail(value);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'PROFILE_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setForbidden(true);
      else setFailed(true);
    });
    void loadTypesRef.current(deps.canonicalClient || deps.client, deps.profile).then((result) => {
      if (!active) return;
      setTypes(sortTypes(result.qualityElementTypes));
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'PROFILE_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setForbidden(true);
      else setTypesFailed(true);
    }).finally(() => { if (active) setTypesLoading(false); });
    return () => { active = false; };
  }, [deps.canonicalClient, deps.client, deps.membership, deps.profile, reloadKey]);

  const reload = () => setReloadKey((key) => key + 1);
  if (deps.membership === 'forbidden' || forbidden) return <ForbiddenPage />;
  if (deps.membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page"><PageHeading focusOnMount>{t('profiles.notFound')}</PageHeading><Link to={listPath}>{t('profiles.detail.backToList')}</Link></section>;
  if (deps.membership === 'failed' || failed) return <section className="page"><PageHeading focusOnMount>{t('profiles.detail.heading', { profile: profileName })}</PageHeading><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={reload}>{t('profiles.retry')}</button></section>;
  if (deps.membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  return <section className="page profile-detail">
    <PageHeading focusOnMount focusKey={profileName}>{t('profiles.detail.heading', { profile: profileName })}</PageHeading>
    {detail && <div className="clients-actions"><Link className="button button--secondary users-create-link" to={`${listPath}/${encodeURIComponent(profileName)}/rename`}>{t('profiles.detail.rename')}</Link></div>}
    {detail && <QualityElementTypesSection deps={{ ...deps, types, loading: typesLoading, failed: typesFailed,
      retry: reload, onChanged: (next) => setTypes(next), onGone: () => setNotFound(true),
      renamedType: deps.renamedType, clearRenameMarker: deps.clearRenameMarker }} />}
    {!detail && !failed && <p className="status-loading" role="status">{t('profiles.detail.loading')}</p>}
    <Link className="manager-back-link" to={listPath}>{t('profiles.detail.backToList')}</Link>
  </section>;
}

function sortTypes(items: NonNullable<QualityElementTypesSectionDeps['types']>) {
  return [...items].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }));
}

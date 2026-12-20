import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchProfiles, type ProfileSummary } from '../../api/profiles';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { compareText } from '../../i18n/textCompare';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';

export interface ProfilesDeps {
  client: string;
  canonicalClient: string;
  membership: import('../clients/useManagerClient').ManagerClientState;
  load(client: string): Promise<{ client: { name: string }; profiles: ProfileSummary[] }>;
  initialMarker?: string;
  markerKind?: 'created' | 'renamed';
  clearMarker(): void;
}

export function ProfilesPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const location = useLocation();
  const navigate = useNavigate();
  const initialMarker = typeof location.state === 'object' && location.state !== null && 'newlyCreated' in location.state
    ? String(location.state.newlyCreated) : typeof location.state === 'object' && location.state !== null && 'renamed' in location.state
      ? String(location.state.renamed) : undefined;
  const markerKind = typeof location.state === 'object' && location.state !== null && 'renamed' in location.state ? 'renamed' : 'created';
  const clearMarker = useCallback(() => navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true, state: null }),
    [location.hash, location.pathname, location.search, navigate]);
  return <Profiles deps={{ client: routeClient, canonicalClient, membership, load: fetchProfiles, initialMarker, markerKind, clearMarker }} />;
}

export function Profiles({ deps }: { deps: ProfilesDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { client, canonicalClient, membership } = deps;
  const [profiles, setProfiles] = useState<ProfileSummary[]>();
  const [clientName, setClientName] = useState(canonicalClient);
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [marker] = useState(deps.initialMarker);
  const [markerKind] = useState(deps.markerKind ?? 'created');
  const [headingFocused, setHeadingFocused] = useState(!marker);
  const [fallback, setFallback] = useState(false);
  const markerCell = useRef<HTMLTableCellElement>(null);
  const load = useRef(deps.load);
  load.current = deps.load;
  useDocumentTitle('profiles.documentTitle', { client: clientName });

  useEffect(() => { if (marker && membership === 'manager') deps.clearMarker(); }, [deps.clearMarker, marker, membership]);
  useEffect(() => {
    if (membership !== 'manager') return;
    let active = true;
    setProfiles(undefined); setFailed(false); setNotFound(false);
    void load.current(canonicalClient || client).then((result) => {
      if (!active) return;
      setClientName(result.client.name);
      setProfiles([...result.profiles].sort((a, b) => compareText(a.name, b.name, language, { sensitivity: 'base' })));
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setNotFound(true);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [canonicalClient, client, language, membership, reloadKey]);
  useEffect(() => {
    if (!marker || membership !== 'manager') return;
    if (failed || notFound || (profiles && !profiles.some(({ name }) => name === marker))) {
      setHeadingFocused(true); setFallback(true); return;
    }
    if (profiles?.some(({ name }) => name === marker)) {
      setHeadingFocused(false);
      requestAnimationFrame(() => {
        if (markerCell.current) markerCell.current.focus();
        else setFallback(true);
      });
    }
  }, [failed, marker, membership, notFound, profiles]);

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('profiles.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/profiles`;
  return <section className="page">
    <BackLink to={`/my-clients/${encodeURIComponent(canonicalClient)}`}>{t('profiles.back')}</BackLink>
    <p className="category-context">{clientName}</p>
    <PageHeading focusOnMount={headingFocused || fallback} focusKey={clientName}>{t('profiles.heading')}</PageHeading>
    <div className="clients-actions"><Link className="button users-create-link" to={`${listPath}/new`}>{t('profiles.create')}</Link></div>
    <section className="categories-results">
      {profiles === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('profiles.loading')}</p>}
      {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('profiles.retry')}</button></div>}
      {profiles && profiles.length === 0 && <p role="status" aria-live="polite">{t('profiles.empty')} {t('profiles.emptyHint')}</p>}
      {profiles && profiles.length > 0 && <>
        <p className="clients-count" aria-live="polite">{t(profiles.length === 1 ? 'profiles.count_one' : 'profiles.count_other', { count: profiles.length })}</p>
        <div className="users-table-scroll" role="region" aria-label={t('profiles.tableRegion')} tabIndex={0 // NOSONAR typescript:S6845 Scrollbereich muss fuer Tastaturbedienung fokussierbar sein
        }>
          <table className="users-table categories-table"><thead><tr><th scope="col">{t('profiles.name')}</th><th scope="col">{t('profiles.releaseListHeading')}</th><th scope="col"><span className="visually-hidden">{t('profiles.rename.actions')}</span></th></tr></thead><tbody>
            {profiles.map(({ name, currentReleaseNumber }) => {
              const isNew = name === marker;
              const markerText = markerKind === 'renamed' ? t('profiles.rename.renamed') : t('profiles.newlyCreated');
              const renamePath = `${listPath}/${encodeURIComponent(name)}/rename`;
              const detailPath = `${listPath}/${encodeURIComponent(name)}`;
              return <tr key={name}><td ref={isNew ? markerCell : undefined} className="clients-name" tabIndex={isNew ? -1 : undefined}
                aria-label={isNew ? `${name} ${markerText}` : undefined}><Link to={detailPath}>{name}</Link>{isNew && <span className="users-new"> {markerText}</span>}</td>
                <td>{currentReleaseNumber == null ? t('profiles.notReleased') : t('profiles.releaseVersion', { number: currentReleaseNumber })}</td>
                <td><Link to={renamePath} aria-label={t('profiles.rename.accessName', { name })}>{t('profiles.rename.action')}</Link></td></tr>;
            })}
          </tbody></table>
        </div>
      </>}
    </section>
  </section>;
}

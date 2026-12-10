import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCheckableProfiles, type CheckableProfile } from '../../api/checkableProfiles';
import type { ClientRole } from '../../api/myClients';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { formatDate } from '../../lib/formatDate';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';

export interface NewCheckDeps {
  client: string;
  canonicalClient: string;
  membership: MemberClientState;
  role?: ClientRole;
  load(client: string): Promise<{ profiles: CheckableProfile[] }>;
  /** Aktion der Karte; US-4.9 ergänzt hier „Prüfung beginnen“, die Karte selbst bleibt unverändert. */
  renderAction?(profile: CheckableProfile): ReactNode;
}

export function NewCheckPage() {
  const { routeClient, canonicalClient, role, membership } = useMemberClient();
  return <NewCheck deps={{ client: routeClient, canonicalClient, membership, role, load: fetchCheckableProfiles }} />;
}

export function NewCheck({ deps }: { deps: NewCheckDeps }) {
  const { t, i18n } = useTranslation();
  const { client, canonicalClient, membership, role, renderAction } = deps;
  const [profiles, setProfiles] = useState<CheckableProfile[]>();
  const [failed, setFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const load = useRef(deps.load);
  load.current = deps.load;
  const clientName = canonicalClient || client;
  useDocumentTitle('checks.new.documentTitle', { client: clientName });

  useEffect(() => {
    if (membership !== 'member') return;
    let active = true;
    setProfiles(undefined); setFailed(false); setNotFound(false);
    void load.current(clientName).then((result) => {
      if (active) setProfiles([...result.profiles].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base', numeric: true })));
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setNotFound(true);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [clientName, membership, reloadKey]);

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checks.new.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'member') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const clientPath = `/my-clients/${encodeURIComponent(clientName)}`;
  return <section className="page">
    <p className="category-context">{clientName}</p>
    <PageHeading focusOnMount focusKey={clientName}>{t('checks.new.heading')}</PageHeading>
    <section className="categories-results">
      {profiles === undefined && !failed && <p className="status-loading" role="status" aria-live="polite">{t('checks.new.loading')}</p>}
      {failed && <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('checks.new.retry')}</button></div>}
      {profiles && profiles.length === 0 && <div role="status" aria-live="polite">
        <p>{t('checks.new.empty')}</p>
        {role === 'MANAGER' && <Link to={`${clientPath}/profiles`}>{t('checks.new.toProfiles')}</Link>}
      </div>}
      {profiles && profiles.length > 0 && <ul className="check-profile-cards" aria-label={t('checks.new.listLabel')}>
        {profiles.map((profile) => <li key={profile.name} className="check-profile-card">
          <h2 className="check-profile-card__name">{profile.name}</h2>
          <p className="check-profile-card__release">{t('checks.new.released', { number: profile.releaseNumber, date: formatDate(profile.releasedAt, i18n.resolvedLanguage) })}</p>
          {renderAction && <div className="check-profile-card__actions">{renderAction(profile)}</div>}
        </li>)}
      </ul>}
    </section>
    <Link className="manager-back-link" to={`${clientPath}/checks`}>{t('checks.new.back')}</Link>
  </section>;
}

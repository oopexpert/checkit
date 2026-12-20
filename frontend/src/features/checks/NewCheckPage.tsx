import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCheckableProfiles, type CheckableProfile } from '../../api/checkableProfiles';
import { createCheck } from '../../api/checks';
import type { ClientRole } from '../../api/myClients';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { compareText } from '../../i18n/textCompare';
import { formatDate } from '../../lib/formatDate';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useMemberClient, type MemberClientState } from '../clients/useMemberClient';

export interface NewCheckDeps {
  client: string;
  canonicalClient: string;
  membership: MemberClientState;
  role?: ClientRole;
  load(client: string): Promise<{ profiles: CheckableProfile[] }>;
  create?(client: string, id: string, profile: string): Promise<{ check: string }>;
  newId?(): string;
  /** Aktion der Karte; US-4.9 ergänzt hier „Prüfung beginnen“, die Karte selbst bleibt unverändert. */
  renderAction?(profile: CheckableProfile): ReactNode;
}

export function NewCheckPage() {
  const { routeClient, canonicalClient, role, membership } = useMemberClient();
  return <NewCheck deps={{ client: routeClient, canonicalClient, membership, role, load: fetchCheckableProfiles }} />;
}

export function NewCheck({ deps }: { deps: NewCheckDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const navigate = useNavigate();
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
    setFailed(false); setNotFound(false);
    void load.current(clientName).then((result) => {
      if (active) setProfiles([...result.profiles].sort((a, b) => compareText(a.name, b.name, language, { sensitivity: 'base', numeric: true })));
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setNotFound(true);
      else setFailed(true);
    });
    return () => { active = false; };
  }, [clientName, language, membership, reloadKey]);

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checks.new.heading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'member') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const clientPath = `/my-clients/${encodeURIComponent(clientName)}`;
  return <section className="page">
    <BackLink to={`${clientPath}/checks`}>{t('checks.new.back')}</BackLink>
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
          <div className="check-profile-card__actions">{renderAction ? renderAction(profile) : <StartCheckAction
            profile={profile} client={clientName} create={deps.create ?? createCheck} newId={deps.newId ?? (() => crypto.randomUUID())}
            onProfileGone={() => setReloadKey((key) => key + 1)}
            onCreated={(id) => navigate(`/my-clients/${encodeURIComponent(clientName)}/checks/${encodeURIComponent(id)}`)} />}</div>
        </li>)}
      </ul>}
    </section>
  </section>;
}

function StartCheckAction({ profile, client, create, newId, onCreated, onProfileGone }: {
  profile: CheckableProfile; client: string; create(client: string, id: string, profile: string): Promise<{ check: string }>;
  newId(): string; onCreated(id: string): void; onProfileGone(): void;
}) {
  const { t } = useTranslation();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(buttonRef);
  const requestId = useRef<string | undefined>(undefined);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const [error, setError] = useState<string>();
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const onClick = () => {
    void submit(async () => {
      setError(undefined);
      requestId.current ??= newId();
      try {
        const result = await create(client, requestId.current, profile.name);
        onCreated(result.check || requestId.current);
      } catch (failure) {
        const key = failure instanceof ApiError ? failure.code : 'SERVICE_UNAVAILABLE';
        const known = ['PROFILE_NOT_RELEASED', 'NO_REQUIRED_RATINGS', 'CHECK_ID_IN_USE', 'PROFILE_NOT_FOUND'];
        const message = key === 'PROFILE_NOT_RELEASED' ? t('checks.new.errors.PROFILE_NOT_RELEASED')
          : key === 'PROFILE_NOT_FOUND' ? t('checks.new.errors.PROFILE_NOT_FOUND')
            : key === 'NO_REQUIRED_RATINGS' ? t('checks.new.errors.NO_REQUIRED_RATINGS')
              : key === 'CHECK_ID_IN_USE' ? t('checks.new.errors.CHECK_ID_IN_USE')
                : t('checks.new.errors.SERVICE_UNAVAILABLE');
        setError(known.includes(key) ? message : t('checks.new.errors.SERVICE_UNAVAILABLE'));
        if (key === 'PROFILE_NOT_FOUND' || key === 'PROFILE_NOT_RELEASED') onProfileGone();
      }
    });
  };
  return <>
    <button ref={buttonRef} className="button button--primary" type="button" aria-busy={pending} onClick={onClick}>
      {pending ? t('checks.new.createPending') : t('checks.new.begin', { profile: profile.name })}
    </button>
    {error && <p ref={errorRef} className="form-error" role="alert" tabIndex={-1}>{error}</p>}
  </>;
}

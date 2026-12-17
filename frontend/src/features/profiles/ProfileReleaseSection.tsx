import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import type { CurrentProfileRelease, ProfileRelease } from '../../api/profileReleases';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { useSubmit } from '../../hooks/useSubmit';

export interface ProfileReleaseSectionDeps {
  client: string;
  profile: string;
  load(client: string, profile: string): Promise<CurrentProfileRelease>;
  release(client: string, profile: string, changeToken: string): Promise<ProfileRelease>;
  onGone(): void;
  onClientGone?(): void;
  onReleaseNumberChanged?(number: number | null): void;
}

type ReleaseFailure = 'conflict' | 'nothingToRelease' | 'draftChanged' | 'validation' | 'notFound' | 'server';

export function ProfileReleaseSection({ deps }: { deps: ProfileReleaseSectionDeps }) {
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<CurrentProfileRelease>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [focusHeading, setFocusHeading] = useState(false);
  const [failure, setFailure] = useState<ReleaseFailure>();
  const [reloadKey, setReloadKey] = useState(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const active = useRef(false);
  const reloadWhenClosed = useRef(false);
  const loadRef = useRef(deps.load);
  const goneRef = useRef(deps.onGone);
  const clientGoneRef = useRef(deps.onClientGone);
  loadRef.current = deps.load;
  goneRef.current = deps.onGone;
  clientGoneRef.current = deps.onClientGone;
  const { pending, submit } = useSubmit(confirmRef);

  useEffect(() => {
    let activeRequest = true;
    setStatus(undefined);
    setLoadFailed(false);
    void loadRef.current(deps.client, deps.profile).then((nextStatus) => {
      if (activeRequest) {
        setStatus(nextStatus);
        deps.onReleaseNumberChanged?.(nextStatus.currentRelease?.releaseNumber ?? null);
      }
    }).catch((error: unknown) => {
      if (!activeRequest) return;
      if (isClientGone(error)) clientGoneRef.current?.();
      else if (isProfileGone(error)) goneRef.current();
      else setLoadFailed(true);
    });
    return () => { activeRequest = false; };
  }, [deps.client, deps.profile, reloadKey]);

  useLayoutEffect(() => {
    if (!pending && failure) requestAnimationFrame(() => confirmRef.current?.focus());
  }, [failure, pending]);

  useEffect(() => {
    if (focusHeading && !open) {
      headingRef.current?.focus();
      setFocusHeading(false);
    }
  }, [focusHeading, open]);

  const closeDialog = () => {
    setOpen(false);
    setFailure(undefined);
    if (reloadWhenClosed.current) {
      reloadWhenClosed.current = false;
      setReloadKey((key) => key + 1);
    }
  };

  const confirmRelease = async () => {
    if (active.current || !status || (status.currentRelease && !status.schemaChanged && !status.profileChanged)) return;
    active.current = true;
    setFailure(undefined);
    try {
      await submit(async () => {
        try {
          const created = await deps.release(deps.client, deps.profile, status.changeToken ?? '');
          setStatus({ currentRelease: created, schemaChanged: false, profileChanged: false, changeToken: null });
          deps.onReleaseNumberChanged?.(created.releaseNumber);
          setOpen(false);
          // Der Fokus geht erst nach der Anzeige des neuen Zustands auf die Ueberschrift (siehe Effekt unten): Der Dialog gibt beim
          // Schliessen den Fokus an den Ausloeser zurueck, und das passiert erst beim Rendern; ein zeitgesteuertes Fokussieren
          // kann davor liegen und wird dann ueberschrieben.
          setFocusHeading(true);
        } catch (error) {
          if (isClientGone(error)) {
            clientGoneRef.current?.();
          } else if (isProfileGone(error)) {
            reloadWhenClosed.current = true;
            setFailure('notFound');
          } else if (error instanceof ApiError && error.status === 409 && error.code === 'NOTHING_TO_RELEASE') {
            reloadWhenClosed.current = true;
            setFailure('nothingToRelease');
          } else if (error instanceof ApiError && error.status === 409 && error.code === 'DRAFT_CHANGED') {
            try {
              const nextStatus = await loadRef.current(deps.client, deps.profile);
              setStatus(nextStatus);
              deps.onReleaseNumberChanged?.(nextStatus.currentRelease?.releaseNumber ?? null);
              setFailure('draftChanged');
            } catch (loadError) {
              if (isClientGone(loadError)) clientGoneRef.current?.();
              else if (isProfileGone(loadError)) {
                reloadWhenClosed.current = true;
                setFailure('notFound');
              } else setFailure('server');
            }
          } else if (error instanceof ApiError && error.status === 409 && error.code === 'RELEASE_CONFLICT') {
            reloadWhenClosed.current = true;
            setFailure('conflict');
          } else if (isMissingChangeToken(error)) {
            setFailure('validation');
          } else {
            setFailure('server');
          }
        }
      });
    } finally {
      active.current = false;
    }
  };

  const errorContent = failure === 'conflict'
    ? <p className="confirm-dialog__error" role="alert">{t('releases.conflict')}</p>
    : failure === 'nothingToRelease'
      ? <p className="confirm-dialog__error" role="alert">{t('releases.nothingToRelease', { number: status?.currentRelease?.releaseNumber ?? 1 })}</p>
      : failure === 'draftChanged'
        ? <p className="confirm-dialog__error" role="alert">{t('releases.draftChanged')}</p>
        : failure === 'validation'
          ? <div className="confirm-dialog__error"><ErrorNotice code="GENERIC" /></div>
    : failure === 'notFound'
      ? <p className="confirm-dialog__error" role="alert">{t('releases.notFound')}</p>
      : failure === 'server'
        ? <div className="confirm-dialog__error"><ErrorNotice code="GENERIC" /></div>
        : undefined;
  const nextVersion = (status?.currentRelease?.releaseNumber ?? 0) + 1;
  const changedDescription = status?.currentRelease && (status.schemaChanged || status.profileChanged)
    ? ` ${t('releases.dialogChanges', {
      number: status.currentRelease.releaseNumber,
      changes: t(status.schemaChanged && status.profileChanged ? 'releases.schemaAndProfile'
        : status.schemaChanged ? 'releases.schema' : 'releases.profile'),
    })}${status.schemaChanged ? ` ${t('releases.schemaAppliesToAll')}` : ''}`
    : '';

  return <section className="profile-release">
    <h2 ref={headingRef} tabIndex={-1}>{t('releases.heading')}</h2>
    {loadFailed
      ? <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('profiles.retry')}</button></div>
      : !status ? <p className="status-loading" role="status">{t('releases.loading')}</p>
        : status.currentRelease ? <p role="status" aria-live="polite">{t('releases.current', {
          number: status.currentRelease.releaseNumber,
          date: new Intl.DateTimeFormat(i18n.resolvedLanguage ?? 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(status.currentRelease.releasedAt)),
          name: status.currentRelease.releasedBy,
        })}</p>
          : <>
            <p role="status" aria-live="polite">{t('releases.notReleased')}</p>
            <button ref={triggerRef} className="button" type="button" onClick={() => { setFailure(undefined); setOpen(true); }}>{t('releases.action')}</button>
          </>}
    {status?.currentRelease && (status.schemaChanged || status.profileChanged) && <>
      <p role="status" aria-live="polite">{t('releases.changed', {
        number: status.currentRelease.releaseNumber,
        changes: t(status.schemaChanged && status.profileChanged ? 'releases.schemaAndProfile'
          : status.schemaChanged ? 'releases.schema' : 'releases.profile'),
      })}</p>
      {status.schemaChanged && <p>{t('releases.schemaAppliesToAll')}</p>}
      <button ref={triggerRef} className="button" type="button" onClick={() => { setFailure(undefined); setOpen(true); }}>{t('releases.action')}</button>
    </>}
    {status?.currentRelease && !status.schemaChanged && !status.profileChanged
      && <p role="status" aria-live="polite">{t('releases.noChanges', { number: status.currentRelease.releaseNumber })}</p>}
    <ConfirmDialog open={open} title={t('releases.dialogTitle', { name: deps.profile })}
      description={`${t('releases.dialogDescription', { number: nextVersion })}${changedDescription}`} cancelLabel={t('releases.cancel')}
      confirmLabel={t('releases.action')} pendingLabel={t('releases.pending')} pending={pending}
      error={errorContent} confirmButtonRef={confirmRef} onCancel={closeDialog}
      onConfirm={() => void confirmRelease()} returnFocusRef={triggerRef} />
  </section>;
}

function isProfileGone(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && error.code === 'PROFILE_NOT_FOUND';
}

function isClientGone(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND';
}

function isMissingChangeToken(error: unknown): boolean {
  return error instanceof ApiError && error.status === 422 && error.code === 'VALIDATION_FAILED'
    && error.fieldErrors.some(({ field, code }) => field === 'changeToken' && code === 'CHANGE_TOKEN_REQUIRED');
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import type { ProfileRelease } from '../../api/profileReleases';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { useSubmit } from '../../hooks/useSubmit';

export interface ProfileReleaseSectionDeps {
  client: string;
  profile: string;
  load(client: string, profile: string): Promise<{ currentRelease: ProfileRelease | null }>;
  release(client: string, profile: string): Promise<ProfileRelease>;
  onGone(): void;
  onClientGone?(): void;
  onReleaseNumberChanged?(number: number | null): void;
}

type ReleaseFailure = 'conflict' | 'notFound' | 'server';

export function ProfileReleaseSection({ deps }: { deps: ProfileReleaseSectionDeps }) {
  const { t, i18n } = useTranslation();
  const [current, setCurrent] = useState<ProfileRelease | null>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [open, setOpen] = useState(false);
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
    setCurrent(undefined);
    setLoadFailed(false);
    void loadRef.current(deps.client, deps.profile).then(({ currentRelease }) => {
      if (activeRequest) {
        setCurrent(currentRelease);
        deps.onReleaseNumberChanged?.(currentRelease?.releaseNumber ?? null);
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

  const closeDialog = () => {
    setOpen(false);
    setFailure(undefined);
    if (reloadWhenClosed.current) {
      reloadWhenClosed.current = false;
      setReloadKey((key) => key + 1);
    }
  };

  const confirmRelease = async () => {
    if (active.current || current) return;
    active.current = true;
    setFailure(undefined);
    try {
      await submit(async () => {
        try {
          const created = await deps.release(deps.client, deps.profile);
          setCurrent(created);
          deps.onReleaseNumberChanged?.(created.releaseNumber);
          setOpen(false);
          requestAnimationFrame(() => requestAnimationFrame(() => headingRef.current?.focus()));
        } catch (error) {
          if (isClientGone(error)) {
            clientGoneRef.current?.();
          } else if (isProfileGone(error)) {
            reloadWhenClosed.current = true;
            setFailure('notFound');
          } else if (error instanceof ApiError && error.status === 409
            && ['RELEASE_CONFLICT', 'NOTHING_TO_RELEASE'].includes(error.code)) {
            reloadWhenClosed.current = true;
            setFailure('conflict');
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
    : failure === 'notFound'
      ? <p className="confirm-dialog__error" role="alert">{t('releases.notFound')}</p>
      : failure === 'server'
        ? <div className="confirm-dialog__error"><ErrorNotice code="GENERIC" /></div>
        : undefined;

  return <section className="profile-release">
    <h2 ref={headingRef} tabIndex={-1}>{t('releases.heading')}</h2>
    {current ? <p role="status" aria-live="polite">{t('releases.current', {
      number: current.releaseNumber,
      date: new Intl.DateTimeFormat(i18n.resolvedLanguage ?? 'de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }).format(new Date(current.releasedAt)),
      name: current.releasedBy,
    })}</p> : loadFailed
      ? <div><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReloadKey((key) => key + 1)}>{t('profiles.retry')}</button></div>
      : current === null ? <>
        <p role="status" aria-live="polite">{t('releases.notReleased')}</p>
        <button ref={triggerRef} className="button" type="button" onClick={() => { setFailure(undefined); setOpen(true); }}>{t('releases.action')}</button>
      </> : <p className="status-loading" role="status">{t('releases.loading')}</p>}
    <ConfirmDialog open={open} title={t('releases.dialogTitle', { name: deps.profile })}
      description={t('releases.dialogDescription')} cancelLabel={t('releases.cancel')}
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

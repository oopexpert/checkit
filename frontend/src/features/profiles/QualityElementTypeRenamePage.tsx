import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchQualityElementType, renameQualityElementType, type QualityElementTypeSummary } from '../../api/qualityElementTypes';
import { ErrorNotice } from '../../components/ErrorNotice';
import { BackLink } from '../../components/BackLink';
import { FormField } from '../../components/FormField';
import { fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useManagerClient } from '../clients/useManagerClient';

export type QualityElementTypeRenameDeps = {
  client: string; canonicalClient: string; membership: import('../clients/useManagerClient').ManagerClientState;
  profile: string; qualityElementType: string;
  load(client: string, profile: string, type: string): Promise<QualityElementTypeSummary>;
  rename(client: string, profile: string, type: string, name: string, version: number): Promise<QualityElementTypeSummary>;
  onRenamed(name: string): void; onCancel(): void;
  useLeaveGuard?(dirty: boolean, pending: boolean, allow: RefObject<boolean>): { state: 'blocked' | 'unblocked'; reset?(): void; proceed?(): void };
};

function routerLeaveGuard(dirty: boolean, pending: boolean, allow: RefObject<boolean>) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allow.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked' as const, reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' as const };
}

export function QualityElementTypeRenamePage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const { profile = '', qualityElementType = '' } = useParams();
  const navigate = useNavigate();
  const detailPath = `/my-clients/${encodeURIComponent(canonicalClient)}/profiles/${encodeURIComponent(profile)}`;
  return <QualityElementTypeRename deps={{ client: routeClient, canonicalClient, membership, profile, qualityElementType,
    load: fetchQualityElementType, rename: renameQualityElementType,
    onRenamed: (name) => navigate(detailPath, { replace: true, state: { renamedType: name } }),
    onCancel: () => navigate(detailPath), useLeaveGuard: routerLeaveGuard }} />;
}

export function QualityElementTypeRename({ deps }: { deps: QualityElementTypeRenameDeps }) {
  const { t } = useTranslation();
  const [detail, setDetail] = useState<QualityElementTypeSummary>();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadKey, setLoadKey] = useState(0);
  const [errorCode, setErrorCode] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [errors, setErrors] = useState<{ name?: string }>({});
  const [formError, setFormError] = useState('');
  const [conflict, setConflict] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const allow = useRef(false);
  const { pending, submit } = useSubmit(submitRef);
  const dirty = Boolean(detail && name.trim() !== detail.name.trim());
  const blocker = (deps.useLeaveGuard ?? routerLeaveGuard)(dirty, pending, allow);
  const focusFirstError = useFocusFirstError([inputRef], submitRef);
  const loadRef = useRef(deps.load); loadRef.current = deps.load;
  const detailPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/profiles/${encodeURIComponent(deps.profile)}`;
  useDocumentTitle('qualityElementTypes.rename.documentTitle', { profile: deps.profile, client: deps.canonicalClient });

  useEffect(() => {
    if (deps.membership !== 'manager') return;
    let active = true;
    setLoading(true); setDetail(undefined); setErrorCode(''); setForbidden(false);
    void loadRef.current(deps.canonicalClient || deps.client, deps.profile, deps.qualityElementType).then((value) => {
      if (active) { setDetail(value); setName(value.name); }
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setForbidden(true);
      else if (error instanceof ApiError && error.status === 404 && ['QUALITY_ELEMENT_TYPE_NOT_FOUND', 'PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) setErrorCode(error.code);
      else setErrorCode('GENERIC');
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [deps.canonicalClient, deps.client, deps.membership, deps.profile, deps.qualityElementType, loadKey]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !detail) return;
    setErrors({}); setFormError(''); setConflict(false);
    if (!name.trim()) {
      setErrors({ name: fieldErrorMessage('NAME_REQUIRED', undefined, t, 'qualityElementTypes.errors.generic') });
      focusFirstError([true]); return;
    }
    if (name.trim().normalize('NFC') === detail.name.trim().normalize('NFC')) { allow.current = true; deps.onCancel(); return; }
    await submit(async () => {
      try {
        const updated = await deps.rename(deps.canonicalClient || deps.client, deps.profile, deps.qualityElementType, name.trim(), detail.version);
        allow.current = true; deps.onRenamed(updated.name);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && ['QUALITY_ELEMENT_TYPE_NOT_FOUND', 'PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(reason.code)) { setErrorCode(reason.code); return; }
        if (reason instanceof ApiError && reason.status === 409 && reason.code === 'VERSION_CONFLICT') { setConflict(true); focusFirstError([]); return; }
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, { name: { fallbackKey: 'qualityElementTypes.errors.generic', overrides: { NAME_TAKEN: 'qualityElementTypes.errors.nameTaken' } } }, t);
          setErrors({ name: mapped.errors.name }); if (mapped.hasUnknownField || !mapped.errors.name) setFormError(reason.code); focusFirstError([Boolean(mapped.errors.name)]); return;
        }
        setFormError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR'); focusFirstError([]);
      }
    });
  };

  const guard = blocker as { state: 'blocked' | 'unblocked'; reset?(): void; proceed?(): void };
  const heading = <PageHeading focusOnMount>{t('qualityElementTypes.rename.heading')}</PageHeading>;
  if (deps.membership === 'forbidden' || forbidden) return <section className="page">{heading}<p role="alert">{t('errors.forbidden.explanation')}</p></section>;
  if (deps.membership === 'not-found' || errorCode === 'CLIENT_NOT_FOUND') return <section className="page"><BackLink to="/my-clients">{t('qualityElementTypes.rename.backToClients')}</BackLink>{heading}<ErrorNotice code="CLIENT_NOT_FOUND" /></section>;
  if (errorCode === 'PROFILE_NOT_FOUND' || errorCode === 'QUALITY_ELEMENT_TYPE_NOT_FOUND') return <section className="page"><BackLink to={detailPath}>{t('qualityElementTypes.rename.backToProfile')}</BackLink>{heading}<p role="alert">{t(errorCode === 'PROFILE_NOT_FOUND' ? 'profiles.notFound' : 'qualityElementTypes.notFound')}</p></section>;
  if (deps.membership === 'failed') return <section className="page">{heading}<ErrorNotice code="GENERIC" /></section>;
  if (deps.membership !== 'manager') return <section className="page">{heading}<p role="status">{t('categories.loadingMembership')}</p></section>;

  return <section className="page">
    {heading}
    {loading && <p role="status" aria-live="polite">{t('qualityElementTypes.rename.loading')}</p>}
    {errorCode === 'GENERIC' && <><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('qualityElementTypes.retry')}</button></>}
    {conflict && <div className="clients-version-conflict"><ErrorNotice code="VERSION_CONFLICT" /><button className="button button--secondary" type="button" onClick={() => { setConflict(false); setLoadKey((key) => key + 1); }}>{t('qualityElementTypes.rename.reload')}</button></div>}
    {detail && <form className="user-form" onSubmit={submitForm} noValidate>
      <FormField id="quality-element-type-rename-name" label={t('qualityElementTypes.name')} hint={t('qualityElementTypes.nameHint')} hintId="quality-element-type-rename-hint" error={errors.name} errorId="quality-element-type-rename-error">
        <input ref={inputRef} id="quality-element-type-rename-name" name="name" autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); setErrors({}); setFormError(''); setConflict(false); }}
          aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'quality-element-type-rename-hint quality-element-type-rename-error' : 'quality-element-type-rename-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions"><button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('qualityElementTypes.rename.pending') : t('qualityElementTypes.rename.action')}</button>
        <Link ref={cancelRef} className="button button--secondary" to={detailPath} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('profiles.cancel')}</Link></div>
      <ConfirmDialog open={guard.state === 'blocked'} title={t('profiles.discardTitle')} description={t('qualityElementTypes.rename.discardDescription')}
        cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={confirmRef} returnFocusRef={cancelRef}
        onCancel={() => guard.reset?.()} onConfirm={() => guard.proceed?.()} />
    </form>}
  </section>;
}

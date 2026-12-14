import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { deleteCheckElementType, fetchCheckElementType, updateCheckElementType, type CheckElementTypeSummary } from '../../api/checkElementTypes';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { apiErrorMessage, checkElementTypeFieldErrorOverrides, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import type { LeaveGuard } from '../categories/CategoryCreatePage';

export type CheckElementTypeEditDeps = { client: string; canonicalClient: string; membership: import('../clients/useManagerClient').ManagerClientState; type: string;
  loadType(client: string, type: string): Promise<CheckElementTypeSummary>;
  updateType(client: string, type: string, value: CheckElementTypeSummary): Promise<CheckElementTypeSummary>;
  deleteType(client: string, type: string): Promise<void>;
  onDeleted(): void; onGone(): void;
  onUpdated(name: string): void; onCancel(): void; useLeaveGuard?(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard };

function routerGuard(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allow.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked', reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' };
}

export function CheckElementTypeEditPage() {
  const { routeClient, canonicalClient, membership } = useManagerClient(); const { type = '' } = useParams(); const navigate = useNavigate();
  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/check-element-types`;
  return <CheckElementTypeEdit deps={{ client: routeClient, canonicalClient, membership, type, loadType: fetchCheckElementType, updateType: updateCheckElementType, deleteType: deleteCheckElementType,
    onDeleted: () => navigate(listPath, { replace: true }), onGone: () => window.location.reload(),
    onUpdated: (name) => navigate(listPath, { replace: true, state: { changed: name } }), onCancel: () => navigate(listPath), useLeaveGuard: routerGuard }} />;
}

export function CheckElementTypeEdit({ deps }: { deps: CheckElementTypeEditDeps }) {
  const { t } = useTranslation(); const [detail, setDetail] = useState<CheckElementTypeSummary>(); const [name, setName] = useState(''); const [unit, setUnit] = useState('');
  const [loading, setLoading] = useState(true); const [reload, setReload] = useState(0); const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false); const [failed, setFailed] = useState(false); const [forbidden, setForbidden] = useState(false);
  const [errors, setErrors] = useState<{ name?: string; unit?: string }>({}); const [formError, setFormError] = useState(''); const [conflict, setConflict] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null); const unitRef = useRef<HTMLInputElement>(null); const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null); const dialogRef = useRef<HTMLButtonElement>(null); const allow = useRef(false);
  const { pending, submit } = useSubmit(submitRef); const dirty = Boolean(detail &&
    (name.trim().normalize('NFC') !== detail.name || (unit.trim() || null) !== detail.unit));
  const blocker = (deps.useLeaveGuard ?? routerGuard)(dirty, pending, allow); const focusError = useFocusFirstError([nameRef, unitRef], submitRef);
  const loadRef = useRef(deps.loadType); loadRef.current = deps.loadType;
  const cancelRefCallback = useRef(deps.onCancel); cancelRefCallback.current = deps.onCancel;
  useDocumentTitle('checkElementTypes.editDocumentTitle', { client: deps.canonicalClient });
  const loadType = async () => {
    setLoading(true); setFailed(false); setNotFound(false); setClientNotFound(false); setForbidden(false); setConflict(false);
    try { const current = await loadRef.current(deps.canonicalClient || deps.client, deps.type); setDetail(current); setName(current.name); setUnit(current.unit ?? ''); setErrors({}); setFormError(''); }
    catch (error) { if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_ELEMENT_TYPE_NOT_FOUND') setNotFound(true);
        else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
        else if (error instanceof ApiError && error.status === 403) setForbidden(true); else setFailed(true); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (deps.membership !== 'manager') return; let active = true;
    void loadRef.current(deps.canonicalClient || deps.client, deps.type).then((current) => { if (active) { setDetail(current); setName(current.name); setUnit(current.unit ?? ''); setLoading(false); } })
      .catch((error: unknown) => { if (!active) return; if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_ELEMENT_TYPE_NOT_FOUND') setNotFound(true);
        else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
        else if (error instanceof ApiError && error.status === 403) setForbidden(true); else setFailed(true); setLoading(false); });
    return () => { active = false; };
  }, [deps.canonicalClient, deps.client, deps.membership, deps.type, reload]);
  useEffect(() => { if (!dirty) return; const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (pending || !detail) return;
    if (!name.trim()) { setErrors({ name: t('clients.errors.nameRequired') }); focusError([true, false]); return; }
    if (!dirty) { allow.current = true; deps.onCancel(); return; }
    setErrors({}); setFormError(''); setConflict(false);
    await submit(async () => { try { const updated = await deps.updateType(deps.canonicalClient || deps.client, deps.type, { name, unit, version: detail.version }); allow.current = true; deps.onUpdated(updated.name); }
      catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CHECK_ELEMENT_TYPE_NOT_FOUND') { setNotFound(true); return; }
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') { setClientNotFound(true); return; }
        if (reason instanceof ApiError && reason.status === 403) { setForbidden(true); return; }
        if (reason instanceof ApiError && reason.status === 409 && reason.code === 'VERSION_CONFLICT') { setConflict(true); focusError([]); return; }
        if (reason instanceof ApiError && reason.fieldErrors.length) { const mapped = mapApiFieldErrors(reason, {
          name: { fallbackKey: 'clients.errors.generic', overrides: checkElementTypeFieldErrorOverrides }, unit: { fallbackKey: 'checkElementTypes.errors.unitTooLong' } }, t);
          setErrors({ name: mapped.errors.name, unit: mapped.errors.unit }); if (mapped.hasUnknownField) setFormError(apiErrorMessage(reason.code, t)); focusError([Boolean(mapped.errors.name), Boolean(mapped.errors.unit)]); return; }
        setFormError(reason instanceof ApiError ? apiErrorMessage(reason.code, t) : t('errors.action.GENERIC')); focusError([]);
      }
    });
  };
  if (deps.membership === 'forbidden' || forbidden) return <ForbiddenPage />;
  if (deps.membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  const listPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/check-element-types`;
  if (notFound) return <section className="page"><BackLink to={listPath}>{t('checkElementTypes.backToList')}</BackLink><PageHeading focusOnMount>{t('checkElementTypes.editHeading')}</PageHeading><p role="alert">{t('checkElementTypes.notFound')}</p></section>;
  if (deps.membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;
  return <section className="page"><PageHeading focusOnMount>{t('checkElementTypes.editHeading')}</PageHeading>
    {(loading || (!detail && !failed)) && <p role="status" aria-live="polite">{t('checkElementTypes.loading')}</p>}
    {failed && <><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setReload((value) => value + 1)}>{t('checkElementTypes.retry')}</button></>}
    {detail && <><form className="user-form" onSubmit={submitForm} noValidate>
      {conflict && <div className="clients-version-conflict"><ErrorNotice code="VERSION_CONFLICT" /><button className="button button--secondary" type="button" onClick={() => void loadType()}>{t('checkElementTypes.reload')}</button></div>}
      <FormField id="check-element-type-name" label={t('checkElementTypes.name')} hint={t('checkElementTypes.nameHint')} hintId="cet-name-hint" error={errors.name} errorId="cet-name-error">
        <input ref={nameRef} id="check-element-type-name" name="name" autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); setErrors({}); setFormError(''); }} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'cet-name-hint cet-name-error' : 'cet-name-hint'} />
      </FormField>
       <FormField id="check-element-type-unit" label={t('checkElementTypes.unit')} hint={t('checkElementTypes.unitHint')} hintId="cet-unit-hint" error={errors.unit} errorId="cet-unit-error">
        <input ref={unitRef} id="check-element-type-unit" name="unit" autoComplete="off" value={unit} onChange={(event) => { setUnit(event.target.value); setErrors({}); setFormError(''); }} aria-invalid={Boolean(errors.unit)} aria-describedby={errors.unit ? 'cet-unit-hint cet-unit-error' : 'cet-unit-hint'} />
      </FormField>
       {formError && <ErrorNotice code={formError} />}<div className="user-form__actions">
        <button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('checkElementTypes.savePending') : t('checkElementTypes.saveChanges')}</button>
        <Link ref={cancelRef} className="button button--secondary" to={listPath} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('checkElementTypes.cancel')}</Link>
      </div></form>
      <ConfirmDialog open={blocker.state === 'blocked'} title={t('checkElementTypes.discardTitle')} description={t('checkElementTypes.editDiscardDescription')}
        cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={dialogRef} returnFocusRef={cancelRef} onCancel={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} />
      <DeleteEntityAction name={detail.name} labels={{ action: 'checkElementTypes.delete.action', accessible: 'checkElementTypes.delete.accessible',
        title: 'checkElementTypes.delete.title', cancel: 'checkElementTypes.cancel', confirm: 'checkElementTypes.delete.confirm',
        pending: 'checkElementTypes.delete.pending', notFound: 'checkElementTypes.delete.notFound' }}
        description={t('checkElementTypes.delete.description')} remove={() => deps.deleteType(deps.canonicalClient || deps.client, deps.type)}
        onDeleted={() => { allow.current = true; deps.onDeleted(); }} onGone={deps.onGone}
        blockedCode="CHECK_ELEMENT_TYPE_IN_USE" inUse={{ intro: 'checkElementTypes.delete.inUse.intro', hint: 'checkElementTypes.delete.inUse.hint' }} />
    </>}
  </section>;
}

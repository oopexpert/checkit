import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { createCheckElementType } from '../../api/checkElementTypes';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { apiErrorMessage, checkElementTypeFieldErrorOverrides, fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import type { LeaveGuard } from '../categories/CategoryCreatePage';

export type CheckElementTypeCreateDeps = { client: string; canonicalClient: string; membership: import('../clients/useManagerClient').ManagerClientState;
  create(client: string, name: string, unit: string): Promise<{ name: string; unit: string | null; version: number }>;
  onCreated(name: string): void; onCancel(): void; useLeaveGuard?(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard };
export function CheckElementTypeCreatePage() {
  const { routeClient, canonicalClient, membership } = useManagerClient(); const navigate = useNavigate();
  return <CheckElementTypeCreate deps={{ client: routeClient, canonicalClient, membership, create: createCheckElementType,
    onCreated: (name) => navigate(`/my-clients/${encodeURIComponent(canonicalClient)}/check-element-types`, { replace: true, state: { newlyCreated: name } }),
    onCancel: () => navigate(`/my-clients/${encodeURIComponent(canonicalClient)}/check-element-types`), useLeaveGuard: routerGuard }} />;
}
function routerGuard(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allow.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked', reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' };
}
export function CheckElementTypeCreate({ deps }: { deps: CheckElementTypeCreateDeps }) {
  const { t } = useTranslation(); const [name, setName] = useState(''); const [unit, setUnit] = useState('');
  const [errors, setErrors] = useState<{ name?: string; unit?: string }>({}); const [formError, setFormError] = useState(''); const [notFound, setNotFound] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null); const unitRef = useRef<HTMLInputElement>(null); const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null); const dialogRef = useRef<HTMLButtonElement>(null); const focusError = useFocusFirstError([nameRef, unitRef], submitRef);
  const { pending, submit } = useSubmit(submitRef); const allow = useRef(false); const dirty = Boolean(name || unit);
  const blocker = (deps.useLeaveGuard ?? routerGuard)(dirty, pending, allow); useDocumentTitle('checkElementTypes.createDocumentTitle', { client: deps.canonicalClient });
  useEffect(() => { if (deps.membership === 'manager') nameRef.current?.focus(); }, [deps.membership]);
  useEffect(() => { if (!dirty) return; const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (pending) return;
    if (!name.trim()) { setErrors({ name: fieldErrorMessage('NAME_REQUIRED', undefined, t, 'clients.errors.generic') }); focusError([true, false]); return; }
    setErrors({}); setFormError(''); setNotFound(false);
    await submit(async () => { try { const result = await deps.create(deps.canonicalClient || deps.client, name, unit);
      allow.current = true; deps.onCreated(result.name);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') { setNotFound(true); return; }
      if (reason instanceof ApiError && reason.fieldErrors.length) {
        const mapped = mapApiFieldErrors(reason, { name: { fallbackKey: 'clients.errors.generic', overrides: checkElementTypeFieldErrorOverrides },
          unit: { fallbackKey: 'checkElementTypes.errors.unitTooLong' } }, t);
        setErrors({ name: mapped.errors.name, unit: mapped.errors.unit }); if (mapped.hasUnknownField) setFormError(apiErrorMessage(reason.code, t));
        focusError([Boolean(mapped.errors.name), Boolean(mapped.errors.unit)]); return;
      }
      setFormError(reason instanceof ApiError ? apiErrorMessage(reason.code, t) : t('errors.action.GENERIC')); focusError([]);
    } });
  };
  if (deps.membership === 'forbidden') return <ForbiddenPage />;
  if (deps.membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (deps.membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('checkElementTypes.createHeading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (deps.membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;
  const listPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/check-element-types`;
  return <section className="page"><PageHeading focusOnMount>{t('checkElementTypes.createHeading')}</PageHeading><form className="user-form" onSubmit={submitForm} noValidate>
    <FormField id="check-element-type-name" label={t('checkElementTypes.name')} hint={t('checkElementTypes.nameHint')} hintId="cet-name-hint" error={errors.name} errorId="cet-name-error">
      <input ref={nameRef} id="check-element-type-name" name="name" autoComplete="off" value={name} onChange={(e) => { setName(e.target.value); setErrors({}); setFormError(''); }}
        aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'cet-name-hint cet-name-error' : 'cet-name-hint'} /></FormField>
    <FormField id="check-element-type-unit" label={t('checkElementTypes.unit')} hint={t('checkElementTypes.unitHint')} hintId="cet-unit-hint" error={errors.unit} errorId="cet-unit-error">
      <input ref={unitRef} id="check-element-type-unit" name="unit" autoComplete="off" value={unit} onChange={(e) => { setUnit(e.target.value); setErrors({}); setFormError(''); }}
        aria-invalid={Boolean(errors.unit)} aria-describedby={errors.unit ? 'cet-unit-hint cet-unit-error' : 'cet-unit-hint'} /></FormField>
    {formError && <ErrorNotice code={formError} />}<div className="user-form__actions">
      <button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('checkElementTypes.pending') : t('checkElementTypes.create')}</button>
      <Link ref={cancelRef} className="button button--secondary" to={listPath} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('checkElementTypes.cancel')}</Link>
    </div></form><ConfirmDialog open={blocker.state === 'blocked'} title={t('checkElementTypes.discardTitle')} description={t('checkElementTypes.discardDescription')}
      cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={dialogRef} returnFocusRef={cancelRef}
      onCancel={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} /></section>;
}

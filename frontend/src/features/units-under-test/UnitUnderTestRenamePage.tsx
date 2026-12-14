import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchUnitUnderTest, renameUnitUnderTest, type UnitUnderTestSummary } from '../../api/unitsUnderTest';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ClientNotFound } from '../../components/ClientNotFound';
import { BackLink } from '../../components/BackLink';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { fieldErrorMessage, mapApiFieldErrors, unitUnderTestFieldErrorOverrides } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import type { CategoryMembership } from '../categories/CategoriesPage';

export type UnitUnderTestRenameDeps = {
  client: string; canonicalClient: string; membership: CategoryMembership; unit: string;
  load(client: string, unit: string): Promise<UnitUnderTestSummary>;
  rename(client: string, unit: string, name: string, version: number): Promise<UnitUnderTestSummary>;
  onRenamed(name: string): void; onCancel(): void;
  useLeaveGuard?(dirty: boolean, pending: boolean, allowNavigation: RefObject<boolean>): { state: 'blocked' | 'unblocked'; reset?(): void; proceed?(): void };
};

function useRouterLeaveGuard(dirty: boolean, pending: boolean, allowNavigation: RefObject<boolean>) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allowNavigation.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked' as const, reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' as const };
}

export function UnitUnderTestRenamePage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const { unit = '' } = useParams(); const navigate = useNavigate();
  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`;
  return <UnitUnderTestRename deps={{ client: routeClient, canonicalClient, membership, unit, load: fetchUnitUnderTest, rename: renameUnitUnderTest,
    onRenamed: (name) => navigate(listPath, { replace: true, state: { renamed: name } }), onCancel: () => navigate(listPath), useLeaveGuard: useRouterLeaveGuard }} />;
}

export function UnitUnderTestRename({ deps }: { deps: UnitUnderTestRenameDeps }) {
  const { t } = useTranslation(); const { client, canonicalClient, membership, unit } = deps;
  const [detail, setDetail] = useState<UnitUnderTestSummary>(); const [name, setName] = useState('');
  const [loading, setLoading] = useState(true); const [loadKey, setLoadKey] = useState(0);
  const [notFound, setNotFound] = useState(false); const [clientNotFound, setClientNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [errors, setErrors] = useState<{ name?: string }>({}); const [formError, setFormError] = useState(''); const [conflict, setConflict] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null); const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null); const confirmRef = useRef<HTMLButtonElement>(null);
  const allowNavigation = useRef(false); const { pending, submit } = useSubmit(submitRef);
  const dirty = Boolean(detail && name.trim() !== detail.name.trim());
  const leaveGuard = deps.useLeaveGuard ?? useRouterLeaveGuard; const blocker = leaveGuard(dirty, pending, allowNavigation);
  const focusFirstError = useFocusFirstError([inputRef], submitRef);
  const loadRef = useRef(deps.load); loadRef.current = deps.load;
  const reload = async () => {
    setConflict(false); setLoading(true);
    try { const current = await loadRef.current(canonicalClient || client, unit); setDetail(current); setName(current.name); setErrors({}); setFormError(''); }
    catch (error) { if (error instanceof ApiError && error.status === 404 && error.code === 'UNIT_UNDER_TEST_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true); else setFailed(true); }
    finally { setLoading(false); }
  };
  useDocumentTitle('unitsUnderTest.renameDocumentTitle', { client: canonicalClient });
  useEffect(() => {
    if (membership !== 'manager') return;
    let active = true; setLoading(true); setDetail(undefined); setNotFound(false); setClientNotFound(false); setFailed(false);
    void loadRef.current(canonicalClient || client, unit).then((value) => { if (!active) return; setDetail(value); setName(value.name); })
      .catch((error: unknown) => { if (!active) return;
        if (error instanceof ApiError && error.status === 404 && error.code === 'UNIT_UNDER_TEST_NOT_FOUND') setNotFound(true);
        else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
        else setFailed(true);
      }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canonicalClient, client, loadKey, membership, unit]);
  useEffect(() => { if (!dirty) return; const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (pending || !detail) return;
    setErrors({}); setFormError(''); setConflict(false);
    if (!name.trim()) { setErrors({ name: fieldErrorMessage('NAME_REQUIRED', undefined, t, 'unitsUnderTest.errors.generic') }); focusFirstError([true]); return; }
    if (name.trim().normalize('NFC') === detail.name.trim().normalize('NFC')) { allowNavigation.current = true; deps.onCancel(); return; }
    await submit(async () => {
      try { const updated = await deps.rename(canonicalClient || client, unit, name.trim(), detail.version); allowNavigation.current = true; deps.onRenamed(updated.name); }
      catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'UNIT_UNDER_TEST_NOT_FOUND') { setNotFound(true); return; }
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') { setClientNotFound(true); return; }
        if (reason instanceof ApiError && reason.status === 409 && reason.code === 'VERSION_CONFLICT') { setConflict(true); focusFirstError([]); return; }
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, { name: { fallbackKey: 'unitsUnderTest.errors.generic', overrides: unitUnderTestFieldErrorOverrides } }, t);
          setErrors({ name: mapped.errors.name }); if (mapped.hasUnknownField || !mapped.errors.name) setFormError(reason.code); focusFirstError([Boolean(mapped.errors.name)]); return;
        }
        setFormError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR'); focusFirstError([]);
      }
    });
  };
  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('unitsUnderTest.renameHeading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`;
  if (notFound) return <section className="page"><BackLink to={listPath}>{t('unitsUnderTest.backToList')}</BackLink><PageHeading focusOnMount>{t('unitsUnderTest.notFound')}</PageHeading></section>;
  if (membership !== 'manager') return <section className="page"><p role="status">{t('categories.loadingMembership')}</p></section>;
  const guard = blocker as { state: 'blocked' | 'unblocked'; reset?(): void; proceed?(): void };
  return <section className="page">
    {(loading || (!detail && !failed)) && <><PageHeading focusOnMount>{t('unitsUnderTest.renameHeading')}</PageHeading><p role="status" aria-live="polite">{t('unitsUnderTest.loading')}</p></>}
    {failed && <><PageHeading focusOnMount>{t('unitsUnderTest.renameHeading')}</PageHeading><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('unitsUnderTest.retry')}</button></>}
    {detail && !notFound && <><PageHeading focusOnMount>{t('unitsUnderTest.renameHeading')}</PageHeading>
      {conflict && <div className="clients-version-conflict"><ErrorNotice code="VERSION_CONFLICT" /><button className="button button--secondary" type="button" onClick={() => void reload()}>{t('unitsUnderTest.reload')}</button></div>}
      <form className="user-form" onSubmit={submitForm} noValidate>
        <FormField id="unit-under-test-name" label={t('unitsUnderTest.name')} hint={t('unitsUnderTest.nameHint')} hintId="unit-under-test-name-hint" error={errors.name} errorId="unit-under-test-name-error">
          <input ref={inputRef} id="unit-under-test-name" name="name" autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); setErrors({}); setFormError(''); setConflict(false); }}
            aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'unit-under-test-name-hint unit-under-test-name-error' : 'unit-under-test-name-hint'} />
        </FormField>
        <FormField id="unit-under-test-category" label={t('unitsUnderTest.category')} hint={t('unitsUnderTest.categoryRenameHint')} hintId="unit-under-test-category-hint">
          <input id="unit-under-test-category" value={detail.category} readOnly aria-describedby="unit-under-test-category-hint" />
        </FormField>
        {formError && <ErrorNotice code={formError} />}
        <div className="user-form__actions"><button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('unitsUnderTest.renamePending') : t('unitsUnderTest.rename')}</button>
          <Link ref={cancelRef} className="button button--secondary" to={listPath} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('unitsUnderTest.cancel')}</Link></div>
      </form>
      <ConfirmDialog open={guard.state === 'blocked'} title={t('unitsUnderTest.discardTitle')} description={t('unitsUnderTest.renameDiscardDescription')}
        cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={confirmRef} returnFocusRef={cancelRef}
        onCancel={() => guard.reset?.()} onConfirm={() => guard.proceed?.()} />
    </>}
  </section>;
}

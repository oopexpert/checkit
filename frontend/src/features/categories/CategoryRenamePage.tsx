import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCategory, renameCategory, type CategorySummary } from '../../api/categories';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { BackLink } from '../../components/BackLink';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { categoryFieldErrorOverrides, fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import type { CategoryMembership } from './CategoriesPage';

export type CategoryRenameDeps = {
  client: string; canonicalClient: string; membership: CategoryMembership; category: string;
  loadCategory(client: string, category: string): Promise<CategorySummary>;
  renameCategory(client: string, category: string, name: string, version: number): Promise<CategorySummary>;
  onRenamed(name: string): void; onCancel(): void;
  useLeaveGuard?(dirty: boolean, pending: boolean, allowNavigation: RefObject<boolean>): { state: 'blocked' | 'unblocked'; reset?(): void; proceed?(): void };
};

function useRouterLeaveGuard(dirty: boolean, pending: boolean, allowNavigation: RefObject<boolean>) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allowNavigation.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked' as const, reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' as const };
}

export function CategoryRenamePage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const { category = '' } = useParams();
  const navigate = useNavigate();
  const listPath = `/my-clients/${encodeURIComponent(canonicalClient)}/categories`;
  return <CategoryRename deps={{ client: routeClient, canonicalClient, membership, category, loadCategory: fetchCategory, renameCategory,
    onRenamed: (name) => navigate(listPath, { replace: true, state: { renamed: name } }), onCancel: () => navigate(listPath), useLeaveGuard: useRouterLeaveGuard }} />;
}

export function CategoryRename({ deps }: { deps: CategoryRenameDeps }) {
  const { t } = useTranslation();
  const { client, canonicalClient, membership, category } = deps;
  const [detail, setDetail] = useState<CategorySummary>();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadKey, setLoadKey] = useState(0);
  const [notFound, setNotFound] = useState(false);
  const [clientNotFound, setClientNotFound] = useState(false);
  const [failed, setFailed] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [errors, setErrors] = useState<{ name?: string }>({});
  const [formError, setFormError] = useState('');
  const [conflict, setConflict] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const allowNavigation = useRef(false);
  const { pending, submit } = useSubmit(submitRef);
  const dirty = Boolean(detail && name.trim() !== detail.name.trim());
  const leaveGuard = deps.useLeaveGuard ?? useRouterLeaveGuard;
  const blocker = leaveGuard(dirty, pending, allowNavigation);
  const focusFirstError = useFocusFirstError([inputRef], submitRef);
  const loadCategoryRef = useRef(deps.loadCategory);
  loadCategoryRef.current = deps.loadCategory;
  const reloadCategory = async () => {
    setConflict(false);
    setLoading(true);
    try {
      const current = await loadCategoryRef.current(canonicalClient || client, category);
      setDetail(current);
      setName(current.name);
      setErrors({}); setFormError('');
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && error.code === 'CATEGORY_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else setFailed(true);
    } finally { setLoading(false); }
  };
  useDocumentTitle('categories.renameDocumentTitle', { client: canonicalClient });

  useEffect(() => {
    if (membership !== 'manager') return;
    let active = true;
    setLoading(true); setDetail(undefined); setNotFound(false); setClientNotFound(false); setFailed(false); setForbidden(false);
    void loadCategoryRef.current(canonicalClient || client, category).then((value) => {
      if (!active) return;
      setDetail(value); setName(value.name);
    }).catch((error: unknown) => {
      if (!active) return;
      if (error instanceof ApiError && error.status === 404 && error.code === 'CATEGORY_NOT_FOUND') setNotFound(true);
      else if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') setClientNotFound(true);
      else if (error instanceof ApiError && error.status === 403 && error.code === 'FORBIDDEN') setForbidden(true);
      else setFailed(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [canonicalClient, category, client, loadKey, membership]);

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
      setErrors({ name: fieldErrorMessage('NAME_REQUIRED', undefined, t, 'clients.errors.generic') }); focusFirstError([true]); return;
    }
    if (name.trim().normalize('NFC') === detail.name.trim().normalize('NFC')) { allowNavigation.current = true; deps.onCancel(); return; }
    await submit(async () => {
      try {
        const updated = await deps.renameCategory(canonicalClient || client, category, name.trim(), detail.version);
        allowNavigation.current = true; deps.onRenamed(updated.name);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CATEGORY_NOT_FOUND') { setNotFound(true); return; }
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') { setClientNotFound(true); return; }
        if (reason instanceof ApiError && reason.status === 409 && reason.code === 'VERSION_CONFLICT') { setConflict(true); focusFirstError([]); return; }
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, { name: { fallbackKey: 'clients.errors.generic', overrides: categoryFieldErrorOverrides } }, t);
          setErrors({ name: mapped.errors.name }); if (mapped.hasUnknownField || !mapped.errors.name) setFormError(reason.code); focusFirstError([Boolean(mapped.errors.name)]); return;
        }
        setFormError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR'); focusFirstError([]);
      }
    });
  };

  if (membership === 'forbidden' || forbidden) return <ForbiddenPage />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('categories.renameHeading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership === 'not-found' || clientNotFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (notFound) return <section className="page"><BackLink to={`/my-clients/${encodeURIComponent(canonicalClient)}/categories`}>{t('categories.backToList')}</BackLink><PageHeading focusOnMount>{t('categories.notFound')}</PageHeading></section>;
  if (membership !== 'manager') return <section className="page"><p role="status">{t('categories.loadingMembership')}</p></section>;
  const guard = blocker as { state: 'blocked' | 'unblocked'; reset?(): void; proceed?(): void };
  return <section className="page">
    {(loading || (!detail && !failed)) && <><PageHeading focusOnMount>{t('categories.renameHeading')}</PageHeading><p role="status" aria-live="polite">{t('categories.loading')}</p></>}
    {failed && <><PageHeading focusOnMount>{t('categories.renameHeading')}</PageHeading><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setLoadKey((key) => key + 1)}>{t('categories.retry')}</button></>}
    {detail && !notFound && <>
      <PageHeading focusOnMount>{t('categories.renameHeading')}</PageHeading>
      {conflict && <div className="clients-version-conflict"><ErrorNotice code="VERSION_CONFLICT" /><button className="button button--secondary" type="button" onClick={() => void reloadCategory()}>{t('categories.reload')}</button></div>}
      <form className="user-form" onSubmit={submitForm} noValidate>
        <FormField id="category-name" label={t('categories.name')} hint={t('categories.nameHint')} hintId="category-name-hint" error={errors.name} errorId="category-name-error">
          <input ref={inputRef} id="category-name" name="name" autoComplete="off" value={name} onChange={(event) => { setName(event.target.value); setErrors({}); setFormError(''); setConflict(false); }}
            aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'category-name-hint category-name-error' : 'category-name-hint'} />
        </FormField>
        {formError && <ErrorNotice code={formError} />}
        <div className="user-form__actions"><button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('categories.renamePending') : t('categories.rename')}</button>
          <Link ref={cancelRef} className="button button--secondary" to={`/my-clients/${encodeURIComponent(canonicalClient)}/categories`} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('categories.cancel')}</Link></div>
      </form>
      <ConfirmDialog open={guard.state === 'blocked'} title={t('categories.discardTitle')} description={t('categories.renameDiscardDescription')}
        cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={confirmRef} returnFocusRef={cancelRef}
        onCancel={() => guard.reset?.()} onConfirm={() => guard.proceed?.()} />
    </>}
  </section>;
}

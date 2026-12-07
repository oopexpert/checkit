import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { createCategory } from '../../api/categories';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { categoryFieldErrorOverrides, fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { useManagerClient } from '../clients/useManagerClient';

export type CategoryCreateDeps = {
  client: string;
  membership: import('./CategoriesPage').CategoryMembership;
  canonicalClient: string;
  createCategory(client: string, name: string): Promise<{ name: string; version: number }>;
  onCreated(name: string): void;
  onCancel(): void;
  useLeaveGuard?(dirty: boolean, pending: boolean, allowNavigation: RefObject<boolean>): LeaveGuard;
};
export interface LeaveGuard { state: 'blocked' | 'unblocked'; reset?(): void; proceed?(): void }

export function CategoryCreatePage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const navigate = useNavigate();
  const onCreated = (name: string) => navigate(`/my-clients/${encodeURIComponent(canonicalClient)}/categories`, { replace: true, state: { newlyCreated: name } });
  const onCancel = () => navigate(`/my-clients/${encodeURIComponent(canonicalClient)}/categories`);
  return <CategoryCreate deps={{ client: routeClient, canonicalClient, membership, createCategory,
    onCreated, onCancel, useLeaveGuard: useRouterLeaveGuard }} />;
}

function useRouterLeaveGuard(dirty: boolean, pending: boolean, allowNavigation: RefObject<boolean>): LeaveGuard {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allowNavigation.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked', reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' };
}

export function CategoryCreate({ deps }: { deps: CategoryCreateDeps }) {
  const { t } = useTranslation();
  const { canonicalClient, membership, client } = deps;
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<{ name?: string }>({});
  const [formError, setFormError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null);
  const dialogConfirmRef = useRef<HTMLButtonElement>(null);
  const focusFirstError = useFocusFirstError([nameRef], submitRef);
  const { pending, submit } = useSubmit(submitRef);
  const allowNavigation = useRef(false);
  const dirty = name.length > 0;
  const useLeaveGuard = deps.useLeaveGuard ?? useRouterLeaveGuard;
  const blocker = useLeaveGuard(dirty, pending, allowNavigation);
  useDocumentTitle('categories.createDocumentTitle', { client: canonicalClient });

  useEffect(() => {
    if (membership === 'manager') nameRef.current?.focus();
  }, [membership]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    if (!name.trim()) {
      setErrors({ name: fieldErrorMessage('NAME_REQUIRED', undefined, t, 'clients.errors.generic') });
      focusFirstError([true]);
      return;
    }
    setErrors({}); setFormError(''); setNotFound(false);
    await submit(async () => {
      try {
        const category = await deps.createCategory(canonicalClient || client, name);
        allowNavigation.current = true;
        deps.onCreated(category.name);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') { setNotFound(true); return; }
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, { name: { fallbackKey: 'clients.errors.generic', overrides: categoryFieldErrorOverrides } }, t);
          setErrors({ name: mapped.errors.name });
          if (mapped.hasUnknownField || !mapped.errors.name) setFormError(reason.code);
          focusFirstError([Boolean(mapped.errors.name)]);
          return;
        }
        setFormError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR');
        focusFirstError([]);
      }
    });
  };

  if (membership === 'forbidden') return <ForbiddenPage />;
  if (membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('categories.createHeading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const cancelPath = `/my-clients/${encodeURIComponent(canonicalClient)}/categories`;
  return <section className="page">
    <PageHeading focusOnMount>{t('categories.createHeading')}</PageHeading>
    <form className="user-form" onSubmit={submitForm} noValidate>
      <FormField id="category-name" label={t('categories.name')} hint={t('categories.nameHint')} hintId="category-name-hint" error={errors.name} errorId="category-name-error">
        <input ref={nameRef} id="category-name" name="name" autoComplete="off" value={name}
          onChange={(event) => { setName(event.target.value); setErrors({}); setFormError(''); }}
          aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'category-name-hint category-name-error' : 'category-name-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions">
        <button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('categories.pending') : t('categories.create')}</button>
      <Link ref={cancelRef} className="button button--secondary" to={cancelPath} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('categories.cancel')}</Link>
      </div>
    </form>
    <ConfirmDialog open={blocker.state === 'blocked'} title={t('categories.discardTitle')} description={t('categories.discardDescription')}
      cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={dialogConfirmRef} returnFocusRef={cancelRef}
      onCancel={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} />
  </section>;
}

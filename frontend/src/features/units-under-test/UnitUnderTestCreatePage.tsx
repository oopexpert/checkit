import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchCategories } from '../../api/categories';
import { createUnitUnderTest } from '../../api/unitsUnderTest';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FilterCombobox } from '../../components/UserCombobox';
import { FormField } from '../../components/FormField';
import { apiErrorMessage, fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import type { LeaveGuard } from '../categories/CategoryCreatePage';
import { useManagerClient } from '../clients/useManagerClient';

type Membership = import('../clients/useManagerClient').ManagerClientState;
export type UnitUnderTestCreateDeps = { client: string; canonicalClient: string; membership: Membership;
  loadCategories(client: string): Promise<{ client: { name: string }; categories: { name: string; version: number }[] }>;
  create(client: string, name: string, category: string): Promise<{ name: string; category: string; version: number }>;
  onCreated(name: string): void; onCancel(): void; useLeaveGuard?(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard };
export function UnitUnderTestCreatePage() {
  const { routeClient, canonicalClient, membership } = useManagerClient(); const navigate = useNavigate();
  return <UnitUnderTestCreate deps={{ client: routeClient, canonicalClient, membership, loadCategories: fetchCategories, create: createUnitUnderTest,
    onCreated: (name) => navigate(`/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`, { replace: true, state: { newlyCreated: name } }),
    onCancel: () => navigate(`/my-clients/${encodeURIComponent(canonicalClient)}/units-under-test`), useLeaveGuard: routerGuard }} />;
}
function routerGuard(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allow.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked', reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' };
}
export function UnitUnderTestCreate({ deps }: { deps: UnitUnderTestCreateDeps }) {
  const { t } = useTranslation(); const [name, setName] = useState(''); const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<string[]>([]); const [categoryState, setCategoryState] = useState<'loading'|'ready'|'error'>('loading');
  const [errors, setErrors] = useState<{name?: string; category?: string}>({}); const [formError, setFormError] = useState(''); const [notFound, setNotFound] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null); const categoryRef = useRef<HTMLInputElement>(null); const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null); const dialogRef = useRef<HTMLButtonElement>(null); const focusError = useFocusFirstError([nameRef, categoryRef], submitRef);
  const { pending, submit } = useSubmit(submitRef); const allow = useRef(false); const dirty = Boolean(name || category);
  const blocker = (deps.useLeaveGuard ?? routerGuard)(dirty, pending, allow); useDocumentTitle('unitsUnderTest.createDocumentTitle', { client: deps.canonicalClient });
  const loadCategoriesRef = useRef(deps.loadCategories); loadCategoriesRef.current = deps.loadCategories;
  const load = async () => { setCategoryState('loading'); try { const result = await loadCategoriesRef.current(deps.canonicalClient || deps.client); setCategories(result.categories.map((item) => item.name)); setCategoryState('ready'); }
    catch { setCategoryState('error'); } };
  useEffect(() => { if (deps.membership === 'manager') { nameRef.current?.focus(); void load(); } }, [deps.membership]);
  useEffect(() => { if (!dirty) return; const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; }; window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn); }, [dirty]);
  const submitForm = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (pending) return;
    const invalidName = !name.trim(); const invalidCategory = !category.trim();
    if (invalidName || invalidCategory) { setErrors({ ...(invalidName ? { name: fieldErrorMessage('NAME_REQUIRED', undefined, t, 'clients.errors.generic') } : {}),
      ...(invalidCategory ? { category: fieldErrorMessage('CATEGORY_REQUIRED', undefined, t, 'unitsUnderTest.errors.categoryRequired') } : {}) }); focusError([invalidName, invalidCategory]); return; }
    setErrors({}); setFormError(''); setNotFound(false); await submit(async () => { try { const result = await deps.create(deps.canonicalClient || deps.client, name, category); allow.current = true; deps.onCreated(result.name); }
      catch (reason) { if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') { setNotFound(true); return; }
        if (reason instanceof ApiError && reason.fieldErrors.length) { const mapped = mapApiFieldErrors(reason, {
          name: { fallbackKey: 'clients.errors.generic', overrides: { NAME_TAKEN: 'unitsUnderTest.errors.nameTaken', NAME_INVALID: 'unitsUnderTest.errors.nameInvalid', NAME_RESERVED: 'checkElementTypes.errors.nameReserved' } },
          category: { fallbackKey: 'unitsUnderTest.errors.generic', overrides: { CATEGORY_REQUIRED: 'unitsUnderTest.errors.categoryRequired', CATEGORY_UNKNOWN: 'unitsUnderTest.errors.categoryUnknown' } } }, t);
          setErrors({ name: mapped.errors.name, category: mapped.errors.category }); if (mapped.hasUnknownField) setFormError(apiErrorMessage(reason.code, t)); focusError([Boolean(mapped.errors.name), Boolean(mapped.errors.category)]); return; }
        setFormError(reason instanceof ApiError ? apiErrorMessage(reason.code, t) : t('errors.action.GENERIC')); focusError([]); } });
  };
  if (deps.membership === 'forbidden') return <ForbiddenPage />;
  if (deps.membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (deps.membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('unitsUnderTest.createHeading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (deps.membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;
  const listPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/units-under-test`;
  return <main className="page"><PageHeading focusOnMount>{t('unitsUnderTest.createHeading')}</PageHeading><form className="user-form" onSubmit={submitForm} noValidate>
    <FormField id="unit-under-test-name" label={t('unitsUnderTest.name')} hint={t('unitsUnderTest.nameHint')} hintId="uut-name-hint" error={errors.name} errorId="uut-name-error">
      <input ref={nameRef} id="unit-under-test-name" name="name" autoComplete="off" value={name} onChange={(e) => { setName(e.target.value); setErrors({}); setFormError(''); }} aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'uut-name-hint uut-name-error' : 'uut-name-hint'} /></FormField>
    <div id="uut-category-field"><FilterCombobox label={t('unitsUnderTest.category')} hint={t('unitsUnderTest.categoryHint')} error={errors.category} options={categories} state={categoryState} value={category}
      onChange={(value) => { setCategory(value); setErrors({}); setFormError(''); }} retry={() => void load()} inputRef={categoryRef} resetKey={categories.length}
      listLabel={t('unitsUnderTest.category')} loadingText={t('unitsUnderTest.categoriesLoading')} emptyText={t('unitsUnderTest.noMatchingCategory')}
      disabled={categoryState !== 'ready' || categories.length === 0} unavailableMessage={t('unitsUnderTest.categoriesUnavailable')}
      emptyContent={categoryState === 'ready' && categories.length === 0 ? <p>{t('unitsUnderTest.noCategories')} <Link to={`/my-clients/${encodeURIComponent(deps.canonicalClient)}/categories`}>{t('unitsUnderTest.categoriesLink')}</Link></p> : undefined} /></div>
    {formError && <ErrorNotice code={formError} />}<div className="user-form__actions">
      <button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('unitsUnderTest.pending') : t('unitsUnderTest.create')}</button>
      <Link ref={cancelRef} className="button button--secondary" to={listPath} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('unitsUnderTest.cancel')}</Link>
    </div></form><ConfirmDialog open={blocker.state === 'blocked'} title={t('unitsUnderTest.discardTitle')} description={t('unitsUnderTest.discardDescription')}
      cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={dialogRef} returnFocusRef={cancelRef}
      onCancel={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} /></main>;
}

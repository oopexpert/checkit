import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { deleteClient, fetchClient, renameClient, type ClientContentCounts, type ClientDetail, type ClientSummary } from '../../api/clients';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { BackLink } from '../../components/BackLink';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import type { LeaveGuard } from '../categories/CategoryCreatePage';

type FieldErrors = { name?: string };
type ClientTranslate = (key: string, options?: Record<string, string | number>) => string;

export type ClientRenameDeps = {
  client: string;
  load(client: string): Promise<ClientDetail>;
  rename(client: string, name: string, version: number): Promise<ClientSummary>;
  remove(client: string): Promise<void>;
  onRenamed(name: string): void;
  onDeleted(): void;
  onCancel(): void;
  useLeaveGuard?(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard;
};

function routerGuard(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending
    && !allow.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked'
    ? { state: 'blocked', reset: () => blocker.reset(), proceed: () => blocker.proceed() }
    : { state: 'unblocked' };
}

export function ClientRenamePage() {
  const navigate = useNavigate();
  const { client: routeName = '' } = useParams();
  return <ClientRename deps={{ client: routeName, load: fetchClient, rename: renameClient, remove: deleteClient,
    onRenamed: (name) => navigate('/clients', { replace: true, state: { renamed: name } }),
    onDeleted: () => navigate('/clients', { replace: true }), onCancel: () => navigate('/clients', { replace: true }), useLeaveGuard: routerGuard }} />;
}

export function ClientRename({ deps }: { deps: ClientRenameDeps }) {
  const { t } = useTranslation();
  const translate = t as unknown as ClientTranslate;
  const routeName = deps.client;
  const [client, setClient] = useState<ClientDetail>();
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [notFound, setNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [versionConflict, setVersionConflict] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const discardButtonRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null);
  const focusFirstError = useFocusFirstError([nameRef], submitButtonRef);
  const { pending, submit } = useSubmit(submitButtonRef);
  const allowNavigation = useRef(false);
  const loadClientRef = useRef(deps.load);
  loadClientRef.current = deps.load;
  const dirty = Boolean(client && name.trim() !== client.name.trim());
  const blocker = (deps.useLeaveGuard ?? routerGuard)(dirty, pending, allowNavigation);
  useDocumentTitle('clients.renameDocumentTitle');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setClient(undefined);
    setNotFound(false);
    setForbidden(false);
    setLoadError(false);
    void loadClientRef.current(routeName).then((result) => {
      if (!active) return;
      setClient(result);
      setName(result.name);
    }).catch((reason: unknown) => {
      if (!active) return;
      if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') setNotFound(true);
      else if (reason instanceof ApiError && reason.status === 403 && reason.code === 'FORBIDDEN') setForbidden(true);
      else setLoadError(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [routeName, loadAttempt]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !client) return;
    setErrors({});
    setFormError('');
    setVersionConflict(false);
    if (!name.trim()) {
      setErrors({ name: fieldErrorMessage('NAME_REQUIRED', undefined, t, 'clients.errors.generic') });
      focusFirstError([true]);
      return;
    }
    if (name.trim() === client.name.trim()) {
      allowNavigation.current = true;
      deps.onCancel();
      return;
    }
    await submit(async () => {
      try {
        const renamed = await deps.rename(routeName, name.trim(), client.version);
        allowNavigation.current = true;
        deps.onRenamed(renamed.name);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') {
          setNotFound(true);
          return;
        }
        if (reason instanceof ApiError && reason.status === 403 && reason.code === 'FORBIDDEN') {
          setForbidden(true);
          return;
        }
        if (reason instanceof ApiError && reason.status === 409 && reason.code === 'VERSION_CONFLICT') {
          setVersionConflict(true);
          focusFirstError([]);
          return;
        }
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, { name: { fallbackKey: 'clients.errors.generic' } }, t);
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

  const updateName = (value: string) => {
    setName(value);
    setErrors({});
    setFormError('');
    setVersionConflict(false);
  };
  const cancelDiscard = () => blocker.reset?.();
  const confirmDiscard = () => blocker.proceed?.();

  if (forbidden) return <ForbiddenPage />;

  return <section className="page">
    {loading && <><PageHeading focusOnMount>{t('clients.renameHeading')}</PageHeading><p className="status-loading" role="status" aria-live="polite">{t('clients.loadingDetail')}</p></>}
    {notFound && <><BackLink to="/clients">{t('clients.backToList')}</BackLink><PageHeading focusOnMount>{t('clients.notFound')}</PageHeading></>}
    {loadError && <><PageHeading focusOnMount>{t('clients.renameHeading')}</PageHeading><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>{t('clients.retry')}</button></>}
    {client && !notFound && <>
      <PageHeading focusOnMount focusKey={routeName}>{t('clients.renameHeading')}</PageHeading>
      {versionConflict && <div className="clients-version-conflict">
        <ErrorNotice code="VERSION_CONFLICT" />
        <button className="button button--secondary" type="button" onClick={() => { setVersionConflict(false); setLoadAttempt((attempt) => attempt + 1); }}>{t('clients.reload')}</button>
      </div>}
      <form className="user-form" onSubmit={submitForm} noValidate>
        <FormField id="client-name" label={t('clients.name')} hint={t('clients.nameHint')} hintId="client-name-hint"
          error={errors.name} errorId="client-name-error">
          <input ref={nameRef} id="client-name" name="name" autoComplete="off" value={name}
            onChange={(event) => updateName(event.target.value)} aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'client-name-hint client-name-error' : 'client-name-hint'} />
        </FormField>
        {formError && <ErrorNotice code={formError} />}
        <div className="user-form__actions">
          <button ref={submitButtonRef} className="button" type="submit" disabled={pending}>{pending ? t('clients.renamePending') : t('clients.save')}</button>
          <Link ref={cancelRef} className="button button--secondary" to="/clients">{t('clients.cancel')}</Link>
        </div>
      </form>
      <ConfirmDialog open={blocker.state === 'blocked'} title={t('clients.discardTitle')}
        description={t('clients.renameDiscardDescription')} cancelLabel={t('clients.continueEditing')}
        confirmLabel={t('clients.discard')} confirmButtonRef={discardButtonRef} returnFocusRef={cancelRef}
        onCancel={cancelDiscard} onConfirm={confirmDiscard} />
      <DeleteEntityAction name={client.name} labels={{ action: 'clients.delete.action', accessible: 'clients.delete.accessible',
        title: 'clients.delete.title', cancel: 'clients.delete.cancel', confirm: 'clients.delete.confirm',
        pending: 'clients.delete.pending', notFound: 'clients.delete.notFound' }}
        description={clientDeletionDescription(client.counts, translate)} remove={() => deps.remove(routeName)}
        onDeleted={() => { allowNavigation.current = true; deps.onDeleted(); }}
        onGone={() => setNotFound(true)} />
    </>}
  </section>;
}

export function clientDeletionDescription(counts: ClientContentCounts, t: ClientTranslate): string {
  const items: string[] = [];
  if (counts.profiles > 0) {
    const released = counts.releasedProfiles > 0
      ? t('clients.delete.counts.releasedProfiles', { count: counts.releasedProfiles })
      : '';
    items.push(t('clients.delete.counts.profiles', { count: counts.profiles, released }));
  }
  const countKeys = [
    [counts.categories, 'clients.delete.counts.categories'],
    [counts.checkElementTypes, 'clients.delete.counts.checkElementTypes'],
    [counts.unitsUnderTest, 'clients.delete.counts.unitsUnderTest'],
    [counts.checks, 'clients.delete.counts.checks'],
  ] as const;
  for (const [count, key] of countKeys) {
    if (count > 0) items.push(t(key, { count }));
  }
  return items.length > 0
    ? t('clients.delete.descriptionWithCounts', { list: items.join(t('clients.delete.counts.separator')) })
    : t('clients.delete.descriptionEmpty');
}

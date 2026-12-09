import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { createProfile } from '../../api/profiles';
import { ClientNotFound } from '../../components/ClientNotFound';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useManagerClient } from '../clients/useManagerClient';
import type { LeaveGuard } from '../categories/CategoryCreatePage';

export interface ProfileCreateDeps {
  client: string;
  canonicalClient: string;
  membership: import('../clients/useManagerClient').ManagerClientState;
  create(client: string, name: string): Promise<{ name: string; version: number }>;
  onCreated(name: string): void;
  onCancel(): void;
  useLeaveGuard?(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard;
}

export function ProfileCreatePage() {
  const { routeClient, canonicalClient, membership } = useManagerClient();
  const navigate = useNavigate();
  const list = `/my-clients/${encodeURIComponent(canonicalClient)}/profiles`;
  return <ProfileCreate deps={{ client: routeClient, canonicalClient, membership, create: createProfile,
    onCreated: (name) => navigate(list, { replace: true, state: { newlyCreated: name } }),
    onCancel: () => navigate(list), useLeaveGuard: routerGuard }} />;
}

function routerGuard(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allow.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked', reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' };
}

const profileFieldOverrides = {
  NAME_REQUIRED: 'profiles.errors.nameRequired',
  NAME_TOO_LONG: 'profiles.errors.nameTooLong',
  NAME_TAKEN: 'profiles.errors.nameTaken',
  NAME_INVALID: 'profiles.errors.nameInvalid',
  NAME_RESERVED: 'profiles.errors.nameReserved',
};

export function ProfileCreate({ deps }: { deps: ProfileCreateDeps }) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [formError, setFormError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const focusError = useFocusFirstError([nameRef], submitRef);
  const { pending, submit } = useSubmit(submitRef);
  const allow = useRef(false);
  const dirty = Boolean(name);
  const blocker = (deps.useLeaveGuard ?? routerGuard)(dirty, pending, allow);
  useDocumentTitle('profiles.createDocumentTitle', { client: deps.canonicalClient });

  useEffect(() => { if (deps.membership === 'manager') nameRef.current?.focus(); }, [deps.membership]);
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
      setError(fieldErrorMessage('NAME_REQUIRED', undefined, t, 'profiles.errors.generic'));
      focusError([true]);
      return;
    }
    setError(''); setFormError(''); setNotFound(false);
    await submit(async () => {
      try {
        const result = await deps.create(deps.canonicalClient || deps.client, name);
        allow.current = true;
        deps.onCreated(result.name);
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'CLIENT_NOT_FOUND') { setNotFound(true); return; }
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, { name: { fallbackKey: 'profiles.errors.generic', overrides: profileFieldOverrides } }, t);
          setError(mapped.errors.name ?? '');
          if (mapped.hasUnknownField || !mapped.errors.name) setFormError(reason.code);
          focusError([Boolean(mapped.errors.name)]);
          return;
        }
        setFormError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR');
        focusError([]);
      }
    });
  };

  if (deps.membership === 'forbidden') return <ForbiddenPage />;
  if (deps.membership === 'not-found' || notFound) return <ClientNotFound backTo="/my-clients" backLabel={t('myClients.heading')} />;
  if (deps.membership === 'failed') return <section className="page"><PageHeading focusOnMount>{t('profiles.createHeading')}</PageHeading><ErrorNotice code="GENERIC" /></section>;
  if (deps.membership !== 'manager') return <section className="page"><p className="status-loading" role="status">{t('categories.loadingMembership')}</p></section>;

  const listPath = `/my-clients/${encodeURIComponent(deps.canonicalClient)}/profiles`;
  return <section className="page">
    <PageHeading focusOnMount>{t('profiles.createHeading')}</PageHeading>
    <form className="user-form" onSubmit={submitForm} noValidate>
      <FormField id="profile-name" label={t('profiles.name')} hint={`${t('profiles.nameHint')} ${t('profiles.schemaHint', { client: deps.canonicalClient })}`} hintId="profile-name-hint" error={error || undefined} errorId="profile-name-error">
        <input ref={nameRef} id="profile-name" name="name" autoComplete="off" value={name}
          onChange={(event) => { setName(event.target.value); setError(''); setFormError(''); }}
          aria-invalid={Boolean(error)} aria-describedby={error ? 'profile-name-hint profile-name-error' : 'profile-name-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions">
        <button ref={submitRef} className="button" type="submit" disabled={pending}>{pending ? t('profiles.pending') : t('profiles.create')}</button>
        <Link ref={cancelRef} className="button button--secondary" to={listPath} onClick={(event) => { event.preventDefault(); deps.onCancel(); }}>{t('profiles.cancel')}</Link>
      </div>
    </form>
    <ConfirmDialog open={blocker.state === 'blocked'} title={t('profiles.discardTitle')} description={t('profiles.discardDescription')}
      cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={confirmRef} returnFocusRef={cancelRef}
      onCancel={() => blocker.reset?.()} onConfirm={() => blocker.proceed?.()} />
  </section>;
}

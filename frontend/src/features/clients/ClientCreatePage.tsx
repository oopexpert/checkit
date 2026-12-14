import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { createClient } from '../../api/clients';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';

type FieldErrors = { name?: string };

export function ClientCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const nameRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const discardButtonRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null);
  const fieldRefs = [nameRef] as const;
  const focusFirstError = useFocusFirstError(fieldRefs, submitButtonRef);
  const { pending, submit } = useSubmit(submitButtonRef);
  const allowNavigation = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending
    && !allowNavigation.current && currentLocation.pathname !== nextLocation.pathname);
  useDocumentTitle('clients.createDocumentTitle');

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
    setErrors({});
    setFormError('');
    await submit(async () => {
      try {
        const client = await createClient(name);
        allowNavigation.current = true;
        setDirty(false);
        void navigate('/clients', { replace: true, state: { newlyCreated: client.name } });
      } catch (reason) {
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

  const cancelDiscard = () => blocker.reset?.();
  const confirmDiscard = () => blocker.proceed?.();

  return <section className="page">
    <PageHeading focusOnMount>{t('clients.createHeading')}</PageHeading>
    <form className="user-form" onSubmit={submitForm} noValidate>
      <FormField id="client-name" label={t('clients.name')} hint={t('clients.nameHint')} hintId="client-name-hint"
        error={errors.name} errorId="client-name-error">
        <input ref={nameRef} id="client-name" name="name" autoComplete="off" value={name}
          onChange={(event) => { setName(event.target.value); setDirty(event.target.value.length > 0); setErrors({}); setFormError(''); }}
          aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'client-name-hint client-name-error' : 'client-name-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions">
        <button ref={submitButtonRef} className="button" type="submit" disabled={pending}>{pending ? t('clients.pending') : t('clients.create')}</button>
        <Link ref={cancelRef} className="button button--secondary" to="/clients">{t('clients.cancel')}</Link>
      </div>
    </form>
    <ConfirmDialog open={blocker.state === 'blocked'} title={t('clients.discardTitle')}
      description={t('clients.discardDescription')} cancelLabel={t('clients.continueEditing')}
      confirmLabel={t('clients.discard')} confirmButtonRef={discardButtonRef} returnFocusRef={cancelRef}
      onCancel={cancelDiscard} onConfirm={confirmDiscard} />
  </section>;
}

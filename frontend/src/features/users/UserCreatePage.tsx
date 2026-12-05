import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchPolicies, type Policies } from '../../api/policies';
import { createUser } from '../../api/users';
import { AppFrame } from '../../components/AppFrame';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';

type Field = 'username' | 'initialPassword';
type FieldErrors = Partial<Record<Field, string>>;

function fieldError(code: string, params: Record<string, string | number> | undefined, t: ReturnType<typeof useTranslation>['t']): string {
  switch (code) {
    case 'USERNAME_REQUIRED': return t('users.errors.usernameRequired');
    case 'USERNAME_TOO_SHORT': return t('users.errors.usernameTooShort', params ?? {});
    case 'USERNAME_TOO_LONG': return t('users.errors.usernameTooLong', params ?? {});
    case 'USERNAME_INVALID_CHARS': return t('users.errors.usernameInvalid');
    case 'USERNAME_RESERVED': return t('users.errors.usernameReserved');
    case 'USERNAME_TAKEN': return t('users.errors.usernameTaken');
    case 'PASSWORD_REQUIRED': return t('users.errors.passwordRequired');
    case 'PASSWORD_TOO_SHORT': return t('users.errors.passwordTooShort', params ?? {});
    case 'PASSWORD_TOO_LONG': return t('users.errors.passwordTooLong', params ?? {});
    default: return t('users.errors.generic');
  }
}

export function UserCreatePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [initialPassword, setInitialPassword] = useState('');
  const [dirty, setDirty] = useState(false);
  const [policies, setPolicies] = useState<Policies>();
  const [policyFailed, setPolicyFailed] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLAnchorElement>(null);
  const { pending, submit } = useSubmit(submitButtonRef);
  const allowNavigation = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending
    && !allowNavigation.current && currentLocation.pathname !== nextLocation.pathname);
  useDocumentTitle('users.createDocumentTitle');

  useEffect(() => {
    let active = true;
    void fetchPolicies().then((result) => { if (active) setPolicies(result); }).catch(() => { if (active) setPolicyFailed(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (blocker.state === 'blocked') document.getElementById('discard-dialog-continue')?.focus();
  }, [blocker.state]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const updateUsername = (value: string) => { setUsername(value); setDirty(true); setErrors((current) => ({ ...current, username: undefined })); setFormError(false); };
  const updatePassword = (value: string) => { setInitialPassword(value); setDirty(true); setErrors((current) => ({ ...current, initialPassword: undefined })); setFormError(false); };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const next: FieldErrors = {};
    if (!username.trim()) next.username = t('users.errors.usernameRequired');
    if (!initialPassword) next.initialPassword = t('users.errors.passwordRequired');
    if (Object.keys(next).length) {
      setErrors(next);
      if (next.username) usernameRef.current?.focus(); else passwordRef.current?.focus();
      return;
    }
    setErrors({}); setFormError(false);
    await submit(async () => {
      try {
        const createdUser = await createUser(username, initialPassword);
        allowNavigation.current = true;
        setDirty(false);
        navigate('/users', { replace: true, state: { newlyCreated: createdUser.username } });
      } catch (reason) {
        setInitialPassword('');
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const serverErrors: FieldErrors = {};
          for (const error of reason.fieldErrors) {
            if (error.field === 'username') serverErrors.username = fieldError(error.code, error.params, t);
            if (error.field === 'initialPassword') serverErrors.initialPassword = fieldError(error.code, error.params, t);
          }
          setErrors(serverErrors);
          if (serverErrors.username) usernameRef.current?.focus(); else if (serverErrors.initialPassword) passwordRef.current?.focus();
        } else setFormError(true);
      }
    });
  };

  const usernameHint = policies ? t('users.usernamePolicy', { min: policies.username.minLength, max: policies.username.maxLength })
    : policyFailed ? t('users.policyUnavailable') : t('users.policyLoading');
  const passwordHint = policies ? t('users.passwordPolicy', { min: policies.password.minLength, max: policies.password.maxLength })
    : policyFailed ? t('users.policyUnavailable') : t('users.policyLoading');

  return <AppFrame><section className="page">
    <PageHeading focusOnMount>{t('users.createHeading')}</PageHeading>
    <form className="user-form" onSubmit={submitForm} noValidate>
      <div className="form-field">
        <label htmlFor="new-username">{t('users.username')}</label>
        <p className="form-hint" id="username-hint">{usernameHint}</p>
        <input ref={usernameRef} id="new-username" name="username" autoComplete="username" value={username} onChange={(event) => updateUsername(event.target.value)} aria-invalid={Boolean(errors.username)} aria-describedby={errors.username ? 'username-hint username-error' : 'username-hint'} />
        {errors.username && <p className="field-error" id="username-error">{errors.username}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="initial-password">{t('users.initialPassword')}</label>
        <p className="form-hint" id="initial-password-hint">{passwordHint}</p>
        <input ref={passwordRef} id="initial-password" name="initialPassword" type="password" autoComplete="new-password" value={initialPassword} onChange={(event) => updatePassword(event.target.value)} aria-invalid={Boolean(errors.initialPassword)} aria-describedby={errors.initialPassword ? 'initial-password-hint initial-password-error' : 'initial-password-hint'} />
        {errors.initialPassword && <p className="field-error" id="initial-password-error">{errors.initialPassword}</p>}
      </div>
      <p className="form-hint">{t('users.firstLoginHint')}</p>
      {formError && <ErrorNotice code="GENERIC" />}
      <div className="user-form__actions">
        <button ref={submitButtonRef} className="button" type="submit" disabled={pending}>{pending ? t('users.pending') : t('users.create')}</button>
        <Link ref={cancelRef} className="button button--secondary" to="/users">{t('users.cancel')}</Link>
      </div>
    </form>
  </section>
  {blocker.state === 'blocked' && <div className="dialog-backdrop"><section className="discard-dialog" role="dialog" aria-modal="true" aria-labelledby="discard-title" aria-describedby="discard-description" onKeyDown={(event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      blocker.reset?.();
      window.setTimeout(() => cancelRef.current?.focus(), 0);
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]');
    const first = controls[0]; const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }}>
    <h2 id="discard-title">{t('users.discardTitle')}</h2><p id="discard-description">{t('users.discardDescription')}</p>
    <div className="user-form__actions"><button id="discard-dialog-continue" className="button button--secondary" type="button" onClick={() => { blocker.reset?.(); window.setTimeout(() => cancelRef.current?.focus(), 0); }}>{t('users.continueEditing')}</button><button className="button" type="button" onClick={() => blocker.proceed?.()}>{t('users.discard')}</button></div>
  </section></div>}
  </AppFrame>;
}

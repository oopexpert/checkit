import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchPolicies, type PasswordPolicy } from '../../api/policies';
import { getUser, resetPassword, type UserSummary } from '../../api/users';
import { AppFrame } from '../../components/AppFrame';
import { ErrorNotice } from '../../components/ErrorNotice';
import { PageHeading } from '../../components/PageHeading';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';

function passwordError(code: string, params: Record<string, string | number> | undefined, t: ReturnType<typeof useTranslation>['t']): string {
  switch (code) {
    case 'PASSWORD_REQUIRED': return t('users.errors.passwordRequired');
    case 'PASSWORD_TOO_SHORT': return t('users.errors.passwordTooShort', params ?? {});
    case 'PASSWORD_TOO_LONG': return t('users.errors.passwordTooLong', params ?? {});
    default: return t('users.errors.generic');
  }
}

export function UserDetailPage() {
  const { t } = useTranslation();
  const { username = '' } = useParams();
  const [user, setUser] = useState<UserSummary>();
  const [loading, setLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [notFound, setNotFound] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [policy, setPolicy] = useState<PasswordPolicy>();
  const [policyFailed, setPolicyFailed] = useState(false);
  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(resetButtonRef);
  useDocumentTitle('users.detailDocumentTitle');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setUser(undefined);
    setNotFound(false);
    setForbidden(false);
    setLoadError(false);
    void getUser(username).then((result) => {
      if (active) setUser(result);
    }).catch((reason: unknown) => {
      if (!active) return;
      if (reason instanceof ApiError && reason.status === 404 && reason.code === 'USER_NOT_FOUND') setNotFound(true);
      else if (reason instanceof ApiError && reason.status === 403 && reason.code === 'FORBIDDEN') setForbidden(true);
      else setLoadError(true);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [username, loadAttempt]);

  useEffect(() => {
    let active = true;
    void fetchPolicies().then((result) => { if (active) setPolicy(result.password); })
      .catch(() => { if (active) setPolicyFailed(true); });
    return () => { active = false; };
  }, []);

  const clearFeedback = () => { setSuccess(false); setFieldError(''); setFormError(''); };
  const updatePassword = (value: string) => { setPassword(value); clearFeedback(); };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    clearFeedback();
    if (!password) {
      setFieldError(t('users.errors.passwordRequired'));
      passwordRef.current?.focus();
      return;
    }
    await submit(async () => {
      try {
        await resetPassword(username, password);
        setPassword('');
        setUser((current) => current ? { ...current, passwordChangeRequired: true } : current);
        setSuccess(true);
      } catch (reason) {
        setPassword('');
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'USER_NOT_FOUND') {
          setNotFound(true);
          return;
        }
        if (reason instanceof ApiError && reason.status === 403 && reason.code === 'FORBIDDEN') {
          setForbidden(true);
          return;
        }
        if (reason instanceof ApiError && reason.status === 409 && reason.code === 'OWN_ACCOUNT_PROTECTED') {
          setUser((current) => current ? { ...current, self: true } : current);
          return;
        }
        if (reason instanceof ApiError && reason.status === 422 && reason.fieldErrors.length) {
          const error = reason.fieldErrors.find((entry) => entry.field === 'newInitialPassword');
          if (error) {
            setFieldError(passwordError(error.code, error.params, t));
            passwordRef.current?.focus();
            return;
          }
        }
        setFormError(reason instanceof ApiError && reason.code === 'CSRF_INVALID' ? 'CSRF_INVALID' : 'GENERIC');
      }
    });
  };

  const passwordHint = policy
    ? t('users.passwordPolicy', { min: policy.minLength, max: policy.maxLength })
    : policyFailed ? t('users.policyUnavailable') : t('users.policyLoading');

  if (forbidden) return <ForbiddenPage />;

  return <AppFrame><section className="page">
    <Link className="user-detail-back" to="/users">{t('users.backToList')}</Link>
    {loading && <p className="status-loading" role="status" aria-live="polite">{t('users.loadingDetail')}</p>}
    {notFound && <PageHeading focusOnMount focusKey={username}>{t('users.notFound')}</PageHeading>}
    {loadError && <><PageHeading focusOnMount>{t('users.heading')}</PageHeading><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>{t('users.retry')}</button></>}
    {user && !notFound && <>
      <PageHeading focusOnMount focusKey={username}>{user.username}</PageHeading>
      <p className="user-detail-status" role="status">{t(user.passwordChangeRequired ? 'users.passwordPending' : 'users.passwordSet')}</p>
      {user.self
        ? <p>{t('users.ownPasswordHint')} <Link to="/account">{t('app.account')}</Link></p>
        : <section className="user-detail-password" aria-labelledby="user-password-heading">
          <h2 id="user-password-heading">{t('users.passwordSection')}</h2>
          <form className="user-form" onSubmit={submitForm} noValidate>
            <div className="form-field">
              <label htmlFor="reset-initial-password">{t('users.initialPassword')}</label>
              <p className="form-hint" id="reset-password-hint">{passwordHint}</p>
              <input ref={passwordRef} id="reset-initial-password" name="newInitialPassword" type="password" autoComplete="new-password" value={password}
                onChange={(event) => updatePassword(event.target.value)} aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? 'reset-password-hint reset-password-error' : 'reset-password-hint'} />
              {fieldError && <p className="field-error" id="reset-password-error">{fieldError}</p>}
            </div>
            <p className="form-hint">{t('users.resetConsequence')}</p>
            {formError && <ErrorNotice code={formError} />}
            <div className="user-form__actions">
              <button ref={resetButtonRef} className="button" type="submit" disabled={pending}>{pending ? t('users.resetPending') : t('users.resetPassword')}</button>
              <Link className="button button--secondary" to="/users">{t('users.cancel')}</Link>
            </div>
            <p className="password-success" role="status" aria-live="polite">{success ? t('users.resetSuccess') : ''}</p>
          </form>
        </section>}
    </>}
  </section></AppFrame>;
}

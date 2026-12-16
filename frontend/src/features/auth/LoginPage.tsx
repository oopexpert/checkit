import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { login } from '../../api/auth';
import { useAuth } from '../../auth/AuthProvider';
import { RequireAnonymous } from '../../auth/guards';
import { safeReturnPath } from '../../auth/returnPath';
import { PageHeading } from '../../components/PageHeading';
import { FormField } from '../../components/FormField';
import { ErrorNotice } from '../../components/ErrorNotice';
import { apiErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import loginLogo1x from '../../assets/checkit-login-logo-320.webp';
import loginLogo2x from '../../assets/checkit-login-logo-640.webp';

export function LoginPage() {
  const { t } = useTranslation();
  const { authenticate, state: authState } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const fieldRefs = [usernameRef, passwordRef] as const;
  const focusFirstError = useFocusFirstError(fieldRefs, submitButtonRef);
  const { pending, submit: runSubmit } = useSubmit(submitButtonRef);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const [expiredFromNavigation, setExpiredFromNavigation] = useState(false);
  const stateExpired = typeof location.state === 'object' && location.state !== null && 'sessionExpired' in location.state
    && location.state.sessionExpired === true;
  const sessionExpired = authState.status === 'anonymous' && authState.sessionExpired || expiredFromNavigation;

  // Der Hinweis gilt nur fuer diesen Aufruf: Das Flag wird aus dem Verlaufseintrag entfernt,
  // damit ein Neuladen (F5/Strg+F5) es nicht erneut anzeigt (history.state ueberlebt Reloads).
  useEffect(() => {
    if (!stateExpired) return;
    setExpiredFromNavigation(true);
    const from = typeof location.state === 'object' && location.state !== null && 'from' in location.state
      ? location.state.from
      : undefined;
    void navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state: from === undefined ? null : { from } });
  }, [stateExpired, location, navigate]);

  useDocumentTitle('auth.login.documentTitle');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setUsernameError('');
    setPasswordError('');
    setFormError('');

    const usernameMissing = username.trim().length === 0;
    const passwordMissing = password.length === 0;
    if (usernameMissing || passwordMissing) {
      setUsernameError(usernameMissing ? t('auth.login.usernameRequired') : '');
      setPasswordError(passwordMissing ? t('auth.login.passwordRequired') : '');
      focusFirstError([usernameMissing, passwordMissing]);
      return;
    }

    await runSubmit(async () => {
      try {
        const result = await login(username, password);
        authenticate(result.user);
        const from = typeof location.state === 'object' && location.state !== null && 'from' in location.state
          ? location.state.from
          : undefined;
        void navigate(result.user.passwordChangeRequired ? '/password' : safeReturnPath(from), { replace: true });
      } catch (error) {
        if (error instanceof ApiError && error.code === 'LOGIN_FAILED' && error.fieldErrors.length === 0) {
          setPassword('');
          setFormError(t('auth.login.failed'));
          passwordRef.current?.focus();
        } else {
          const mapped = error instanceof ApiError ? mapApiFieldErrors(error, {
            username: { fallbackKey: 'users.errors.generic', overrides: { USERNAME_REQUIRED: 'auth.login.usernameRequired' } },
            password: { fallbackKey: 'users.errors.generic', overrides: { PASSWORD_REQUIRED: 'auth.login.passwordRequired' } },
          }, t) : { errors: {}, hasUnknownField: false };
          const hasUsernameFieldError = Boolean(mapped.errors.username);
          const hasPasswordFieldError = Boolean(mapped.errors.password);
          setUsernameError(mapped.errors.username ?? '');
          setPasswordError(mapped.errors.password ?? '');
          if (hasPasswordFieldError && !mapped.hasUnknownField) setPassword('');
          const hasKnownFieldError = hasUsernameFieldError || hasPasswordFieldError;
          setFormError(hasKnownFieldError
            ? mapped.hasUnknownField ? apiErrorMessage('INTERNAL_ERROR', t, 'auth.login.systemError') : ''
            : apiErrorMessage(error instanceof ApiError ? error.code : 'INTERNAL_ERROR', t, 'auth.login.systemError', {
              SERVICE_UNAVAILABLE: 'errors.SERVICE_UNAVAILABLE',
              BACKEND_UNREACHABLE: 'errors.BACKEND_UNREACHABLE',
            }));
          if (error instanceof ApiError && error.fieldErrors.length && hasKnownFieldError) focusFirstError([hasUsernameFieldError, hasPasswordFieldError]);
          else if (error instanceof ApiError && error.fieldErrors.length) focusFirstError([]);
          else focusFirstError([]);
        }
      }
    });
  };

  return (
    <RequireAnonymous>
      <a className="skip-link" href="#main-content">{t('auth.skipToMain')}</a>
      <main className="page login-page" id="main-content">
        <PageHeading focusOnMount className="visually-hidden">{t('auth.login.heading')}</PageHeading>
        <img className="login-logo" src={loginLogo1x} srcSet={`${loginLogo1x} 1x, ${loginLogo2x} 2x`} width={320} height={80} alt={t('auth.login.logoAlt')} />
        {sessionExpired && <p className="form-error" role="status">{t('auth.sessionExpired')}</p>}
        <form
          className="login-form"
          onSubmit={submit}
          noValidate
          aria-describedby={formError ? 'login-error' : undefined}
        >
          <FormField id="username" label={t('auth.login.usernameLabel')} error={usernameError} errorId="username-error">
            <input
              ref={usernameRef}
              id="username"
              name="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              aria-invalid={Boolean(usernameError)}
              aria-describedby={usernameError ? 'username-error' : undefined}
            />
          </FormField>
          <FormField id="password" label={t('auth.login.passwordLabel')} error={passwordError} errorId="password-error">
            <input
              ref={passwordRef}
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? 'password-error' : undefined}
            />
          </FormField>
          {formError && <ErrorNotice code="GENERIC" id="login-error" message={formError} />}
          <button ref={submitButtonRef} className="button" type="submit" disabled={pending} aria-describedby={formError ? 'login-error' : undefined}>
            {pending ? t('auth.login.pending') : t('auth.login.submit')}
          </button>
          <p className="visually-hidden" role="status" aria-live="polite">
            {pending ? t('auth.login.pending') : ''}
          </p>
        </form>
      </main>
    </RequireAnonymous>
  );
}

import { useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { login } from '../../api/auth';
import { useAuth } from '../../auth/AuthProvider';
import { RequireAnonymous, safeReturnPath } from '../../auth/guards';
import { PageHeading } from '../../components/PageHeading';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';

export function LoginPage() {
  const { t } = useTranslation();
  const { authenticate, state: authState } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const { pending, submit: runSubmit } = useSubmit(submitButtonRef);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [usernameError, setUsernameError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [formError, setFormError] = useState('');
  const sessionExpired = authState.status === 'anonymous' && authState.sessionExpired
    || (typeof location.state === 'object' && location.state !== null && 'sessionExpired' in location.state
      && location.state.sessionExpired === true);

  useDocumentTitle('auth.login.documentTitle');

  const messageForApiError = (error: ApiError): string => {
    switch (error.code) {
      case 'CSRF_INVALID': return t('errors.CSRF_INVALID');
      case 'SERVICE_UNAVAILABLE': return t('errors.SERVICE_UNAVAILABLE');
      case 'BACKEND_UNREACHABLE': return t('errors.BACKEND_UNREACHABLE');
      default: return t('auth.login.systemError');
    }
  };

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
      if (usernameMissing) usernameRef.current?.focus();
      else passwordRef.current?.focus();
      return;
    }

    await runSubmit(async () => {
      try {
        const result = await login(username, password);
        authenticate(result.user);
        const from = typeof location.state === 'object' && location.state !== null && 'from' in location.state
          ? location.state.from
          : undefined;
        navigate(result.user.passwordChangeRequired ? '/password' : safeReturnPath(from), { replace: true });
      } catch (error) {
        if (error instanceof ApiError && error.code === 'LOGIN_FAILED') {
          setPassword('');
          setFormError(t('auth.login.failed'));
          passwordRef.current?.focus();
        } else {
          setFormError(error instanceof ApiError ? messageForApiError(error) : t('auth.login.systemError'));
        }
      }
    });
  };

  return (
    <RequireAnonymous>
      <a className="skip-link" href="#main-content">{t('auth.skipToMain')}</a>
      <main className="page login-page" id="main-content">
        <PageHeading focusOnMount>{t('auth.login.heading')}</PageHeading>
        {sessionExpired && <p className="form-error" role="status">{t('auth.sessionExpired')}</p>}
        <form
          className="login-form"
          onSubmit={submit}
          noValidate
          aria-describedby={formError ? 'login-lockout login-error' : 'login-lockout'}
        >
          <p id="login-lockout" className="form-hint">{t('auth.login.lockoutHint')}</p>
          <div className="form-field">
            <label htmlFor="username">{t('auth.login.usernameLabel')}</label>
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
            {usernameError && <p className="field-error" id="username-error">{usernameError}</p>}
          </div>
          <div className="form-field">
            <label htmlFor="password">{t('auth.login.passwordLabel')}</label>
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
            {passwordError && <p className="field-error" id="password-error">{passwordError}</p>}
          </div>
          {formError && <p className="form-error" role="alert" id="login-error">{formError}</p>}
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

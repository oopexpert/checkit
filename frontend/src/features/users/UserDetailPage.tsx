import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { ApiError } from '../../api/client';
import { fetchPolicies, type PasswordPolicy } from '../../api/policies';
import { deleteUser, getUser, resetPassword, type UserSummary } from '../../api/users';
import { AppFrame } from '../../components/AppFrame';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { apiErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { PageHeading } from '../../components/PageHeading';
import { ForbiddenPage } from '../auth/ForbiddenPage';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { useSubmit } from '../../hooks/useSubmit';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';

export function UserDetailPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const resetButtonRef = useRef<HTMLButtonElement>(null);
  const fieldRefs = [passwordRef] as const;
  const focusFirstError = useFocusFirstError(fieldRefs, resetButtonRef);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const deleteConfirmRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(resetButtonRef);
  const { pending: deletePending, submit: submitDelete } = useSubmit(deleteConfirmRef);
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

  const confirmDelete = async () => {
    if (deletePending) return;
    setDeleteError('');
    await submitDelete(async () => {
      try {
        await deleteUser(username);
        navigate('/users', { replace: true });
      } catch (reason) {
        if (reason instanceof ApiError && reason.status === 404 && reason.code === 'USER_NOT_FOUND') {
          setDeleteError('NOT_FOUND');
          return;
        }
        if (reason instanceof ApiError && reason.status === 409
          && ['LAST_ADMINISTRATOR', 'SYSTEM_USER_PROTECTED'].includes(reason.code)) {
          setDeleteError(reason.code);
          return;
        }
        if (reason instanceof ApiError && reason.status === 403 && reason.code === 'FORBIDDEN') {
          setForbidden(true);
          setDeleteDialogOpen(false);
          return;
        }
        if (reason instanceof ApiError && reason.status === 409 && reason.code === 'OWN_ACCOUNT_PROTECTED') {
          setUser((current) => current ? { ...current, self: true } : current);
          setDeleteDialogOpen(false);
          return;
        }
        setDeleteError(reason instanceof ApiError && reason.code === 'CSRF_INVALID' ? 'CSRF_INVALID' : 'GENERIC');
      }
    });
  };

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
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, {
            newInitialPassword: {
              fallbackKey: 'users.errors.generic',
              overrides: {
                PASSWORD_REQUIRED: 'users.errors.passwordRequired',
                PASSWORD_TOO_SHORT: 'users.errors.passwordTooShort',
                PASSWORD_TOO_LONG: 'users.errors.passwordTooLong',
              },
            },
          }, t);
          if (mapped.errors.newInitialPassword) {
            if (!mapped.hasUnknownField) setPassword('');
            setFieldError(mapped.errors.newInitialPassword);
            if (mapped.hasUnknownField) setFormError(reason.code);
            focusFirstError([true]);
            return;
          }
          setFormError(reason.code);
          focusFirstError([]);
          return;
        }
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
        setFormError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR');
        focusFirstError([false]);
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
      {user.self && <p>{t('users.ownPasswordHint')} <Link to="/account">{t('app.account')}</Link></p>}
      {!user.self && <>
        <section className="user-detail-password" aria-labelledby="user-password-heading">
          <h2 id="user-password-heading">{t('users.passwordSection')}</h2>
          <form className="user-form" onSubmit={submitForm} noValidate>
            <FormField id="reset-initial-password" label={t('users.initialPassword')} hint={passwordHint} hintId="reset-password-hint" error={fieldError} errorId="reset-password-error">
              <input ref={passwordRef} id="reset-initial-password" name="newInitialPassword" type="password" autoComplete="new-password" value={password}
                onChange={(event) => updatePassword(event.target.value)} aria-invalid={Boolean(fieldError)}
                aria-describedby={fieldError ? 'reset-password-hint reset-password-error' : 'reset-password-hint'} />
            </FormField>
            <p className="form-hint">{t('users.resetConsequence')}</p>
            {formError && <ErrorNotice code={formError} />}
            <div className="user-form__actions">
              <button ref={resetButtonRef} className="button" type="submit" disabled={pending}>{pending ? t('users.resetPending') : t('users.resetPassword')}</button>
              <Link className="button button--secondary" to="/users">{t('users.cancel')}</Link>
            </div>
            <p className="password-success" role="status" aria-live="polite">{success ? t('users.resetSuccess') : ''}</p>
          </form>
        </section>
        <section className="user-detail-delete" aria-labelledby="user-delete-heading">
          <h2 id="user-delete-heading">{t('users.deleteSection')}</h2>
          <button ref={deleteButtonRef} className="button button--danger" type="button" onClick={() => { setDeleteError(''); setDeleteDialogOpen(true); }}>{t('users.delete')}</button>
        </section>
      </>}
      {user.self && <p className="user-detail-delete-hint">{t('users.ownDeleteHint')}</p>}
    </>}
    {user && !user.self && <ConfirmDialog open={deleteDialogOpen} title={t('users.deleteConfirmTitle', { username: user.username })}
      description={t('users.deleteConfirmDescription')} cancelLabel={t('users.cancel')} confirmLabel={t('users.delete')}
      pending={deletePending} pendingLabel={t('users.deletePending')} onCancel={() => { setDeleteDialogOpen(false); setDeleteError(''); }}
      onConfirm={() => void confirmDelete()} returnFocusRef={deleteButtonRef} confirmButtonRef={deleteConfirmRef}
      error={deleteError && <div className="confirm-dialog__error" role="alert">
        {deleteError === 'LAST_ADMINISTRATOR' ? t('users.deleteLastAdministrator')
          : deleteError === 'SYSTEM_USER_PROTECTED' ? t('users.deleteSystemProtected')
            : deleteError === 'NOT_FOUND' ? <>{t('users.notFound')} <Link to="/users">{t('users.backToList')}</Link></>
              : <p className="form-error">{apiErrorMessage(deleteError, t)}</p>}
      </div>} />}
  </section></AppFrame>;
}

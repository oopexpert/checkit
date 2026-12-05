import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { changePassword } from '../../api/auth';
import { fetchPolicies, type PasswordPolicy } from '../../api/policies';
import { useSubmit } from '../../hooks/useSubmit';
import { ErrorNotice } from '../../components/ErrorNotice';

type PasswordField = 'currentPassword' | 'newPassword' | 'repeatPassword';
type FieldErrors = Partial<Record<PasswordField, string>>;

function fieldMessage(code: string, params: Record<string, string | number> | undefined, t: ReturnType<typeof useTranslation>['t']): string {
  const keys = {
    CURRENT_PASSWORD_REQUIRED: 'auth.password.currentRequired',
    CURRENT_PASSWORD_WRONG: 'auth.password.currentWrong',
    PASSWORD_REQUIRED: 'auth.password.newRequired',
    PASSWORD_TOO_SHORT: 'auth.password.tooShort',
    PASSWORD_TOO_LONG: 'auth.password.tooLong',
    PASSWORD_UNCHANGED: 'auth.password.unchanged',
  } as const;
  return t(keys[code as keyof typeof keys] ?? 'auth.password.genericFieldError', params ?? {});
}

export function ChangePasswordForm({ onSuccess, showSuccess = false }: { onSuccess: () => void | Promise<void>; showSuccess?: boolean }) {
  const { t } = useTranslation();
  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const repeatRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(submitButtonRef);
  const [values, setValues] = useState<Record<PasswordField, string>>({ currentPassword: '', newPassword: '', repeatPassword: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState(false);
  const [policy, setPolicy] = useState<PasswordPolicy>();
  const [policyError, setPolicyError] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchPolicies().then((result) => {
      if (active) setPolicy(result.password);
    }).catch(() => {
      if (active) setPolicyError(true);
    });
    return () => { active = false; };
  }, []);

  const changeField = (field: PasswordField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
    setFormError('');
    setSuccess(false);
  };

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setErrors({});
    setFormError('');
    setSuccess(false);
    const nextErrors: FieldErrors = {};
    if (!values.currentPassword) nextErrors.currentPassword = t('auth.password.currentRequired');
    if (!values.newPassword) nextErrors.newPassword = t('auth.password.newRequired');
    if (!values.repeatPassword) {
      nextErrors.repeatPassword = t('auth.password.repeatRequired');
    } else if (values.newPassword && values.repeatPassword !== values.newPassword) {
      nextErrors.repeatPassword = t('auth.password.repeatMismatch');
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      const firstField = (['currentPassword', 'newPassword', 'repeatPassword'] as const).find((field) => nextErrors[field]);
      if (firstField === 'currentPassword') currentRef.current?.focus();
      if (firstField === 'newPassword') newRef.current?.focus();
      if (firstField === 'repeatPassword') repeatRef.current?.focus();
      return;
    }

    await submit(async () => {
      try {
        await changePassword(values.currentPassword, values.newPassword);
        setValues({ currentPassword: '', newPassword: '', repeatPassword: '' });
        await onSuccess();
        if (showSuccess) setSuccess(true);
      } catch (reason) {
        setValues({ currentPassword: '', newPassword: '', repeatPassword: '' });
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const serverErrors: FieldErrors = {};
          for (const error of reason.fieldErrors) {
            if (error.field === 'currentPassword') serverErrors.currentPassword = fieldMessage(error.code, error.params, t);
            if (error.field === 'newPassword') serverErrors.newPassword = fieldMessage(error.code, error.params, t);
          }
          setErrors(serverErrors);
          const firstField = serverErrors.currentPassword ? 'currentPassword' : 'newPassword';
          if (firstField === 'currentPassword') currentRef.current?.focus();
          else newRef.current?.focus();
          if (!Object.keys(serverErrors).length) setFormError('GENERIC');
        } else {
          setFormError(reason instanceof ApiError && reason.code === 'CSRF_INVALID' ? 'CSRF_INVALID' : 'GENERIC');
        }
      }
    });
  };

  const policyHint = policy
    ? t('auth.password.policyHint', { min: policy.minLength, max: policy.maxLength })
    : policyError ? t('auth.password.policyUnavailable') : t('auth.password.policyLoading');

  return (
    <form className="password-form" onSubmit={submitForm} noValidate aria-describedby={formError ? 'password-form-error' : undefined}>
      <div className="form-field">
        <label htmlFor="current-password">{t('auth.password.currentLabel')}</label>
        <input ref={currentRef} id="current-password" type="password" autoComplete="current-password" value={values.currentPassword}
          onChange={(event) => changeField('currentPassword', event.target.value)} aria-invalid={Boolean(errors.currentPassword)}
          aria-describedby={errors.currentPassword ? 'current-password-error' : undefined} />
        {errors.currentPassword && <p className="field-error" id="current-password-error">{errors.currentPassword}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="new-password">{t('auth.password.newLabel')}</label>
        <p className="form-hint" id="password-policy-hint">{policyHint}</p>
        <input ref={newRef} id="new-password" type="password" autoComplete="new-password" value={values.newPassword}
          onChange={(event) => changeField('newPassword', event.target.value)} aria-invalid={Boolean(errors.newPassword)}
          aria-describedby={errors.newPassword ? 'password-policy-hint new-password-error' : 'password-policy-hint'} />
        {errors.newPassword && <p className="field-error" id="new-password-error">{errors.newPassword}</p>}
      </div>
      <div className="form-field">
        <label htmlFor="repeat-password">{t('auth.password.repeatLabel')}</label>
        <input ref={repeatRef} id="repeat-password" type="password" autoComplete="new-password" value={values.repeatPassword}
          onChange={(event) => changeField('repeatPassword', event.target.value)} aria-invalid={Boolean(errors.repeatPassword)}
          aria-describedby={errors.repeatPassword ? 'repeat-password-error' : undefined} />
        {errors.repeatPassword && <p className="field-error" id="repeat-password-error">{errors.repeatPassword}</p>}
      </div>
      {formError && <ErrorNotice code={formError} id="password-form-error" />}
      <div className="password-form__actions">
        <button ref={submitButtonRef} className="button" type="submit" disabled={pending}>{pending ? t('auth.password.pending') : t('auth.password.submit')}</button>
        {showSuccess && <p className="password-success" role="status" aria-live="polite">{success ? t('auth.password.success') : ''}</p>}
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">{pending ? t('auth.password.pending') : ''}</p>
    </form>
  );
}

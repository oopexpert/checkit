import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../../api/client';
import { changePassword } from '../../api/auth';
import { fetchPolicies, type PasswordPolicy } from '../../api/policies';
import { useSubmit } from '../../hooks/useSubmit';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FormField } from '../../components/FormField';
import { mapApiFieldErrors } from '../../components/formMessages';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';

type PasswordField = 'currentPassword' | 'newPassword' | 'repeatPassword';
type FieldErrors = Partial<Record<PasswordField, string>>;

export function ChangePasswordForm({ onSuccess, showSuccess = false }: { onSuccess: () => void | Promise<void>; showSuccess?: boolean }) {
  const { t } = useTranslation();
  const currentRef = useRef<HTMLInputElement>(null);
  const newRef = useRef<HTMLInputElement>(null);
  const repeatRef = useRef<HTMLInputElement>(null);
  const submitButtonRef = useRef<HTMLButtonElement>(null);
  const fieldRefs = [currentRef, newRef, repeatRef] as const;
  const focusFirstError = useFocusFirstError(fieldRefs, submitButtonRef);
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
      focusFirstError([Boolean(nextErrors.currentPassword), Boolean(nextErrors.newPassword), Boolean(nextErrors.repeatPassword)]);
      return;
    }

    await submit(async () => {
      try {
        await changePassword(values.currentPassword, values.newPassword);
        setValues({ currentPassword: '', newPassword: '', repeatPassword: '' });
        await onSuccess();
        if (showSuccess) setSuccess(true);
      } catch (reason) {
        if (reason instanceof ApiError && reason.fieldErrors.length) {
          const mapped = mapApiFieldErrors(reason, {
            currentPassword: { fallbackKey: 'auth.password.genericFieldError' },
            newPassword: { fallbackKey: 'auth.password.genericFieldError' },
            repeatPassword: { fallbackKey: 'auth.password.genericFieldError' },
          }, t);
          const serverErrors: FieldErrors = {
            currentPassword: mapped.errors.currentPassword,
            newPassword: mapped.errors.newPassword,
            repeatPassword: mapped.errors.repeatPassword,
          };
          const hasKnownField = Boolean(serverErrors.currentPassword || serverErrors.newPassword || serverErrors.repeatPassword);
          if (hasKnownField) {
            if (!mapped.hasUnknownField) setValues({ currentPassword: '', newPassword: '', repeatPassword: '' });
            setErrors(serverErrors);
            if (mapped.hasUnknownField) setFormError('INTERNAL_ERROR');
            focusFirstError([Boolean(serverErrors.currentPassword), Boolean(serverErrors.newPassword), Boolean(serverErrors.repeatPassword)]);
          } else {
            setFormError('INTERNAL_ERROR');
            focusFirstError([]);
          }
        } else {
          setFormError(reason instanceof ApiError ? reason.code : 'INTERNAL_ERROR');
          focusFirstError([false, false, false]);
        }
      }
    });
  };

  const policyHint = policy
    ? t('auth.password.policyHint', { min: policy.minLength, max: policy.maxLength })
    : policyError ? t('auth.password.policyUnavailable') : t('auth.password.policyLoading');

  return (
    <form className="password-form" onSubmit={submitForm} noValidate aria-describedby={formError ? 'password-form-error' : undefined}>
      <FormField id="current-password" label={t('auth.password.currentLabel')} error={errors.currentPassword} errorId="current-password-error">
        <input ref={currentRef} id="current-password" type="password" autoComplete="current-password" value={values.currentPassword}
          onChange={(event) => changeField('currentPassword', event.target.value)} aria-invalid={Boolean(errors.currentPassword)}
          aria-describedby={errors.currentPassword ? 'current-password-error' : undefined} />
      </FormField>
      <FormField id="new-password" label={t('auth.password.newLabel')} hint={policyHint} hintId="password-policy-hint" error={errors.newPassword} errorId="new-password-error">
        <input ref={newRef} id="new-password" type="password" autoComplete="new-password" value={values.newPassword}
          onChange={(event) => changeField('newPassword', event.target.value)} aria-invalid={Boolean(errors.newPassword)}
          aria-describedby={errors.newPassword ? 'password-policy-hint new-password-error' : 'password-policy-hint'} />
      </FormField>
      <FormField id="repeat-password" label={t('auth.password.repeatLabel')} error={errors.repeatPassword} errorId="repeat-password-error">
        <input ref={repeatRef} id="repeat-password" type="password" autoComplete="new-password" value={values.repeatPassword}
          onChange={(event) => changeField('repeatPassword', event.target.value)} aria-invalid={Boolean(errors.repeatPassword)}
          aria-describedby={errors.repeatPassword ? 'repeat-password-error' : undefined} />
      </FormField>
      {formError && <ErrorNotice code={formError} id="password-form-error" />}
      <div className="password-form__actions">
        <button ref={submitButtonRef} className="button" type="submit" disabled={pending}>{pending ? t('auth.password.pending') : t('auth.password.submit')}</button>
        {showSuccess && <p className="password-success" role="status" aria-live="polite">{success ? t('auth.password.success') : ''}</p>}
      </div>
      <p className="visually-hidden" role="status" aria-live="polite">{pending ? t('auth.password.pending') : ''}</p>
    </form>
  );
}

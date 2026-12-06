import { describe, expect, it } from 'vitest';
import { createI18n } from '../i18n';
import { ApiError } from '../api/client';
import { apiErrorMessage, fieldErrorMessage, mapApiFieldErrors } from './formMessages';

describe('formMessages', () => {
  const { t } = createI18n({}, { language: 'de' });

  it('bildet jeden Code über die Fallback-Kette ab', () => {
    expect(apiErrorMessage('CSRF_INVALID', t)).toBe(t('errors.action.CSRF_INVALID'));
    expect(apiErrorMessage('SERVICE_UNAVAILABLE', t, 'auth.login.systemError', { SERVICE_UNAVAILABLE: 'errors.SERVICE_UNAVAILABLE' }))
      .toBe(t('errors.SERVICE_UNAVAILABLE'));
    expect(apiErrorMessage('UNKNOWN', t)).toBe(t('errors.action.GENERIC'));
    expect(apiErrorMessage('VERSION_CONFLICT', t)).toBe(t('clients.versionConflict'));
    expect(apiErrorMessage('CLIENT_NOT_FOUND', t)).toBe(t('clients.notFound'));
    expect(fieldErrorMessage('PASSWORD_TOO_SHORT', { min: 8 }, t, 'auth.password.genericFieldError')).toBe(t('auth.password.tooShort', { min: 8 }));
    expect(fieldErrorMessage('UNKNOWN', undefined, t, 'users.errors.generic')).toBe(t('users.errors.generic'));
  });

  it('ordnet bekannte Felder unabhängig von Status und Top-Level-Code zu', () => {
    const conflict = new ApiError(409, 'USER_ALREADY_EXISTS', [
      { field: 'username', code: 'USERNAME_TAKEN', params: {} },
    ], 'request-id');
    const mapped = mapApiFieldErrors(conflict, {
      username: { fallbackKey: 'users.errors.generic' },
    }, t);
    expect(mapped.errors.username).toBe('Dieser Anmeldename ist bereits vergeben.');
    expect(mapped.hasUnknownField).toBe(false);
  });
});

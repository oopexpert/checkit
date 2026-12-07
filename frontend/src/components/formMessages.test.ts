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

  it('bildet Manager-Zuordnungsfehler im echten API-Format ab und erhält den ausgewählten Namen', () => {
    const required = new ApiError(422, 'VALIDATION_FAILED', [{ field: 'username', code: 'USERNAME_REQUIRED' }], 'req-1');
    const unknown = new ApiError(422, 'VALIDATION_FAILED', [{ field: 'username', code: 'USERNAME_UNKNOWN' }], 'req-2');
    const duplicate = new ApiError(409, 'ASSIGNMENT_ALREADY_EXISTS', [{ field: 'username', code: 'ASSIGNMENT_ALREADY_EXISTS' }], 'req-3');
    const admin = new ApiError(409, 'ADMINISTRATOR_CANNOT_MANAGE', [{ field: 'username', code: 'ADMINISTRATOR_CANNOT_MANAGE' }], 'req-4');
    const fields = { username: { fallbackKey: 'errors.action.GENERIC', params: { username: 'anna', role: 'Manager' }, overrides: { USERNAME_REQUIRED: 'assignment.errors.usernameRequired' } } };

    expect(mapApiFieldErrors(required, fields, t).errors.username).toBe('Wählen Sie einen Benutzer aus.');
    expect(mapApiFieldErrors(unknown, fields, t).errors.username).toBe('Dieser Benutzer existiert nicht mehr.');
    expect(mapApiFieldErrors(duplicate, fields, t).errors.username).toBe('anna ist bereits Manager dieses Mandanten.');
    expect(mapApiFieldErrors(admin, fields, t).errors.username)
      .toBe('anna ist Administrator und kann nicht als Manager eines Mandanten zugeordnet werden.');
    expect(apiErrorMessage('ASSIGNMENT_INCOMPLETE', t)).toBe('Die Zuordnung konnte nicht abgeschlossen werden. Bitte versuchen Sie es erneut.');
    expect(apiErrorMessage('USER_SELECTION_UNAVAILABLE', t)).toBe('Die Benutzerauswahl ist derzeit nicht verfügbar. Bitte wenden Sie sich an den Administrator.');
    const managerConflict = new ApiError(409, 'INSPECTOR_VIA_MANAGER', [{ field: 'username', code: 'INSPECTOR_VIA_MANAGER' }], 'req-5');
    expect(mapApiFieldErrors(managerConflict, { username: { fallbackKey: 'errors.action.GENERIC', params: { username: 'berta' } } }, t).errors.username)
      .toBe('berta ist Manager dieses Mandanten und prüft bereits über diese Rolle.');
  });
});

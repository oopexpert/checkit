import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, deleteJson, getSession, postJson, resetApiClientForTests } from './client';
import { deleteCategoryType } from './categoryTypes';
import { deleteUnitUnderTest } from './unitsUnderTest';
import { deleteClient } from './clients';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

describe('API-Client', () => {
  afterEach(() => {
    resetApiClientForTests();
    vi.unstubAllGlobals();
  });

  it('holt CSRF vor Mutationen und sendet den Token im vorgesehenen Header', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ authenticated: false, sessionExpired: false, csrfToken: 'csrf-before' }))
      .mockResolvedValueOnce(json({ user: { username: 'admin' }, csrfToken: 'csrf-after' }));
    vi.stubGlobal('fetch', fetchMock);

    await postJson('/api/auth/login', { username: 'admin', password: 'secret' });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/session');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-CSRF-Token': 'csrf-before' },
    });
  });

  it('bildet Problemcodes und verstaendliche Feldfehler ab', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({
      status: 422,
      code: 'VALIDATION_FAILED',
      requestId: 'private-ref',
      fieldErrors: [{ field: 'username', code: 'USERNAME_REQUIRED', params: { min: 3 } }],
    }, 422)));

    await expect(getSession()).rejects.toMatchObject({
      status: 422,
      code: 'VALIDATION_FAILED',
      requestId: 'private-ref',
      fieldErrors: [{ field: 'username', code: 'USERNAME_REQUIRED', params: { min: 3 } }],
    });
  });

  it('parst Referenzkonflikte defensiv und verwendet bei fehlendem total die gültige Namensanzahl', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 409, code: 'CATEGORY_TYPE_IN_USE', requestId: 'ref',
      references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'UNIT_UNDER_TEST' }, null, { kind: 7, name: 'Waschbecken' }] }, 409)));
    await expect(getSession()).rejects.toMatchObject({
      status: 409,
      code: 'CATEGORY_TYPE_IN_USE',
      conflict: { references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: '', name: 'Waschbecken' }], total: 2 },
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 409, code: 'CATEGORY_TYPE_IN_USE', references: 'invalid', total: 12 }, 409)));
    await expect(getSession()).rejects.toMatchObject({ conflict: undefined });
  });

  it('parst PROFILE und totals defensiv und behält Einzelart ohne totals', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 409, code: 'CATEGORY_IN_USE',
      references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'PROFILE', name: 'Standard' }], total: 2,
      totals: { UNIT_UNDER_TEST: 1, PROFILE: 1, INVALID: -1 } }, 409)));
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 409, code: 'CATEGORY_IN_USE',
      references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'PROFILE', name: 'Standard' }], total: 2,
      totals: { UNIT_UNDER_TEST: 1, PROFILE: 1, INVALID: -1 } }, 409)));
    const invalidTotals = await getSession().catch((error: unknown) => error);
    expect(invalidTotals).toMatchObject({ conflict: {
      references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'PROFILE', name: 'Standard' }], total: 2,
    } });
    expect(invalidTotals).toBeInstanceOf(ApiError);
    expect((invalidTotals as ApiError).conflict).not.toHaveProperty('totals');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 409, code: 'CATEGORY_TYPE_IN_USE',
      references: [{ kind: 'PROFILE', name: 'Standard' }], total: 1 }, 409)));
    await expect(getSession()).rejects.toMatchObject({ conflict: { references: [{ kind: 'PROFILE', name: 'Standard' }], total: 1 } });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 409, code: 'CATEGORY_IN_USE',
      references: [{ kind: 'PROFILE', name: 'Standard' }], total: 1, totals: { PROFILE: 1, UNIT_UNDER_TEST: 1 } }, 409)));
    await expect(getSession()).rejects.toMatchObject({ conflict: { totals: { PROFILE: 1, UNIT_UNDER_TEST: 1 } } });
  });

  it('parst Anzahlen in der realen CLIENT_NOT_EMPTY-Problemform und verwirft ungültige Einträge defensiv', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ type: 'about:blank', status: 409, code: 'CLIENT_NOT_EMPTY',
      counts: { categories: 2, checkElementTypes: 1, unitsUnderTest: 5, profiles: 1 }, requestId: 'count-conflict' }, 409)));
    await expect(getSession()).rejects.toMatchObject({
      status: 409, code: 'CLIENT_NOT_EMPTY', counts: { categories: 2, checkElementTypes: 1, unitsUnderTest: 5, profiles: 1 },
    });

    for (const counts of [null, [], { categories: -1 }, { categories: 1.5 }, { categories: Number.POSITIVE_INFINITY }, { categories: '2' }]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json({ status: 409, code: 'CLIENT_NOT_EMPTY', counts }, 409)));
      await expect(getSession()).rejects.toMatchObject({ counts: undefined });
    }
  });

  it('sendet DELETE mit CSRF-Header ohne Payload und verarbeitet 204', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ authenticated: true, csrfToken: 'delete-csrf' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteJson('/api/users/anna')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'DELETE', body: undefined, headers: { 'X-CSRF-Token': 'delete-csrf' } });
  });

  it('entfernt die Kategoriezuordnung per DELETE ohne Version oder Payload', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ authenticated: true, csrfToken: 'category-delete-csrf' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(deleteCategoryType('Demo & Co', 'Sanitär', 'Fenster / Glas')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Demo%20%26%20Co/categories/Sanit%C3%A4r/check-element-types/Fenster%20%2F%20Glas');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'DELETE', body: undefined });
    expect(String(fetchMock.mock.calls[1][0])).not.toContain('version');
  });

  it('löscht ein Prüfobjekt über die versionslose Route und verarbeitet 204', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ authenticated: true, csrfToken: 'unit-delete-csrf' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(deleteUnitUnderTest('Demo & Co', 'WC / Raum')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Demo%20%26%20Co/units-under-test/WC%20%2F%20Raum');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'DELETE', body: undefined });
    expect(String(fetchMock.mock.calls[1][0])).not.toContain('version');
  });

  it('löscht einen Mandanten über seinen kodierten Namen und verarbeitet 204', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ authenticated: true, csrfToken: 'client-delete-csrf' }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(deleteClient('Demo & Co')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Demo%20%26%20Co');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'DELETE', body: undefined });
  });

  it('ordnet nicht lesbare Antworten und Netzwerkfehler auf einen sicheren Code ab', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>bad gateway</html>', { status: 502 })));
    await expect(getSession()).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' });

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('secret backend detail')));
    await expect(getSession()).rejects.toMatchObject({ code: 'BACKEND_UNREACHABLE' });
    await expect(getSession()).rejects.not.toThrow('secret backend detail');
  });

  it('holt ein Token nach CSRF_INVALID neu, sendet die Mutation aber nicht automatisch erneut', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(json({ authenticated: false, csrfToken: 'old' }))
      .mockResolvedValueOnce(json({ status: 403, code: 'CSRF_INVALID' }, 403))
      .mockResolvedValueOnce(json({ authenticated: false, csrfToken: 'new' }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(postJson('/api/auth/login', { username: 'a', password: 'b' }))
      .rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/login');
    expect(fetchMock.mock.calls[2][0]).toBe('/api/auth/session');
  });

  it('mappt Aktionsfehler auf nutzerverstaendliche, nicht technische Meldungen', async () => {
    const { createI18n } = await import('../i18n');
    const i18n = createI18n({}, { language: 'de' });
    expect(i18n.t('errors.action.CSRF_INVALID')).toBe('Die Aktion konnte nicht ausgeführt werden. Laden Sie die Seite neu und versuchen Sie es erneut.');
    expect(i18n.t('errors.action.GENERIC')).toBe('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { assignAssociate, assignInspector, assignManager, fetchAssociateCandidates, fetchAssociates, fetchInspectorCandidates, fetchInspectors, fetchManagerCandidates, fetchManagers, revokeAssociate, revokeInspector, revokeManager } from './assignments';

describe('Manager-Zuordnungs-API', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('kodiert den Mandantennamen in Listen- und Kandidatenpfaden', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ client: { name: 'Ähre & Co' }, managers: [{ username: 'anna' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ users: [{ username: 'bernd' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchManagers('Ähre & Co')).resolves.toEqual({ client: { name: 'Ähre & Co' }, managers: [{ username: 'anna' }] });
    await expect(fetchManagerCandidates('Ähre & Co')).resolves.toEqual({ users: [{ username: 'bernd' }] });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/clients/%C3%84hre%20%26%20Co/managers',
      '/api/clients/%C3%84hre%20%26%20Co/manager-candidates',
    ]);
  });

  it('sendet den gewählten Anmeldenamen im POST-Body', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ username: 'anna' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(assignManager('Kunde', 'anna')).resolves.toEqual({ username: 'anna' });
    expect(fetchMock.mock.calls[1]).toMatchObject([
      '/api/clients/Kunde/managers',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ username: 'anna' }) }),
    ]);
  });

  it('erhält Konfliktcode und Feldcode aus der vereinbarten Fehlerantwort exakt', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: 'about:blank', status: 409, code: 'ADMINISTRATOR_CANNOT_MANAGE', requestId: 'request-409',
        fieldErrors: [{ field: 'username', code: 'ADMINISTRATOR_CANNOT_MANAGE' }],
      }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(assignManager('Kunde', 'security_admin')).rejects.toMatchObject({
      status: 409,
      code: 'ADMINISTRATOR_CANNOT_MANAGE',
      requestId: 'request-409',
      fieldErrors: [{ field: 'username', code: 'ADMINISTRATOR_CANNOT_MANAGE' }],
    } satisfies Partial<ApiError>);
  });

  it('entzieht Manager per DELETE mit kodiertem Benutzernamen und bildet die echte Fehlerform ab', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        type: 'about:blank', status: 404, code: 'ASSIGNMENT_NOT_FOUND', requestId: 'request-delete',
      }), { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(revokeManager('Ähre & Co', 'anna+tag')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1]).toMatchObject([
      '/api/clients/%C3%84hre%20%26%20Co/managers/anna%2Btag',
      expect.objectContaining({ method: 'DELETE' }),
    ]);
    await expect(revokeManager('Ähre & Co', 'anna')).rejects.toMatchObject({
      status: 404, code: 'ASSIGNMENT_NOT_FOUND', requestId: 'request-delete',
    } satisfies Partial<ApiError>);
  });
});

describe('Prüfer-Zuordnungs-API', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('liest Prüfer samt Rolle und Kandidaten über exakt benannte Pfade', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ client: { name: 'Ähre & Co' }, inspectors: [{ username: 'anna', role: 'INSPECTOR', manager: false }, { username: 'berta', role: 'MANAGER', manager: true }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ users: [{ username: 'bernd' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchInspectors('Ähre & Co')).resolves.toEqual({ client: { name: 'Ähre & Co' }, inspectors: [{ username: 'anna', role: 'INSPECTOR', manager: false }, { username: 'berta', role: 'MANAGER', manager: true }] });
    await expect(fetchInspectorCandidates('Ähre & Co')).resolves.toEqual({ users: [{ username: 'bernd' }] });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/clients/%C3%84hre%20%26%20Co/inspectors', '/api/clients/%C3%84hre%20%26%20Co/inspector-candidates',
    ]);
  });

  it('sendet den Benutzernamen und erhält die reale 409-Feldfehlerform', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'INSPECTOR_VIA_MANAGER', requestId: 'request-inspector', fieldErrors: [{ field: 'username', code: 'INSPECTOR_VIA_MANAGER' }] }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(assignInspector('Ähre & Co', 'managerin')).rejects.toMatchObject({
      status: 409, code: 'INSPECTOR_VIA_MANAGER', requestId: 'request-inspector',
      fieldErrors: [{ field: 'username', code: 'INSPECTOR_VIA_MANAGER' }],
    } satisfies Partial<ApiError>);
    expect(fetchMock.mock.calls[1]).toMatchObject([
      '/api/clients/%C3%84hre%20%26%20Co/inspectors',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ username: 'managerin' }) }),
    ]);
  });

  it('entzieht Prüfer per DELETE mit kodiertem Benutzerpfad', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(revokeInspector('Ähre & Co', 'anna+tag')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1]).toMatchObject([
      '/api/clients/%C3%84hre%20%26%20Co/inspectors/anna%2Btag',
      expect.objectContaining({ method: 'DELETE' }),
    ]);
  });
});

describe('Zugehörigen-API', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('liest die vertraglich belegte Listen- und Kandidatenform über kodierte Pfade', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ client: { name: 'Ähre & Co' }, associates: [{ username: 'anna' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ users: [{ username: 'bernd' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchAssociates('Ähre & Co')).resolves.toEqual({ client: { name: 'Ähre & Co' }, associates: [{ username: 'anna' }] });
    await expect(fetchAssociateCandidates('Ähre & Co')).resolves.toEqual({ users: [{ username: 'bernd' }] });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/clients/%C3%84hre%20%26%20Co/associates', '/api/clients/%C3%84hre%20%26%20Co/associate-candidates',
    ]);
  });

  it('meldet leere Resultate der Kandidatenabfrage unverändert', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ users: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchAssociateCandidates('Kunde')).resolves.toEqual({ users: [] });
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/Kunde/associate-candidates', expect.objectContaining({ method: 'GET' }));
  });

  it('sendet den gewählten Anmeldenamen und erhält die echte Konfliktform', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'ASSOCIATE_VIA_MANAGER', requestId: 'request-associate',
        fieldErrors: [{ field: 'username', code: 'ASSOCIATE_VIA_MANAGER', params: {} }] }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(assignAssociate('Ähre & Co', 'managerin')).rejects.toMatchObject({
      status: 409, code: 'ASSOCIATE_VIA_MANAGER', requestId: 'request-associate',
      fieldErrors: [{ field: 'username', code: 'ASSOCIATE_VIA_MANAGER' }],
    } satisfies Partial<ApiError>);
    expect(fetchMock.mock.calls[1]).toMatchObject([
      '/api/clients/%C3%84hre%20%26%20Co/associates',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ username: 'managerin' }) }),
    ]);
  });

  it('gibt den belegten Erfolgsbody der Einzelzuordnung unverändert zurück', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ username: 'anna' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(assignAssociate('Kunde', 'anna')).resolves.toEqual({ username: 'anna' });
    expect(fetchMock.mock.calls[1]).toMatchObject([
      '/api/clients/Kunde/associates',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ username: 'anna' }) }),
    ]);
  });

  it('entzieht Zugehörigkeit mit kodiertem Benutzerpfad und bildet die echte Fehlerform ab', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'ASSIGNMENT_NOT_FOUND', requestId: 'request-revoke' }), { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 503, code: 'ASSIGNMENT_INCOMPLETE', requestId: 'request-partial' }), { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(revokeAssociate('Ähre & Co', 'anna+tag')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1]).toMatchObject([
      '/api/clients/%C3%84hre%20%26%20Co/associates/anna%2Btag', expect.objectContaining({ method: 'DELETE' }),
    ]);
    await expect(revokeAssociate('Kunde', 'anna')).rejects.toMatchObject({ status: 404, code: 'ASSIGNMENT_NOT_FOUND', requestId: 'request-revoke' });
    await expect(revokeAssociate('Kunde', 'anna')).rejects.toMatchObject({ status: 503, code: 'ASSIGNMENT_INCOMPLETE', requestId: 'request-partial' });
  });
});

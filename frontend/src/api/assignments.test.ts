import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { assignManager, fetchManagerCandidates, fetchManagers } from './assignments';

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
});

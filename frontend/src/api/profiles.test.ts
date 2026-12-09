import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { createProfile, fetchProfiles } from './profiles';

afterEach(() => {
  vi.unstubAllGlobals();
  resetApiClientForTests();
});

describe('profiles API', () => {
  it('fragt die Liste fuer einen URL-kodierten Mandanten ab und bildet den Vertrag ab', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ client: { name: 'Ähre & Co' }, profiles: [{ name: 'Standard', version: 3 }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchProfiles('Ähre & Co')).resolves.toEqual({ client: { name: 'Ähre & Co' }, profiles: [{ name: 'Standard', version: 3 }] });
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/%C3%84hre%20%26%20Co/profiles', expect.objectContaining({ method: 'GET' }));
  });

  it('sendet nur den Namen und bildet den echten 409-Feldfehler ab', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'PROFILE_ALREADY_EXISTS', requestId: 'req-409', fieldErrors: [{ field: 'name', code: 'NAME_TAKEN' }] }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(createProfile('Ähre & Co', 'Standard')).rejects.toMatchObject({
      status: 409, code: 'PROFILE_ALREADY_EXISTS', requestId: 'req-409', fieldErrors: [{ field: 'name', code: 'NAME_TAKEN' }],
    } satisfies Partial<ApiError>);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/profiles');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ name: 'Standard' });
  });
});

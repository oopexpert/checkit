import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { fetchCurrentProfileRelease, releaseProfile } from './profileReleases';

afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

describe('profile releases API', () => {
  it('uses the release routes and the backend date-time response shape', async () => {
    const release = { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ currentRelease: null, schemaChanged: true, profileChanged: true, changeToken: 'opaque-proof' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(release), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);

    const status = { currentRelease: null, schemaChanged: true, profileChanged: true, changeToken: 'opaque-proof' };
    await expect(fetchCurrentProfileRelease('Ähre & Co', 'Büro & Küche')).resolves.toEqual(status);
    await expect(releaseProfile('Ähre & Co', 'Büro & Küche', 'opaque-proof')).resolves.toEqual(release);
    const path = '/api/clients/%C3%84hre%20%26%20Co/profiles/B%C3%BCro%20%26%20K%C3%BCche';
    expect(fetchMock).toHaveBeenNthCalledWith(1, `${path}/release`, expect.objectContaining({ method: 'GET' }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, `${path}/releases`, expect.objectContaining({
      method: 'POST', headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }), body: JSON.stringify({ changeToken: 'opaque-proof' }),
    }));
    expect(release.releasedAt).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it.each([
    [409, 'NOTHING_TO_RELEASE'], [409, 'DRAFT_CHANGED'], [409, 'RELEASE_CONFLICT'],
    [404, 'PROFILE_NOT_FOUND'], [404, 'CLIENT_NOT_FOUND'],
  ])('preserves backend problem code %s %s', async (status, code) => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status, code, requestId: 'req-release' }), { status })));
    await expect(releaseProfile('Demo', 'Standard', 'token')).rejects.toMatchObject({
      status, code, requestId: 'req-release',
    } satisfies Partial<ApiError>);
  });

  it('preserves the backend validation response for a missing token', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 422, code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'changeToken', code: 'CHANGE_TOKEN_REQUIRED' }], requestId: 'req-release' }), { status: 422 })));
    await expect(releaseProfile('Demo', 'Standard', '')).rejects.toMatchObject({
      status: 422, code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'changeToken', code: 'CHANGE_TOKEN_REQUIRED' }], requestId: 'req-release',
    });
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from './client';
import { deleteClient, fetchClient } from './clients';

afterEach(() => {
  vi.unstubAllGlobals();
  resetApiClientForTests();
});

describe('clients API', () => {
  it('reads the real id-free detail contract including all content counts', async () => {
    const detail = {
      name: 'Ähre & Co', version: 3,
      counts: { profiles: 2, releasedProfiles: 1, categories: 5, checkElementTypes: 8, unitsUnderTest: 40, checks: 3 },
    };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(detail), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchClient('Ähre & Co')).resolves.toEqual(detail);
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/%C3%84hre%20%26%20Co', expect.objectContaining({ method: 'GET' }));
  });

  it('deletes the encoded client path and accepts the 204 response', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteClient('Ähre & Co')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/clients/%C3%84hre%20%26%20Co',
      expect.objectContaining({ method: 'DELETE', headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }), body: undefined }));
  });
});

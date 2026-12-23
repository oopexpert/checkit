import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { assignCategoryType, fetchCategoryTypes, updateCategoryType } from './categoryTypes';

afterEach(() => {
  vi.unstubAllGlobals();
  resetApiClientForTests();
});

const csrf = () => new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 });

describe('categoryTypes API', () => {
  it('liest die echte Listenform mit Ebene', async () => {
    const body = { client: { name: 'Ähre & Co' }, category: { name: 'Sanitär' },
      checkElementTypes: [{ name: 'Sauberkeit', unit: 'Stück', importance: 7, level: 2, version: 3 }] };
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchCategoryTypes('Ähre & Co', 'Sanitär')).resolves.toEqual(body);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/categories/Sanit%C3%A4r/check-element-types');
  });

  it('sendet beim Zuordnen Gewichtung und Ebene', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'Sauberkeit', unit: 'Stück', importance: 7, level: 5, version: 0 }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(assignCategoryType('Acme', 'Sanitär', 'Sauberkeit', 7, 5)).resolves.toMatchObject({ level: 5 });
    expect(fetchMock.mock.calls[1][1]).toEqual(expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ checkElementType: 'Sauberkeit', importance: 7, level: 5 });
  });

  it('sendet beim Ändern Gewichtung, Ebene und Version zusammen an den bestehenden Pfad', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'Mülleimer / Eimer', unit: null, importance: 7, level: 2, version: 4 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(updateCategoryType('Acme', 'Sanitär', 'Mülleimer / Eimer', { importance: 7, level: 2 }, 3)).resolves.toMatchObject({ level: 2, version: 4 });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Acme/categories/Sanit%C3%A4r/check-element-types/M%C3%BClleimer%20%2F%20Eimer');
    expect(fetchMock.mock.calls[1][1]).toEqual(expect.objectContaining({ method: 'PUT' }));
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ importance: 7, level: 2, version: 3 });
  });

  it('bildet die reale Fehlerform mit LEVEL_OUT_OF_RANGE und Parametern unverändert ab', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(csrf())
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: 'req-9',
        fieldErrors: [{ field: 'level', code: 'LEVEL_OUT_OF_RANGE', params: { min: 1, max: 10 } }] }), { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(updateCategoryType('Acme', 'Sanitär', 'Sauberkeit', { importance: 5, level: 11 }, 0)).rejects.toMatchObject({
      status: 422, code: 'VALIDATION_FAILED', fieldErrors: [{ field: 'level', code: 'LEVEL_OUT_OF_RANGE', params: { min: 1, max: 10 } }],
    } satisfies Partial<ApiError>);
  });
});

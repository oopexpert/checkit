import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { createCheck, fetchChecks, fetchCheckStructure, updateCheckQuantity, updateCheckRating, updateCheckRatings, updateCheckReason } from './checks';

afterEach(() => {
  vi.unstubAllGlobals();
  resetApiClientForTests();
});

describe('checks API', () => {
  it('legt mit PUT und exakt dem Profilnamen an, Antwort 201 enthält Geschäftsangaben', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ check: 'a1b2', profile: 'Müller & Küche', releaseNumber: 3,
        createdAt: '2026-12-10T12:00:00Z', createdBy: 'anna', state: 'OPEN' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(createCheck('Ähre & Co', 'a1b2', 'Müller & Küche')).resolves.toMatchObject({
      check: 'a1b2', profile: 'Müller & Küche', releaseNumber: 3, createdBy: 'anna', state: 'OPEN',
    });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/a1b2');
    expect(fetchMock.mock.calls[1][1]).toEqual(expect.objectContaining({ method: 'PUT', body: JSON.stringify({ profile: 'Müller & Küche' }) }));
  });

  it('listet die echte Antwortform und bildet Backend-Fehlercodes unverändert ab', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ checks: [{ check: 'x', profile: 'Standard', releaseNumber: 3,
        createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'PROFILE_NOT_RELEASED', requestId: 'req-1' }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchChecks('Ähre & Co')).resolves.toEqual({ checks: [{ check: 'x', profile: 'Standard', releaseNumber: 3,
      createdAt: '2026-12-10T12:00:00Z', state: 'OPEN' }] });
    await expect(createCheck('Ähre & Co', 'x', 'Standard')).rejects.toMatchObject({ status: 409, code: 'PROFILE_NOT_RELEASED' } satisfies Partial<ApiError>);
    expect(fetchMock.mock.calls[2][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/x');
  });

  it('liest die exakte Strukturantwort und bildet CHECK_NOT_FOUND unverändert ab', async () => {
    const body = { check: 'a1b2', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
      units: [{ name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: 2,
        quantity: null, reason: null, ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING' }] }] }],
      summary: { total: 1, rated: 0, missing: 1, reasonedItems: 0, zeroQuantityItems: 0 }, counts: { units: 1, items: 1, ratings: 1 } };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'CHECK_NOT_FOUND', requestId: 'req-2' }), { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchCheckStructure('Ähre & Co', 'a1b2')).resolves.toEqual(body);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/a1b2');
    await expect(fetchCheckStructure('Ähre & Co', 'missing')).rejects.toMatchObject({ status: 404, code: 'CHECK_NOT_FOUND' });
  });

  it('speichert Menge und Bewertung über kodierte Namen und bildet reale Feldfehler unverändert ab', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ item: { quantity: '3' } }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 422, code: 'VALIDATION_FAILED',
        fieldErrors: [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY', params: { quantity: 3 } }], requestId: 'req-3' }), { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(updateCheckQuantity('Ähre & Co', 'check-1', 'WC 1', 'Mülleimer / Eimer', 3)).resolves.toMatchObject({ item: { quantity: '3' } });
    await expect(updateCheckRating('Ähre & Co', 'check-1', 'WC 1', 'Mülleimer / Eimer', 'bestückt', 4)).rejects.toMatchObject({
      status: 422, code: 'VALIDATION_FAILED', fieldErrors: [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY', params: { quantity: 3 } }],
    } satisfies Partial<ApiError>);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/check-1/units/WC%201/items/M%C3%BClleimer%20%2F%20Eimer/quantity');
    expect(fetchMock.mock.calls[2][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/check-1/units/WC%201/items/M%C3%BClleimer%20%2F%20Eimer/ratings/best%C3%BCckt');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ quantity: 3 });
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ value: 4 });
  });

  it('sendet Sammelbewertungen und Begründungen an die vorgesehenen Routen', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ item: {} }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ item: {} }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await updateCheckRatings('Demo', 'check-1', 'WC 1', 'Mülleimer', { bestückt: 3, geleert: 3 });
    await updateCheckReason('Demo', 'check-1', 'WC 1', 'Mülleimer', 'Tür verschlossen');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Demo/checks/check-1/units/WC%201/items/M%C3%BClleimer/ratings');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ values: { bestückt: 3, geleert: 3 } });
    expect(fetchMock.mock.calls[2][0]).toBe('/api/clients/Demo/checks/check-1/units/WC%201/items/M%C3%BClleimer/reason');
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ reason: 'Tür verschlossen' });
  });
});

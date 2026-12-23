import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { completeCheck, createCheck, deleteCheck, fetchChecks, fetchCheckStructure, reopenCheck, updateCheckQuantity, updateCheckRating, updateCheckRatingNote, updateCheckRatings, updateCheckReason, updateCheckUnitReason } from './checks';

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
       summary: { total: 1, rated: 0, recorded: 0, missing: 1, reasonedItems: 0, missingRatings: [{ unit: 'WC 2', checkElementType: 'Mülleimer', qualityElementType: 'bestückt' }] }, counts: { units: 1, items: 1, ratings: 1 } };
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

  it('sendet die Zeilennotiz mit Zustand und Text an die Kommentar-Route und liefert die Zeile mit comment (reale Form)', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ item: { ratings: [{ qualityElementType: 'Sauberkeit', value: null,
        state: 'REASONED', reason: 'nicht zugänglich', reasonLevel: 'RATING', comment: 'nicht zugänglich' }] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const response = await updateCheckRatingNote('Demo', 'check-1', 'WC 2', 'Boden', 'Sauberkeit', { notRated: true, comment: 'nicht zugänglich' });
    expect(response.item.ratings[0].comment).toBe('nicht zugänglich');
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Demo/checks/check-1/units/WC%202/items/Boden/ratings/Sauberkeit/comment');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ notRated: true, comment: 'nicht zugänglich' });

    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ item: {} }), { status: 200 }));
    await updateCheckRatingNote('Demo', 'check-1', 'WC 2', 'Boden', 'Sauberkeit', { notRated: false, comment: null });
    expect(JSON.parse(String(fetchMock.mock.calls.at(-1)?.[1]?.body))).toEqual({ notRated: false, comment: null });
  });

  it('bildet den Feldfehler der Kommentar-Route in der echten Problemform ab (Feld comment, REASON_TOO_LONG)', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 422, code: 'VALIDATION_FAILED', requestId: '0123abcd',
        fieldErrors: [{ field: 'comment', code: 'REASON_TOO_LONG' }] }), { status: 422 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(updateCheckRatingNote('Demo', 'check-1', 'WC 2', 'Boden', 'Sauberkeit', { notRated: false, comment: 'x' })).rejects.toMatchObject({
      status: 422, code: 'VALIDATION_FAILED', fieldErrors: [{ field: 'comment', code: 'REASON_TOO_LONG' }],
    } satisfies Partial<ApiError>);
  });
  it('bildet den Prüfmerkmal-Konflikt ITEM_NOT_RATED in der echten Problemform ab', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'ITEM_NOT_RATED', requestId: '0123abcd' }), { status: 409 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(updateCheckQuantity('Demo', 'check-1', 'WC 2', 'Sauberkeit', 2)).rejects.toMatchObject({
      status: 409, code: 'ITEM_NOT_RATED', fieldErrors: [], requestId: '0123abcd',
    } satisfies Partial<ApiError>);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Demo/checks/check-1/units/WC%202/items/Sauberkeit/quantity');
  });

  it('sendet Prüfobjekt-Begründung zum Setzen und Zurücknehmen an die echte Route', async () => {
    const unit = { name: 'WC 2', category: 'Sanitär', reason: 'Wiederverschmutzung', items: [] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ unit }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ unit: { ...unit, reason: null } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(updateCheckUnitReason('Demo', 'check-1', 'WC 2', 'Wiederverschmutzung')).resolves.toEqual({ unit });
    await expect(updateCheckUnitReason('Demo', 'check-1', 'WC 2', null)).resolves.toEqual({ unit: { ...unit, reason: null } });
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/Demo/checks/check-1/units/WC%202/reason');
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ reason: 'Wiederverschmutzung' });
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ reason: null });
  });

  it('Abschluss: exakte Codes und POST ohne Body mit CSRF', async () => {
    const body = { check: 'a1b2', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'COMPLETED',
      completedAt: '2026-12-10T13:00:00Z', units: [], summary: { total: 1, rated: 0, recorded: 0, missing: 1, reasonedItems: 0,
        missingRatings: [{ unit: 'WC 1', checkElementType: 'Mülleimer', qualityElementType: 'bestückt' }] },
      counts: { units: 1, items: 1, ratings: 1 } };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'CHECK_COMPLETED', requestId: 'req-4' }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'CHECK_NOT_FOUND', requestId: 'req-5' }), { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 403, code: 'FORBIDDEN', requestId: 'req-6' }), { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(completeCheck('Ähre & Co', 'a1b2')).resolves.toEqual(body);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/a1b2/completion');
    expect(fetchMock.mock.calls[1][1]).toEqual(expect.objectContaining({ method: 'POST', body: undefined, headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }) }));
    await expect(completeCheck('Demo', 'a1b2')).rejects.toMatchObject({ status: 409, code: 'CHECK_COMPLETED' } satisfies Partial<ApiError>);
    await expect(completeCheck('Demo', 'missing')).rejects.toMatchObject({ status: 404, code: 'CHECK_NOT_FOUND' } satisfies Partial<ApiError>);
    await expect(completeCheck('Demo', 'admin')).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' } satisfies Partial<ApiError>);
  });

  it('Wiederöffnen: DELETE ohne Body mit CSRF und exakte Backend-Fehlercodes', async () => {
    const body = { check: 'a1b2', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
      units: [], summary: { total: 0, rated: 0, recorded: 0, missing: 0, reasonedItems: 0, missingRatings: [] }, counts: { units: 0, items: 0, ratings: 0 } };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(body), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'CHECK_NOT_COMPLETED', requestId: 'req-7' }), { status: 409 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'CHECK_NOT_FOUND', requestId: 'req-8' }), { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 403, code: 'FORBIDDEN', requestId: 'req-9' }), { status: 403 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(reopenCheck('Ähre & Co', 'a1b2')).resolves.toEqual(body);
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/a1b2/completion');
    expect(fetchMock.mock.calls[1][1]).toEqual(expect.objectContaining({ method: 'DELETE', body: undefined, headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }) }));
    await expect(reopenCheck('Demo', 'a1b2')).rejects.toMatchObject({ status: 409, code: 'CHECK_NOT_COMPLETED' } satisfies Partial<ApiError>);
    await expect(reopenCheck('Demo', 'missing')).rejects.toMatchObject({ status: 404, code: 'CHECK_NOT_FOUND' } satisfies Partial<ApiError>);
    await expect(reopenCheck('Demo', 'admin')).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' } satisfies Partial<ApiError>);
  });

  it('löscht Prüfung mit DELETE, CSRF und 204; bildet FORBIDDEN und CHECK_NOT_FOUND ab', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 403, code: 'FORBIDDEN', requestId: 'req-10' }), { status: 403 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'CHECK_NOT_FOUND', requestId: 'req-11' }), { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(deleteCheck('Ähre & Co', 'a1b2')).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1][0]).toBe('/api/clients/%C3%84hre%20%26%20Co/checks/a1b2');
    expect(fetchMock.mock.calls[1][1]).toEqual(expect.objectContaining({ method: 'DELETE', body: undefined, headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }) }));
    await expect(deleteCheck('Demo', 'completed')).rejects.toMatchObject({ status: 403, code: 'FORBIDDEN' } satisfies Partial<ApiError>);
    await expect(deleteCheck('Demo', 'missing')).rejects.toMatchObject({ status: 404, code: 'CHECK_NOT_FOUND' } satisfies Partial<ApiError>);
  });
});

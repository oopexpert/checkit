import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from './client';
import { fetchRequiredRatings } from './requiredRatings';

afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

describe('required ratings API', () => {
  it('loads names and nullable unit and maximum value from the encoded profile endpoint', async () => {
    const body = { profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: null, qualityElementType: 'sichtbar sauber', maxValue: null }] }], uncoveredUnitsUnderTest: [{ name: 'Ähre', category: 'Leer' }] };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchRequiredRatings('Ähre & Co', 'Standard & Küche')).resolves.toEqual(body);
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche/required-ratings', expect.objectContaining({ method: 'GET' }));
  });

  it('accepts decimal maxValue in the response without converting its numeric contract', async () => {
    const body = { profile: { name: 'Standard' }, total: 1, groups: [{ unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: 'm²', qualityElementType: 'sichtbar sauber', maxValue: 12.125 }] }], uncoveredUnitsUnderTest: [] };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));
    await expect(fetchRequiredRatings('Demo', 'Standard')).resolves.toEqual(body);
  });
});

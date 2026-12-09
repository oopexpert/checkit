import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from './client';
import { createCheckElement, updateCheckElementMaxValue } from './checkElements';

afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

describe('check elements API', () => {
  it('sends decimal max values as JSON numbers in decimal notation for create and update', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ checkElementType: 'Sauberkeit', unit: 'm²', maxValue: 12.125, version: 0 }), { status: 201 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ checkElementType: 'Sauberkeit', unit: 'm²', maxValue: 7.125, version: 1 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await createCheckElement('Demo', 'WC', 'Sauberkeit', 12.125);
    await updateCheckElementMaxValue('Demo', 'WC', 'Sauberkeit', 7.125, 0);

    expect(fetchMock).toHaveBeenNthCalledWith(2, '/api/clients/Demo/units-under-test/WC/check-elements', expect.objectContaining({
      method: 'POST', body: '{"checkElementType":"Sauberkeit","maxValue":12.125}',
    }));
    expect(fetchMock).toHaveBeenNthCalledWith(3, '/api/clients/Demo/units-under-test/WC/check-elements/Sauberkeit', expect.objectContaining({
      method: 'PUT', body: '{"maxValue":7.125,"version":0}',
    }));
  });
});

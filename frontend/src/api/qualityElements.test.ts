import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from './client';
import { createQualityElement, deleteQualityElement, fetchQualityElements } from './qualityElements';

afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

describe('quality elements API', () => {
  it('loads the matrix from the profile endpoint', async () => {
    const body = { profile: { name: 'Standard' }, qualityElementTypes: ['Krümelfrei'], categories: [] };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchQualityElements('Ähre & Co', 'Standard & Küche')).resolves.toEqual(body);
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche/quality-elements', expect.objectContaining({ method: 'GET' }));
  });

  it('posts the three human-readable names', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ category: 'Sanitär', checkElementType: 'Sauberkeit', qualityElementType: 'Krümelfrei' }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    await createQualityElement('Demo', 'Standard', 'Sanitär', 'Sauberkeit', 'Krümelfrei');
    expect(fetchMock).toHaveBeenCalledWith('/api/clients/Demo/profiles/Standard/quality-elements', expect.objectContaining({ method: 'POST', body: JSON.stringify({ category: 'Sanitär', checkElementType: 'Sauberkeit', qualityElementType: 'Krümelfrei' }) }));
  });

  it('URL-kodiert jedes DELETE-Namenssegment getrennt', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await deleteQualityElement('Mandant', 'Profil', 'Ähre & Co', 'Boden & Fläche', 'Staub frei');
    expect(fetchMock).toHaveBeenLastCalledWith('/api/clients/Mandant/profiles/Profil/quality-elements/%C3%84hre%20%26%20Co/Boden%20%26%20Fl%C3%A4che/Staub%20frei', expect.objectContaining({ method: 'DELETE' }));
  });
});

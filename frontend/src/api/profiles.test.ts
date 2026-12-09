import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from './client';
import { createProfile, deleteProfile, fetchProfile, fetchProfiles, renameProfile } from './profiles';
import { createQualityElementType, fetchQualityElementTypes } from './qualityElementTypes';
import { createQualityElement, deleteQualityElement, fetchQualityElements } from './qualityElements';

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

  it('holt und benennt ein Profil an URL-kodierter Adresse mit der erwarteten Version um', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'Standard & Küche', version: 3 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'STANDARD', version: 4 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchProfile('Ähre & Co', 'Standard & Küche')).resolves.toEqual({ name: 'Standard & Küche', version: 3 });
    await expect(renameProfile('Ähre & Co', 'Standard & Küche', 'STANDARD', 3)).resolves.toEqual({ name: 'STANDARD', version: 4 });
    const path = '/api/clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche';
    expect(fetchMock).toHaveBeenNthCalledWith(1, path, expect.objectContaining({ method: 'GET' }));
    expect(fetchMock.mock.calls[2][0]).toBe(path);
    expect(fetchMock.mock.calls[2][1]).toEqual(expect.objectContaining({ method: 'PUT', body: JSON.stringify({ name: 'STANDARD', version: 3 }) }));
  });

  it('löscht ein Profil mit CSRF, ohne Body oder Version, am URL-kodierten Pfad', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(deleteProfile('Ähre & Co', 'Prüfprofil & Küche')).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenNthCalledWith(2,
      '/api/clients/%C3%84hre%20%26%20Co/profiles/Pr%C3%BCfprofil%20%26%20K%C3%BCche',
      expect.objectContaining({ method: 'DELETE', headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }), body: undefined }));
  });

  it('listet und legt Qualitätsmerkmaltypen am URL-kodierten Profilpfad mit exaktem Vertragsformat an', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ profile: { name: 'Ähre & Co' }, qualityElementTypes: [{ name: 'Krümelfrei', version: 0 }] }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'Glänzend', version: 0 }), { status: 201 }));
    vi.stubGlobal('fetch', fetchMock);
    const path = '/api/clients/Mandant%20%26%20Co/profiles/Pr%C3%BCfprofil%20%26%20A/quality-element-types';
    await expect(fetchQualityElementTypes('Mandant & Co', 'Prüfprofil & A')).resolves.toEqual({
      profile: { name: 'Ähre & Co' }, qualityElementTypes: [{ name: 'Krümelfrei', version: 0 }],
    });
    await expect(createQualityElementType('Mandant & Co', 'Prüfprofil & A', ' Glänzend ')).resolves.toEqual({ name: 'Glänzend', version: 0 });
    expect(fetchMock).toHaveBeenNthCalledWith(1, path, expect.objectContaining({ method: 'GET' }));
    expect(fetchMock.mock.calls[2][0]).toBe(path);
    expect(fetchMock.mock.calls[2][1]).toEqual(expect.objectContaining({ method: 'POST', body: JSON.stringify({ name: ' Glänzend ' }), headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }) }));
  });

  it('lädt, setzt und entfernt Qualitätsmerkmale anhand der Namen', async () => {
    const matrix = { profile: { name: 'Standard' }, qualityElementTypes: ['Krümelfrei'], categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }] };
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ csrfToken: 'csrf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ category: 'Sanitär', checkElementType: 'Sauberkeit', qualityElementType: 'Krümelfrei' }), { status: 201 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(fetchQualityElements('Ähre & Co', 'Standard & Küche')).resolves.toEqual(matrix);
    await createQualityElement('Ähre & Co', 'Standard & Küche', 'Sanitär', 'Sauberkeit', 'Krümelfrei');
    await deleteQualityElement('Ähre & Co', 'Standard & Küche', 'Sanitär', 'Sauberkeit', 'Krümelfrei');
    const path = '/api/clients/%C3%84hre%20%26%20Co/profiles/Standard%20%26%20K%C3%BCche/quality-elements';
    expect(fetchMock).toHaveBeenNthCalledWith(1, path, expect.objectContaining({ method: 'GET' }));
    expect(fetchMock.mock.calls[2][1]).toEqual(expect.objectContaining({ method: 'POST', body: JSON.stringify({ category: 'Sanitär', checkElementType: 'Sauberkeit', qualityElementType: 'Krümelfrei' }) }));
    expect(fetchMock.mock.calls[3][0]).toBe(`${path}/Sanit%C3%A4r/Sauberkeit/Kr%C3%BCmelfrei`);
    expect(fetchMock.mock.calls[3][1]).toEqual(expect.objectContaining({ method: 'DELETE', headers: expect.objectContaining({ 'X-CSRF-Token': 'csrf' }) }));
  });
});

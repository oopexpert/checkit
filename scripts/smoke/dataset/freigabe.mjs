export const FREIGABE = {
  erst: { name: 'Freigabe Erst', version: 'Versionstest', conflict: 'Konflikttest' },
  aendern: { name: 'Freigabe Aendern', profile: 'Standard' },
  loeschen: { name: 'Freigabe Loeschen', draft: 'Entwurf Loeschen', release: 'Zur Freigabe' },
  profile: { name: 'Freigabe Profile', standard: 'Standard', reserve: 'Reserve' },
  fremd: { name: 'Freigabe Fremd', profile: 'Standard' },
  allesLoeschen: { name: 'Alles Loeschen', draft: 'Entwurf', released: 'Freigegeben' },
}

const schema = {
  category: 'Sanit\u00e4r',
  checkElementTypes: [{ name: 'Waschbecken', unit: 'St\u00fcck', importance: 5 }],
  unitsUnderTest: [{ name: 'WC 1', elements: [] }],
}

const emptyProfile = (name) => ({ name, qualityElementTypes: [], qualityElements: false, release: false })

export const clients = [
  { key: 'freigabeErst', name: FREIGABE.erst.name, purpose: 'US-4.1 Erstfreigabe und Konflikt',
    managers: ['anna'], inspectors: [], structure: { profiles: [emptyProfile(FREIGABE.erst.version), emptyProfile(FREIGABE.erst.conflict)] }, release: false, checks: [] },
  { key: 'freigabeAendern', name: FREIGABE.aendern.name, purpose: 'US-4.2 Aenderungserkennung',
    managers: ['anna', 'cora'], inspectors: [], structure: { ...schema, profiles: [{ name: FREIGABE.aendern.profile, qualityElementTypes: ['Sichtbar sauber'], qualityElements: false, release: false }] }, release: false, checks: [] },
  { key: 'freigabeLoeschen', name: FREIGABE.loeschen.name, purpose: 'US-4.3 und US-4.5 Profil-Loeschung/Freigabe',
    managers: ['anna'], inspectors: [], structure: { profiles: [emptyProfile(FREIGABE.loeschen.draft), emptyProfile(FREIGABE.loeschen.release)] }, release: false, checks: [] },
  { key: 'freigabeProfile', name: FREIGABE.profile.name, purpose: 'US-4.4 Version-1-Profile',
    managers: ['anna'], inspectors: ['ben'], structure: { ...schema, profiles: [
      { name: FREIGABE.profile.standard, qualityElementTypes: ['Standardmerkmal'], qualityElements: false, release: true },
      { name: FREIGABE.profile.reserve, qualityElementTypes: ['Reservemerkmal'], qualityElements: false, release: true },
    ] }, release: false, checks: [] },
  { key: 'freigabeFremd', name: FREIGABE.fremd.name, purpose: 'US-4.4 fremder Freigabemandant',
    managers: ['cora'], inspectors: [], structure: { profiles: [{ name: FREIGABE.fremd.profile, qualityElementTypes: [], qualityElements: false, release: true }] }, release: false, checks: [] },
  { key: 'allesLoeschen', name: FREIGABE.allesLoeschen.name, purpose: 'US-4.6 Mandant mit allen geloeschten Datentypen',
    managers: ['anna'], inspectors: ['ben'], structure: { ...schema, category: 'Kategorie',
      checkElementTypes: [{ name: 'Pr\u00fcfmerkmal', unit: 'St\u00fcck', importance: 5 }],
      unitsUnderTest: [{ name: 'Pr\u00fcfobjekt', elements: [{ type: 'Pr\u00fcfmerkmal', defaultQuantity: 1 }] }],
      profiles: [emptyProfile(FREIGABE.allesLoeschen.draft),
        { name: FREIGABE.allesLoeschen.released, qualityElementTypes: ['Standardmerkmal'], qualityElements: true, release: true, releaseCount: 2 }],
    }, release: false, checks: [{ key: 'loeschenMandant', id: 'a4c40000-0000-4000-8000-000000000001', profile: FREIGABE.allesLoeschen.released,
      purpose: 'US-4.6 genau eine offene Pruefung im Loeschdialog', entries: [{ unit: 'Pr\u00fcfobjekt', item: 'Pr\u00fcfmerkmal', quantity: 1, ratings: { Standardmerkmal: 1 } }], complete: false,
      expect: { state: 'OPEN', missing: 0 } }] },
]

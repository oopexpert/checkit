// Mandanten fuer US-3.1/US-3.2 Pruefprofile anlegen und umbenennen.
// Je Mandant verwaltet nur anna (kein Pruefer); kein Mandant hat ein Pruefschema oder Pruefobjekte.
// Jedes verbrauchte Profil liegt allein in seinem Mandanten; Fehlerpfade und Abbrechen verbrauchen nichts.

export const PROFILE_ANLEGEN = {
  nameEmpty: 'Profile Leer',
  nameCreate: 'Profile Anlegen',
  nameForm: 'Profile Formular',
  nameChange: 'Profile Aendern',
  profileStandard: 'Standard',
  profileOilAndWater: '\u00d6l & Wasser',
  profileDoubleClick: 'Doppelklick',
  profileSpelling: 'Schreibweise',
  profileCancel: 'Abbrechen Profil',
  profileDuplicateSource: 'Duplikat Quelle',
  profileDuplicateTarget: 'Duplikat Ziel',
  profileSpellingTarget: 'SCHREIBWEISE',
}

export const clients = [
  { key: 'profileAnlegenLeer', name: PROFILE_ANLEGEN.nameEmpty, purpose: 'US-3.1 Administrator ohne Profile (nur lesend; Leerzustand)',
    managers: ['anna'], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'profileAnlegen', name: PROFILE_ANLEGEN.nameCreate, purpose: 'US-3.1 Profil anlegen (verbraucht Profil Oel & Wasser)',
    managers: ['anna'], inspectors: [],
    structure: { profiles: [{ name: PROFILE_ANLEGEN.profileStandard, qualityElementTypes: [], qualityElements: false, release: false }] },
    release: false, checks: [] },
  { key: 'profileFormular', name: PROFILE_ANLEGEN.nameForm, purpose: 'US-3.1 Duplikat, leerer Name, Doppelklick (verbraucht Profil Doppelklick); Verwerfen/320 px nur lesend',
    managers: ['anna'], inspectors: [],
    structure: { profiles: [{ name: PROFILE_ANLEGEN.profileStandard, qualityElementTypes: [], qualityElements: false, release: false }] },
    release: false, checks: [] },
  { key: 'profileAendern', name: PROFILE_ANLEGEN.nameChange, purpose: 'US-3.2 Schreibweise (verbraucht Profil Schreibweise); Abbrechen und Duplikat verbrauchen nichts',
    managers: ['anna'], inspectors: [],
    structure: { profiles: [
      { name: PROFILE_ANLEGEN.profileSpelling, qualityElementTypes: [], qualityElements: false, release: false },
      { name: PROFILE_ANLEGEN.profileCancel, qualityElementTypes: [], qualityElements: false, release: false },
      { name: PROFILE_ANLEGEN.profileDuplicateSource, qualityElementTypes: [], qualityElements: false, release: false },
      { name: PROFILE_ANLEGEN.profileDuplicateTarget, qualityElementTypes: [], qualityElements: false, release: false },
    ] },
    release: false, checks: [] },
]

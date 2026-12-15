// Mandant "Profile Sperre" (US-3.6 Loeschblockaden durch Pruefprofile; Abschnitt sections/e3-profilsperre.mjs).
// Genau ein Pruefprofil verwendet die Zelle Kategorie x Pruefmerkmaltyp x Qualitaetsmerkmaltyp. Dadurch lehnt das Backend
// sowohl das Entfernen der Zuordnung als auch das Loeschen der Kategorie mit 409 ab (je ein betroffenes Pruefprofil).
// Der Abschnitt nutzt den Mandanten nur lesend (oeffnet Dialoge, loest die Blockade aus, bricht ab): er bleibt unveraendert und
// ist ohne frische Basis beliebig oft wiederholbar. Kein Pruefobjekt (sonst waere der Blockadegrund ein Pruefobjekt), kein Pruefer.
export const PROFILE_SPERRE = {
  name: 'Profile Sperre',
  category: 'L\u00f6schprobe',
  checkType: 'Sperrmerkmal',
  unit: 'St\u00fcck',
  importance: 5,
  profile: 'Blockade',
  qualityType: 'sperrsauber',
}

export const clients = [
  { key: 'profileSperre', name: PROFILE_SPERRE.name, purpose: 'US-3.6 Loeschblockaden durch Pruefprofile (nur lesend)',
    managers: ['anna'], inspectors: [],
    structure: {
      category: PROFILE_SPERRE.category,
      checkElementTypes: [{ name: PROFILE_SPERRE.checkType, unit: PROFILE_SPERRE.unit, importance: PROFILE_SPERRE.importance }],
      unitsUnderTest: [],
      profiles: [{ name: PROFILE_SPERRE.profile, qualityElementTypes: [PROFILE_SPERRE.qualityType], qualityElements: true, release: false }],
    },
    release: false, checks: [] },
]

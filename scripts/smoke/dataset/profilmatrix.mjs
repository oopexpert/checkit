// Mandanten der E3-Kette Welle 2 (US-3.5 Matrix, US-3.4 Qualitaetsmerkmaltyp umbenennen, US-3.3 Pruefprofil-Detailseite;
// Abschnitt sections/e3-matrix.mjs, die Abschnitte fuer US-3.4 und US-3.3 folgen).
// Je Mandant verwaltet nur anna (kein Pruefer). Je verbrauchender Interaktion ein EIGENES Objekt; nur lesende oder
// fehlschlagende Schritte teilen sich ein Objekt. Verbrauchende Abschnitte brauchen vor einem Wiederholungslauf eine frische
// Basis (scripts\dev\db-up.ps1 -Fresh -Name basis, dann scripts\dev\backend-up.ps1).

// Profile Matrix (US-3.5). Eine Kategorie 'Matrix' mit einem Pruefmerkmaltyp 'Sauberkeit' (eine Matrixzeile), kein Pruefobjekt.
//   'Matrix Setzen'   zwei Qualitaetsmerkmaltypen, die Zelle 'Kraeumelfrei' ist gesetzt (Zaehler 1): der Abschnitt setzt per
//                     Mausklick 'Staubfrei' (Zaehler 2), laedt neu und entfernt sie per Leertaste wieder (Ausgangszustand)
//   'Matrix Konflikt' ein Qualitaetsmerkmaltyp 'Konflikt' ohne Zelle: der Abschnitt setzt die Zelle per fetch zwischen Laden und
//                     Klick (409, bewusste Schreibaktion; verbraucht)
export const PROFILE_MATRIX = {
  name: 'Profile Matrix',
  category: 'Matrix',
  checkType: 'Sauberkeit',
  unit: 'St\u00fcck',
  importance: 5,
  profileSet: 'Matrix Setzen',
  qualityPreset: 'Kr\u00fcmelfrei',
  qualityClick: 'Staubfrei',
  profileConflict: 'Matrix Konflikt',
  qualityConflict: 'Konflikt',
}

// Profile Typ Umbenennen (US-3.4). EIN Profil 'Umbenennung' mit drei Qualitaetsmerkmaltypen:
//   'Kruemelfrei'  Schreibweise aendern auf 'KRUEMELFREI' (verbraucht)
//   'Abbruchtyp'   Abbrechen und Duplikat (Umbenennen auf 'Doppelt' scheitert): bleibt unveraendert
//   'Doppelt'      Duplikatziel, wird nie geaendert
export const PROFILE_TYP_UMBENENNEN = {
  name: 'Profile Typ Umbenennen',
  profile: 'Umbenennung',
  renameType: 'Kr\u00fcmelfrei',
  renameTarget: 'KR\u00dcMELFREI',
  cancelType: 'Abbruchtyp',
  duplicateType: 'Doppelt',
}

// Profile Detail (US-3.3). Keine Kategorie, kein Pruefobjekt. Zwei Profile:
//   'Oel & Wasser' (mit Umlaut und &, URL-kodierte Adresse) mit dem Qualitaetsmerkmaltyp 'Kruemelfrei': Detailseite ueber den
//                  Namenslink, doppelter Name 'KRUEMELFREI' (scheitert), leerer Name, 320 px (nur lesend)
//   'Anlegeprofil' ohne Typen: Qualitaetsmerkmaltyp anlegen, Zaehler (1) (verbraucht)
export const PROFILE_DETAIL = {
  name: 'Profile Detail',
  profileLink: '\u00d6l & Wasser',
  existingType: 'Kr\u00fcmelfrei',
  duplicateAttempt: 'KR\u00dcMELFREI',
  profileCreate: 'Anlegeprofil',
  newType: 'Staubfrei',
}

export const clients = [
  { key: 'profileMatrix', name: PROFILE_MATRIX.name, purpose: 'US-3.5 Matrix (Matrix Setzen setzt und entfernt eine Zelle, Matrix Konflikt verbraucht seine Zelle)',
    managers: ['anna'], inspectors: [],
    structure: {
      category: PROFILE_MATRIX.category,
      checkElementTypes: [{ name: PROFILE_MATRIX.checkType, unit: PROFILE_MATRIX.unit, importance: PROFILE_MATRIX.importance }],
      unitsUnderTest: [],
      profiles: [
        {
          name: PROFILE_MATRIX.profileSet,
          qualityElementTypes: [PROFILE_MATRIX.qualityPreset, PROFILE_MATRIX.qualityClick],
          qualityElements: false,
          // Nur 'Kruemelfrei' ist gesetzt; 'Staubfrei' setzt der Abschnitt.
          cells: [{ checkElementType: PROFILE_MATRIX.checkType, qualityElementType: PROFILE_MATRIX.qualityPreset }],
          release: false,
        },
        { name: PROFILE_MATRIX.profileConflict, qualityElementTypes: [PROFILE_MATRIX.qualityConflict], qualityElements: false, release: false },
      ],
    },
    release: false, checks: [] },
  { key: 'profileTypUmbenennen', name: PROFILE_TYP_UMBENENNEN.name, purpose: 'US-3.4 Qualitaetsmerkmaltyp umbenennen (verbraucht den Typ Kruemelfrei)',
    managers: ['anna'], inspectors: [],
    structure: {
      profiles: [{
        name: PROFILE_TYP_UMBENENNEN.profile,
        qualityElementTypes: [PROFILE_TYP_UMBENENNEN.renameType, PROFILE_TYP_UMBENENNEN.cancelType, PROFILE_TYP_UMBENENNEN.duplicateType],
        qualityElements: false,
        release: false,
      }],
    },
    release: false, checks: [] },
  { key: 'profileDetail', name: PROFILE_DETAIL.name, purpose: 'US-3.3 Pruefprofil-Detailseite (Anlegeprofil verbraucht seinen Zaehler 0 -> 1)',
    managers: ['anna'], inspectors: [],
    structure: {
      profiles: [
        { name: PROFILE_DETAIL.profileLink, qualityElementTypes: [PROFILE_DETAIL.existingType], qualityElements: false, release: false },
        { name: PROFILE_DETAIL.profileCreate, qualityElementTypes: [], qualityElements: false, release: false },
      ],
    },
    release: false, checks: [] },
]

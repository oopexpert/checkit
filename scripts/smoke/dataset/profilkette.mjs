// Mandanten der E3-Kette Welle 1 (US-3.11, US-3.9, US-3.8, US-3.7; Abschnitte sections/e3-dezimal.mjs und die Folgeabschnitte).
// Je Mandant verwaltet nur anna (kein Pruefer). Je Interaktion ein EIGENES Objekt: Schritte, die ihr Objekt verbrauchen
// (anlegen, aendern, loeschen, Zelle setzen), bekommen ein eigenes; nur lesende Schritte teilen sich ein Objekt.
// Verbrauchende Abschnitte brauchen vor einem Wiederholungslauf eine frische Basis
// (scripts\dev\db-up.ps1 -Fresh -Name basis, dann scripts\dev\backend-up.ps1).

// Profile Dezimal (US-3.11 Dezimal-Standardmenge). Kategorie mit zwei Pruefmerkmaltypen (Einheit m2 und Stueck).
//   Pruefobjekt A ohne Pruefmerkmale: Anlegen 12,5 (verbraucht A: danach ist 'Dezimaltyp' dort vorhanden).
//   Pruefobjekt B mit Pruefmerkmal 'Dezimaltyp', Standardmenge 12,5 als JSON-Zahl: Fehlerpfad (Punkt abgelehnt, aendert nichts)
//   und Aendern auf 7,125 (verbraucht B).
export const PROFILE_DEZIMAL = {
  name: 'Profile Dezimal',
  category: 'Dezimalkategorie',
  typeFirst: 'Dezimaltyp',
  unitFirst: 'm\u00b2',
  typeSecond: 'Dezimaltyp B',
  unitSecond: 'St\u00fcck',
  importance: 5,
  unitCreate: 'Dezimalraum A',
  unitChange: 'Dezimalraum B',
  presetQuantity: 12.5,
}

// Profile Loeschen (US-3.9 Pruefprofil loeschen). Profil 'Kaskade' mit einem Qualitaetsmerkmaltyp und einer gesetzten Zelle
// (Zahlen im Dialog: 1 Qualitaetsmerkmal, 1 Qualitaetsmerkmaltyp; verbraucht: wird geloescht). Profil 'Nichtmehr' ohne Typen
// (wird im Schritt zwischenzeitlich geloescht, 404-Pfad; verbraucht).
export const PROFILE_LOESCHEN = {
  name: 'Profile Loeschen',
  category: 'L\u00f6schprofil',
  checkType: 'Oberfl\u00e4che',
  unit: 'St\u00fcck',
  importance: 5,
  profile: 'Kaskade',
  qualityType: 'Sauber',
  staleProfile: 'Nichtmehr',
}

// Profile Typ Loeschen (US-3.8 Qualitaetsmerkmaltyp loeschen). EIN Profil mit genau zwei Qualitaetsmerkmaltypen:
// 'Blockiert' (Zelle gesetzt, Loeschen ergibt 409; nur lesend) und 'Frei' (ohne Zelle, wird geloescht; verbraucht).
export const PROFILE_TYP_LOESCHEN = {
  name: 'Profile Typ Loeschen',
  category: 'L\u00f6schtest',
  checkType: 'Pr\u00fcfmerkmal',
  unit: 'm\u00b2',
  importance: 5,
  profile: 'Typtest',
  blockedType: 'Blockiert',
  removableType: 'Frei',
}

// Profile Vorschau (US-3.7 Notwendige Bewertungen). Eine Kategorie mit einem Pruefmerkmaltyp und zwei Pruefobjekten ohne
// Pruefmerkmale; drei Profile mit je zwei Qualitaetsmerkmaltypen:
//   'Vorschau Leer'  ohne Zellen: Leerzustand und beide Pruefobjekte nicht abgedeckt (nur lesend)
//   'Vorschau Klick' ohne Zellen: der Abschnitt setzt zwei Zellen per Mausklick (verbraucht) -> 4 Bewertungen fuer 2 Pruefobjekte
//   'Vorschau Voll'  mit allen vier Zellen: 4 notwendige Bewertungen fuer 2 Pruefobjekte, 320 px (nur lesend)
export const PROFILE_VORSCHAU = {
  name: 'Profile Vorschau',
  category: 'Vorschau',
  checkType: 'Sauberkeit',
  unit: 'm\u00b2',
  importance: 5,
  qualityTypes: ['sichtbar sauber', 'geruchsfrei'],
  unitFirst: 'WC',
  unitSecond: 'Waschbecken',
  profileEmpty: 'Vorschau Leer',
  profileClick: 'Vorschau Klick',
  profileFull: 'Vorschau Voll',
}

export const clients = [
  { key: 'profileDezimal', name: PROFILE_DEZIMAL.name, purpose: 'US-3.11 Dezimal-Standardmenge (verbraucht Pruefobjekt A und B)',
    managers: ['anna'], inspectors: [],
    structure: {
      category: PROFILE_DEZIMAL.category,
      checkElementTypes: [
        { name: PROFILE_DEZIMAL.typeFirst, unit: PROFILE_DEZIMAL.unitFirst, importance: PROFILE_DEZIMAL.importance },
        { name: PROFILE_DEZIMAL.typeSecond, unit: PROFILE_DEZIMAL.unitSecond, importance: PROFILE_DEZIMAL.importance },
      ],
      unitsUnderTest: [
        { name: PROFILE_DEZIMAL.unitCreate, elements: [] },
        { name: PROFILE_DEZIMAL.unitChange, elements: [{ type: PROFILE_DEZIMAL.typeFirst, defaultQuantity: PROFILE_DEZIMAL.presetQuantity }] },
      ],
      profiles: [],
    },
    release: false, checks: [] },
  { key: 'profileLoeschen', name: PROFILE_LOESCHEN.name, purpose: 'US-3.9 Pruefprofil loeschen (verbraucht beide Profile)',
    managers: ['anna'], inspectors: [],
    structure: {
      category: PROFILE_LOESCHEN.category,
      checkElementTypes: [{ name: PROFILE_LOESCHEN.checkType, unit: PROFILE_LOESCHEN.unit, importance: PROFILE_LOESCHEN.importance }],
      unitsUnderTest: [],
      profiles: [
        { name: PROFILE_LOESCHEN.profile, qualityElementTypes: [PROFILE_LOESCHEN.qualityType], qualityElements: true, release: false },
        { name: PROFILE_LOESCHEN.staleProfile, qualityElementTypes: [], qualityElements: false, release: false },
      ],
    },
    release: false, checks: [] },
  { key: 'profileTypLoeschen', name: PROFILE_TYP_LOESCHEN.name, purpose: 'US-3.8 Qualitaetsmerkmaltyp loeschen (verbraucht Typ Frei)',
    managers: ['anna'], inspectors: [],
    structure: {
      category: PROFILE_TYP_LOESCHEN.category,
      checkElementTypes: [{ name: PROFILE_TYP_LOESCHEN.checkType, unit: PROFILE_TYP_LOESCHEN.unit, importance: PROFILE_TYP_LOESCHEN.importance }],
      unitsUnderTest: [],
      profiles: [{
        name: PROFILE_TYP_LOESCHEN.profile,
        qualityElementTypes: [PROFILE_TYP_LOESCHEN.blockedType, PROFILE_TYP_LOESCHEN.removableType],
        qualityElements: false,
        // Nur der Typ 'Blockiert' bekommt eine Zelle; 'Frei' bleibt ohne.
        cells: [{ checkElementType: PROFILE_TYP_LOESCHEN.checkType, qualityElementType: PROFILE_TYP_LOESCHEN.blockedType }],
        release: false,
      }],
    },
    release: false, checks: [] },
  { key: 'profileVorschau', name: PROFILE_VORSCHAU.name, purpose: 'US-3.7 Notwendige Bewertungen (verbraucht Profil Vorschau Klick)',
    managers: ['anna'], inspectors: [],
    structure: {
      category: PROFILE_VORSCHAU.category,
      checkElementTypes: [{ name: PROFILE_VORSCHAU.checkType, unit: PROFILE_VORSCHAU.unit, importance: PROFILE_VORSCHAU.importance }],
      unitsUnderTest: [
        { name: PROFILE_VORSCHAU.unitFirst, elements: [] },
        { name: PROFILE_VORSCHAU.unitSecond, elements: [] },
      ],
      profiles: [
        { name: PROFILE_VORSCHAU.profileEmpty, qualityElementTypes: PROFILE_VORSCHAU.qualityTypes, qualityElements: false, release: false },
        { name: PROFILE_VORSCHAU.profileClick, qualityElementTypes: PROFILE_VORSCHAU.qualityTypes, qualityElements: false, release: false },
        { name: PROFILE_VORSCHAU.profileFull, qualityElementTypes: PROFILE_VORSCHAU.qualityTypes, qualityElements: true, release: false },
      ],
    },
    release: false, checks: [] },
]

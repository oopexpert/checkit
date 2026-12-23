// Regel: Namen des Pruefschemas (Pruefmerkmaltypen, Qualitaetsmerkmaltypen, Pruefobjekte, Kategorie, Profile) stehen
// nur HIER; neue Rauchtest-Abschnitte verwenden die benannten Konstanten (Import aus '../dataset.mjs'), keine Literale.
// Pruefschema (gleiche Namen in "Klinik Nord" und "Abschluss")
// Annahme: neben "Waschbecken" gibt es ein zweites Pruefmerkmal "Tuer", damit eine Pruefung Luecken,
// eine Begruendung und fehlende Bewertungen gleichzeitig zeigen kann (vier Eintraege: WC 2 und WC 10 je Waschbecken und Tuer).
// Namen: Pruefmerkmaltyp "Waschbecken" (vor 2026-12-14 "Sauberkeit"), Qualitaetsmerkmaltypen "sichtrein",
// "geruchsfrei", "vollst\u00e4ndig" (vorher "Sichtbar", "Geruch", "Vollst\u00e4ndig"); Kleinschreibung gewollt.
export const category = 'Sanit\u00e4r'
export const checkElementTypes = [
  { name: 'Waschbecken', unit: 'St\u00fcck', importance: 5 },
  { name: 'T\u00fcr', unit: 'St\u00fcck', importance: 3 },
]
// Pruefmerkmaltypen (abgeleitet aus checkElementTypes, eine Quelle)
export const sinkType = checkElementTypes[0].name
export const doorType = checkElementTypes[1].name
export const unitsUnderTest = [
  { name: 'WC 2', elements: [{ type: sinkType, defaultQuantity: 3 }, { type: doorType, defaultQuantity: 1 }] },
  { name: 'WC 10', elements: [{ type: sinkType, defaultQuantity: 1 }, { type: doorType, defaultQuantity: 1 }] },
]
// Pruefobjekte (abgeleitet aus unitsUnderTest)
export const wc2Unit = unitsUnderTest[0].name
export const wc10Unit = unitsUnderTest[1].name
export const profile = 'Standard'
export const qualityElementTypes = ['sichtrein', 'geruchsfrei', 'vollst\u00e4ndig']
// Qualitaetsmerkmaltypen (abgeleitet aus qualityElementTypes)
export const visuallyCleanQuality = qualityElementTypes[0]
export const odorFreeQuality = qualityElementTypes[1]
export const completeQuality = qualityElementTypes[2]

export const structure = { category, checkElementTypes, unitsUnderTest, profile, qualityElementTypes }

export const draftProfile = 'Entwurf'
export const structureWithDraft = {
  ...structure,
  profiles: [
    { name: profile, qualityElementTypes, qualityElements: true, release: true },
    { name: draftProfile, qualityElementTypes: [], qualityElements: false, release: false },
  ],
}
const captureCheckElementTypes = [{ name: 'Erfassung', unit: 'St\u00fcck', importance: 4 }]
// Pruefmerkmaltyp und Profil des Erfassungs-Schemas (abgeleitet bzw. einmal definiert)
export const captureType = captureCheckElementTypes[0].name
export const captureProfile = 'Erfassung'
export const captureStructure = {
  category,
  checkElementTypes: captureCheckElementTypes,
  unitsUnderTest: [
    { name: wc2Unit, elements: [{ type: captureType, defaultQuantity: 3 }] },
    { name: wc10Unit, elements: [{ type: captureType, defaultQuantity: null }] },
  ],
  profile: captureProfile,
  qualityElementTypes,
  profiles: [{ name: captureProfile, qualityElementTypes, qualityElements: true, release: true }],
}

export const clients = []

// US-F1.2 Ebene und US-F1.3 Standardmenge (Namen des Pruefschemas, benutzt von dataset/f1.mjs und sections/f1-*.mjs).
// Ebene = Reihenfolge der Abfrage in der Pruefung (1 bis 10, Startwert 5), NICHT die Gewichtung (importance).
// Die Gewichtungen sind bewusst gegenlaeufig: Reihenfolge nach Ebene (Fussboden, Spiegel, Waschbecken, Decke) ist weder die
// alphabetische (Decke, Fussboden, Spiegel, Waschbecken) noch die nach absteigender Gewichtung (Spiegel, Decke, Waschbecken, Fussboden).
export const DEFAULT_LEVEL = 5
export const levelTypes = [
  { name: 'Fu\u00dfboden', unit: 'm\u00b2', importance: 2, level: 1 },
  { name: 'Spiegel', unit: 'St\u00fcck', importance: 10, level: 3 },
  { name: 'Waschbecken', unit: 'St\u00fcck', importance: 4, level: 3 },
  { name: 'Decke', unit: 'm\u00b2', importance: 6, level: 9 },
]
export const levelFloorType = levelTypes[0].name
export const levelMirrorType = levelTypes[1].name
export const levelBasinType = levelTypes[2].name
export const levelCeilingType = levelTypes[3].name
// erwartete Reihenfolge in der Pruefung: Ebene aufsteigend, bei gleicher Ebene nach Name
export const levelOrder = [...levelTypes].sort((a, b) => a.level - b.level || a.name.localeCompare(b.name, 'de')).map((type) => type.name)
export const alphabeticalOrder = [...levelTypes].map((type) => type.name).sort((a, b) => a.localeCompare(b, 'de'))
export const weightOrder = [...levelTypes].sort((a, b) => b.importance - a.importance).map((type) => type.name)
export const levelUnit = 'WC'
export const levelProfile = 'Ebene'
export const levelQuality = 'sauber'

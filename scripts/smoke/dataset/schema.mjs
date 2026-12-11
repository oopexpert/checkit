// Pruefschema (gleiche Namen in "Klinik Nord" und "Abschluss")
// Annahme: neben "Sauberkeit" gibt es ein zweites Pruefmerkmal "Tuer", damit eine Pruefung Luecken,
// eine Begruendung und Menge 0 gleichzeitig zeigen kann (vier Eintraege: WC 2 und WC 10 je Sauberkeit und Tuer).
export const category = 'Sanit\u00e4r'
export const checkElementTypes = [
  { name: 'Sauberkeit', unit: 'St\u00fcck', importance: 5 },
  { name: 'T\u00fcr', unit: 'St\u00fcck', importance: 3 },
]
export const unitsUnderTest = [
  { name: 'WC 2', elements: [{ type: 'Sauberkeit', defaultQuantity: 3 }, { type: 'T\u00fcr', defaultQuantity: 1 }] },
  { name: 'WC 10', elements: [{ type: 'Sauberkeit', defaultQuantity: 1 }, { type: 'T\u00fcr', defaultQuantity: 1 }] },
]
export const profile = 'Standard'
export const qualityElementTypes = ['Sichtbar', 'Geruch', 'Vollst\u00e4ndig']

export const structure = { category, checkElementTypes, unitsUnderTest, profile, qualityElementTypes }

const draftProfile = 'Entwurf'
export const structureWithDraft = {
  ...structure,
  profiles: [
    { name: profile, qualityElementTypes, qualityElements: true, release: true },
    { name: draftProfile, qualityElementTypes: [], qualityElements: false, release: false },
  ],
}
export const captureStructure = {
  category,
  checkElementTypes: [{ name: 'Erfassung', unit: 'St\u00fcck', importance: 4 }],
  unitsUnderTest: [
    { name: 'WC 2', elements: [{ type: 'Erfassung', defaultQuantity: 3 }] },
    { name: 'WC 10', elements: [{ type: 'Erfassung', defaultQuantity: null }] },
  ],
  profile: 'Erfassung',
  qualityElementTypes: ['Sichtbar', 'Geruch', 'Vollst\u00e4ndig'],
  profiles: [{ name: 'Erfassung', qualityElementTypes: ['Sichtbar', 'Geruch', 'Vollst\u00e4ndig'], qualityElements: true, release: true }],
}

export const clients = []

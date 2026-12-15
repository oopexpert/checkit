export const E2_ZULETZT = {
  name: 'Zuletzt Mandant',
  type: 'Zuletzt Typ',
  category: 'Zuletzt Kategorie',
  unit: 'Zuletzt Objekt',
  quantity: 1,
}

export const clients = [
  { key: 'e2Zuletzt', name: E2_ZULETZT.name, purpose: 'US-2.32 genau drei zuletzt bearbeitete Objekte fuer zoe', managers: ['zoe'], inspectors: [],
    structure: { categories: [{ name: E2_ZULETZT.category, types: [{ name: E2_ZULETZT.type, importance: 5 }], unitsUnderTest: [{ name: E2_ZULETZT.unit, elements: [{ type: E2_ZULETZT.type, defaultQuantity: E2_ZULETZT.quantity }] }] }], checkElementTypes: [{ name: E2_ZULETZT.type, unit: 'St\u00fcck' }], profiles: [] },
    release: false, checks: [] },
]

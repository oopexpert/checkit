export const E2_DEMO = {
  empty: 'Demo Leer',
  ready: 'Demo Fertig',
  category: 'Sanit\u00e4r',
  type: 'Sauberkeit',
  unitType: 'St\u00fcck',
  unit: 'WC',
  importance: 5,
  quantity: 3,
}

export const clients = [
  { key: 'e2DemoLeer', name: E2_DEMO.empty, purpose: 'US-2.30 Demoaufbau durch Interaktionen', managers: [], inspectors: [], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
  { key: 'e2DemoFertig', name: E2_DEMO.ready, purpose: 'US-2.30 Demo-Loeschabhaengigkeiten', managers: ['anna'], inspectors: [],
    structure: { checkElementTypes: [{ name: E2_DEMO.type, unit: E2_DEMO.unitType }], categories: [{ name: E2_DEMO.category, types: [{ name: E2_DEMO.type, importance: E2_DEMO.importance }], unitsUnderTest: [{ name: E2_DEMO.unit, elements: [{ type: E2_DEMO.type, defaultQuantity: E2_DEMO.quantity }] }] }], profiles: [] },
    release: false, checks: [] },
]

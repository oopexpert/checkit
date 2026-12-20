export const E2_PRUEFER = {
  view: 'Pruefer Ansicht',
  assign: 'Pruefer Zuordnen',
  revoke: 'Pruefer Entziehen',
}

export const clients = [
  { key: 'e2PrueferAnsicht', name: E2_PRUEFER.view, purpose: 'US-2.15 Prueferansicht und Managerrolle', managers: ['anna'], associates: ['dora'], inspectors: [], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
  { key: 'e2PrueferZuordnen', name: E2_PRUEFER.assign, purpose: 'US-2.15 dora zuordnen', managers: ['anna'], associates: ['dora'], inspectors: [], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
  { key: 'e2PrueferEntziehen', name: E2_PRUEFER.revoke, purpose: 'US-2.16 dora entziehen, anna bleibt', managers: ['anna'], inspectors: ['dora'], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
]

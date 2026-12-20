export const Z1_PRUEFER = {
  assign: 'Z1P Pruefer nur Zugehoerige',
  noAssociates: 'Z1P Pruefer ohne Zugehoerige',
  allAssigned: 'Z1P Pruefer alle zugeordnet',
  revoke: 'Z1P Pruefer Entzug Zugehoeriger',
  promotion: 'Z1P Befoerderung',
  managerRevoke: 'Z1P Manager Entzug',
}

const emptyStructure = () => ({ categories: [], checkElementTypes: [], profiles: [] })

export const clients = [
  { key: 'z1pInspectorAssign', name: Z1_PRUEFER.assign, purpose: 'US-Z1.5 Kandidaten nur Zugehoerige',
    managers: ['anna'], associates: ['dora', 'emil'], inspectors: [], structure: emptyStructure(), release: false, checks: [] },
  { key: 'z1pInspectorNoAssociates', name: Z1_PRUEFER.noAssociates, purpose: 'US-Z1.5 leerer Zugehoerigenhinweis',
    managers: ['anna'], associates: [], inspectors: [], structure: emptyStructure(), release: false, checks: [] },
  { key: 'z1pInspectorAllAssigned', name: Z1_PRUEFER.allAssigned, purpose: 'US-Z1.5 alle Zugehoerigen bereits Pruefer',
    managers: ['anna'], associates: ['dora'], inspectors: ['dora'], structure: emptyStructure(), release: false, checks: [] },
  { key: 'z1pInspectorRevoke', name: Z1_PRUEFER.revoke, purpose: 'US-Z1.5 Prueferrolle entziehen, Zugehoerigkeit bleibt',
    managers: ['anna'], associates: ['toni'], inspectors: ['toni'], structure: emptyStructure(), release: false, checks: [] },
  { key: 'z1pPromotion', name: Z1_PRUEFER.promotion, purpose: 'US-Z1.6 Zugehoerigen zum Manager befoerdern',
    managers: ['anna'], associates: ['toni'], inspectors: [], structure: emptyStructure(), release: false, checks: [] },
  { key: 'z1pManagerRevoke', name: Z1_PRUEFER.managerRevoke, purpose: 'US-Z1.6 zweiten Manager entziehen',
    managers: ['anna', 'toni'], associates: [], inspectors: [], structure: emptyStructure(), release: false, checks: [] },
]

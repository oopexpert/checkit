export const Z1_ZUGEHOERIGE = {
  view: 'Zugehoerige Ansicht',
  assign: 'Zugehoerige Zuordnen',
  revoke: 'Zugehoerige Entziehen',
  empty: 'Zugehoerige Leer',
  associateOnly: 'Zugehoeriger Nurmandant',
}

const emptyStructure = { categories: [], checkElementTypes: [], profiles: [] }

export const clients = [
  { key: 'z1AssociateView', name: Z1_ZUGEHOERIGE.view, purpose: 'US-Z1.3 Liste, Rolle, Anzahl und Kandidaten',
    managers: ['anna'], associates: ['ben', 'cora'], inspectors: [], structure: emptyStructure, release: false, checks: [] },
  { key: 'z1AssociateAssign', name: Z1_ZUGEHOERIGE.assign, purpose: 'US-Z1.3 dora zuordnen und Formular pruefen',
    managers: ['anna'], associates: [], inspectors: [], structure: emptyStructure, release: false, checks: [] },
  { key: 'z1AssociateRevoke', name: Z1_ZUGEHOERIGE.revoke, purpose: 'US-Z1.4 emil als Zugehoerigen und Pruefer entziehen',
    managers: ['anna'], associates: ['ben', 'emil'], inspectors: ['emil'], structure: emptyStructure, release: false, checks: [] },
  { key: 'z1AssociateEmpty', name: Z1_ZUGEHOERIGE.empty, purpose: 'US-Z1.3 Leerzustand der Zugehoerigenliste',
    managers: ['anna'], associates: [], inspectors: [], structure: emptyStructure, release: false, checks: [] },
  { key: 'z1AssociateOnly', name: Z1_ZUGEHOERIGE.associateOnly, purpose: 'US-Z1.1 Meine Mandanten und Uebersicht fuer mira',
    managers: [], associates: ['mira'], inspectors: [], structure: emptyStructure, release: false, checks: [] },
]

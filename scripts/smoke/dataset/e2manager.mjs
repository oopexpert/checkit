export const E2_MANAGER = {
  empty: 'Manager Leer',
  keyboard: 'Manager Tastatur',
  doubleClick: 'Manager Doppelklick',
  doubleClickSecond: 'Manager Doppelklick Zweiter',
  revoke: 'Manager Entziehen',
  login: 'Manager Anmeldung',
}

export const clients = [
  { key: 'e2ManagerLeer', name: E2_MANAGER.empty, purpose: 'US-2.12 leerer Managerbereich', managers: [], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'e2ManagerTastatur', name: E2_MANAGER.keyboard, purpose: 'US-2.12 Managerzuordnung mit dora', managers: [], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'e2ManagerDoppelklick', name: E2_MANAGER.doubleClick, purpose: 'US-2.12 Doppelklick mit anna und dora', managers: ['anna'], inspectors: [], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
  { key: 'e2ManagerEntziehen', name: E2_MANAGER.revoke, purpose: 'US-2.13 dora entziehen, anna bleibt', managers: ['anna', 'dora'], inspectors: [], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
  { key: 'e2ManagerAnmeldung', name: E2_MANAGER.login, purpose: 'US-2.12 neu1 Anmeldung und genau ein Mandant', managers: ['neu1'], inspectors: [], structure: null, release: false, checks: [] },
]

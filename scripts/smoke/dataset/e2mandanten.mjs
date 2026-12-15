export const E2_MANDANTEN = {
  spelling: 'Umbenennen Schreibweise',
  doubleClick: 'Umbenennen Doppelklick',
  conflict: 'Umbenennen Konflikt',
  doubleClickRenamed: 'Umbenennen Doppelklick Neu',
  createUmlaut: '\u00c4hre & Co',
  createDoubleClick: 'Doppelklick E2',
  createLong: 'L'.repeat(100),
  missing: 'Nie vorhandener Mandant E2',
}

export const clients = [
  { key: 'e2UmbenennenSchreibweise', name: E2_MANDANTEN.spelling, purpose: 'US-2.11 Schreibweise aendern', managers: [], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'e2UmbenennenDoppelklick', name: E2_MANDANTEN.doubleClick, purpose: 'US-2.11 Doppelklick und Versionskonflikt', managers: [], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'e2UmbenennenKonflikt', name: E2_MANDANTEN.conflict, purpose: 'US-2.11 Versionskonflikt', managers: [], inspectors: [], structure: null, release: false, checks: [] },
]

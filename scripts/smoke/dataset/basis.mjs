import { structure } from './schema.mjs'

export const clients = [
  { key: 'klinikNord', name: 'Klinik Nord', purpose: 'Mandant mit Inhalt fuer Inhaltstests',
    managers: ['anna'], inspectors: ['ben'], structure, release: true, checks: [] },
  { key: 'umbenennen', name: 'Umbenennen', purpose: 'leer, zum Umbenennen', managers: [], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'loeschen', name: 'Loeschen', purpose: 'leer, zum Loeschen', managers: [], inspectors: [], structure: null, release: false, checks: [] },
]

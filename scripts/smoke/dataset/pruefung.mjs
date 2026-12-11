import { structure, structureWithDraft } from './schema.mjs'

export const INSPECTION_IDS = {
  struktur: 'a4c30000-0000-4000-8000-000000000001',
  loeschenMandant: 'a4c30000-0000-4000-8000-000000000002',
}

export const clients = [
  { key: 'pruefAnzeige', name: 'Pruefung Anzeige', purpose: 'US-4.8/4.11 Rollensichten und Uebersicht',
    managers: ['anna'], inspectors: ['ben'], structure: structureWithDraft, release: true,
    checks: [{ key: 'struktur', id: INSPECTION_IDS.struktur, purpose: 'offen und leer, 12 Bewertungen',
      entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } }] },
  { key: 'pruefBeginnen', name: 'Pruefung Beginnen', purpose: 'US-4.9 ben startet ohne vorherige Pruefungen',
    managers: ['anna'], inspectors: ['ben', 'cora'], structure, release: true, checks: [], expectedChecks: { ben: 0, cora: 0 } },
  { key: 'pruefLoeschen', name: 'Pruefung Loeschen', purpose: 'US-4.10 Mandant mit genau einer Pruefung',
    managers: ['anna'], inspectors: ['ben'], structure, release: true,
    checks: [{ key: 'loeschenMandant', id: INSPECTION_IDS.loeschenMandant, purpose: 'offen, genau eine Pruefung',
      entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } }] },
]

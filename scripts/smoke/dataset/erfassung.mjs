import { captureStructure } from './schema.mjs'

export const CAPTURE_IDS = {
  api: 'a4c20000-0000-4000-8000-000000000001',
  dezimal: 'a4c20000-0000-4000-8000-000000000002',
  sammelBestand: 'a4c20000-0000-4000-8000-000000000003',
  sammelTypisch: 'a4c20000-0000-4000-8000-000000000004',
  begruendung: 'a4c20000-0000-4000-8000-000000000005',
  menge0: 'a4c20000-0000-4000-8000-000000000006',
  fortschritt: 'a4c20000-0000-4000-8000-000000000007',
  fremd: 'a4c20000-0000-4000-8000-000000000008',
}
const emptyCaptureCheck = (key, purpose) => ({
  key, id: CAPTURE_IDS[key], purpose, entries: [], complete: false,
  expect: { state: 'OPEN', missing: 6 },
})
export const captureChecks = [
  emptyCaptureCheck('api', 'US-4.12 Menge und x per Browser-API'),
  emptyCaptureCheck('dezimal', 'US-4.13 Dezimalkomma, Wertfehler, 320 px'),
  { key: 'sammelBestand', id: CAPTURE_IDS.sammelBestand,
    purpose: 'US-4.14 Sammelklick mit vorhandenem Wert (Menge 3, Sichtbar 1)',
    entries: [{ unit: 'WC 2', item: 'Erfassung', quantity: 3, ratings: { Sichtbar: 1 } }],
    complete: false, expect: { state: 'OPEN', missing: 5 } },
  emptyCaptureCheck('sammelTypisch', 'US-4.14 typischer Fall, ein Klick je Pruefmerkmal'),
  emptyCaptureCheck('begruendung', 'US-4.15 Nicht bewertet mit Begruendung'),
  emptyCaptureCheck('menge0', 'US-4.15 Menge 0'),
  emptyCaptureCheck('fortschritt', 'US-4.16 Fortschritt 0 von 6 bis 6 von 6'),
  emptyCaptureCheck('fremd', 'US-4.16 fremder Pruefer cora schreibt: 404'),
]

export const clients = [
  { key: 'erfassung', name: 'Erfassung', purpose: 'US-4.12 bis 4.16 Erfassung, acht Pruefungen',
    managers: ['anna'], inspectors: ['ben', 'cora'], structure: captureStructure, release: true,
    checks: captureChecks, expectedChecks: { ben: 8, cora: 0 } },
]

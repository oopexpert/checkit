// Datenbasis des Rauchtests (deklarativ). Wird von seed.mjs angelegt und spaeter vom Rauchtest gelesen,
// damit die Namen nur hier stehen. Jede Interaktion bekommt ihr EIGENES Objekt (Reihenfolge der Schritte egal).
// Umlaute nur als \u-Escapes (Quelldatei bleibt ASCII). Konten: seed-accounts.json (Dummy-Werte, nur lokal).
import { readFileSync } from 'node:fs'

const accountFile = JSON.parse(readFileSync(new URL('./seed-accounts.json', import.meta.url), 'utf8'))

/** Konten: { admin, anna, ben } mit username und password (feste Dummy-Passwoerter fuer lokale Stacks). */
export const accounts = {
  admin: accountFile.admin,
  anna: accountFile.anna,
  ben: accountFile.ben,
}

/** Benutzer, die ausser dem Administrator angelegt werden (Schluessel in accounts). */
export const userKeys = ['anna', 'ben']

// ---------------------------------------------------------------------------------------------------------
// Pruefschema (gleiche Namen in "Klinik Nord" und "Abschluss")
// Annahme: neben "Sauberkeit" gibt es ein zweites Pruefmerkmal "T\u00fcr", damit eine Pruefung Luecken,
// eine Begruendung und Menge 0 gleichzeitig zeigen kann (vier Eintraege: WC 2 und WC 10 je Sauberkeit und T\u00fcr).
// ---------------------------------------------------------------------------------------------------------
export const category = 'Sanit\u00e4r'
export const checkElementTypes = [
  { name: 'Sauberkeit', unit: 'St\u00fcck', importance: 5 },
  { name: 'T\u00fcr', unit: 'St\u00fcck', importance: 3 },
]
export const unitsUnderTest = [
  { name: 'WC 2', elements: [{ type: 'Sauberkeit', defaultQuantity: 3 }, { type: 'T\u00fcr', defaultQuantity: 1 }] },
  { name: 'WC 10', elements: [{ type: 'Sauberkeit', defaultQuantity: 1 }, { type: 'T\u00fcr', defaultQuantity: 1 }] },
]
export const profile = 'Standard'
export const qualityElementTypes = ['Sichtbar', 'Geruch', 'Vollst\u00e4ndig']

export const structure = { category, checkElementTypes, unitsUnderTest, profile, qualityElementTypes }

// ---------------------------------------------------------------------------------------------------------
// Pruefungen im Mandanten "Abschluss" (feste IDs, damit der Rauchtest sie kennt)
// ---------------------------------------------------------------------------------------------------------
export const CHECK_IDS = {
  luecken: 'a4c10000-0000-4000-8000-000000000001',
  komplett: 'a4c10000-0000-4000-8000-000000000002',
  leer: 'a4c10000-0000-4000-8000-000000000003',
  abgeschlossen: 'a4c10000-0000-4000-8000-000000000004',
  parallel: 'a4c10000-0000-4000-8000-000000000005',
  doppelklick: 'a4c10000-0000-4000-8000-000000000006',
  wiederoeffnen: 'a4c10000-0000-4000-8000-000000000007',
  bereitsOffen: 'a4c10000-0000-4000-8000-000000000008',
  loeschenPruefer: 'a4c10000-0000-4000-8000-000000000009',
  loeschenManager: 'a4c10000-0000-4000-8000-00000000000a',
  schonGeloescht: 'a4c10000-0000-4000-8000-00000000000b',
  netzAus: 'a4c10000-0000-4000-8000-00000000000c',
  neuladen: 'a4c10000-0000-4000-8000-00000000000d',
  sitzung: 'a4c10000-0000-4000-8000-00000000000e',
  abgelehnt: 'a4c10000-0000-4000-8000-00000000000f',
  ohneSpeicher: 'a4c10000-0000-4000-8000-000000000010',
  abschlussOffline: 'a4c10000-0000-4000-8000-000000000011',
}

const WC2 = 'WC 2'
const WC10 = 'WC 10'
const CLEAN = 'Sauberkeit'
const DOOR = 'T\u00fcr'
const [VISIBLE, SMELL, COMPLETE] = qualityElementTypes

// Eintrag = { unit, item, quantity, ratings?: { Qualitaetsmerkmaltyp: Wert }, reason? }
// Reihenfolge je Eintrag beim Anlegen: Menge, Bewertungen, Begruendung.
const withGaps = [
  // WC 2 / Sauberkeit: Menge 2, nur zwei von drei Bewertungen -> 1 fehlt
  { unit: WC2, item: CLEAN, quantity: 2, ratings: { [VISIBLE]: 2, [SMELL]: 1 } },
  // WC 2 / T\u00fcr: "nicht bewertet" mit Begruendung
  { unit: WC2, item: DOOR, quantity: 1, reason: 'T\u00fcr verschlossen, kein Zutritt' },
  // WC 10 / Sauberkeit: Menge 0
  { unit: WC10, item: CLEAN, quantity: 0 },
  // WC 10 / T\u00fcr: Menge 1, nur eine Bewertung -> 2 fehlen
  { unit: WC10, item: DOOR, quantity: 1, ratings: { [VISIBLE]: 1 } },
]
const allRated = [
  { unit: WC2, item: CLEAN, quantity: 3, ratings: { [VISIBLE]: 3, [SMELL]: 2, [COMPLETE]: 1 } },
  { unit: WC2, item: DOOR, quantity: 1, ratings: { [VISIBLE]: 1, [SMELL]: 1, [COMPLETE]: 0 } },
  { unit: WC10, item: CLEAN, quantity: 1, ratings: { [VISIBLE]: 1, [SMELL]: 0, [COMPLETE]: 1 } },
  { unit: WC10, item: DOOR, quantity: 1, ratings: { [VISIBLE]: 1, [SMELL]: 1, [COMPLETE]: 1 } },
]

/**
 * Erwartung fuer die Pruefung per GET: state und summary.missing.
 * luecken: missing 3 (1 + 2), reasonedItems 1, zeroQuantityItems 1; komplett: missing 0; leer: missing 12.
 */
export const abschlussChecks = [
  { key: 'luecken', id: CHECK_IDS.luecken, purpose: 'offen mit Luecken, Begruendung und Menge 0', entries: withGaps, complete: false, expect: { state: 'OPEN', missing: 3 } },
  { key: 'komplett', id: CHECK_IDS.komplett, purpose: 'offen, alle Bewertungen erledigt', entries: allRated, complete: false, expect: { state: 'OPEN', missing: 0 } },
  { key: 'leer', id: CHECK_IDS.leer, purpose: 'offen ohne Eintraege', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } },
  { key: 'abgeschlossen', id: CHECK_IDS.abgeschlossen, purpose: 'abgeschlossen mit Luecken', entries: withGaps, complete: true, expect: { state: 'COMPLETED', missing: 3 } },
  { key: 'parallel', id: CHECK_IDS.parallel, purpose: 'offen, fuer das zweite Fenster', entries: allRated, complete: false, expect: { state: 'OPEN', missing: 0 } },
  { key: 'doppelklick', id: CHECK_IDS.doppelklick, purpose: 'offen, fuer Doppelklick und Fehlerpfad', entries: allRated, complete: false, expect: { state: 'OPEN', missing: 0 } },
  { key: 'wiederoeffnen', id: CHECK_IDS.wiederoeffnen, purpose: 'abgeschlossen, fuer Wiedereroeffnen mit Doppelklick-Schutz', entries: withGaps, complete: true, expect: { state: 'COMPLETED', missing: 3 } },
  { key: 'bereitsOffen', id: CHECK_IDS.bereitsOffen, purpose: 'abgeschlossen, fuer Konflikt im zweiten Fenster', entries: withGaps, complete: true, expect: { state: 'COMPLETED', missing: 3 } },
  { key: 'loeschenPruefer', id: CHECK_IDS.loeschenPruefer, purpose: 'offen, fuer Prueferloeschung mit Abbruch', entries: allRated, complete: false, expect: { state: 'OPEN', missing: 0, recorded: 12 } },
  { key: 'loeschenManager', id: CHECK_IDS.loeschenManager, purpose: 'abgeschlossen, fuer Managerloeschung', entries: allRated, complete: true, expect: { state: 'COMPLETED', missing: 0, recorded: 12 } },
  { key: 'schonGeloescht', id: CHECK_IDS.schonGeloescht, purpose: 'offen, fuer Loeschung im zweiten Fenster', entries: allRated, complete: false, expect: { state: 'OPEN', missing: 0, recorded: 12 } },
  { key: 'netzAus', id: CHECK_IDS.netzAus, purpose: 'offen, fuer lokalen Speicher bei Netzausfall', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } },
  { key: 'neuladen', id: CHECK_IDS.neuladen, purpose: 'offen, fuer Wiederaufnahme nach Neuladen', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } },
  { key: 'sitzung', id: CHECK_IDS.sitzung, purpose: 'offen, fuer Sitzungsablauf mit erhaltenen Eingaben', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } },
  { key: 'abgelehnt', id: CHECK_IDS.abgelehnt, purpose: 'offen, fuer abgelehnte Mengenänderung', entries: allRated, complete: false, expect: { state: 'OPEN', missing: 0, recorded: 12 } },
  { key: 'ohneSpeicher', id: CHECK_IDS.ohneSpeicher, purpose: 'offen, fuer fehlendes IndexedDB', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } },
  { key: 'abschlussOffline', id: CHECK_IDS.abschlussOffline, purpose: 'offen, fuer parallelen Abschluss bei lokal gespeicherten Eingaben', entries: [], complete: false, expect: { state: 'OPEN', missing: 12 } },
]

// ---------------------------------------------------------------------------------------------------------
// Mandanten (managers/inspectors: Schluessel aus accounts; structure: Pruefschema samt freigegebenem Profil)
// ---------------------------------------------------------------------------------------------------------
export const clients = [
  { key: 'klinikNord', name: 'Klinik Nord', purpose: 'Mandant mit Inhalt fuer Inhaltstests',
    managers: ['anna'], inspectors: ['ben'], structure, release: true, checks: [] },
  { key: 'umbenennen', name: 'Umbenennen', purpose: 'leer, zum Umbenennen', managers: [], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'loeschen', name: 'Loeschen', purpose: 'leer, zum Loeschen', managers: [], inspectors: [], structure: null, release: false, checks: [] },
  { key: 'abschluss', name: 'Abschluss', purpose: 'US-4.17 Pruefung abschliessen',
    managers: ['anna'], inspectors: ['ben'], structure, release: true, checks: abschlussChecks },
]

/** Mandantennamen nach Schluessel (fuer den Rauchtest). */
export const clientNames = Object.fromEntries(clients.map((client) => [client.key, client.name]))

/** Name des Mandanten mit Inhalt (Inhaltstests, Abzug-Metadaten). */
export const demoClientName = clientNames.klinikNord

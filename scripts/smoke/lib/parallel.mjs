// Aufteilung der Datenabschnitte auf parallele Worker (R9, Teil A). Rein: keine Prozesse, kein process.argv, keine Importe aus config.mjs
// (Werkzeuge und Tests laden das Modul, ohne dass Kommandozeilenpruefungen anspringen). Starter und Konsolidierer: Teil B.
//
// Ein Praefix steht fuer einen Datenabschnitt (DATA_SECTIONS in config.mjs). Ein Worker fuehrt nur die ihm zugeteilten Praefixe aus;
// die Ausfuehrungsreihenfolge im Worker ist IMMER die Aufrufreihenfolge der run()-Funktionen in smoke.mjs (step() filtert nur).
// Deshalb gilt: ein Praefix, das an zwei Stellen des Laufs auftritt (UX1, US-4.31/4.35 verschraenkt, E2 admin E1), wird im selben
// Worker an denselben zwei Stellen ausgefuehrt, nie doppelt und nie gar nicht.
import { readFileSync } from 'node:fs'

// Praefixe aller Datenabschnitte in der Reihenfolge ihrer ERSTEN Ausfuehrung im seriellen Lauf (= Aufrufreihenfolge in smoke.mjs).
// tools/check-parallel-plan.mjs leitet diese Reihenfolge unabhaengig aus smoke.mjs und sections/*.mjs ab und vergleicht.
export const SERIAL_ORDER = [
  'E2 admin E1 ',
  'E2 admin US-2.12 ',
  'E2 admin US-2.35 ',
  'E2 admin US-2.13 ',
  'E2 anna US-2.17 ',
  'E2 anna US-2.18 ',
  'E2 anna US-2.19 ',
  'E2 anna US-2.20 ',
  'E2 admin E2-Demo ',
  'E2 anna E2-Demo Reise ',
  'E2 anna E2-Demo Fertig ',
  'E2 admin Mandant mit Inhalt ',
  'US-4.6 ',
  'US-4.5 ',
  'US-4.1 ',
  'US-4.3 ',
  'US-4.2 ',
  'US-4.4 ',
  'US-4.17 ',
  'US-4.18 ',
  'US-4.19 ',
  'US-4.20 ',
  'US-4.21 ',
  'C1-US-C1.1 anonym ',
  'C1-US-C1.2 anonym ',
  'C1-US-C1.1 angemeldet ',
  'I1 ben US-I1.1 ',
  'K1 ben US-K1.1 ',
  'UX1 ',
  'US-4.8 ',
  'US-4.11 ',
  'US-4.9 ',
  'US-4.10 ',
  'US-4.12 ',
  'US-4.13 ',
  'US-4.14 ',
  'US-4.15 ',
  'US-4.16 ',
  'US-4.34 ',
  'US-4.31 ',
  'US-4.35 ',
  'US-4.33 ',
  'US-4.30a ',
  'US-4.30b ',
  'US-4.30c ',
'US-F1.1 ',
  'US-F1.2 Pruefung ',
  'US-F1.2 Pflege ',
  'US-F1.3 Pruefung ',
  'US-F1.3 Pflege ',
  'US-3.10 Mandantengrenze',
  'US-3.6 ',
  'US-3.11 ',
  'US-3.9 ',
  'US-3.8 ',
  'US-3.7 ',
  'US-3.5 ',
  'US-3.4 ',
  'US-3.3 ',
  'US-3.10 Reise Erstanlage ',
  'US-3.10 Reise Haken ',
  'US-3.10 Reise Abnahme ',
  'US-3.10 Reise Lesen ',
  'Rollen anna ',
  'Rollen ben ',
  'Rollen admin ',
  'US-3.1 ',
  'US-3.2 ',
  'E2 admin US-2.29 ',
  'Z1 admin ',
  'Z1 mira ',
  'Z1 anna US-Z1.5 ',
  'Z1 toni US-Z1.5 ',
  'Z1 admin US-Z1.6 ',
  'Z1 toni US-Z1.6 ',
  'E2 admin US-2.31 ',
  'E2 admin US-2.32 ',
  'E2 admin US-2.34 ',
  'E2 admin US-2.33 ',
  'E2 admin US-2.9 ',
  'E2 admin US-2.11 ',
  'E2 anna US-2.29 ',
  'E2 anna US-2.25 ',
  'E2 anna US-2.26 ',
  'E2 anna US-2.27 ',
  'E2 anna US-2.28 ',
  'E2 anna US-2.15 ',
  'E2 anna US-2.16 ',
  'E2 anna US-2.21 ',
  'E2 anna US-2.22 ',
  'E2 anna US-2.23 ',
  'E2 anna US-2.24 ',
  'E2 lena US-2.29 ',
  'E2 zoe US-2.32 ',
  'E2 neu1 ',
]

// Schrittzahl je Praefix (Standardgewicht, wenn keine Dauern vorliegen); der Wert stammt aus dem Volllauf 355/355 (346 Datenschritte).
// tools/check-parallel-plan.mjs zaehlt die step()-Aufrufe unabhaengig nach und schlaegt bei Abweichung an.
export const STEP_COUNTS = {
  'E2 admin E1 ': 9,
  'E2 admin US-2.12 ': 5,
  'E2 admin US-2.35 ': 1,
  'E2 admin US-2.13 ': 2,
  'E2 anna US-2.17 ': 7,
  'E2 anna US-2.18 ': 2,
  'E2 anna US-2.19 ': 7,
  'E2 anna US-2.20 ': 2,
  'E2 admin E2-Demo ': 1,
  'E2 anna E2-Demo Reise ': 2,
  'E2 anna E2-Demo Fertig ': 3,
  'E2 admin Mandant mit Inhalt ': 1,
  'US-4.6 ': 3,
  'US-4.5 ': 1,
  'US-4.1 ': 4,
  'US-4.3 ': 5,
  'US-4.2 ': 4,
  'US-4.4 ': 3,
  'US-4.17 ': 15,
  'US-4.18 ': 6,
  'US-4.19 ': 6,
  'US-4.20 ': 7,
  'US-4.21 ': 2,
  'C1-US-C1.1 anonym ': 5,
  'C1-US-C1.2 anonym ': 3,
  'C1-US-C1.1 angemeldet ': 1,
  'I1 ben US-I1.1 ': 8,
  'K1 ben US-K1.1 ': 7,
  'UX1 ': 7,
  'US-4.8 ': 3,
  'US-4.11 ': 2,
  'US-4.9 ': 2,
  'US-4.10 ': 2,
  'US-4.12 ': 1,
  'US-4.13 ': 3,
  'US-4.14 ': 2,
  'US-4.15 ': 2,
  'US-4.16 ': 2,
  'US-4.34 ': 2,
  'US-4.31 ': 16,
  'US-4.35 ': 1,
  'US-4.33 ': 2,
  'US-4.30a ': 6,
  'US-4.30b ': 5,
  'US-4.30c ': 6,
'US-F1.1 ': 6,
  'US-F1.2 Pruefung ': 3,
  'US-F1.2 Pflege ': 6,
  'US-F1.3 Pruefung ': 7,
  'US-F1.3 Pflege ': 5,
  'US-3.10 Mandantengrenze': 2,
  'US-3.6 ': 3,
  'US-3.11 ': 5,
  'US-3.9 ': 4,
  'US-3.8 ': 2,
  'US-3.7 ': 2,
  'US-3.5 ': 2,
  'US-3.4 ': 2,
  'US-3.3 ': 2,
  'US-3.10 Reise Erstanlage ': 3,
  'US-3.10 Reise Haken ': 2,
  'US-3.10 Reise Abnahme ': 2,
  'US-3.10 Reise Lesen ': 7,
  'Rollen anna ': 4,
  'Rollen ben ': 4,
  'Rollen admin ': 3,
  'US-3.1 ': 6,
  'US-3.2 ': 3,
  'E2 admin US-2.29 ': 4,
  'Z1 admin ': 9,
  'Z1 mira ': 5,
  'Z1 anna US-Z1.5 ': 12,
  'Z1 toni US-Z1.5 ': 1,
  'Z1 admin US-Z1.6 ': 4,
  'Z1 toni US-Z1.6 ': 3,
  'E2 admin US-2.31 ': 1,
  'E2 admin US-2.32 ': 1,
  'E2 admin US-2.34 ': 1,
  'E2 admin US-2.33 ': 2,
  'E2 admin US-2.9 ': 7,
  'E2 admin US-2.11 ': 7,
  'E2 anna US-2.29 ': 1,
  'E2 anna US-2.25 ': 2,
  'E2 anna US-2.26 ': 3,
  'E2 anna US-2.27 ': 4,
  'E2 anna US-2.28 ': 4,
  'E2 anna US-2.15 ': 6,
  'E2 anna US-2.16 ': 1,
  'E2 anna US-2.21 ': 3,
  'E2 anna US-2.22 ': 2,
  'E2 anna US-2.23 ': 5,
  'E2 anna US-2.24 ': 7,
  'E2 lena US-2.29 ': 1,
  'E2 zoe US-2.32 ': 1,
  'E2 neu1 ': 6,
}

// Ketten: Praefixe, die IN EINEM Worker laufen muessen (Datei:Zeile = Fundstelle im Code, geprueft am 2026-12-20).
// ordered: true = die Praefixe haengen aufeinander auf (der Folgeabschnitt liest, was der Vorgaenger veraendert); die Reihenfolge der
//   letzten Schritte im Lauf (smoke.mjs) muss der hier genannten entsprechen (Pruefung im Werkzeug).
// ordered: false = verschraenkt oder nur gemeinsam genutzte Objekte: nur Zusammenlegung noetig, die Aufrufreihenfolge regelt der Lauf.
// Alle Praefixe, die in keiner Kette stehen, sind einzeln verteilbar.
export const CHAINS = {
  EMIL: {
    ordered: true,
    prefixes: ['Z1 admin ', 'Z1 anna US-Z1.5 ', 'Z1 toni US-Z1.5 ', 'E2 admin E1 '],
    reason: 'E2 admin E1 (zweiter Teil, smoke.mjs:137) loescht das Konto emil; Z1 admin und Z1 anna US-Z1.5 setzen emil voraus, '
      + 'Z1 toni US-Z1.5 liest den Entzug aus Z1 anna US-Z1.5. Der erste Teil von E2 admin E1 (smoke.mjs:97) legt nur einen Benutzer an.',
    evidence: ['e1-benutzer.mjs:5,40-42,49-66', 'z1-zugehoerige.mjs:95,108-134', 'z1-pruefer-manager.mjs:26,116-143,167-178', 'dataset/z1pruefer.mjs:14', 'smoke.mjs:97,130-133,137'],
  },
  'Z1.6': {
    ordered: false,
    prefixes: ['Z1 admin US-Z1.6 ', 'Z1 toni US-Z1.6 '],
    reason: 'Befoerderung und Managerentzug (admin) werden im Wechsel von toni gelesen (Mandanten Z1P Befoerderung / Z1P Manager Entzug).',
    evidence: ['z1-pruefer-manager.mjs:185-246,224-235,271-275', 'dataset/z1pruefer.mjs:21-24', 'smoke.mjs:134-135'],
  },
  'US-2.29': {
    ordered: true,
    prefixes: ['E2 admin US-2.29 ', 'E2 anna US-2.29 ', 'E2 lena US-2.29 '],
    reason: 'anna und lena pruefen, dass der vom Administrator geloeschte Mandant Loeschen Leer fehlt bzw. Loeschen Inhalt bleibt.',
    evidence: ['e2-mandant-loeschen.mjs:54-62,99-104,112-116', 'smoke.mjs:129,138,144'],
  },
  DEMO: {
    ordered: true,
    prefixes: ['E2 admin E2-Demo ', 'E2 anna E2-Demo Reise ', 'E2 anna E2-Demo Fertig '],
    reason: 'Der Administrator ordnet anna dem Mandanten Demo Leer zu; die anna-Schritte bauen darin das Schema auf ("die drei anna-Schritte sind gekoppelt").',
    evidence: ['e2-demo.mjs:3-4,20-34', 'smoke.mjs:100'],
  },
  LAYOUT: {
    ordered: false,
    prefixes: ['US-4.14 ', 'US-4.16 ', 'US-4.31 ', 'US-4.35 '],
    reason: 'Beide Praefixe sind verschraenkt (US-4.35 liegt mitten in US-4.31) und nutzen die Pruefung layout; toast/WC 10 baut Schritt auf Schritt auf. '
      + 'US-F1.3: US-4.14 und US-4.16 tragen im UI Mengen fuer WC 10 Erfassung ein (wird zur Standardmenge); US-4.35 braucht WC 10 ohne Standardmenge und entfernt die Zeile selbst, '
      + 'darf dabei aber nicht gleichzeitig mit einem anderen Worker schreiben.',
    evidence: ['e4-erfassung-layout.mjs:143,196-197,223-249,272-273,300-301', 'dataset/erfassung.mjs (CAPTURE_IDS.layout)', 'e4-pruefung.mjs:282,367 (Mengen fuer WC 10)'],
  },
  ZEILE: {
    ordered: false,
    prefixes: ['US-4.30a ', 'US-4.30b ', 'UX1 '],
    reason: 'UX1 (zweiter Teil) liest die Pruefungen begruendungLeer (US-4.30a) und nichtBewertetFokus (US-4.30b) und setzt sie unveraendert voraus.',
    evidence: ['e4-zeilenbewertung.mjs:43-132,152-184', 'e4-pruefmerkmal-nicht-bewertet.mjs:44-46,135', 'smoke.mjs:107,110-111'],
  },
  'SCHEMA-AENDERN': {
    ordered: false,
    prefixes: ['E2 anna US-2.18 ', 'E2 anna US-2.20 ', 'E2 anna US-2.22 '],
    reason: 'Gemeinsamer Mandant Schema Aendern (je Praefix eigene Objekte); Unabhaengigkeit nicht belegt, deshalb vorsichtig zusammengelegt.',
    evidence: ['dataset/e2schema.mjs:49 (US-2.18/20/22)', 'e2-kategorien-typen.mjs:114-128,251-270', 'e2-objekte.mjs:92-115'],
  },
  'SCHEMA-DETAIL': {
    ordered: false,
    prefixes: ['E2 anna US-2.23 ', 'E2 anna US-2.24 '],
    reason: 'Gemeinsamer Mandant Schema Detail mit gemeinsamen Typen typeA..typeC; vorsichtig zusammengelegt.',
    evidence: ['dataset/e2schema.mjs:54 (US-2.23/24)', 'e2-detail.mjs:53-107,121-199'],
  },
  'SCHEMA-LOESCHEN': {
    ordered: false,
    prefixes: ['E2 anna US-2.25 ', 'E2 anna US-2.26 ', 'E2 anna US-2.27 ', 'E2 anna US-2.28 '],
    reason: 'Gemeinsamer Mandant Schema Loeschen, gekoppelte Folgen und gemeinsame Typen (LO Typ, LK Loeschen Typ).',
    evidence: ['e2-schema-loeschen.mjs:11-13,55,156', 'dataset/e2loeschen.mjs:43-44,48,53-56'],
  },
  'FREIGABE-LOESCHEN': {
    ordered: false,
    prefixes: ['US-4.3 ', 'US-4.5 '],
    reason: 'Beide arbeiten im Mandanten Freigabe Loeschen (US-4.3 Profil draft, US-4.5 Profil release).',
    evidence: ['e4-versionierung.mjs:55-61,159-165,233-235', 'dataset/freigabe.mjs (FREIGABE.loeschen)'],
  },
  SPRACHE: {
    ordered: true,
    prefixes: ['I1 ben US-I1.1 ', 'K1 ben US-K1.1 '],
    reason: 'K1 nennt den Endzustand des I1-Abschnitts als Startzustand (localStorage checkit.language, ben angemeldet auf /account).',
    evidence: ['k1-konto.mjs:3-8', 'i1-sprache.mjs:166'],
  },
  'F1.3': {
    ordered: true,
    prefixes: ['US-F1.3 Pruefung ', 'US-F1.3 Pflege '],
    reason: 'Pflege liest und veraendert die Standardmengen, die ben in Pruefung durch seine Mengeneingaben nachgefuehrt hat (Mandanten Standardmenge Basis/Entfernen/Zuordnung).',
    evidence: ['f1-standardmenge.mjs (Kopfkommentar, Schritte Pruefung 1/6 und Pflege 1/3/4)', 'dataset/f1.mjs (F1_STANDARDMENGE)'],
  },
}

/** Laengstes passendes Datenabschnitts-Praefix zu einem Schrittnamen (eindeutig; undefined, wenn keines passt). */
export function sectionPrefixFor(name, prefixes = SERIAL_ORDER) {
  let best
  for (const prefix of prefixes) {
    if (name.startsWith(prefix) && (best === undefined || prefix.length > best.length)) best = prefix
  }
  return best
}

/** Schrittdauer je Praefix in ms aus einem Ausgabelog (Zeilen "OK|FAIL <Schritt> (<n> ms)"), laengstes Praefix. */
export function durationsFromLog(text) {
  const durations = {}
  for (const line of text.split(/\r?\n/)) {
    const match = /^(?:OK|FAIL)\s+(.*?) \((\d+) ms\)/.exec(line)
    const prefix = match ? sectionPrefixFor(match[1]) : undefined
    if (prefix) durations[prefix] = (durations[prefix] ?? 0) + Number(match[2])
  }
  return durations
}

/** Dauern aus einer JSON-Datei im Repo (Form { durations: { "<Praefix>": ms } } oder direkt { "<Praefix>": ms }). */
export function loadDurationsFile(file) {
  const parsed = JSON.parse(readFileSync(file, 'utf8'))
  return parsed.durations ?? parsed
}

/**
 * Teilt alle Datenabschnitte auf n Worker auf: Einheiten (Ketten unteilbar, alle uebrigen Praefixe einzeln) greedy nach Gewicht
 * absteigend auf den jeweils am wenigsten belasteten Worker (Gleichstand: kleinster Index). Deterministisch, ohne Zufall.
 * @param {number} n Zahl der Worker (ganzzahlig, mindestens 1)
 * @param {Record<string, number>} [durations] Gewicht je Praefix (ms aus einem Log/einer Datei); Standard: Schrittzahl je Praefix.
 *   Fehlt ein Praefix, gilt der Mittelwert der vorhandenen Gewichte.
 * @param {string[]} [only] Teilmenge der Praefixe (Tests); Ketten muessen vollstaendig enthalten sein, sonst RangeError\n * @returns {string[][]} n Listen von Praefixen, je Liste in der Reihenfolge der ersten Ausfuehrung im seriellen Lauf (SERIAL_ORDER)
 */
export function planWorkers(n, durations = STEP_COUNTS, only = undefined) {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`Workerzahl muss eine ganze Zahl >= 1 sein: ${n}`)
  const subset = only === undefined ? undefined : new Set(only)
  if (subset) {
    for (const prefix of subset) if (!SERIAL_ORDER.includes(prefix)) throw new RangeError(`Unbekanntes Praefix in der Teilmenge: ${JSON.stringify(prefix)}`)
    for (const [name, chain] of Object.entries(CHAINS)) {
      const inside = chain.prefixes.filter((prefix) => subset.has(prefix)).length
      if (inside > 0 && inside < chain.prefixes.length) throw new RangeError(`Teilmenge zerreisst die Kette ${name} (Praefixe: ${chain.prefixes.map((prefix) => prefix.trim()).join(', ')})`)
    }
  }
  const known = Object.values(durations).filter((value) => Number.isFinite(value) && value > 0)
  const fallback = known.length ? known.reduce((sum, value) => sum + value, 0) / known.length : 1
  const weightOf = (prefix) => (Number.isFinite(durations[prefix]) && durations[prefix] > 0 ? durations[prefix] : fallback)
  const position = new Map(SERIAL_ORDER.map((prefix, index) => [prefix, index]))
  const chainOf = new Map()
  for (const [name, chain] of Object.entries(CHAINS)) for (const prefix of chain.prefixes) chainOf.set(prefix, name)
  const units = []
  const seenChains = new Set()
  for (const prefix of SERIAL_ORDER) {
    if (subset && !subset.has(prefix)) continue
    if (chainOf.has(prefix)) {
      const name = chainOf.get(prefix)
      if (seenChains.has(name)) continue
      seenChains.add(name)
      units.push({ prefixes: [...CHAINS[name].prefixes] })
    } else units.push({ prefixes: [prefix] })
  }
  for (const unit of units) {
    unit.weight = unit.prefixes.reduce((sum, prefix) => sum + weightOf(prefix), 0)
    unit.first = Math.min(...unit.prefixes.map((prefix) => position.get(prefix)))
  }
  units.sort((a, b) => b.weight - a.weight || a.first - b.first)
  const workers = Array.from({ length: n }, () => ({ load: 0, prefixes: [] }))
  for (const unit of units) {
    let best = 0
    for (let index = 1; index < workers.length; index++) if (workers[index].load < workers[best].load) best = index
    workers[best].load += unit.weight
    workers[best].prefixes.push(...unit.prefixes)
  }
  return workers.map((worker) => worker.prefixes.sort((a, b) => position.get(a) - position.get(b)))
}

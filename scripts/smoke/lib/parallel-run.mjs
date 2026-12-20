// Konsolidierung der Worker-Ausgaben (R9, Teil B). Rein: keine Prozesse, kein Dateizugriff, kein process.argv; getestet in
// tools/parallel-run.tests.mjs (node --test). Der Starter scripts/smoke/run-parallel.mjs liest die Dateien und ruft diese Funktionen.
import { SERIAL_ORDER, STEP_COUNTS, sectionPrefixFor } from './parallel.mjs'

const STEP_LINE = /^(OK|FAIL)\s+(.*?) \((\d+) ms\)/
const WORKER_LINE = /^WORKER (\S+): (\d+)\/(\d+) Schritte OK; Abschnitte (\d+)\/(\d+); Laufzeit (\d+) ms; Exit (\d+)/
const RESULT_LINE = /^Ergebnis: (\d+)\/(\d+) Schritte OK; Laufzeit (\d+) ms\./

/** Zerlegt die Ausgabe eines Workers: Schrittzeilen (mit davorstehenden HINWEIS-Zeilen), lose FAIL-Zeilen, Abschlusszeile. */
export function parseWorkerOutput(text) {
  const steps = []
  const loose = []
  let hints = []
  let workerLine
  for (const line of text.split(/\r?\n/)) {
    if (line.trim() === '') continue
    const match = STEP_LINE.exec(line)
    if (match) { steps.push({ ok: match[1] === 'OK', name: match[2], ms: Number(match[3]), line, hints }); hints = []; continue }
    if (line.startsWith('HINWEIS')) hints.push(line)
    else if (line.startsWith('WORKER ')) workerLine = line
    else if (line.startsWith('FAIL ')) loose.push(line)
  }
  return { steps, loose, trailingHints: hints, workerLine }
}

/** Liest die Abschlusszeile "WORKER <Name>: <ok>/<gesamt> Schritte OK; Abschnitte a/b; Laufzeit n ms; Exit e". */
export function parseWorkerLine(line) {
  const match = line ? WORKER_LINE.exec(line) : null
  return match ? { name: match[1], ok: Number(match[2]), total: Number(match[3]), sections: Number(match[4]), sectionsExpected: Number(match[5]), ms: Number(match[6]), exit: Number(match[7]) } : undefined
}

/** Liest "Ergebnis: n/m Schritte OK; Laufzeit x ms." aus der Ausgabe der seriellen Phase (undefined, wenn sie fehlt). */
export function parseResult(text) {
  for (const line of text.split(/\r?\n/).reverse()) {
    const match = RESULT_LINE.exec(line)
    if (match) return { ok: Number(match[1]), total: Number(match[2]), ms: Number(match[3]) }
  }
  return undefined
}

export const resultLine = (ok, total, ms) => `Ergebnis: ${ok}/${total} Schritte OK; Laufzeit ${ms} ms.`

const shorten = (list, limit = 8) => (list.length > limit ? `${list.slice(0, limit).join(', ')}, ... (${list.length})` : list.join(', '))

/**
 * Vollstaendigkeit der Datenschritte (alle Worker zusammen) gegen STEP_COUNTS und den Plan.
 * @param {Array<{name: string, prefixes: string[], steps: Array<{name: string}>}>} workers
 * @param {Record<string, number>} [counts]
 * @returns {string | undefined} Meldung (ohne "FAIL "), undefined wenn vollstaendig
 */
export function checkCompleteness(workers, counts = STEP_COUNTS) {
  const planned = new Set(workers.flatMap((worker) => worker.prefixes))
  const got = new Map()
  const names = new Map()
  const outside = []
  for (const worker of workers) {
    for (const step of worker.steps) {
      names.set(step.name, (names.get(step.name) ?? 0) + 1)
      const prefix = sectionPrefixFor(step.name)
      if (prefix === undefined || !worker.prefixes.includes(prefix)) { outside.push(`${worker.name}: ${step.name.slice(0, 50)}`); continue }
      got.set(prefix, (got.get(prefix) ?? 0) + 1)
    }
  }
  const deviating = []
  let expectedTotal = 0
  let gotTotal = 0
  for (const prefix of SERIAL_ORDER) {
    if (!planned.has(prefix)) continue
    const want = counts[prefix] ?? 0
    const have = got.get(prefix) ?? 0
    expectedTotal += want
    gotTotal += have
    if (have !== want) deviating.push(`${prefix.trim()} ${have}/${want}`)
  }
  const duplicates = [...names].filter(([, count]) => count > 1).map(([name]) => name.slice(0, 50))
  if (!deviating.length && !duplicates.length && !outside.length) return undefined
  const parts = [`${gotTotal} statt ${expectedTotal} Schritte`]
  if (deviating.length) parts.push(`abweichend (Praefix gefunden/erwartet): ${shorten(deviating)}`)
  if (duplicates.length) parts.push(`doppelt: ${shorten(duplicates)}`)
  if (outside.length) parts.push(`ausserhalb des Plans: ${shorten(outside)}`)
  return `Parallel: Schrittmenge weicht ab (${parts.join('; ')})`
}

/** Zeitlimit eines Workers in ms: Faktor x erwartete Dauer (Summe der Dauern seiner Praefixe) plus Zuschlag. */
export function workerTimeoutMs(prefixes, durations, factor = 2, extraMs = 120000) {
  const expected = prefixes.reduce((sum, prefix) => sum + (durations[prefix] ?? (STEP_COUNTS[prefix] ?? 1) * 5000), 0)
  return Math.round(expected * factor + extraMs)
}

/**
 * Konsolidiert die Worker-Ergebnisse zu den Ausgabezeilen NACH der seriellen Phase (ohne Schlusszeile "Ergebnis:").
 * Schrittzeilen stehen unveraendert und in der Reihenfolge von SERIAL_ORDER (innerhalb eines Praefixes in Dateireihenfolge),
 * nie in Eintreffreihenfolge. Es gibt KEINEN Wiederholungsversuch.
 * @param {object} input
 * @param {Array<{name: string, prefixes: string[], text: string, errText?: string, exitCode: number | null, timedOut?: boolean, timeoutS?: number, pid?: number, startOffsetS?: number, wallS?: number}>} input.workers
 * @param {number} input.wallS Wanduhrsekunden der parallelen Phase
 * @param {Record<string, number>} [input.counts]
 * @returns {{ lines: string[], ok: number, total: number, exitCode: number }}
 */
export function consolidateParallel({ workers, wallS, counts = STEP_COUNTS }) {
  const parsed = workers.map((worker) => ({ ...worker, ...parseWorkerOutput(worker.text) }))
  const position = new Map(SERIAL_ORDER.map((prefix, index) => [prefix, index]))
  const entries = []
  parsed.forEach((worker, workerIndex) => {
    worker.steps.forEach((step, order) => {
      const prefix = sectionPrefixFor(step.name)
      entries.push({ worker, step, key: [prefix === undefined ? SERIAL_ORDER.length : position.get(prefix), workerIndex, order] })
    })
  })
  entries.sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2])
  const lines = []
  let ok = 0
  let total = 0
  for (const { worker, step } of entries) {
    for (const hint of step.hints) lines.push(`HINWEIS [${worker.name}] ${hint.replace(/^HINWEIS\s*/, '')}`)
    lines.push(step.line)
    total++
    if (step.ok) ok++
  }
  const extra = []
  const addFail = (message) => { extra.push(`FAIL ${message}`); total++ }
  for (const worker of parsed) {
    for (const hint of worker.trailingHints) extra.push(`HINWEIS [${worker.name}] ${hint.replace(/^HINWEIS\s*/, '')}`)
    for (const line of worker.loose) { extra.push(line); total++ }
    const failedEntries = worker.steps.some((step) => !step.ok) || worker.loose.length > 0
    if (worker.timedOut) addFail(`Parallel: Worker ${worker.name} Zeitlimit nach ${worker.timeoutS} s, Prozess ${worker.pid ?? '?'} beendet`)
    else if (!worker.workerLine) addFail(`Parallel: Worker ${worker.name} ohne Abschlusszeile (Exit ${worker.exitCode})`)
    else if (worker.exitCode !== 0 && !failedEntries) addFail(`Parallel: Worker ${worker.name} Exit ${worker.exitCode} ohne fehlgeschlagenen Schritt`)
    const stderr = (worker.errText ?? '').split(/\r?\n/).filter((line) => line.trim() !== '').slice(0, 5)
    for (const line of stderr) extra.push(`HINWEIS [${worker.name}] stderr: ${line.slice(0, 220)}`)
  }
  const completeness = checkCompleteness(parsed, counts)
  if (completeness) addFail(completeness)
  lines.push(...extra)
  const failed = total - ok
  lines.push(`PHASE Datenabschnitte (parallel, ${parsed.length} Worker): ${ok}/${total} OK, ${wallS} s`)
  for (const worker of parsed) {
    const own = worker.workerLine ?? `WORKER ${worker.name}: ohne Abschlusszeile; Exit ${worker.exitCode}`
    lines.push(`${own}; Start +${worker.startOffsetS ?? 0} s; Wanduhr ${worker.wallS ?? '?'} s`)
  }
  const exitCode = failed === 0 && parsed.every((worker) => worker.exitCode === 0 && !worker.timedOut) ? 0 : 1
  return { lines, ok, total, exitCode }
}

/** JSON-Dokument fuer lib/parallel-durations.json; fehlende Praefixe behalten ihren alten Wert (Teillauf), die Liste nennt sie. */
export function mergeDurations(oldDurations, freshDurations, source) {
  const durations = {}
  const kept = []
  for (const prefix of SERIAL_ORDER) {
    if (freshDurations[prefix] > 0) durations[prefix] = freshDurations[prefix]
    else if (oldDurations[prefix] > 0) { durations[prefix] = oldDurations[prefix]; kept.push(prefix) }
  }
  return { document: { _source: source, durations }, kept }
}

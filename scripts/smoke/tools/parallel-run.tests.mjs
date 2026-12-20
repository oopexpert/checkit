// Tests fuer lib/parallel-run.mjs (Konsolidierung der Worker-Ausgaben) und planWorkers mit Teilmenge. Ohne Browser, ohne Stack.
// Aufruf: node --test scripts/smoke/tools/parallel-run.tests.mjs   (Zusammenfassung "# pass n" / "# fail n"; Exit 1 bei Fehlern)
import test from 'node:test'
import assert from 'node:assert/strict'
import { CHAINS, SERIAL_ORDER, STEP_COUNTS, planWorkers } from '../lib/parallel.mjs'
import { checkCompleteness, consolidateParallel, mergeDurations, parseWorkerLine, parseWorkerOutput, resultLine, workerTimeoutMs } from '../lib/parallel-run.mjs'

/** Schrittzeilen eines Workers aus STEP_COUNTS (Name "<Praefix>Schritt <i>"), optional mit weniger Schritten fuer ein Praefix. */
function workerText(prefixes, { drop = {}, extra = [], exit = 0, workerLine = true } = {}) {
  const lines = ['Teilausfuehrung: angemeldet als anna, nur Schritte mit Praefix "undefined"']
  let ok = 0
  for (const prefix of prefixes) {
    const count = STEP_COUNTS[prefix] - (drop[prefix] ?? 0)
    for (let index = 1; index <= count; index++) { lines.push(`OK   ${prefix}Schritt ${index} (10 ms) - ok`); ok++ }
  }
  lines.push(...extra)
  const failedLines = extra.filter((line) => /^FAIL .* \(\d+ ms\)/.test(line)).length
  lines.push(`PHASE Datenabschnitte: ${ok}/${ok + failedLines} OK, 1 s`)
  lines.push(`Ergebnis: ${ok}/${ok + failedLines} Schritte OK; Laufzeit 10 ms.`)
  if (workerLine) lines.push(`WORKER w: ${ok}/${ok + failedLines} Schritte OK; Abschnitte ${prefixes.length}/${prefixes.length}; Laufzeit 10 ms; Exit ${exit}`)
  return lines.join('\n') + '\n'
}

const A = ['E2 admin E2-Demo ', 'E2 anna E2-Demo Reise ', 'E2 anna E2-Demo Fertig ']
const B = ['US-3.4 ', 'US-4.12 ']
const total = (prefixes) => prefixes.reduce((sum, prefix) => sum + STEP_COUNTS[prefix], 0)
const make = (name, prefixes, text, more = {}) => ({ name, prefixes, text, exitCode: 0, ...more })

test('Schrittzeilen stehen in SERIAL_ORDER, nicht in Eintreffreihenfolge', () => {
  // Worker w2 (spaetere Praefixe) steht in der Liste VOR w1: die Ausgabe muss trotzdem w1-Schritte zuerst nennen
  const result = consolidateParallel({ workers: [make('w2', B, workerText(B)), make('w1', A, workerText(A))], wallS: 5 })
  const stepLines = result.lines.filter((line) => /^OK /.test(line))
  const prefixOrder = stepLines.map((line) => SERIAL_ORDER.findIndex((prefix) => line.slice(5).startsWith(prefix)))
  assert.deepEqual(prefixOrder, [...prefixOrder].sort((a, b) => a - b), 'Reihenfolge weicht von SERIAL_ORDER ab')
  assert.equal(stepLines.length, total(A) + total(B))
  assert.ok(stepLines[0].startsWith('OK   E2 admin E2-Demo '), `erste Zeile: ${stepLines[0]}`)
})

test('vollstaendiger Lauf: Exit 0, PHASE-Zeile, Summen, WORKER-Zeilen', () => {
  const result = consolidateParallel({ workers: [make('w1', A, workerText(A), { startOffsetS: 0, wallS: 3 }), make('w2', B, workerText(B), { startOffsetS: 30, wallS: 4 })], wallS: 34 })
  assert.equal(result.exitCode, 0)
  assert.equal(result.ok, total(A) + total(B))
  assert.equal(result.total, result.ok)
  assert.ok(result.lines.includes(`PHASE Datenabschnitte (parallel, 2 Worker): ${result.ok}/${result.total} OK, 34 s`), result.lines.join('\n'))
  assert.equal(result.lines.filter((line) => line.startsWith('WORKER ')).length, 2)
  assert.ok(result.lines.some((line) => line.endsWith('; Start +30 s; Wanduhr 4 s')))
  assert.equal(resultLine(result.ok, result.total, 34000), `Ergebnis: ${result.ok}/${result.total} Schritte OK; Laufzeit 34000 ms.`)
})

test('fehlender Schritt (Worker bricht vorzeitig ab): Schrittmenge weicht ab, Exit 1', () => {
  const result = consolidateParallel({ workers: [make('w1', A, workerText(A, { drop: { 'E2 anna E2-Demo Fertig ': 2 } })), make('w2', B, workerText(B))], wallS: 5 })
  const fail = result.lines.find((line) => line.startsWith('FAIL Parallel: Schrittmenge weicht ab'))
  assert.ok(fail, 'FAIL-Zeile Schrittmenge fehlt')
  assert.match(fail, /E2 anna E2-Demo Fertig 1\/3/)
  assert.equal(result.exitCode, 1)
  assert.equal(result.total - result.ok, 1)
})

test('doppelter Schritt: Schrittmenge weicht ab (doppelt)', () => {
  const text = workerText(B) + `OK   ${B[0]}Schritt 1 (10 ms) - doppelt\n`
  const result = consolidateParallel({ workers: [make('w2', B, text)], wallS: 1 })
  const fail = result.lines.find((line) => line.startsWith('FAIL Parallel: Schrittmenge weicht ab'))
  assert.ok(fail && /doppelt/.test(fail), String(fail))
  assert.equal(result.exitCode, 1)
})

test('Schritt ausserhalb des Plans des Workers wird gemeldet', () => {
  const text = workerText(B) + 'OK   US-4.8 fremder Schritt (10 ms) - x\n'
  assert.match(checkCompleteness([make('w2', B, text, parseWorkerOutput(text))]) ?? '', /ausserhalb des Plans/)
})

test('Worker-Exit 1 ohne fehlgeschlagenen Schritt wird nicht verschluckt', () => {
  const result = consolidateParallel({ workers: [make('w2', B, workerText(B, { exit: 1 }), { exitCode: 1 })], wallS: 1 })
  assert.ok(result.lines.some((line) => line.startsWith('FAIL Parallel: Worker w2 Exit 1 ohne fehlgeschlagenen Schritt')), result.lines.join('\n'))
  assert.equal(result.exitCode, 1)
})

test('nur der Exitcode eines Workers (alle Schritte und Meldungen sonst gruen) macht den Lauf rot', () => {
  const result = consolidateParallel({ workers: [make('w2', B, workerText(B), { exitCode: 3 })], wallS: 1 })
  assert.equal(result.exitCode, 1)
})

test('fehlgeschlagener Schritt: Zeile unveraendert, Lauf rot', () => {
  const failLine = 'FAIL US-4.12 Menge (14249 ms) - CDP-Timeout: Runtime.evaluate'
  const text = workerText(['US-3.4 '], { extra: [failLine] })
  const result = consolidateParallel({ workers: [make('w2', ['US-3.4 '], text, { exitCode: 1 })], wallS: 1 })
  assert.ok(result.lines.includes(failLine))
  assert.equal(result.exitCode, 1)
})

test('Zeitlimit: Meldung mit PID und Limit, Lauf rot', () => {
  const result = consolidateParallel({ workers: [make('w1', A, 'OK   E2 admin E2-Demo Mandant (10 ms) - x\n', { exitCode: null, timedOut: true, timeoutS: 9, pid: 4711 })], wallS: 9 })
  assert.ok(result.lines.includes('FAIL Parallel: Worker w1 Zeitlimit nach 9 s, Prozess 4711 beendet'), result.lines.join('\n'))
  assert.equal(result.exitCode, 1)
})

test('HINWEIS-Zeilen tragen den Worker-Namen und stehen vor ihrem Schritt', () => {
  const text = 'HINWEIS JavaScript-Dialog (beforeunload) automatisch bestaetigt: \n' + workerText(['US-3.4 '])
  const result = consolidateParallel({ workers: [make('w3', ['US-3.4 '], text)], wallS: 1 })
  const at = result.lines.findIndex((line) => line.startsWith('HINWEIS [w3] JavaScript-Dialog'))
  assert.ok(at >= 0 && result.lines[at + 1].startsWith('OK   US-3.4 '), result.lines.join('\n'))
})

test('Abschlusszeile des Workers und Ergebniszeile werden gelesen', () => {
  assert.deepEqual(parseWorkerLine('WORKER w1: 8/8 Schritte OK; Abschnitte 4/4; Laufzeit 110746 ms; Exit 0'), { name: 'w1', ok: 8, total: 8, sections: 4, sectionsExpected: 4, ms: 110746, exit: 0 })
  assert.equal(parseWorkerLine('irgendwas'), undefined)
})

test('Zeitlimit je Worker: 2 x erwartete Dauer + 120 s', () => {
  assert.equal(workerTimeoutMs(['a '], { 'a ': 10000 }), 140000)
  assert.equal(workerTimeoutMs(['US-4.12 '], {}), 2 * 5000 + 120000)
})

test('planWorkers mit Teilmenge: nur diese Praefixe, Ketten ganz; zerrissene Kette ist ein Fehler', () => {
  const subset = [...A, ...B]
  const plan = planWorkers(2, undefined, subset)
  assert.deepEqual(plan.flat().sort(), [...subset].sort())
  assert.equal(CHAINS.DEMO.prefixes.every((prefix) => plan.some((list) => list.includes(prefix)) && plan.find((list) => list.includes(prefix)) === plan.find((list) => list.includes(CHAINS.DEMO.prefixes[0]))), true)
  assert.throws(() => planWorkers(2, undefined, ['E2 admin E2-Demo ']), /zerreisst die Kette DEMO/)
  assert.throws(() => planWorkers(2, undefined, ['gibt es nicht ']), /Unbekanntes Praefix/)
})

test('mergeDurations: frische Werte ersetzen, fehlende Praefixe behalten den alten Wert', () => {
  const { document, kept } = mergeDurations({ 'US-3.4 ': 100, 'US-4.12 ': 50 }, { 'US-3.4 ': 999 }, 'quelle')
  assert.equal(document.durations['US-3.4 '], 999)
  assert.equal(document.durations['US-4.12 '], 50)
  assert.deepEqual(kept, ['US-4.12 '])
  assert.equal(document._source, 'quelle')
})

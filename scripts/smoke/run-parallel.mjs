#!/usr/bin/env node
// Starter fuer den parallelen Rauchtest-Lauf (R9, Teil B): serielle Phase (Vortest + Datenbasis), dann N Worker-Prozesse,
// danach Konsolidierung in EINE Ausgabe im Format des seriellen Laufs (OK/FAIL-Zeilen, PHASE-Zeilen, genau eine Zeile "Ergebnis:").
//
// Aufruf (wie smoke.mjs; die Ausgabe geht nach stdout, <out> ist nur der Namensstamm fuer die Worker-Dateien):
//   node scripts/smoke/run-parallel.mjs --base-url <URL> [--basis <Name>] [--compose-project <Name>] [--data-only] [--basis-restored]
//        --workers <N> [--stagger <s>] [--out <Datei>] [--durations <json|log>] [--sections <a|b|c|Datei>] [--worker-timeout <s>]
//   --workers <N>          Zahl der Worker (Standard 4); leere Worker (mehr Worker als Einheiten) entfallen
//   --stagger <s>          Versatz zwischen den Worker-Starts in Sekunden (Standard 10): Chrome-Start, erste Anmeldung und Rechte-Bootstrap
//                          sind die Lastspitze
//   --out <Datei>          Stamm der Worker-Dateien: <Datei>.serial, <Datei>.wK, <Datei>.wK.err, <Datei>.wK.sections (Standard: Temp-Ordner)
//   --durations <Datei>    Gewichte fuer den Plan: .json (wie lib/parallel-durations.json) oder Ausgabedatei eines Laufs (Standard: lib/parallel-durations.json)
//   --sections <Liste>     Plan auf eine Teilmenge der Praefixe begrenzen (Tests); Ketten muessen vollstaendig enthalten sein
//   --worker-timeout <s>   Zeitlimit je Worker (Standard: 2 x erwartete Dauer + 120 s); danach Prozessbaum des Workers per PID beenden
//   --skip-serial          (Tests) serielle Phase auslassen; die Datenbasis muss bereits eingespielt und verifiziert sein
// --data-only, --basis-restored, --admin-changed, --basis, --compose-project, --base-url gelten fuer die serielle Phase; mit --data-only entfaellt der Vortest.
// Es gibt KEINEN automatischen Wiederholungsversuch roter Schritte. Exit 0 nur, wenn alle Prozesse Exit 0 haben und die Schrittmenge stimmt;
// Exit 2 bei falschen Argumenten. Abbruch von aussen: Prozessbaum des Starters beenden (taskkill /PID <pid> /T /F), sonst bleiben Worker liegen.
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SERIAL_ORDER, durationsFromLog, loadDurationsFile, planWorkers } from './lib/parallel.mjs'
import { consolidateParallel, parseResult, resultLine, workerTimeoutMs } from './lib/parallel-run.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const argument = (name) => { const index = args.indexOf(name); return index < 0 ? undefined : args[index + 1] }
const fail = (message) => { console.error(`FAIL Konfiguration: ${message}`); process.exit(2) }
const out = (text) => process.stdout.write(text.endsWith('\n') ? text : `${text}\n`)

const baseUrl = argument('--base-url')
if (!baseUrl) fail('--base-url fehlt.')
const workerCount = Number(argument('--workers') ?? 4)
if (!Number.isInteger(workerCount) || workerCount < 1 || workerCount > 16) fail('--workers erwartet eine ganze Zahl von 1 bis 16.')
const staggerS = Number(argument('--stagger') ?? 10)
if (!Number.isFinite(staggerS) || staggerS < 0) fail('--stagger erwartet Sekunden >= 0.')
const timeoutOverrideS = argument('--worker-timeout') === undefined ? undefined : Number(argument('--worker-timeout'))
if (timeoutOverrideS !== undefined && !(timeoutOverrideS > 0)) fail('--worker-timeout erwartet Sekunden > 0.')
const outBase = argument('--out') ?? join(tmpdir(), 'checkit-smoke-parallel')
mkdirSync(dirname(outBase), { recursive: true })

function loadDurations() {
  const file = argument('--durations') ?? join(here, 'lib', 'parallel-durations.json')
  if (!existsSync(file)) fail(`--durations: Datei nicht gefunden: ${file}`)
  return file.endsWith('.json') ? loadDurationsFile(file) : durationsFromLog(readFileSync(file, 'utf8'))
}

function resolveSubset(value) {
  const text = !value.trim().startsWith('[') && existsSync(value) ? readFileSync(value, 'utf8') : value
  const entries = text.trim().startsWith('[') ? JSON.parse(text) : text.split(text.includes('\n') ? /\r?\n/ : '|').filter((entry) => entry.trim() !== '')
  return entries.map((entry) => {
    const prefix = SERIAL_ORDER.includes(entry) ? entry : SERIAL_ORDER.filter((candidate) => candidate.trim() === entry.trim())[0]
    if (prefix === undefined) fail(`--sections: unbekanntes Praefix ${JSON.stringify(entry)}`)
    return prefix
  })
}

// Plan VOR jedem Start berechnen: ein Fehler kostet keine Minute
const durations = loadDurations()
let plan
try { plan = planWorkers(workerCount, durations, argument('--sections') === undefined ? undefined : resolveSubset(argument('--sections'))) } catch (error) { fail(String(error?.message ?? error)) }
const workers = plan.map((prefixes, index) => ({ name: `w${index + 1}`, prefixes })).filter((worker) => worker.prefixes.length > 0)
if (workers.length === 0) fail('Der Plan enthaelt keinen Abschnitt.')

const startedAt = Date.now()
const live = new Set() // PIDs laufender Kindprozesse (fuer Abbruch von aussen)

function killTree(pid) {
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
  else { try { process.kill(-pid, 'SIGKILL') } catch { try { process.kill(pid, 'SIGKILL') } catch { /* bereits beendet */ } } }
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { for (const pid of live) killTree(pid); process.exit(130) })

/** Startet node mit stdout/stderr in Dateien; liefert { pid, done: Promise<{exitCode, timedOut}> }. */
function run(scriptArgs, file, timeoutMs, onSpawn, env = process.env) {
  const outFd = openSync(file, 'w')
  const errFd = openSync(`${file}.err`, 'w')
  const child = spawn(process.execPath, scriptArgs, { stdio: ['ignore', outFd, errFd], windowsHide: true, detached: process.platform !== 'win32', env })
  closeSync(outFd)
  closeSync(errFd)
  live.add(child.pid)
  onSpawn?.(child.pid)
  return new Promise((resolve) => {
    let timedOut = false
    const timer = timeoutMs === undefined ? undefined : setTimeout(() => { timedOut = true; killTree(child.pid) }, timeoutMs)
    child.once('error', () => { if (timer) clearTimeout(timer); live.delete(child.pid); resolve({ exitCode: null, timedOut }) })
    child.once('close', (exitCode) => { if (timer) clearTimeout(timer); live.delete(child.pid); resolve({ exitCode, timedOut }) })
  })
}

// ---- (a) serielle Phase: Vortest + Datenbasis (Abzug einspielen / verify-dataset.mjs einmal), keine Datenabschnitte
const passThrough = []
for (const name of ['--base-url', '--basis', '--compose-project']) if (argument(name) !== undefined) passThrough.push(name, argument(name))
for (const flag of ['--data-only', '--basis-restored', '--admin-changed']) if (args.includes(flag)) passThrough.push(flag)
const serialFile = `${outBase}.serial`
// --skip-serial (Tests): serielle Phase auslassen, Datenbasis ist bereits eingespielt und verifiziert
const skipSerial = args.includes('--skip-serial')
const serial = skipSerial ? { exitCode: 0 } : await run([join(here, 'smoke.mjs'), ...passThrough, '--stop-after-basis'], serialFile, undefined)
const serialText = skipSerial ? '' : readFileSync(serialFile, 'utf8')
const serialErr = skipSerial ? '' : readFileSync(`${serialFile}.err`, 'utf8')
const serialResult = skipSerial ? { ok: 0, total: 0, ms: 0 } : parseResult(serialText)
if (skipSerial) out('PARALLEL serielle Phase uebersprungen (--skip-serial)')
for (const line of serialText.split(/\r?\n/)) if (line.trim() !== '' && !line.startsWith('Ergebnis:')) out(line)
for (const line of serialErr.split(/\r?\n/).filter((entry) => entry.trim() !== '').slice(0, 5)) out(`HINWEIS [serial] stderr: ${line.slice(0, 220)}`)
if (serial.exitCode !== 0 || !serialResult || serialResult.ok !== serialResult.total) {
  out(`PARALLEL Abbruch: serielle Phase nicht gruen (Exit ${serial.exitCode}); keine Worker gestartet.`)
  const total = serialResult?.total ?? 0
  const ok = serialResult?.ok ?? 0
  if (!serialResult) { out('FAIL Parallel: serielle Phase ohne Ergebniszeile'); out(resultLine(ok, total + 1, Date.now() - startedAt)) }
  else out(resultLine(ok, total, Date.now() - startedAt))
  process.exit(1)
}

// ---- (b) Worker starten (mit Versatz), auf Prozessende warten
out(`PARALLEL Plan: ${workers.length} Worker, Praefixe je Worker ${workers.map((worker) => worker.prefixes.length).join('/')}, Versatz ${staggerS} s, Ausgabe ${outBase}.wK`)
const parallelStart = Date.now()
const results = await Promise.all(workers.map(async (worker, index) => {
  const offsetS = index * staggerS
  if (offsetS > 0) await new Promise((resolve) => setTimeout(resolve, offsetS * 1000))
  const sectionsFile = `${outBase}.${worker.name}.sections`
  writeFileSync(sectionsFile, worker.prefixes.join('\n') + '\n', 'utf8')
  const timeoutS = timeoutOverrideS ?? Math.ceil(workerTimeoutMs(worker.prefixes, durations) / 1000)
  const startMs = Date.now()
  const file = `${outBase}.${worker.name}`
  const env = process.env.CHECKIT_SMOKE_WORKER_TRACE === '1'
    ? { ...process.env, CHECKIT_SMOKE_WORKER_TRACE_FILE: `${file}.trace.jsonl` }
    : process.env
  let pid
  const finished = await run([join(here, 'smoke.mjs'), '--base-url', baseUrl, '--data-only', '--basis-restored', '--worker-name', worker.name, '--worker-sections', sectionsFile],
    file, timeoutS * 1000, (spawned) => { pid = spawned; out(`PARALLEL ${worker.name} gestartet PID ${pid} nach ${Math.round((startMs - parallelStart) / 1000)} s, Zeitlimit ${timeoutS} s`) }, env)
  const wallS = Math.round((Date.now() - startMs) / 1000)
  out(`PARALLEL ${worker.name} beendet Exit ${finished.exitCode}${finished.timedOut ? ' (Zeitlimit)' : ''} nach ${wallS} s`)
  return { ...worker, pid, timeoutS, startOffsetS: Math.round((startMs - parallelStart) / 1000), wallS, exitCode: finished.exitCode, timedOut: finished.timedOut }
}))

// ---- (c)/(d) konsolidieren: Schritte in SERIAL_ORDER, Vollstaendigkeitspruefung, genau eine Schlusszeile
const read = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '')
const consolidated = consolidateParallel({
  workers: results.map((worker) => ({ ...worker, text: read(`${outBase}.${worker.name}`), errText: read(`${outBase}.${worker.name}.err`) })),
  wallS: Math.round((Date.now() - parallelStart) / 1000),
})
for (const line of consolidated.lines) out(line)
out(resultLine(serialResult.ok + consolidated.ok, serialResult.total + consolidated.total, Date.now() - startedAt))
process.exitCode = consolidated.exitCode

// Erneuert lib/parallel-durations.json aus einer Ausgabedatei eines Rauchtest-Laufs (serielle ODER konsolidierte Datei).
// Aufruf: node scripts/smoke/tools/update-parallel-durations.mjs <Logdatei> [--dry-run] [--durations <json>]
// Auswertung wie durationsFromLog (lib/parallel.mjs): Summe der Schrittdauern je laengstem Praefix. Praefixe ohne Schritt in der
// Datei (Teillauf) behalten ihren alten Wert und werden genannt. Gewichte aus einer parallelen Datei sind unter Last gemessen und
// daher groesser als im seriellen Lauf; fuer den Plan taugt beides, die Quelle steht in "_source".
import { readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SERIAL_ORDER, durationsFromLog, loadDurationsFile } from '../lib/parallel.mjs'
import { mergeDurations } from '../lib/parallel-run.mjs'

const args = process.argv.slice(2)
const logFile = args.find((value, index) => !value.startsWith('--') && args[index - 1] !== '--durations')
const target = args.includes('--durations') ? args[args.indexOf('--durations') + 1] : join(dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'parallel-durations.json')
if (!logFile) { console.error('FAIL Aufruf: node scripts/smoke/tools/update-parallel-durations.mjs <Logdatei> [--dry-run] [--durations <json>]'); process.exit(2) }

const fresh = durationsFromLog(readFileSync(logFile, 'utf8'))
const found = SERIAL_ORDER.filter((prefix) => fresh[prefix] > 0).length
if (found === 0) { console.error(`FAIL ${basename(logFile)}: keine Schrittzeilen mit bekanntem Praefix gefunden`); process.exit(1) }
let old = {}
try { old = loadDurationsFile(target) } catch { /* neue Datei */ }
const source = `Ausgabe ${basename(logFile)} (Schrittdauer je Praefix in ms, laengstes Praefix; Stand ${new Date().toISOString().slice(0, 10)})`
const { document, kept } = mergeDurations(old, fresh, source)
const sum = Object.values(document.durations).reduce((total, value) => total + value, 0)
if (!args.includes('--dry-run')) writeFileSync(target, JSON.stringify(document, null, 1) + '\n', 'utf8')
console.log(`Dauern: ${found}/${SERIAL_ORDER.length} Praefixe aus ${basename(logFile)} erneuert, ${kept.length} behalten, Summe ${sum} ms${args.includes('--dry-run') ? ' (Trockenlauf, nichts geschrieben)' : `, geschrieben nach ${basename(target)}`}`)
for (const prefix of kept) console.log(`behalten: ${prefix.trim()}`)

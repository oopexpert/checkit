import { closeSync, openSync, writeSync } from 'node:fs'

const file = process.env.CHECKIT_SMOKE_WORKER_TRACE_FILE
let fd = file ? openSync(file, 'wx') : undefined
if (fd !== undefined) process.once('exit', () => { if (fd !== undefined) closeSync(fd) })

// Direkt in die Datei schreiben: Ein harter Abbruch leert keinen Node-Ausgabepuffer.
// Ausschliesslich Metadaten uebergeben, keine CDP-Nutzlast, URLs oder Zugangsdaten.
export function traceWorker(event, fields = {}) {
  if (fd === undefined) return
  try {
    writeSync(fd, `${JSON.stringify({ time: new Date().toISOString(), event, ...fields })}\n`)
  } catch (error) {
    console.error(`HINWEIS Worker-Spur abgebrochen (${error.code ?? 'Schreibfehler'})`)
    try { closeSync(fd) } catch { /* Schreibfehler bleibt der gemeldete Fehler */ }
    fd = undefined
  }
}

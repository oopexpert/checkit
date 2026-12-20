// Worker-Modus (R9, Teil A): mehrere smoke.mjs-Prozesse laufen gleichzeitig gegen EIN Backend und EINE Datenbank und fuehren je nur eine
// vorgegebene Liste von Datenabschnitten aus. Aufruf (Datenbasis ist eingespielt und vom Starter verifiziert):
//   node scripts/smoke/smoke.mjs --base-url <URL> --data-only --basis-restored --worker-name w1 --worker-sections <Datei|JSON|a|b|c>
//   --worker-name <Name>        Name in der Abschlusszeile "WORKER <Name>: ..." (Standard: worker)
//   --worker-sections <Liste>   Praefixe aus DATA_SECTIONS: JSON-Feld ("[...]"), Datei (JSON-Feld oder eine Zeile je Praefix) oder "a|b|c"
// Die Ausfuehrungsreihenfolge ist die Aufrufreihenfolge in smoke.mjs (step() filtert nur); die Liste muss dieser Reihenfolge entsprechen,
// sonst Abbruch mit Exit 2. Der Worker verifiziert die Datenbasis NICHT selbst (verify-dataset.mjs meldet neu1 mit dem Initialpasswort an
// und wird ab dem zweiten Prozess rot) und setzt S.dataPhase ohne Schritt. Die Anmeldung je Abschnitt bleibt prepareDataSection.
import { existsSync, readFileSync } from 'node:fs'
import { args, argument, dataOnly, basisRestored, onlyPrefix, DATA_PREFIXES } from './config.mjs'
import { SERIAL_ORDER } from './parallel.mjs'

function fail(message) {
  console.error(`FAIL Konfiguration: ${message}`)
  process.exit(2)
}

/** Zerlegt den Wert von --worker-sections (JSON-Feld, Dateipfad oder "a|b|c") in eine Liste von Eintraegen. */
export function parseSectionList(value) {
  const text = value.trim().startsWith('[') || !existsSync(value) ? value : readFileSync(value, 'utf8')
  if (text.trim().startsWith('[')) return JSON.parse(text)
  const separator = text === value && !text.includes('\n') ? '|' : /\r?\n/
  return text.split(separator).filter((entry) => entry.trim() !== '' && !entry.trim().startsWith('#'))
}

/** Loest einen Eintrag auf ein Praefix aus DATA_SECTIONS auf (exakt, sonst eindeutig ohne Rand-Leerzeichen); undefined, wenn unbekannt. */
export function resolvePrefix(entry, prefixes) {
  if (prefixes.includes(entry)) return entry
  const matches = prefixes.filter((prefix) => prefix.trim() === entry.trim())
  return matches.length === 1 ? matches[0] : undefined
}

function resolveWorkerSections(value) {
  if (!dataOnly || !basisRestored) fail('--worker-sections braucht --data-only und --basis-restored (Datenbasis wird vom Starter eingespielt).')
  if (onlyPrefix !== undefined) fail('--worker-sections und --only schliessen sich aus.')
  let entries
  try { entries = parseSectionList(value) } catch (error) { fail(`--worker-sections nicht lesbar: ${String(error?.message ?? error).slice(0, 160)}`) }
  if (!Array.isArray(entries) || entries.length === 0) fail('--worker-sections enthaelt keinen Abschnitt.')
  const resolved = []
  for (const entry of entries) {
    const prefix = typeof entry === 'string' ? resolvePrefix(entry, DATA_PREFIXES) : undefined
    if (prefix === undefined) fail(`--worker-sections: unbekanntes Praefix ${JSON.stringify(entry)} (erwartet: Eintrag aus DATA_SECTIONS in lib/config.mjs).`)
    if (resolved.includes(prefix)) fail(`--worker-sections: Praefix doppelt: ${JSON.stringify(prefix)}`)
    resolved.push(prefix)
  }
  const positions = resolved.map((prefix) => SERIAL_ORDER.indexOf(prefix))
  if (positions.includes(-1)) fail(`--worker-sections: Praefix fehlt in SERIAL_ORDER (lib/parallel.mjs): ${JSON.stringify(resolved[positions.indexOf(-1)])}`)
  if (positions.some((position, index) => index > 0 && position < positions[index - 1])) {
    fail('--worker-sections: Reihenfolge weicht von der Aufrufreihenfolge in smoke.mjs ab (Soll: SERIAL_ORDER in lib/parallel.mjs).')
  }
  return new Set(resolved)
}

const sectionsArgument = argument('--worker-sections')

if (sectionsArgument === undefined && args.includes('--worker-name')) fail('--worker-name ohne --worker-sections.')

/**
 * --stop-after-basis (Starter run-parallel.mjs, Phase "Vortest + Datenbasis"): Vortest und Datenbasis laufen wie gewohnt
 * (Abzug einspielen bzw. verify-dataset.mjs EINMAL), alle Datenabschnitte werden uebersprungen (step() kehrt zurueck).
 */
export const stopAfterBasis = args.includes('--stop-after-basis')
if (stopAfterBasis && (sectionsArgument !== undefined || onlyPrefix !== undefined)) fail('--stop-after-basis schliesst --only und --worker-sections aus.')

/** Set der Praefixe dieses Workers; undefined im seriellen Lauf. */
export const workerSections = sectionsArgument === undefined ? undefined : resolveWorkerSections(sectionsArgument)

export const workerName = (argument('--worker-name') ?? 'worker').replace(/[^a-zA-Z0-9_-]/g, '_')

/** Praefixe, von denen dieser Worker mindestens einen Schritt ausgefuehrt hat. */
export const workerRanSections = new Set()

export function noteWorkerSection(prefix) {
  if (workerSections) workerRanSections.add(prefix)
}

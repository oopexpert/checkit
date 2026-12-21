import { DATA_PREFIXES, onlyPrefix, dataOnly, DATA_SECTIONS, PRETEST_STEPS } from './config.mjs'
import { sectionPrefixFor } from './parallel.mjs'
import { workerSections, workerName, workerRanSections, noteWorkerSection, stopAfterBasis } from './worker.mjs'
import { S } from './state.mjs'
import { completed, safeDiagnosticText, evaluate, waitExpression, BrowserDeadError } from './browser.mjs'
import { pressEscape, failureDiagnostic } from './ui.mjs'
import { traceWorker } from './worker-trace.mjs'

export async function require(condition, reason) {
  if (!condition) throw new Error(reason)
}

export async function step(name, action) {
  if (name === 'US-2.9 Leerzustand Mandantenliste' && (onlyPrefix || dataOnly)) return
  if (name.startsWith('US-4.5 ') && name !== 'US-4.5 freigegebenes Profil bleibt auf derselben Seite unlöschbar') return
  const dataStep = DATA_PREFIXES.some((prefix) => name.startsWith(prefix))
  if (stopAfterBasis && dataStep) return
  if (workerSections && dataStep && !workerSections.has(sectionPrefixFor(name, DATA_PREFIXES))) return
  if (onlyPrefix && !name.startsWith(onlyPrefix)) return
  if (!onlyPrefix && dataOnly && !dataStep && !name.startsWith('Datenbasis')) return
  if (dataStep && !onlyPrefix && !S.dataPhase) return
  const start = Date.now()
  traceWorker('step-start', { name })
  try {
    if (dataStep && !onlyPrefix) {
      // Laengstes passendes Praefix (eindeutig): "Z1 admin US-Z1.6 ..." gehoert zu "Z1 admin US-Z1.6 ", nicht zu "Z1 admin ".
      const section = DATA_SECTIONS.find((candidate) => candidate.prefix === sectionPrefixFor(name, DATA_PREFIXES))
      noteWorkerSection(section.prefix)
      const group = section.group ?? section.prefix
      // Vorbereitung nur beim Wechsel des ABSCHNITTS (nicht bei jedem Schritt): sonst wird vor jedem Schritt das Netz zurueckgesetzt
      // und neu navigiert (Beleg: US-4.20 "Netz zurueck" startete nicht mehr dort, wo "Netz weg" endete).
      if (section !== S.activeDataSection) {
        const sameGroup = group === S.activeDataGroup
        S.activeDataSection = section
        S.activeDataGroup = group
        await S.prepareDataSection(section, sameGroup)
      }
    }
    const detail = await action()
    const entry = { name, ok: true, ms: Date.now() - start }
    completed.push(entry)
    console.log(`OK   ${name} (${entry.ms} ms)${detail ? ` — ${detail}` : ''}`)
    traceWorker('step-end', { name, ok: true })
    if (PRETEST_STEPS.includes(name) && name === PRETEST_STEPS.at(-1)) S.inLoginPretest = false
  } catch (error) {
    traceWorker('step-error', { name })
    const reason = safeDiagnosticText(error?.message ?? error, 220)
    try {
      if (await evaluate(`!!document.querySelector('dialog[open]')`)) {
        await pressEscape()
        await waitExpression(`!document.querySelector('dialog[open]')`, 'Offenen Dialog nach fehlgeschlagenem Schritt schließen')
      }
    } catch (closeError) {
      console.log(`HINWEIS Offener Dialog nach Schrittfehler konnte nicht geschlossen werden: ${safeDiagnosticText(closeError?.message ?? closeError, 160)}`)
    }
    const diagnostic = await failureDiagnostic()
    const entry = { name, ok: false, ms: Date.now() - start, reason: `${reason} — ${diagnostic}` }
    completed.push(entry)
    console.log(`FAIL ${name} (${entry.ms} ms) — ${entry.reason}`)
    traceWorker('step-end', { name, ok: false })
    if (S.inLoginPretest) throw new LoginPretestError()
    if (S.browserDead) throw new BrowserDeadError()
  }
}

export class LoginPretestError extends Error { constructor() { super('Vortest Erstanmeldung fehlgeschlagen') } }

export function printResults() {
  const phaseOf = (name) => PRETEST_STEPS.includes(name) ? 'Vortest'
    : name.startsWith('Datenbasis') ? 'Datenbasis'
      : DATA_PREFIXES.some((prefix) => name.startsWith(prefix)) ? 'Datenabschnitte' : undefined
  for (const label of ['Vortest', 'Datenbasis', 'Datenabschnitte']) {
    const phase = completed.filter((entry) => phaseOf(entry.name) === label)
    if (phase.length && !onlyPrefix) console.log(`PHASE ${label}: ${phase.filter((entry) => entry.ok).length}/${phase.length} OK, ${Math.round(phase.reduce((sum, entry) => sum + entry.ms, 0) / 1000)} s`)
  }
  if (workerSections) {
    // Worker: ein zugeteilter Abschnitt ohne einen einzigen ausgefuehrten Schritt waere ein stilles Auslassen (falsches Praefix, Abbruch).
    for (const prefix of workerSections) {
      if (workerRanSections.has(prefix)) continue
      const entry = { name: `Worker ${workerName}: Abschnitt ohne ausgefuehrte Schritte: ${prefix.trim()}`, ok: false, ms: 0 }
      completed.push(entry)
      console.log(`FAIL ${entry.name}`)
    }
  }
  const failed = completed.filter((entry) => !entry.ok)
  console.log(`Ergebnis: ${completed.length - failed.length}/${completed.length} Schritte OK; Laufzeit ${completed.reduce((sum, entry) => sum + entry.ms, 0)} ms.`)
  if (workerSections) {
    // Maschinenlesbare Abschlusszeile fuer den Konsolidierer (Teil B); die Zeile "Ergebnis:" oben bleibt wie im seriellen Lauf.
    console.log(`WORKER ${workerName}: ${completed.length - failed.length}/${completed.length} Schritte OK; Abschnitte ${workerRanSections.size}/${workerSections.size}; Laufzeit ${completed.reduce((sum, entry) => sum + entry.ms, 0)} ms; Exit ${failed.length ? 1 : 0}`)
  }
  if (failed.length) process.exitCode = 1
}

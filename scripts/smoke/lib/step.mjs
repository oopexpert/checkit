import { DATA_PREFIXES, onlyPrefix, legacyOnly, dataOnly, deferredDataSteps, DATA_SECTIONS, PRETEST_STEPS } from './config.mjs'
import { S } from './state.mjs'
import { completed, safeDiagnosticText, evaluate, waitExpression, BrowserDeadError } from './browser.mjs'
import { pressEscape, failureDiagnostic } from './ui.mjs'

export async function require(condition, reason) {
  if (!condition) throw new Error(reason)
}

export async function step(name, action, releaseDataStep = false) {
  if (name === 'US-2.9 Leerzustand Mandantenliste' && (onlyPrefix || dataOnly || legacyOnly)) return
  if (name.startsWith('US-4.5 ') || name.startsWith('US-4.6 ')) {
    if (!releaseDataStep) return
  }
  const dataStep = DATA_PREFIXES.some((prefix) => name.startsWith(prefix))
  if (onlyPrefix && !name.startsWith(onlyPrefix)) return
  if (!onlyPrefix) {
    if (legacyOnly && (dataStep || name.startsWith('Datenbasis'))) return
    if (dataOnly && !dataStep && !name.startsWith('Datenbasis')) return
    if (dataStep && !S.dataPhase) {
      deferredDataSteps.push(() => step(name, action, releaseDataStep))
      return
    }
  }
  const start = Date.now()
  try {
    if (dataStep && !onlyPrefix) {
      const section = DATA_SECTIONS.find((candidate) => name.startsWith(candidate.prefix))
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
    if (PRETEST_STEPS.includes(name) && name === PRETEST_STEPS.at(-1)) S.inLoginPretest = false
  } catch (error) {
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
    if (S.inLoginPretest) throw new LoginPretestError()
    if (S.browserDead) throw new BrowserDeadError()
  }
}

export class LoginPretestError extends Error { constructor() { super('Vortest Erstanmeldung fehlgeschlagen') } }

export function printResults() {
  const phaseOf = (name) => PRETEST_STEPS.includes(name) ? 'Vortest'
    : name.startsWith('Datenbasis') ? 'Datenbasis'
      : DATA_PREFIXES.some((prefix) => name.startsWith(prefix)) ? 'Datenabschnitte' : 'Altlauf'
  for (const label of ['Vortest', 'Altlauf', 'Datenbasis', 'Datenabschnitte']) {
    const phase = completed.filter((entry) => phaseOf(entry.name) === label)
    if (phase.length && !onlyPrefix) console.log(`PHASE ${label}: ${phase.filter((entry) => entry.ok).length}/${phase.length} OK, ${Math.round(phase.reduce((sum, entry) => sum + entry.ms, 0) / 1000)} s`)
  }
  const failed = completed.filter((entry) => !entry.ok)
  console.log(`Ergebnis: ${completed.length - failed.length}/${completed.length} Schritte OK; Laufzeit ${completed.reduce((sum, entry) => sum + entry.ms, 0)} ms.`)
  if (failed.length) process.exitCode = 1
}

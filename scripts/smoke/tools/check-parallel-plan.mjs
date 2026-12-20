// Prueft die Aufteilung der Datenabschnitte auf parallele Worker (lib/parallel.mjs) gegen den Code. Aufruf wie check-prefixes.mjs:
//   node scripts/smoke/tools/check-parallel-plan.mjs        (Exit 1 bei Verstoessen; letzte Zeile "Parallelplan-Verstoesse: n")
// Geprueft wird fuer n = 1, 2, 3, 4, 6 (Gewicht: Schrittzahl und, falls vorhanden, lib/parallel-durations.json):
//   (a) jedes Praefix aus DATA_SECTIONS genau einmal zugeordnet, (b) jede Kette komplett in EINEM Worker (ordered: in der Reihenfolge der
//   letzten Schritte im Lauf), (c) Reihenfolge je Worker = Aufrufreihenfolge in smoke.mjs, (d) n = 1 ergibt exakt die serielle Reihenfolge.
// Die Aufrufreihenfolge wird hier unabhaengig aus smoke.mjs und sections/*.mjs abgeleitet (step()-Namen im Quelltext, laengstes Praefix).
import { existsSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHAINS, SERIAL_ORDER, STEP_COUNTS, loadDurationsFile, planWorkers, sectionPrefixFor } from '../lib/parallel.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const violations = []
const violate = (message) => violations.push(message)
let checks = 0
const check = (condition, message) => { checks++; if (!condition) violate(message) }

const config = await readFile(join(root, 'lib/config.mjs'), 'utf8')
const dataPrefixes = [...config.matchAll(/prefix:\s*'([^']+)'/g)].map((match) => match[1])

// step() verwirft diesen Schritt unabhaengig vom Lauf (lib/step.mjs, Sonderfall US-4.5): er zaehlt nicht mit.
const SKIPPED_BY_STEP = (name) => name.startsWith('US-4.5 ') && name !== 'US-4.5 freigegebenes Profil bleibt auf derselben Seite unl\u00f6schbar'

// Statische Ableitung der Aufrufreihenfolge: smoke.mjs ruft run-Funktionen in Reihenfolge auf; je Funktion die step()-Namen im Quelltext.
const smoke = await readFile(join(root, 'smoke.mjs'), 'utf8')
const imports = new Map()
for (const match of smoke.matchAll(/import\s*\{([^}]+)\}\s*from\s*'\.\/sections\/([^']+)'/g)) {
  for (const part of match[1].split(',')) {
    const text = part.trim()
    if (!text) continue
    const [name, alias] = text.split(/\s+as\s+/)
    imports.set((alias ?? name).trim(), { file: match[2], name: name.trim() })
  }
}
const sectionFiles = new Set((await readdir(join(root, 'sections'))).filter((name) => name.endsWith('.mjs')))
const steps = [] // { prefix, name } in Aufrufreihenfolge
for (const call of [...smoke.matchAll(/await\s+(run\w*)\(ctx\)/g)].map((match) => match[1])) {
  const imported = imports.get(call)
  if (!imported || imported.file === 'vortest.mjs' || imported.file === 'datenbasis.mjs') continue
  if (!sectionFiles.has(imported.file)) { violate(`smoke.mjs ruft ${call} aus unbekannter Datei ${imported.file}`); continue }
  const source = await readFile(join(root, 'sections', imported.file), 'utf8')
  const start = source.search(new RegExp(`export async function ${imported.name}\\(`))
  if (start < 0) { violate(`${imported.file}: Funktion ${imported.name} nicht gefunden`); continue }
  const rest = source.slice(start + 10)
  const next = rest.search(/export async function /)
  const body = source.slice(start, next < 0 ? source.length : start + 10 + next)
  const stepPrefix = source.match(/const P = '([^']*)'/)?.[1] ?? ''
  for (const match of body.matchAll(/\bstep\((?:'([^']*)'|`([^`]*)`)/g)) {
    const name = (match[1] ?? match[2]).replace('${P}', stepPrefix)
    if (SKIPPED_BY_STEP(name)) continue
    const prefix = sectionPrefixFor(name, dataPrefixes)
    if (prefix === undefined) continue // Vortest-/Phasenschritt (check-prefixes.mjs prueft die Praefixe)
    steps.push({ prefix, name })
  }
}
const staticOrder = []
const staticCounts = new Map()
const lastIndex = new Map()
steps.forEach(({ prefix }, index) => {
  if (!staticOrder.includes(prefix)) staticOrder.push(prefix)
  staticCounts.set(prefix, (staticCounts.get(prefix) ?? 0) + 1)
  lastIndex.set(prefix, index)
})

// Grundlagen: SERIAL_ORDER, STEP_COUNTS und DATA_SECTIONS gehoeren zusammen.
check(new Set(dataPrefixes).size === dataPrefixes.length, 'DATA_SECTIONS enthaelt ein Praefix doppelt')
check(new Set(SERIAL_ORDER).size === SERIAL_ORDER.length, 'SERIAL_ORDER enthaelt ein Praefix doppelt')
for (const prefix of dataPrefixes) check(SERIAL_ORDER.includes(prefix), `SERIAL_ORDER fehlt: ${JSON.stringify(prefix)}`)
for (const prefix of SERIAL_ORDER) check(dataPrefixes.includes(prefix), `SERIAL_ORDER kennt Praefix nicht aus DATA_SECTIONS: ${JSON.stringify(prefix)}`)
check(JSON.stringify(SERIAL_ORDER) === JSON.stringify(staticOrder),
  `SERIAL_ORDER weicht von der Aufrufreihenfolge in smoke.mjs ab (erste Abweichung: ${JSON.stringify(SERIAL_ORDER.find((prefix, index) => prefix !== staticOrder[index]))} / ${JSON.stringify(staticOrder.find((prefix, index) => prefix !== SERIAL_ORDER[index]))})`)
for (const prefix of staticOrder) check(STEP_COUNTS[prefix] === staticCounts.get(prefix), `STEP_COUNTS ${JSON.stringify(prefix)}: ${STEP_COUNTS[prefix]} statt ${staticCounts.get(prefix)} Schritten im Quelltext`)
for (const prefix of Object.keys(STEP_COUNTS)) check(SERIAL_ORDER.includes(prefix), `STEP_COUNTS kennt Praefix nicht: ${JSON.stringify(prefix)}`)

// Ketten: bekannte Praefixe, hoechstens eine Kette je Praefix, bei ordered: Reihenfolge der letzten Schritte im Lauf.
const inChain = new Map()
for (const [name, chain] of Object.entries(CHAINS)) {
  check(chain.prefixes.length >= 2, `Kette ${name} hat weniger als zwei Praefixe`)
  check(Boolean(chain.reason) && chain.evidence?.length > 0, `Kette ${name} ohne Begruendung/Beleg`)
  for (const prefix of chain.prefixes) {
    check(SERIAL_ORDER.includes(prefix), `Kette ${name}: unbekanntes Praefix ${JSON.stringify(prefix)}`)
    check(!inChain.has(prefix), `Praefix ${JSON.stringify(prefix)} steht in den Ketten ${inChain.get(prefix)} und ${name}`)
    inChain.set(prefix, name)
  }
  if (chain.ordered) {
    const indexes = chain.prefixes.map((prefix) => lastIndex.get(prefix) ?? -1)
    check(indexes.every((index, position) => index >= 0 && (position === 0 || index > indexes[position - 1])),
      `Kette ${name}: Reihenfolge entspricht nicht der Reihenfolge der letzten Schritte im Lauf (${chain.prefixes.map((prefix, position) => `${prefix.trim()}@${indexes[position]}`).join(' < ')})`)
  }
}

// Aufteilung fuer n = 1, 2, 3, 4, 6 mit Schrittzahl und (falls vorhanden) gespeicherten Dauern.
const weightSets = [['Schrittzahl', STEP_COUNTS]]
const durationsFile = join(root, 'lib', 'parallel-durations.json')
if (existsSync(durationsFile)) {
  const durations = loadDurationsFile(durationsFile)
  for (const prefix of Object.keys(durations)) check(SERIAL_ORDER.includes(prefix), `parallel-durations.json kennt Praefix nicht: ${JSON.stringify(prefix)}`)
  weightSets.push(['Dauer', durations])
}
const ALL_STEPS = steps.length
for (const [label, weights] of weightSets) {
  for (const n of [1, 2, 3, 4, 6]) {
    const tag = `n=${n}, ${label}`
    const plan = planWorkers(n, weights)
    check(JSON.stringify(plan) === JSON.stringify(planWorkers(n, weights)), `${tag}: Aufteilung nicht deterministisch`)
    check(plan.length === n, `${tag}: ${plan.length} Listen statt ${n}`)
    // (a) jedes Praefix genau einmal
    const seen = new Map()
    plan.forEach((list, worker) => list.forEach((prefix) => { seen.set(prefix, [...(seen.get(prefix) ?? []), worker]) }))
    for (const prefix of dataPrefixes) {
      const workers = seen.get(prefix) ?? []
      if (workers.length !== 1) violate(`${tag}: Praefix ${workers.length === 0 ? 'fehlt' : 'mehrfach zugeordnet'}: ${JSON.stringify(prefix)} (Worker ${workers.join(', ') || '-'})`)
    }
    for (const prefix of seen.keys()) check(dataPrefixes.includes(prefix), `${tag}: unbekanntes Praefix zugeordnet: ${JSON.stringify(prefix)}`)
    // (b) Ketten unteilbar
    for (const [name, chain] of Object.entries(CHAINS)) {
      const workers = chain.prefixes.map((prefix) => (seen.get(prefix) ?? [-1])[0])
      check(new Set(workers).size === 1, `${tag}: Kette ${name} zerrissen: ${chain.prefixes.map((prefix, index) => `${prefix.trim()}=W${workers[index]}`).join(', ')}`)
    }
    // (c) Reihenfolge = Aufrufreihenfolge (Teilfolge der statischen Reihenfolge)
    plan.forEach((list, worker) => {
      const expected = staticOrder.filter((prefix) => list.includes(prefix))
      check(JSON.stringify(list) === JSON.stringify(expected), `${tag}: Reihenfolge in Worker ${worker} weicht von smoke.mjs ab`)
    })
    // (d) n = 1: exakt der serielle Lauf
    if (n === 1) check(JSON.stringify(plan[0]) === JSON.stringify(staticOrder), `${tag}: n=1 ergibt nicht die serielle Reihenfolge`)
    // Schrittmenge: jeder Schritt des seriellen Laufs landet in genau einem Worker
    const stepsPerWorker = plan.map((list) => steps.filter((step) => list.includes(step.prefix)).length)
    check(stepsPerWorker.reduce((sum, count) => sum + count, 0) === ALL_STEPS, `${tag}: Schrittsumme ${stepsPerWorker.reduce((sum, count) => sum + count, 0)} statt ${ALL_STEPS}`)
    const load = plan.map((list) => list.reduce((sum, prefix) => sum + (weights[prefix] ?? 0), 0))
    console.log(`n=${n} (${label}): Praefixe je Worker ${plan.map((list) => list.length).join('/')}; Schritte ${stepsPerWorker.join('/')}; Last ${load.map((value) => Math.round(value)).join('/')}`)
  }
}

console.log(`Parallelplan: ${dataPrefixes.length} Praefixe, ${steps.length} Schritte im Quelltext, ${Object.keys(CHAINS).length} Ketten, ${checks} Pruefungen`)
for (const violation of violations) console.log(`VERSTOSS ${violation}`)
console.log(`Parallelplan-Verstoesse: ${violations.length}`)
if (violations.length) process.exitCode = 1

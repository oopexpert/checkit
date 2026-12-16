// Prueft: jeder step()-Name in scripts/smoke/sections/*.mjs beginnt mit einem Praefix aus DATA_SECTIONS (lib/config.mjs) oder steht in PRETEST_STEPS.
// Sonst laeuft der Schritt im Volllauf ohne passende Anmeldung. Aufruf: node scripts/smoke/tools/check-prefixes.mjs (Exit 1 bei Verstoessen).
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const config = await readFile(join(root, 'lib/config.mjs'), 'utf8')
const prefixes = [...config.matchAll(/prefix:\s*'([^']+)'/g)].map((match) => match[1])
const pretest = [...config.matchAll(/^\s*'([^']+)',?\s*$/gm)].map((match) => match[1])
const violations = []
for (const file of (await readdir(join(root, 'sections'))).filter((name) => name.endsWith('.mjs'))) {
  const source = await readFile(join(root, 'sections', file), 'utf8')
  for (const match of source.matchAll(/\bstep\('([^']+)'/g)) {
    const name = match[1]
    if (name.startsWith('Datenbasis:')) continue // Phasensteuerung, kein Abschnittsschritt
    if (!prefixes.some((prefix) => name.startsWith(prefix)) && !pretest.includes(name)) violations.push(`${file}: ${name}`)
  }
}
console.log(`Praefix-Verstoesse: ${violations.length}`)
for (const violation of violations) console.log(violation)
if (violations.length) process.exitCode = 1
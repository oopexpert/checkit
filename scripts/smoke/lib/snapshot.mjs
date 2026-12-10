// Datenbankabzug fuer die Datenbasis (gleiche Logik wie createSnapshot() in smoke.mjs):
// pg_dump im DB-Container, Datei per docker cp (keine Pipe wegen Binaerdaten), Metadaten ohne Passwoerter.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

function docker(...args) {
  return execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })
}

/**
 * @param {{container:string, dir:string, name:string, accounts:object, demoClient:string, zustand:string, repoRoot?:string}} options
 * @returns {string} Kurzbeschreibung fuer die Ausgabe
 */
export function createSnapshot({ container, dir, name, accounts, demoClient, zustand, repoRoot }) {
  const target = resolve(dir)
  mkdirSync(target, { recursive: true })
  const remote = `/tmp/${name}.dump`
  docker('exec', container, 'sh', '-c', `pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f ${remote}`)
  docker('cp', `${container}:${remote}`, join(target, `${name}.dump`))
  docker('exec', container, 'rm', '-f', remote)
  const flywayVersion = docker('exec', container, 'sh', '-c',
    'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1"').trim()
  let commit = 'unbekannt'
  let uncommittedChanges = null
  try {
    const options = { encoding: 'utf8', cwd: repoRoot, timeout: 20000 }
    commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], options).trim()
    uncommittedChanges = execFileSync('git', ['status', '--porcelain'], options).trim().length > 0
  } catch { /* ohne Git-Arbeitskopie nur ohne Commit-Angabe */ }
  writeFileSync(join(target, `${name}.json`), JSON.stringify({
    name,
    createdAt: new Date().toISOString(),
    commit,
    uncommittedChanges,
    flywayVersion,
    accounts,
    demoClient,
    zustand,
  }, null, 2) + '\n', 'utf8')
  return `${name}.dump, Flyway-Stand ${flywayVersion}, Commit ${commit}`
}

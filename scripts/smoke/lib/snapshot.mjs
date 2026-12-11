// Datenbankabzug fuer die Datenbasis (gleiche Logik wie createSnapshot() in smoke.mjs):
// pg_dump im DB-Container, Datei per docker cp (keine Pipe wegen Binaerdaten), Metadaten ohne Passwoerter.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'

const sourceFiles = ['scripts/smoke/dataset.mjs', 'scripts/smoke/seed.mjs', 'scripts/smoke/seed-accounts.json']

function datasetModuleFiles(repoRoot) {
  return readdirSync(join(repoRoot, 'scripts/smoke/dataset'))
    .filter((name) => name.endsWith('.mjs'))
    .sort()
    .map((name) => `scripts/smoke/dataset/${name}`)
}

export function datasetHash(repoRoot) {
  const hash = createHash('sha256')
  for (const relativePath of [...sourceFiles, ...datasetModuleFiles(repoRoot)]) {
    hash.update(relativePath)
    hash.update('\0')
    hash.update(readFileSync(join(repoRoot, relativePath)))
    hash.update('\0')
  }
  return hash.digest('hex')
}

function codeFlywayVersion(repoRoot) {
  const migrationDir = join(repoRoot, 'backend/src/main/resources/db/migration')
  const names = readdirSync(migrationDir)
  const versions = names.map((name) => /^V(\d+)__.+\.sql$/.exec(name)?.[1]).filter(Boolean).map(Number)
  if (!versions.length) throw new Error(`Keine Flyway-Migrationen in ${migrationDir}`)
  return Math.max(...versions)
}

export function validateSnapshot({ dir, name, repoRoot }) {
  const metadataPath = join(resolve(dir), `${name}.json`)
  const dumpPath = join(resolve(dir), `${name}.dump`)
  if (!existsSync(metadataPath) || !existsSync(dumpPath)) return { valid: false, reason: 'Abzug oder Metadaten fehlen' }
  let metadata
  try { metadata = JSON.parse(readFileSync(metadataPath, 'utf8')) } catch { return { valid: false, reason: 'Metadaten sind ungueltig' } }
  if (metadata.datasetHash !== datasetHash(repoRoot)) return { valid: false, reason: 'datasetHash stimmt nicht' }
  const snapshotVersion = Number(metadata.flywayVersion)
  const currentVersion = codeFlywayVersion(repoRoot)
  if (!Number.isInteger(snapshotVersion) || snapshotVersion < 1 || snapshotVersion > currentVersion) {
    return { valid: false, reason: `Flyway-Stand ${metadata.flywayVersion ?? 'unbekannt'} ist ungueltig (Code-Stand ${currentVersion})` }
  }
  return { valid: true, reason: `Hash stimmt, Flyway V${snapshotVersion} <= Code V${currentVersion}`, metadata }
}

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
    datasetHash: datasetHash(repoRoot),
    accounts,
    demoClient,
    zustand,
  }, null, 2) + '\n', 'utf8')
  return `${name}.dump, Flyway-Stand ${flywayVersion}, Commit ${commit}`
}

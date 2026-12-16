import { execFileSync } from 'node:child_process'
import { composeProject, baseUrl, seed, onlyPrefix, SMOKE_DIR } from './config.mjs'
import { join } from 'node:path'
import { navigateDirect, fill, click } from './ui.mjs'
import { waitExpression } from './browser.mjs'
import { S } from './state.mjs'

export function docker(...dockerArgs) {
  return execFileSync('docker', dockerArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })
}

export function restoreBasisSnapshot(name) {
  const db = `${composeProject}-db-1`
  const backend = `${composeProject}-backend-1`
  const dump = join(SMOKE_DIR, 'snapshots', `${name}.dump`)
  docker('compose', '-p', composeProject, 'stop', 'backend')
  let restoreError
  try {
    docker('cp', dump, `${db}:/tmp/checkit-basis.dump`)
    docker('exec', db, 'sh', '-c', 'dropdb --if-exists --force -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB" && pg_restore --clean --if-exists --no-owner --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB" /tmp/checkit-basis.dump')
    docker('exec', db, 'rm', '-f', '/tmp/checkit-basis.dump')
  } catch (error) { restoreError = error }
  finally {
    try { docker('compose', '-p', composeProject, 'start', 'backend') } catch (error) { restoreError ??= error }
  }
  if (restoreError) throw new Error(`Abzug ${name} konnte nicht eingespielt werden: ${String(restoreError.stderr ?? restoreError.message).slice(0, 400)}`)
  const deadline = Date.now() + 120000
  while (Date.now() < deadline) {
    try {
      execFileSync('node', ['-e', `fetch(${JSON.stringify(`${baseUrl}/api/health`)}).then(r=>{process.exitCode=r.status===200?0:1}).catch(()=>{process.exitCode=1})`], { stdio: 'ignore', timeout: 5000 })
      return `Abzug ${name} eingespielt; ${backend} bereit`
    } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000) }
  }
  throw new Error(`Backend ${backend} nach Abzugseinspielen nicht innerhalb von 120 s gesund`)
}

export async function loginForPartialRun(account) {
  await navigateDirect(`${baseUrl}/login`)
  await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Teilausfuehrung')
  if (account === 'none') {
    S.loggedIn = false
    console.log(`Teilausfuehrung: Start ohne Anmeldung, nur Schritte mit Praefix "${onlyPrefix}"`)
    return
  }
  await fill('#username', seed[account].username)
  await fill('#password', seed[account].password)
  await click(`document.querySelector('button[type=submit]')`, `${seed[account].username} fuer Teilausfuehrung anmelden`)
  await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(seed[account].username)})`, `${seed[account].username} angemeldet`)
  S.loggedIn = true
  console.log(`Teilausfuehrung: angemeldet als ${seed[account].username}, nur Schritte mit Praefix "${onlyPrefix}"`)
}

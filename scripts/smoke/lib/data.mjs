import { execFileSync } from 'node:child_process'
import { composeProject, baseUrl, snapshotDir, snapshotName, seed, demoClientName, onlyPrefix, newPassword, demoInspectorName, SMOKE_DIR } from './config.mjs'
import { join, resolve } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { datasetHash } from './snapshot.mjs'
import { navigateDirect, fill, click, leaveUnsavedCreateForm, clickText } from './ui.mjs'
import { waitExpression, evaluate } from './browser.mjs'
import { S } from './state.mjs'
import { logout, deleteClientAsAdministrator } from './auth.mjs'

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

export function createSnapshot() {
  const db = `${composeProject}-db-1`
  const dir = resolve(snapshotDir)
  mkdirSync(dir, { recursive: true })
  const remote = `/tmp/${snapshotName}.dump`
  docker('exec', db, 'sh', '-c', `pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f ${remote}`)
  docker('cp', `${db}:${remote}`, join(dir, `${snapshotName}.dump`))
  docker('exec', db, 'rm', '-f', remote)
  const flywayVersion = docker('exec', db, 'sh', '-c', `psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1"`).trim()
  let commit = 'unbekannt'
  let uncommittedChanges = null
  try {
    commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
    uncommittedChanges = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim().length > 0
  } catch { /* ohne Git-Arbeitskopie nur ohne Commit-Angabe */ }
  writeFileSync(join(dir, `${snapshotName}.json`), JSON.stringify({
    name: snapshotName,
    createdAt: new Date().toISOString(),
    commit,
    uncommittedChanges,
    flywayVersion,
    datasetHash: datasetHash(resolve(SMOKE_DIR, '..', '..')),
    accounts: { admin: seed.admin.username, manager: seed.anna.username, inspector: seed.ben.username },
    demoClient: demoClientName,
    zustand: 'Abzug unmittelbar vor "Aufräumen und Mandant löschen": Klinik Nord mit anna, ben, Sanitär, Sauberkeit und WC; Passwörter siehe seed-accounts.json',
  }, null, 2) + '\n', 'utf8')
  return `${snapshotName}.dump, Flyway-Stand ${flywayVersion}, Commit ${commit}`
}

export async function loginForPartialRun(account) {
  await navigateDirect(`${baseUrl}/login`)
  await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Teilausfuehrung')
  await fill('#username', seed[account].username)
  await fill('#password', seed[account].password)
  await click(`document.querySelector('button[type=submit]')`, `${seed[account].username} fuer Teilausfuehrung anmelden`)
  await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(seed[account].username)})`, `${seed[account].username} angemeldet`)
  S.loggedIn = true
  console.log(`Teilausfuehrung: angemeldet als ${seed[account].username}, nur Schritte mit Praefix "${onlyPrefix}"`)
}

export async function attemptCleanup() {
  if (onlyPrefix) return // Teilausfuehrung gegen einen eingespielten Abzug: nichts aufraeumen
  if (!S.socket || S.socket.readyState !== WebSocket.OPEN) return
  try {
    await leaveUnsavedCreateForm()
    if (S.demoClientCreated) {
      try {
        if (!S.loggedIn || !await evaluate(`document.querySelector('.app-account')?.innerText.includes('security_admin')`)) {
          if (S.loggedIn) {
            await logout('Für Mandantenbereinigung abmelden')
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
            S.loggedIn = false
          } else {
            await navigateDirect(`${baseUrl}/login`)
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
          }
          await fill('#username', 'security_admin'); await fill('#password', newPassword)
          await click(`document.querySelector('button[type=submit]')`, 'Administrator für Mandantenbereinigung anmelden')
          await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Mandantenbereinigung angemeldet')
          S.loggedIn = true
        }
        if (!S.loggedIn || !await evaluate(`document.querySelector('.app-account')?.innerText.includes('security_admin')`)) {
          if (S.loggedIn) {
            await logout('Für Mandantenbereinigung abmelden')
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
            S.loggedIn = false
          } else {
            await navigateDirect(`${baseUrl}/login`)
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
          }
          await fill('#username', 'security_admin'); await fill('#password', newPassword)
          await click(`document.querySelector('button[type=submit]')`, 'Administrator für Mandantenbereinigung anmelden')
          await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Mandantenbereinigung angemeldet')
          S.loggedIn = true
        }
        const status = await deleteClientAsAdministrator(demoClientName, 'Demo-Mandant bereinigen')
        if (status === 204 || status === 404) S.demoClientCreated = false
      } catch { /* Bereinigung darf einen bereits fehlgeschlagenen Lauf nicht zusaetzlich rot machen */ }
    }
  if (S.profileHelperClientCreated) {
      try {
        if (S.loggedIn) {
          await logout('Für Prüfprofil-Hilfsmandantbereinigung abmelden')
          await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Prüfprofil-Hilfsmandantbereinigung')
          S.loggedIn = false
        } else {
          await navigateDirect(`${baseUrl}/login`)
          await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Prüfprofil-Hilfsmandantbereinigung')
        }
        const removed = await deleteClientAsAdministrator(S.profileHelperClientName, 'Prüfprofil-Hilfsmandant bereinigen')
        S.profileHelperClientCreated = false
      } catch (error) {
        console.error(`HINWEIS Bereinigung des Prüfprofil-Hilfsmandanten fehlgeschlagen: ${String(error?.message ?? error).slice(0, 160)}`)
      }
    }
    if (!S.loggedIn) {
      await navigateDirect(`${baseUrl}/login`)
      await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratorlogin zur Benutzerbereinigung')
      await fill('#username', 'security_admin'); await fill('#password', newPassword)
      await click(`document.querySelector('button[type=submit]')`, 'Administrator zur Benutzerbereinigung anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator zur Benutzerbereinigung angemeldet')
      S.loggedIn = true
    }
  const cleanupUsers = [
      ...(S.userCreated && S.userName ? [{ username: S.userName, markDeleted: () => { S.userCreated  = false } }] : []),
      ...(S.secondManagerCreated && S.secondManagerName ? [{ username: S.secondManagerName, markDeleted: () => { S.secondManagerCreated  = false } }] : []),
      ...(S.deletionManagerCreated && S.deletionManagerName ? [{ username: S.deletionManagerName, markDeleted: () => { S.deletionManagerCreated  = false } }] : []),
      ...(S.deletionOtherManagerCreated && S.deletionOtherManagerName ? [{ username: S.deletionOtherManagerName, markDeleted: () => { S.deletionOtherManagerCreated  = false } }] : []),
      ...(S.demoBenCreated ? [{ username: demoInspectorName, markDeleted: () => { S.demoBenCreated  = false } }] : []),
    ]
    for (const user of cleanupUsers) {
      if (await evaluate(`location.pathname !== '/users'`)) {
        await clickText('nav a', 'Benutzer')
      }
      await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste zur Bereinigung')
      const exists = await evaluate(`[...document.querySelectorAll('tbody tr')].some((row)=>row.textContent.includes(${JSON.stringify(user.username)}))`)
      if (!exists) { user.markDeleted(); continue }
      await clickText('table a', user.username, 'Testbenutzer-Detail zur Bereinigung')
      await waitExpression(`location.pathname === ${JSON.stringify(`/users/${user.username}`)} && !!document.querySelector('h1')`, 'Testbenutzer-Detail zum Aufraeumen')
      await waitExpression(`[...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Benutzer löschen')`, `Loeschaktion fuer ${user.username} sichtbar`)
      await clickText('button', 'Benutzer löschen')
      await waitExpression(`!!document.querySelector('dialog[open]')`, 'Loeschdialog zur Bereinigung')
      await clickText('dialog[open] button', 'Benutzer löschen', 'Benutzerloeschung')
      await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Rueckkehr zur Benutzerliste')
      user.markDeleted()
    }
  } catch (error) {
    console.error(`HINWEIS Bereinigung des Testbenutzers fehlgeschlagen: ${String(error?.message ?? error).slice(0, 160)}`)
  }
}

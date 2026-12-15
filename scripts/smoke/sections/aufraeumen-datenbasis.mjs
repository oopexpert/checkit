export async function run(ctx) {
  const { step, navigateDirect, baseUrl, waitExpression, fill, click, evaluate, require, focusDescription, send, pageState, newPassword, userName, leaveUnsavedCreateForm, clickText, S,
    logout, dataOnly, basisRestored, argument, execFileSync, join, resolve, validateSnapshot, basisName, restoreBasisSnapshot,
    composeProject, adminChanged, restoreWindowViewport, seed, loginForPartialRun, deferredDataSteps, completed } = ctx

  await step('Doppelter Name -> verstaendliche Meldung', async () => {
    await clickText('a,button', 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular fuer doppelten Namen')
    await fill('#new-username', S.userName )
    await fill('#initial-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`!!document.querySelector('#username-error')`, 'Meldung fuer doppelten Namen')
    const text = await evaluate(`document.querySelector('#username-error').textContent.trim()`)
    await require(/bereits vergeben/i.test(text), `Meldung erklaert den doppelten Namen nicht: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#new-username')`), 'Fokus nicht auf fehlerhaftem Anmeldenamen')
    return text
  })

  await step('Detail und Passwort-Reset -> Statusmeldung, Fokus bleibt ausserhalb body', async () => {
    await leaveUnsavedCreateForm()
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste fuer Detail')
    await clickText('table a', S.userName , 'Testbenutzer-Detail')
    await waitExpression(`location.pathname === ${JSON.stringify(`/users/${S.userName }`)} && !!document.querySelector('h1')`, 'Benutzerdetail')
    await waitExpression(`!!document.querySelector('#reset-initial-password')`, 'Reset-Formular')
    await fill('#reset-initial-password', newPassword)
    await click(`document.querySelector('form button[type=submit]')`, 'Passwort zuruecksetzen')
    await waitExpression(`!!document.querySelector('.password-success')?.textContent.trim()`, 'Reset-Statusmeldung')
    const focus = await focusDescription()
    await require(focus !== 'body', 'Fokus nach Reset auf body verloren')
    return `Status=${await evaluate(`document.querySelector('.password-success').textContent.trim()`) }; Fokus=${focus}`
  })

  await step('Loeschdialog: sicherer Anfangsfokus, Escape schliesst, Bestaetigung loescht', async () => {
    await clickText('button', 'Benutzer löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Loeschdialog geoeffnet')
    const focus = await focusDescription()
    await require(focus.startsWith('button'), `Kein Button-Fokus im Dialog: ${focus}`)
    await require(await evaluate(`document.activeElement.textContent.trim() === 'Abbrechen'`), `Anfangsfokus nicht auf Abbrechen: ${focus}`)
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog schliesst mit Escape')
    await clickText('button', 'Benutzer löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Loeschdialog erneut geoeffnet')
    await clickText('dialog[open] button', 'Benutzer löschen', 'Loeschung bestaetigen')
    await waitExpression(`location.pathname === '/users' && !document.body.innerText.includes(${JSON.stringify(S.userName )})`, 'Testbenutzer geloescht')
    S.userCreated  = false
    return `Fokus vor Escape=${focus}; Escape und Bestaetigen OK`
  })

  await step('Eigenes Konto kann nicht geloescht werden', async () => {
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste zum eigenen Konto')
    await clickText('table a', 'security_admin', 'eigenes Benutzerdetail')
    await waitExpression(`location.pathname === '/users/security_admin' && !!document.querySelector('h1')`, 'eigenes Benutzerdetail')
    const hasDelete = await evaluate(`[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Benutzer löschen'))`)
    await require(!hasDelete, 'Loeschaktion fuer eigenes Konto wird angeboten')
    return 'Loeschaktion nicht angeboten'
  })

  await step('Abmelden -> Login; direkter Aufruf /users bleibt geschuetzt', async () => {
    await logout('Abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('input[type=password]')`, 'Login nach Abmelden')
    S.loggedIn  = false
    await send('Page.navigate', { url: `${baseUrl}/users` })
    await waitExpression(`location.pathname === '/login'`, 'geschuetzte Benutzerliste nach Abmelden')
    return await pageState()
  })

  await step('Anmeldung bewahrt geschuetzten Rueckkehrpfad mit Query und Fragment', async () => {
    const returnAddress = `${baseUrl}/users?x=1#y`
    await navigateDirect(returnAddress)
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer geschuetztes Rueckkehrziel')
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Erneut anmelden')
    await waitExpression(`location.pathname === '/users' && location.search === '?x=1' && location.hash === '#y' && !!document.querySelector('h1')`, 'Rueckkehr zu Pfad, Query und Fragment')
    const actualAddress = await evaluate(`location.pathname + location.search + location.hash`)
    await require(actualAddress === '/users?x=1#y', `Rueckkehradresse weicht ab: ${actualAddress}`)
    S.loggedIn  = true
    return actualAddress
  })


  // ---- Phase 2: Datenbasis einspielen oder bei ungueltigem Abzug per API erzeugen ----
  if (dataOnly && basisRestored) {
    await step('Datenbasis: eingespielten Abzug verifizieren', async () => {
      try {
        // Dev-Modus (ohne --compose-project): verify-dataset.mjs nutzt seinen Standard (Backend direkt, Port 38090); Docker-Stack: ueber baseUrl.
        const verifyArgs = argument('--compose-project') == null ? [] : ['--api', baseUrl]
        const output = execFileSync('node', [join(ctx.smokeDir, 'verify-dataset.mjs'), ...verifyArgs], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
        S.dataPhase  = true
        return output.trim().split(/\r?\n/).at(-1)
      } catch (error) {
        const tail = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split(/\r?\n/).slice(-5).join(' | ')
        throw new Error(`verify-dataset.mjs fehlgeschlagen: ${tail}`)
      }
    })
  } else {
    await step('Datenbasis: Abzug einspielen oder per Backend-API anlegen (seed.mjs)', async () => {
      const dir = join(ctx.smokeDir, 'snapshots')
      const root = resolve(ctx.smokeDir, '..', '..')
      // Docker-Stack (run-isolated.ps1 uebergibt immer --compose-project): gueltiger Abzug wird eingespielt, sonst Seed im Projektcontainer.
      // Dev-Modus (--data-only OHNE --compose-project, lokales Backend, Datenbank checkitdev-db-1): wie bisher immer der Seedweg;
      // ein Einspielen in <Standardprojekt>-db-1 wuerde dort den falschen Container treffen.
      const devData = dataOnly && argument('--compose-project') == null
      const snapshot = devData ? { valid: false, reason: 'Dev-Modus verwendet den Seedweg' } : validateSnapshot({ dir, name: basisName, repoRoot: root })
      if (snapshot.valid) {
        const detail = restoreBasisSnapshot(basisName)
        S.dataPhase  = true
        return detail
      }
      const seedArgs = [join(ctx.smokeDir, 'seed.mjs'), '--api', baseUrl, '--dump', basisName, '--container', devData ? 'checkitdev-db-1' : `${composeProject}-db-1`]
      if (!dataOnly || adminChanged) seedArgs.push('--admin-changed')
      try {
        const output = execFileSync('node', seedArgs, { encoding: 'utf8', timeout: 300000, stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
        S.dataPhase  = true
        return output.trim().split(/\r?\n/).at(-1)
      } catch (error) {
        const tail = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split(/\r?\n/).slice(-6).join(' | ')
        throw new Error(`seed.mjs fehlgeschlagen (Snapshot ${snapshot.reason}): ${tail}`.slice(0, 600))
      }
    })
  }

  S.prepareDataSection  = async (section, reuseLogin = false) => {
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined)
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}/`)
    // Auth-Zustand abwarten: sonst ist .app-account noch nicht gerendert und /login leitet spaeter auf / um (Beleg: Probelauf 2026-12-11)
    await waitExpression(`!!document.querySelector('.app-account')||(location.pathname==='/login'&&!!document.querySelector('#username'))`, `${section.prefix.trim()}: Startzustand Authentifizierung`)
    const alreadyLoggedIn = await evaluate(`!!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(seed[section.login].username)})`)
    if (reuseLogin && alreadyLoggedIn) {
      S.loggedIn  = true
      return
    }
    if (await evaluate(`!!document.querySelector('.app-account')`)) await logout(`${section.prefix.trim()}: Startzustand abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${section.prefix.trim()}: Startzustand Login`)
    S.loggedIn  = false
    await loginForPartialRun(section.login)
  }

  // Ist die Datenbasis nicht bereit (Schritt "Datenbasis" rot), duerfen die Datenschritte sich nicht erneut zurueckstellen:
  // step() haengt sie sonst wieder an diese Liste an und die Schleife laeuft endlos (Beleg 2026-12-11: Node-Prozess mit 3,4 GB).
  for (const runDataStep of deferredDataSteps.splice(0)) {
    if (!S.dataPhase ) { completed.push({ name: 'Datenabschnitte uebersprungen: Datenbasis nicht bereit', ok: false, ms: 0 }); console.log('FAIL Datenabschnitte uebersprungen: Datenbasis nicht bereit'); break }
    await runDataStep()
  }
}

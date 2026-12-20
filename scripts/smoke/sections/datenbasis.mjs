export async function run(ctx) {
  const { step, baseUrl, waitExpression, evaluate, dataOnly, basisRestored, argument, execFileSync, join, resolve,
    validateSnapshot, basisName, restoreBasisSnapshot, composeProject, adminChanged, seed, loginForPartialRun,
    S, completed, onlyPrefix, send, restoreWindowViewport, navigateDirect, logout, workerSections } = ctx

  if (workerSections) {
    // Worker (lib/worker.mjs): Der Starter hat die Datenbasis eingespielt und einmal verifiziert. verify-dataset.mjs meldet neu1 mit dem
    // Initialpasswort an und waere ab dem zweiten Prozess rot; deshalb hier keine Verifikation und kein Schritt, nur die Freigabe.
    S.dataPhase = true
  } else if (dataOnly && basisRestored) {
    await step('Datenbasis: eingespielten Abzug verifizieren', async () => {
      try {
        const verifyArgs = argument('--compose-project') == null ? [] : ['--api', baseUrl]
        const output = execFileSync('node', [join(ctx.smokeDir, 'verify-dataset.mjs'), ...verifyArgs], { encoding: 'utf8', timeout: Number(process.env.SMOKE_VERIFY_TIMEOUT_MS ?? 120000), stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
        S.dataPhase = true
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
      const devData = dataOnly && argument('--compose-project') == null
      const snapshot = devData ? { valid: false, reason: 'Dev-Modus verwendet den Seedweg' } : validateSnapshot({ dir, name: basisName, repoRoot: root })
      if (snapshot.valid) {
        const detail = restoreBasisSnapshot(basisName)
        S.dataPhase = true
        return detail
      }
      const seedArgs = [join(ctx.smokeDir, 'seed.mjs'), '--api', baseUrl, '--dump', basisName, '--container', devData ? 'checkitdev-db-1' : `${composeProject}-db-1`]
      if (!dataOnly || adminChanged) seedArgs.push('--admin-changed')
      try {
        const output = execFileSync('node', seedArgs, { encoding: 'utf8', timeout: 300000, stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
        S.dataPhase = true
        return output.trim().split(/\r?\n/).at(-1)
      } catch (error) {
        const tail = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split(/\r?\n/).slice(-6).join(' | ')
        throw new Error(`seed.mjs fehlgeschlagen (Snapshot ${snapshot.reason}): ${tail}`.slice(0, 600))
      }
    })
  }

  S.prepareDataSection = async (section, reuseLogin = false) => {
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined)
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`!!document.querySelector('.app-account')||(location.pathname==='/login'&&!!document.querySelector('#username'))`, `${section.prefix.trim()}: Startzustand Authentifizierung`)
    const alreadyLoggedIn = section.login !== 'none' && await evaluate(`!!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(seed[section.login].username)})`)
    if (section.login !== 'none' && reuseLogin && alreadyLoggedIn) {
      S.loggedIn = true
      return
    }
    if (await evaluate(`!!document.querySelector('.app-account')`)) await logout(`${section.prefix.trim()}: Startzustand abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${section.prefix.trim()}: Startzustand Login`)
    S.loggedIn = false
    if (section.login === 'none') return
    await loginForPartialRun(section.login)
  }

  if (!onlyPrefix && !S.dataPhase) {
    completed.push({ name: 'Datenabschnitte uebersprungen: Datenbasis nicht bereit', ok: false, ms: 0 })
    console.log('FAIL Datenabschnitte uebersprungen: Datenbasis nicht bereit')
  }

}

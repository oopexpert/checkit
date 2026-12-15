export async function run(ctx) {
  const { step, send, navigateDirect, baseUrl, waitExpression, evaluate, require, restoreWindowViewport,
    clickText, click, foreignClientName, managerPagePath, pageState, logout, fill, newPassword, S, K } = ctx

  await step('US-2.17 Kategorienseite bei 320 px ohne Seitenscroll', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${K.categoriesPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kategorienliste: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
      await require(await evaluate(`[...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.toLowerCase().includes(${JSON.stringify(K.categoryName.toLowerCase())}))`), 'Kategorie bei 320 px nicht erreichbar')
    } finally { await restoreWindowViewport() }
    return '320 px; Tabelle und Kategorie ohne horizontalen Seitenscroll'
  })

  await step('US-2.17 Rücklink zur Mandantenübersicht', async () => {
    await navigateDirect(`${baseUrl}${K.categoriesPath}`)
    await waitExpression(`!!document.querySelector('a.manager-back-link--top')`, 'Rücklink zur Mandantenübersicht')
    await clickText('a', 'Zur Mandantenübersicht')
    const destination = `/my-clients/${encodeURIComponent(K.managerClientName)}`
    await waitExpression(`location.pathname === ${JSON.stringify(destination)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(K.managerClientName)}`, 'Mandantenübersicht nach Kategorienbereich')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rücklink nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht wieder geöffnet'
  })

  await step('US-2.14 fremder Mandant -> gleicher Nichtvorhanden-Text mit Rückweg', async () => {
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(K.foreignClientName)}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, '404-Seite für fremden Mandanten')
    await require(await evaluate(`document.querySelector('a[href="/my-clients"]')?.textContent.trim() === 'Meine Mandanten'`), 'Rückweg zur eigenen Mandantenliste fehlt')
    return 'Fremder Mandant wirkt nicht vorhanden; Rückweg Meine Mandanten'
  })

  await step('US-2.14 Meine Mandanten bei 320 px ohne Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Mandantenliste bei 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Liste: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return '320 px; Liste ohne horizontalen Seitenscroll'
  })

  await step('US-2.12 Managerzugriff auf Zuordnungsseite -> Keine Berechtigung', async () => {
    await navigateDirect(`${baseUrl}${K.managerPagePath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Verweigerter Managerzugriff auf Zuordnungsseite')
    await require(await evaluate(`location.pathname === ${JSON.stringify(K.managerPagePath)}`), `Managerroute hat unerwartete Adresse: ${await evaluate('location.pathname')}`)
    await require(await evaluate(`document.body.innerText.includes('Keine Berechtigung')`), 'Berechtigungsfehler wird nicht angezeigt')
    return await pageState()
  })

  await step('US-2.12 zurueck als Administrator -> Benutzerbereich', async () => {
    await logout('Vor der E2-Demo abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Administrator wiederherstellen', 30000)
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Benutzer')`, 'Administrator nach Managerpruefung angemeldet')
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && document.querySelector('h1')?.textContent.trim() === 'Benutzer' && !!document.querySelector('table')`, 'Benutzerliste nach Managerpruefung')
    S.loggedIn = true
    return 'Administrator angemeldet; Benutzerliste als Fortsetzung'
  })

}

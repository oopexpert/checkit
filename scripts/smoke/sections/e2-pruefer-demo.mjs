export async function run(ctx) {
  const { step, send, navigateDirect, baseUrl, categoriesPath, waitExpression, evaluate, require, categoryName, restoreWindowViewport, clickText, managerClientName, userName, click, focusDescription, fill, pressKey, secondManagerName, foreignClientName, managerPagePath, pageState, logout, newPassword, loggedIn, S, K } = ctx

  await step('US-2.17 Kategorienseite bei 320 px ohne Seitenscroll', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${K.categoriesPath }`)
      await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && !!document.querySelector('table')`, 'Kategorienliste bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kategorienliste: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
      await require(await evaluate(`[...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.toLowerCase().includes(${JSON.stringify(K.categoryName .toLowerCase())}))`), 'Kategorie bei 320 px nicht erreichbar')
    } finally { await restoreWindowViewport() }
    return '320 px; Tabelle und Kategorie ohne horizontalen Seitenscroll'
  })

  await step('US-2.17 Rücklink zur Mandantenübersicht', async () => {
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(K.managerClientName )}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(K.managerClientName )}`, 'Mandantenübersicht nach Kategorienbereich')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rücklink nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht wieder geöffnet'
  })

  const inspectorsPath = `/my-clients/${encodeURIComponent(K.managerClientName )}/inspectors`

  await step('US-2.15 Prüferbereich öffnen -> h1-Fokus und Managerrolle', async () => {
    await clickText('a', 'Prüfer', 'Bereich Prüfer')
    await waitExpression(`location.pathname === ${JSON.stringify(inspectorsPath)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfer von ${K.managerClientName }`)}`, 'Prüferseite und Mandantenüberschrift')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfer-h1')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(S.userName )})`, 'Manager erscheint in der Prüferliste')
    const managerItem = await evaluate(`[...document.querySelectorAll('.assignment-list li')].find((item) => item.textContent.includes(${JSON.stringify(S.userName )}))?.innerText ?? ''`)
    await require(managerItem.includes('Manager') && managerItem.includes('Prüfrecht über die Rolle Manager'), `Managerrolle oder Hinweis fehlt: ${managerItem}`)
    await require(await evaluate(`!document.querySelector('.assignment-list li button')`), 'Für Manager wird eine Entziehaktion angeboten')
    await require(await evaluate(`document.title === ${JSON.stringify(`Prüfer von ${K.managerClientName } – CheckIt`)}`), 'Dokumenttitel nennt nicht Prüfer und Mandant')
    return 'Manager in Liste mit Rolle und Hinweis; keine Entziehaktion'
  })

  await step('US-2.15 leere Auswahl -> Feldfehler und Fokus', async () => {
    await click(`document.querySelector('button[type=submit]')`, 'Prüfer zuordnen ohne Auswahl')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler an der Benutzerauswahl')
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]')`), 'Fokus nach Pflichtfehler nicht auf der Auswahl')
    return `Fokus=${await focusDescription()}`
  })

  await step('US-2.15 Manager ordnet sich selbst zu und entzieht nur das ausdrückliche Prüfrecht', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, S.userName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(S.userName .toLowerCase())})`, 'Angemeldeter Manager als Prüferkandidat')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Manager als eigenen Prüfer zuordnen')
    const selfItem = `.assignment-list li`
    await waitExpression(`!!document.querySelector(${JSON.stringify(selfItem)}) && [...document.querySelectorAll(${JSON.stringify(selfItem)})].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(S.userName .toLowerCase())}) && item.textContent.includes('Prüfer und Manager'))`, 'Manager wird als Prüfer und Manager angezeigt')
    const selfRevokeButton = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${S.userName }`)}]`
    await click(`document.querySelector(${JSON.stringify(selfRevokeButton)})`, 'Eigenes ausdrückliches Prüfrecht entziehen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] p')?.textContent.toLowerCase().includes(${JSON.stringify(S.userName .toLowerCase())})`, 'Bestätigungsdialog des Manager-Entzugs')
    await click(` [...document.querySelectorAll('dialog[open] button')].find((button) => button.textContent.trim() === 'Prüfer entziehen')`, 'Eigenes Prüferrecht bestätigen')
    await waitExpression(`[...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(S.userName .toLowerCase())}) && item.textContent.includes('Manager') && !item.textContent.includes('Prüfer und Manager'))`, 'Manager bleibt nach Entzug als Manager sichtbar')
    await require(await evaluate(`![...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(S.userName .toLowerCase())}) && item.querySelector('button'))`), 'Nach dem Prüferrechtsentzug wird für den reinen Manager keine Entziehaktion angeboten')
    return 'Selbstzuordnung zeigt Prüfer und Manager; Entzug lässt Managerrolle bestehen'
  })

  await step('US-2.15 Tastaturzuordnung -> Neu zugeordnet, Zähler und Feldfokus', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, S.secondManagerName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(S.secondManagerName )})`, 'Zweiter Benutzer als Prüferkandidat')
    const choices = await evaluate(`[...document.querySelectorAll('[role=option]')].map((option) => option.textContent.trim())`)
    await require(choices.includes(S.secondManagerName ), 'Der zweite Benutzer fehlt in der Prüferauswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfer zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes('Neu zugeordnet')`, 'Neu-zugeordnet-Markierung')
    await waitExpression(`document.querySelector(${JSON.stringify(inputSelector)})?.value === '' && document.activeElement === document.querySelector(${JSON.stringify(inputSelector)})`, 'Geleertes Feld behält den Fokus')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Personen mit Prüfrecht'`), 'Zähler nennt nicht 2 Personen mit Prüfrecht')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung neben sichtbarer Zuordnung')
    return 'Neu zugeordnet; Feld geleert und fokussiert; 2 Personen mit Prüfrecht'
  })

  await step('US-2.16 Prüfer entziehen -> Abbruch per Escape, Bestätigung und Kandidat', async () => {
    const revokeButton = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${S.secondManagerName }`)}]`
    const before = await evaluate(`document.querySelector('.clients-count')?.textContent.trim()`)
    await click(`document.querySelector(${JSON.stringify(revokeButton)})`, 'Prüfer entziehen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Bestätigungsdialog für Prüferentzug')
    await waitExpression(`document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify(`${S.secondManagerName } kann ${K.managerClientName } nicht mehr prüfen.`)}`, 'Folge im Prüferdialog')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button')`, 'Fokus zuerst auf Abbrechen')
    await pressKey('Escape', 'Escape', 27)
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog nach Escape geschlossen')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === ${JSON.stringify(before)}`), 'Abbruch hat die Prüferzahl verändert')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(revokeButton)})`), 'Fokus nach Abbruch nicht auf Entziehknopf')
    await click(`document.querySelector(${JSON.stringify(revokeButton)})`, 'Prüferentzug erneut öffnen')
    await click(` [...document.querySelectorAll('dialog[open] button')].find((button) => button.textContent.trim() === 'Prüfer entziehen')`, 'Entzug bestätigen')
    await waitExpression(`document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht'`, 'Prüferzahl nach Entzug')
    await waitExpression(`!document.querySelector(${JSON.stringify(revokeButton)})`, 'Prüfer aus Liste entfernt')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus nach Entzug auf Benutzerauswahl')
    await fill('[role=combobox]', S.secondManagerName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(S.secondManagerName .toLowerCase())})`, 'Entzogener Benutzer wieder Kandidat')
    await require(await evaluate(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(S.secondManagerName .toLowerCase())})`), 'Entzogener Prüfer steht nicht wieder in der Auswahl')
    return 'Abbruch/Escape unverändert; bestätigt, 1 Person, Fokus auf Auswahl und Benutzer wieder Kandidat'
  })

  await step('US-2.15 Prüferseite bei 320 px ohne horizontalen Seitenscroll', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüferseite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return '320 px; Prüferseite ohne horizontalen Seitenscroll'
  })

  await step('US-2.15 Rücklink zur Mandantenübersicht', async () => {
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(K.managerClientName )}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(K.managerClientName )}`, 'Mandantenübersicht nach Rückweg')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rückweg nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht wieder geöffnet'
  })

  await step('US-2.14 fremder Mandant -> gleicher Nichtvorhanden-Text mit Rückweg', async () => {
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(K.foreignClientName )}`)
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
    await navigateDirect(`${baseUrl}${K.managerPagePath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Verweigerter Managerzugriff auf Zuordnungsseite')
    await require(await evaluate(`location.pathname === ${JSON.stringify(K.managerPagePath )}`), `Managerroute hat unerwartete Adresse: ${await evaluate('location.pathname')}`)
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

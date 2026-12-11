export async function run(ctx) {
  const { step, clickText, waitExpression, pageState, fill, newPassword, click, focusDescription, require, evaluate, userName, managerInitialPassword, userCreated, managerClientName, foreignClientName, pressKey, send, restoreWindowViewport, secondManagerName, managerNewPassword, secondManagerCreated, navigateDirect, baseUrl, doubleClick, verifyManagerLoginOverApi, logout, loggedIn, clientSuffix, S, K } = ctx

  await step('Navigation zu Benutzer', async () => {
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('h1')`, 'Benutzerliste')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf h1 nach Navigation')
    return await pageState()
  })

  await step('Zu kurzer Anmeldename -> Feldfehler und Fokus', async () => {
    await clickText('a,button', 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular zum Anlegen')
    await fill('#new-username', 'ab')
    await fill('#initial-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`!!document.querySelector('#username-error')`, 'Feldfehler fuer kurzen Namen')
    const focus = await focusDescription()
    await require(focus.startsWith('input#new-username'), `Fokus nicht auf erstem ungueltigen Feld: ${focus}`)
    return `Fokus=${focus}; ${await evaluate(`document.querySelector('#username-error').textContent.trim()`)}`
  })

  await step('Gueltigen Testbenutzer anlegen -> Liste', async () => {
    await fill('#new-username', S.userName )
    await fill('#initial-password', managerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users' && document.body.innerText.includes(${JSON.stringify(S.userName )})`, 'Testbenutzer in Liste')
    S.userCreated  = true
    return 'Testbenutzer sichtbar'
  })

  await step('US-2.12 Mandant fuer Managerzuordnung anlegen', async () => {
    await clickText('nav a', 'Mandanten')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('a[href="/clients/new"]')`, 'Mandantenliste mit Aktion fuer Managerzuordnung')
    await click(`document.querySelector('a[href="/clients/new"]')`, 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Mandantenformular fuer Managerzuordnung')
    await fill('#client-name', K.managerClientName )
    await click(`document.querySelector('button[type=submit]')`, 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(K.managerClientName )}))`, 'Mandant fuer Managerzuordnung in Liste')
    return 'Mandant angelegt'
  })

  await step('US-2.14 fremden Mandanten fuer 404-Gegenprobe anlegen', async () => {
    await clickText('nav a', 'Mandanten')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('a[href="/clients/new"]')`, 'Mandantenliste mit Aktion fuer 404-Gegenprobe')
    await click(`document.querySelector('a[href="/clients/new"]')`, 'Zweiten Mandanten anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name') && document.querySelector('h1')?.textContent.trim() === 'Mandant anlegen'`, 'Formular fuer zweiten Mandanten')
    await fill('#client-name', K.foreignClientName )
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten Mandanten speichern')
    await waitExpression(`location.pathname === '/clients' && document.body.innerText.includes(${JSON.stringify(K.foreignClientName )})`, 'Zweiter Mandant gespeichert')
    return 'Zweiter Mandant existiert, bleibt dem Manager fremd'
  })

  const managerPagePath = K.managerPagePath = `/clients/${encodeURIComponent(K.managerClientName )}/managers`

  const managerLinkName = `Manager von ‚${K.managerClientName }‘`

  await step('US-2.12 Managerseite oeffnen -> h1-Fokus, Leerzustand und bereinigte Benutzerauswahl', async () => {
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(managerLinkName)})`, managerLinkName)
    await waitExpression(`location.pathname === ${JSON.stringify(K.managerPagePath )} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Manager von ${K.managerClientName }`)}`, 'Managerseite und Mandantenueberschrift')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Manager-h1')
    await waitExpression(`document.body.innerText.includes('Dieser Mandant hat noch keinen Manager.')`, 'Manager-Leerzustand')
    const input = `document.querySelector('[role=combobox]')`
    await require(await evaluate(`Boolean(${input})`), 'Benutzer-Combobox mit zugaenglichem Namen fehlt')
    await require(await evaluate(`${input}?.labels?.[0]?.textContent.trim() === 'Benutzer'`), 'Combobox hat kein sichtbares Label Benutzer')
    await require(await evaluate(`${input}.value === ''`), 'Benutzerfeld ist im leeren Zustand nicht leer')
    return 'h1-Fokus; Leerzustand; sichtbare Combobox Benutzer'
  })

  // US-2.35 endet weiterhin als Administrator auf der Manager-Zuordnungsseite, h1 fokussiert.
  await step('US-2.35 Fokusrahmen der Überschrift', async () => {
    await waitExpression(`document.activeElement === document.querySelector('h1.page-heading')`, 'Tatsaechlicher Fokus auf Seiten-h1')
    const sizes = await evaluate(`(() => { const heading=document.querySelector('h1.page-heading'); const content=document.querySelector('.page') || document.querySelector('main'); const range=document.createRange(); range.selectNodeContents(heading); const style=getComputedStyle(content); const contentBox=content.getBoundingClientRect().width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight); return {active:document.activeElement===heading,heading:heading.getBoundingClientRect().width,text:range.getBoundingClientRect().width,contentBox} })()`)
    // Gegenprobe (Kopie mit altem base.css): Die h1 ist dort so breit wie der Inhaltsbereich (contentBox), nicht so breit wie ihr Text.
    await require(sizes.active && sizes.heading <= sizes.text + 4, `Fokussierte Ueberschrift umschliesst nicht nur den Text: ${JSON.stringify(sizes)}`)
    return `h1-Fokus; Rahmenbreite ${sizes.heading.toFixed(1)} px, Textbreite ${sizes.text.toFixed(1)} px, Inhaltsbreite ${sizes.contentBox.toFixed(1)} px`
  })

  await step('US-2.12 Leere Auswahl -> Feldfehler und Fokus', async () => {
    await require(await evaluate(`document.querySelector('[role=combobox]')?.value === ''`), 'Benutzerfeld ist vor dem Pflichtauswahltest nicht leer')
    await click(`document.querySelector('button[type=submit]')`, 'Manager zuordnen ohne Auswahl')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler an der Benutzerauswahl')
    const focus = await focusDescription()
    await require(focus.startsWith('input'), `Fokus nach leerer Auswahl nicht im Feld: ${focus}`)
    await require(await evaluate(`document.activeElement?.getAttribute('role') === 'combobox'`), 'Fokus liegt nicht auf der Benutzer-Combobox')
    return `Fokus=${focus}`
  })

  await step('US-2.12 per Tastatur zuordnen -> Neu zugeordnet, Feldfokus und Zaehler', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, S.userName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(S.userName )})`, 'Testbenutzer als Managerkandidat')
    const allChoices = await evaluate(`[...document.querySelectorAll('[role=option]')].map((option) => option.textContent.trim())`)
    await require(!allChoices.includes('security_admin'), 'security_admin wird als Manager angeboten')
    await require(allChoices.includes(S.userName ), 'Der angelegte Testbenutzer fehlt in der Managerauswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await require(await evaluate(`document.querySelector(${JSON.stringify(inputSelector)}).value === ${JSON.stringify(S.userName )}`), 'Tastaturauswahl hat den Benutzer nicht gesetzt')
    await click(`document.querySelector('button[type=submit]')`, 'Manager zuordnen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.managerPagePath )} && document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(S.userName )})`, 'Manager erscheint nach Zuordnung in der Liste')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes('Neu zugeordnet')`, 'Markierung Neu zugeordnet')
    await waitExpression(`document.querySelector(${JSON.stringify(inputSelector)})?.value === '' && document.activeElement === document.querySelector(${JSON.stringify(inputSelector)})`, 'Geleertes Feld behaelt den Fokus')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`), 'Zaehler nennt nicht exakt 1 Manager')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung nach angezeigter Zuordnung')
    return `Neu zugeordnet; Feld geleert und fokussiert; 1 Manager`
  })

  // US-2.35 endet als Administrator auf derselben Manager-Zuordnungsseite mit Fensterbreite wiederhergestellt.
  await step('US-2.35 Zuordnungsliste: Abstand zwischen Marke und Aktion', async () => {
    const markerSelector = '.assignment-list .users-new'
    const actionSelector = `button[aria-label=${JSON.stringify(`Manager entziehen: ${S.userName }`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Marke und Managerentzug in der Zuordnungsliste')
    const gap = await evaluate(`(() => { const marker=document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect(); const action=document.querySelector(${JSON.stringify(actionSelector)}).getBoundingClientRect(); return action.left >= marker.right ? action.left-marker.right : marker.left-action.right })()`)
    await require(gap >= 8, `Abstand zwischen Marke und Aktion kleiner als 8 px: ${gap}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Zuordnungsmarke und Aktion bei 320 px')
      const mobileGap = await evaluate(`(() => { const marker=document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect(); const action=document.querySelector(${JSON.stringify(actionSelector)}).getBoundingClientRect(); const overlap=marker.top < action.bottom && action.top < marker.bottom; return overlap ? Math.max(0,action.left-marker.right,marker.left-action.right) : Math.max(0,action.top-marker.bottom,marker.top-action.bottom) })()`)
      await require(mobileGap >= 8, `Abstand zwischen Marke und Aktion bei 320 px kleiner als 8 px: ${mobileGap}`)
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,viewport:innerWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Zuordnungsliste bei 320 px hat horizontalen Seitenscroll: ${JSON.stringify(widths)}`)
    } finally {
      await restoreWindowViewport()
      await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Zuordnungsliste nach Wiederherstellung der Fensterbreite')
    }
    return `Marke und Aktion mindestens ${gap.toFixed(1)} px am Desktop und 8 px bei 320 px getrennt; kein Seitenscroll`
  })

  await step('US-2.12 zweiten Managerbenutzer fuer Doppelklick anlegen', async () => {
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('.users-create-link')`, 'Benutzerliste mit Aktion fuer zweiten Manager')
    await click(`document.querySelector('.users-create-link')`, 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular fuer zweiten Manager')
    await fill('#new-username', S.secondManagerName )
    await fill('#initial-password', managerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten Benutzer anlegen')
    await waitExpression(`location.pathname === '/users' && document.body.innerText.includes(${JSON.stringify(S.secondManagerName )})`, 'Zweiter Managerbenutzer in Liste')
    S.secondManagerCreated  = true
    await navigateDirect(`${baseUrl}${K.managerPagePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.managerPagePath )} && !!document.querySelector('[role=combobox]')`, 'Managerseite fuer Doppelklick')
    return 'Zweiter Benutzer angelegt; Managerseite geoeffnet'
  })

  await step('US-2.12 Doppelklick auf Manager zuordnen -> genau ein Eintrag', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, S.secondManagerName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(S.secondManagerName )})`, 'Zweiten Manager als Option')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 600,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Manager zuordnen (Doppelklick)')
      await waitExpression(`document.querySelectorAll('.assignment-list li').length === 2`, 'Zwei Manager nach Doppelklick')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    const matches = await evaluate(`[...document.querySelectorAll('.assignment-list li')].filter((item) => item.textContent.includes(${JSON.stringify(S.secondManagerName )})).length`)
    await require(matches === 1, `Zweiter Benutzer nach Doppelklick ${matches}-mal zugeordnet`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Manager'`), 'Zaehler nach Doppelklick nicht 2 Manager')
    return 'Zweiter Manager genau einmal gelistet'
  })

  await step('US-2.12 Managerseite bei 320 px ohne horizontalen Seitenscroll', async () => {
    await require(await evaluate(`location.pathname === ${JSON.stringify(K.managerPagePath )} && !!document.querySelector('h1')`), 'Managerseite fehlt beim 320-px-Test')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Managerseite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally {
      await restoreWindowViewport()
    }
    return '320 px; Managerseite ohne horizontalen Seitenscroll'
  })

  await step('US-2.13 Fehlerpfad: Entzug abbrechen -> Liste unveraendert', async () => {
    const trigger = `document.querySelector('[aria-label="Manager entziehen: ${S.secondManagerName }"]')`
    await click(trigger, `Entzug fuer ${S.secondManagerName } oeffnen`)
    await waitExpression(`document.querySelector('dialog[open]')?.innerText.includes(${JSON.stringify(`${S.secondManagerName } verliert den Zugriff auf die Fachdaten von ${K.managerClientName }`)})`, 'Bestaetigungsdialog fuer zweiten Manager')
    await click(`document.querySelector('dialog[open] button')`, 'Entzug abbrechen')
    await require(await evaluate(`document.querySelectorAll('.assignment-list li').length === 2`), 'Abbrechen hat die Managerliste veraendert')
    return 'Abgebrochen; beide Manager bleiben gelistet'
  })

  await step('US-2.13 Entzug bestaetigen -> zweiter Manager entfernt, erster bleibt', async () => {
    const trigger = `document.querySelector('[aria-label="Manager entziehen: ${S.secondManagerName }"]')`
    await click(trigger, `Entzug fuer ${S.secondManagerName } oeffnen`)
    await waitExpression(`document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus im Dialog')
    await pressKey('Escape', 'Escape', 27)
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schliesst den Entzugsdialog')
    await click(trigger, `Entzug fuer ${S.secondManagerName } erneut oeffnen`)
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Entzug bestaetigen')
    await waitExpression(`document.querySelectorAll('.assignment-list li').length === 1 && document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(S.userName )})`, 'Erster Manager bleibt, zweiter entfernt')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`), 'Entzugszaehler ist nicht 1 Manager')
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]')`), 'Fokus nach Entzug liegt nicht auf der Benutzerauswahl')
    return 'Zweiter Manager entfernt; erster bleibt; 1 Manager; Fokus auf Benutzerauswahl'
  })

  await step('US-2.12 Manageranmeldung -> Mandanten und Benutzer verborgen', async () => {
    const apiLogin = await verifyManagerLoginOverApi(S.userName , managerInitialPassword)
    await require(apiLogin.status === 200 && apiLogin.authenticatedUsername === S.userName  && apiLogin.passwordChangeRequired === true,
      `Manager-API-Anmeldung fehlgeschlagen: ${JSON.stringify(apiLogin)}`)
    console.log(`INFO Manager-API-Anmeldung: HTTP ${apiLogin.status}; passwordChangeRequired=${apiLogin.passwordChangeRequired}; Berechtigungen=${JSON.stringify(apiLogin.permissions)}`)
    await logout('Zum Managerlogin abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Manager', 30000)
    S.loggedIn  = false
    await fill('#username', S.userName )
    await fill('#password', managerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager anmelden')
    await waitExpression(`location.pathname !== '/login' || !!document.querySelector('[role=alert]') || !!document.querySelector('.field-error')`, 'Antwort auf Manageranmeldung')
    await require(await evaluate(`location.pathname === '/password' && !!document.querySelector('h1')`), `Manageranmeldung nicht zum Passwortwechsel gefuehrt: ${await evaluate(`({path:location.pathname, message:document.querySelector('[role=alert]')?.textContent.trim() || document.querySelector('.field-error')?.textContent.trim() || ''})`).then(JSON.stringify)}`)
    await fill('#current-password', managerInitialPassword)
    await fill('#new-password', managerNewPassword)
    await fill('#repeat-password', managerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Managerpasswort aendern')
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite nach Managerpasswortwechsel')
    const navLabels = await evaluate(`[...document.querySelectorAll('nav a')].map((link) => link.textContent.trim())`)
    await require(navLabels.includes('Meine Mandanten') && !navLabels.includes('Mandanten') && !navLabels.includes('Benutzer'), `Arbeitsbereiche fuer Manager falsch: ${navLabels.join(', ')}`)
    return 'Erstpasswort geaendert; Manager sieht Meine Mandanten'
  })

  await step('US-2.14 Managerliste -> genau eigener Mandant und Rolle', async () => {
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && document.querySelector('table')`, 'Liste Meine Mandanten')
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Meine Mandanten' && document.activeElement === document.querySelector('h1')`, 'Liste und h1-Fokus')
    const body = await evaluate(`document.body.innerText`)
    await require(body.includes(K.managerClientName ) && body.includes('Manager') && !body.includes(K.foreignClientName ), 'Liste enthaelt nicht genau den zugeordneten Mandanten als Manager')
    return 'Eigener Mandant sichtbar, Rolle Manager; fremder Mandant fehlt'
  })

  await step('US-2.14 Übersicht -> kanonischer Name, Rolle und 320 px', async () => {
    await clickText('tbody a', K.managerClientName , 'Eigener Mandant öffnen')
    await waitExpression(`location.pathname.startsWith('/my-clients/') && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(K.managerClientName )}`, 'Mandantenübersicht')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandantenübersicht')
    await require(await evaluate(`document.body.innerText.includes('Manager') && [...document.querySelectorAll('a')].some((link) => link.textContent.trim() === 'Prüfer' && link.getAttribute('href') === ${JSON.stringify(`/my-clients/${encodeURIComponent(K.managerClientName )}/inspectors`)})`), 'Managerrolle oder Prüferbereich-Link fehlt')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Übersicht: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return 'Übersicht mit Mandantenname und Manager-Rolle; 320 px ohne Seitenscroll'
  })

  const categoriesPath = K.categoriesPath = `/my-clients/${encodeURIComponent(K.managerClientName )}/categories`

  const categoriesCreatePath = K.categoriesCreatePath = `${K.categoriesPath }/new`

  const categoryName = K.categoryName = `Ähre & Öl ${K.clientSuffix }`
}

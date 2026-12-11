export async function run(ctx) {
  const { step, send, navigateDirect, baseUrl, categoriesPath, waitExpression, evaluate, require, categoryName, restoreWindowViewport, clickText, managerClientName, userName, click, focusDescription, fill, pressKey, secondManagerName, foreignClientName, managerPagePath, pageState, logout, newPassword, loggedIn, demoClientName, demoCategoryName, demoUnitName, demoClientCreated, demoManagerName, deletionManagerNewPassword, demoTypeName, categoryTypeDeleteRequests, S, K } = ctx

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
    S.loggedIn  = true
    return 'Administrator angemeldet; Benutzerliste als Fortsetzung'
  })

  const demoClientPath = K.demoClientPath = `/clients/${encodeURIComponent(demoClientName)}/rename`

  const demoManagerClientPath = K.demoManagerClientPath = `/my-clients/${encodeURIComponent(demoClientName)}`

  const demoCategoriesPath = K.demoCategoriesPath = `${K.demoManagerClientPath }/categories`

  const demoTypesPath = `${K.demoManagerClientPath }/check-element-types`

  const demoUnitsPath = K.demoUnitsPath = `${K.demoManagerClientPath }/units-under-test`

  const demoCategoryPath = K.demoCategoryPath = `${K.demoCategoriesPath }/${encodeURIComponent(demoCategoryName)}`

  const demoUnitPath = K.demoUnitPath = `${K.demoUnitsPath }/${encodeURIComponent(demoUnitName)}`

  const demoProfileName = K.demoProfileName = 'Standard'

  const demoProfileListPath = K.demoProfileListPath = `${K.demoManagerClientPath }/profiles`

  const demoProfileApiPath = K.demoProfileApiPath = `/api/clients/${encodeURIComponent(demoClientName)}/profiles/${encodeURIComponent(K.demoProfileName )}`

  const demoProfilePath = K.demoProfilePath = `${K.demoProfileListPath }/${encodeURIComponent(K.demoProfileName )}`

  const demoFlurCategoryName = K.demoFlurCategoryName = 'Flur'

  const demoGeruchTypeName = K.demoGeruchTypeName = 'Geruch'

  const demoFensterTypeName = K.demoFensterTypeName = 'Fenster'

  const demoVisibleQualityName = K.demoVisibleQualityName = 'sichtbar sauber'

  const demoSmellQualityName = K.demoSmellQualityName = 'geruchsfrei'

  const demoManagerAssignmentPath = K.demoManagerAssignmentPath = `/clients/${encodeURIComponent(demoClientName)}/managers`

  const demoInspectorPath = K.demoInspectorPath = `${K.demoManagerClientPath }/inspectors`

  const demoClientDeleteTrigger = K.demoClientDeleteTrigger = `button[aria-label=${JSON.stringify(`Mandant ‚${demoClientName}‘ mit allen Daten löschen`)}]`

  await step('Mandant und Manager anlegen', async () => {
    await logout('Bestehende Manager-Sitzung für E2-Demo beenden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für E2-Demo')
    S.loggedIn  = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für E2-Demo anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Mandanten')`, 'Administrator für E2-Demo angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular für Klinik Nord')
    await fill('#client-name', demoClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Klinik Nord anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoClientName)}))`, 'Klinik Nord in Mandantenliste')
    S.demoClientCreated  = true
    await navigateDirect(`${baseUrl}${K.demoManagerAssignmentPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoManagerAssignmentPath )} && !!document.querySelector('[role=combobox]')`, 'Managerzuordnung für Klinik Nord')
    await fill('[role=combobox]', demoManagerName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(demoManagerName)})`, 'anna als Managerkandidatin')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'anna als Manager zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(demoManagerName)}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`, 'anna als Manager angezeigt')
    return 'Klinik Nord angelegt; anna als Manager zugeordnet'
  })

  await step('Schema anlegen', async () => {
    await logout('Administrator für die Managertour abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Anmeldung für anna')
    S.loggedIn  = false
    await fill('#username', demoManagerName); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`, 'anna ist angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite für anna')
    await navigateDirect(`${baseUrl}${K.demoCategoriesPath }/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${K.demoCategoriesPath }/new`)} && !!document.querySelector('#category-name')`, 'Kategorieformular')
    await fill('#category-name', demoCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie Sanitär anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoCategoriesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoCategoryName)}))`, 'Kategorie Sanitär gespeichert')
    await navigateDirect(`${baseUrl}${demoTypesPath}/new`)
    await waitExpression(`!!document.querySelector('#check-element-type-name') && !!document.querySelector('#check-element-type-unit')`, 'Prüfmerkmaltypformular')
    await fill('#check-element-type-name', demoTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp Sauberkeit anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(demoTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoTypeName)}) && row.textContent.includes('Stück'))`, 'Sauberkeit mit Einheit Stück gespeichert')
    await navigateDirect(`${baseUrl}${K.demoUnitsPath }/new`)
    await waitExpression(`!!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular')
    await fill('#unit-under-test-name', demoUnitName); await fill('[role=combobox]', demoCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(demoCategoryName)})`, 'Sanitär als Prüfobjektkategorie')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt WC anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoUnitsPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoUnitName)}) && row.textContent.includes(${JSON.stringify(demoCategoryName)}))`, 'WC in Kategorie Sanitär gespeichert')
    return 'Sanitär, Sauberkeit (Stück) und WC angelegt'
  })

  await step('Gewichtung und Prüfmerkmal', async () => {
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoCategoryPath )} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Zuordnungsformular für Sauberkeit')
    await fill('[role=combobox]', demoTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${demoTypeName} (`)}))`, 'Sauberkeit auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Sauberkeit mit Gewichtung 5 zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(demoTypeName)}) && item.textContent.includes('Gewichtung 5'))`, 'Gewichtung 5 gespeichert')
    await navigateDirect(`${baseUrl}${K.demoUnitPath }`)
    await waitExpression(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity')`, 'Prüfmerkmalformular für WC')
    await fill('[role=combobox]', demoTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${demoTypeName} (`)}))`, 'Sauberkeit für WC auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#check-element-default-quantity', '3')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal mit Standardmenge 3 anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(demoTypeName)}) && item.textContent.includes('Standardmenge 3'))`, 'Prüfmerkmal Sauberkeit mit Standardmenge 3')
    return 'Gewichtung 5; Prüfmerkmal Sauberkeit mit Standardmenge 3'
  })

  await step('Zuordnung entfernen: blockiert', async () => {
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    const removeAssignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${demoTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung von Sauberkeit mit Prüfmerkmal')
    const before = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung trotz Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(demoUnitName)})`, 'Dialog bleibt bei CATEGORY_TYPE_IN_USE offen und nennt WC')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt im Dialog bei der Hauptaktion')
    await require(categoryTypeDeleteRequests.length === before + 1, `Blockierung muss genau ein DELETE ergeben, erhielt ${categoryTypeDeleteRequests.length - before}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierte Zuordnungsentfernung schließen')
    return 'CATEGORY_TYPE_IN_USE nennt WC; Dialog und Fokus bleiben erhalten'
  })
}

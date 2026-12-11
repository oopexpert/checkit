export async function run(ctx) {
  const { step, navigateDirect, baseUrl, categoriesCreatePath, waitExpression, fill, removalCategoryName, click, categoriesPath, checkElementTypeCreatePath, removalTypeName, checkElementTypesPath, removalCategoryPath, pressKey, unitUnderTestCreatePath, removalUnitName, unitsUnderTestPath, categoryTypeDeleteRequests, require, evaluate, pressEscape, removalUnitPath, focusDescription, clickText, send, restoreWindowViewport, clientSuffix, unitUnderTestDeleteRequests, categoryDeleteRequests, managerClientName, checkElementTypeDeleteRequests, logout, newPassword, loggedIn, deletionManagerName, deletionManagerInitialPassword, deletionManagerCreated, deletionOtherManagerName, deletionOtherManagerInitialPassword, deletionOtherManagerCreated, deletionOtherManagerNewPassword, deletionManagerNewPassword, clientDeleteRequests, userName, managerNewPassword, S, K } = ctx

  await step('US-2.25 eigene Zuordnung und Prüfobjekt für Löschpfade vorbereiten', async () => {
    await navigateDirect(`${baseUrl}${K.categoriesCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.25')
    await fill('#category-name', K.removalCategoryName )
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.25 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(K.removalCategoryName )}))`, 'Eigene Kategorie für US-2.25')
    await navigateDirect(`${baseUrl}${K.checkElementTypeCreatePath }`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Formular für eigenen Prüfmerkmaltyp')
    await fill('#check-element-type-name', K.removalTypeName ); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.25 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(K.removalTypeName )}))`, 'Eigener Prüfmerkmaltyp für US-2.25')
    await navigateDirect(`${baseUrl}${K.removalCategoryPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.removalCategoryPath )} && !!document.querySelector('[role=combobox]')`, 'Eigene Kategorie-Detailseite')
    await fill('[role=combobox]', K.removalTypeName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${K.removalTypeName } (`)}))`, 'Eigener Prüfmerkmaltyp zur Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Eigene Zuordnung anlegen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(K.removalTypeName )}))`, 'Eigene Zuordnung für US-2.25')
    await navigateDirect(`${baseUrl}${K.unitUnderTestCreatePath }`)
    await waitExpression(`!!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für US-2.25')
    await fill('#unit-under-test-name', K.removalUnitName ); await fill('[role=combobox]', K.removalCategoryName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(K.removalCategoryName )})`, 'Eigene Kategorie im Prüfobjektformular')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt für US-2.25 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(K.removalUnitName )}))`, 'Eigenes Prüfobjekt für US-2.25')
    return 'Eigene Kategorie, Prüfmerkmaltyp, Zuordnung und Prüfobjekt erstellt; Prüfobjekt ohne Prüfmerkmal'
  })

  await step('US-2.25 direkte Detailnavigation auf eigene Kategorie abwarten', async () => {
    await navigateDirect(`${baseUrl}${K.removalCategoryPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.removalCategoryPath )} && !!document.querySelector('.category-types__list li')`, 'Geladene eigene Zuordnung')
    return 'Eigene Kategorie und Zuordnung geladen'
  })

  await step('US-2.25 Zuordnung ohne Abhängigkeit -> Abbrechen und genau ein DELETE', async () => {
    await navigateDirect(`${baseUrl}${K.removalCategoryPath }`)
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(K.removalTypeName )}))`, 'Zuordnung für Happy Path')
    const trigger = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${K.removalTypeName }‘ entfernen`)}]`
    const countBefore = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Zuordnung ‚${K.removalTypeName }‘ aus Kategorie ‚${K.removalCategoryName }‘ entfernen?`)}`, 'Bestätigungsdialog für Zuordnung')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus')
    await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify(`Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (5) geht verloren. Das lässt sich nicht rückgängig machen.`)}`), 'Dialog benennt Folge und Gewichtungsverlust nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schließt Zuordnungsdialog')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)})`), 'Escape hat Zuordnung verändert')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung erneut öffnen')
    await click(`document.querySelector('dialog[open] button:not(.button--danger)')`, 'Zuordnung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen erhält Zuordnung')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung zum Entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung bestätigen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(K.removalTypeName )})) && document.activeElement === document.querySelector('.category-types h2')`, 'Zuordnung entfernt, Fokus auf Abschnittsüberschrift')
    await require(categoryTypeDeleteRequests.length === countBefore + 1, `Erwartet genau ein DELETE, erhalten ${categoryTypeDeleteRequests.length - countBefore}`)
    await require(!categoryTypeDeleteRequests.at(-1)?.includes('?'), 'DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (0)' && !document.querySelector('[role=alert]')`), 'Zähler falsch oder Erfolgsmeldung sichtbar')
    return 'Escape/Abbrechen unverändert; eine DELETE-Anfrage; Zeile weg, Zähler 0, Abschnittsüberschrift fokussiert'
  })

  await step('US-2.25 Blockade -> Prüfmerkmal erstellen, Namen/Fokus prüfen, lösen und entfernen', async () => {
    await navigateDirect(`${baseUrl}${K.removalCategoryPath }`)
    await waitExpression(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Zuordnungsformular nach erfolgreicher Entfernung')
    await fill('[role=combobox]', K.removalTypeName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${K.removalTypeName } (`)}))`, 'Prüfmerkmaltyp nach Entfernung erneut zuordenbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Zuordnung für Blockade wiederherstellen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(K.removalTypeName )}))`, 'Zuordnung für Blockade vorhanden')
    await navigateDirect(`${baseUrl}${K.removalUnitPath }`)
    await waitExpression(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity')`, 'Prüfmerkmalformular für Blockade')
    await fill('[role=combobox]', K.removalTypeName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${K.removalTypeName } (`)}))`, 'Typ für blockierendes Prüfmerkmal auswählen')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Blockierendes Prüfmerkmal anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(K.removalTypeName )}))`, 'Blockierendes Prüfmerkmal vorhanden')
    await navigateDirect(`${baseUrl}${K.removalCategoryPath }`)
    const trigger = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${K.removalTypeName }‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Entfernungsauslöser mit Prüfmerkmal')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade-Dialog öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierte Entfernung bestätigen')
    await waitExpression(`document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(K.removalUnitName )})`, 'Blockade nennt betroffenen Prüfobjektnamen')
    await waitExpression(`(() => { const button=document.querySelector('dialog[open] button.button--danger'); return Boolean(button && !button.disabled && document.activeElement===button) })()`, 'Hauptaktion im Dialog nach Ende der blockierten Anfrage fokussiert und bedienbar')
    await require(await evaluate(`!!document.querySelector('dialog[open]') && document.activeElement === document.querySelector('dialog[open] button.button--danger')`), `Fokus nach Blockade nicht auf Hauptaktion im Dialog: ${await focusDescription()}`)
    await require(await evaluate(`document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(K.removalUnitName )} && document.querySelector('.category-types__list li')?.textContent.includes('Gewichtung 5')`), 'Referenzname oder unveränderte Gewichtung fehlt')
    await clickText('dialog[open] button', 'Abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Blockade abbrechen')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Alte Blockademeldung beim erneuten Öffnen gelöscht')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockade erneut bestätigen')
    await waitExpression(`!!document.querySelector('.reference-conflict[role=alert]')`, 'Blockade erneut sichtbar')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Blockadedialog hat horizontalen Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Namensliste oder beide Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Blockade bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }
    await navigateDirect(`${baseUrl}${K.removalUnitPath }`)
    await waitExpression(`!!document.querySelector('button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${K.removalTypeName }‘ entfernen`)}]')`, 'Entfernen-Schaltfläche des blockierenden Prüfmerkmals')
    await click(`document.querySelector('button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${K.removalTypeName }‘ entfernen`)}]')`, 'Blockierendes Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Prüfmerkmal-Löschdialog')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen')
    await waitExpression(`!document.querySelector('.check-elements__list li')`, 'Blockierendes Prüfmerkmal entfernt')
    await navigateDirect(`${baseUrl}${K.removalCategoryPath }`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung nach Entfernen des Prüfmerkmals')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung abschließend öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung nach Auflösen der Blockade entfernen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(K.removalTypeName )})) && document.activeElement === document.querySelector('.category-types h2')`, 'Entfernung nach Auflösen gelingt')
    await require(await evaluate(`!document.querySelector('[role=alert]') && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (0)'`), 'Blockademeldung oder falscher Zähler nach erfolgreicher Entfernung')
    return 'Blockade nennt Prüfobjekt, Fokus bleibt auf Hauptaktion; 320 px bedienbar; nach Aufräumen erneuter Versuch erfolgreich'
  })

  const deleteCategoryName = `Löschbereich ${K.clientSuffix }`

  const deleteTypeName = `Löschmerkmal ${K.clientSuffix }`

  const deleteUnitName = `Löschobjekt ${K.clientSuffix }`

  const deleteCategoryPath = `${K.categoriesPath }/${encodeURIComponent(deleteCategoryName)}`

  const deleteUnitPath = `${K.unitsUnderTestPath }/${encodeURIComponent(deleteUnitName)}`

  await step('US-2.26 eigene Kategorie, Typ, Zuordnung, Prüfobjekt und Prüfmerkmal anlegen', async () => {
    await navigateDirect(`${baseUrl}${K.categoriesCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.26')
    await fill('#category-name', deleteCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.26 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(deleteCategoryName)}))`, 'Eigene Kategorie für US-2.26')

    await navigateDirect(`${baseUrl}${K.checkElementTypeCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypeCreatePath )} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular für US-2.26')
    await fill('#check-element-type-name', deleteTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.26 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deleteTypeName)}))`, 'Eigener Prüfmerkmaltyp für US-2.26')

    await navigateDirect(`${baseUrl}${deleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteCategoryPath)} && !!document.querySelector('[role=combobox]')`, 'Eigene Kategorie-Detailseite für US-2.26')
    await fill('[role=combobox]', deleteTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${deleteTypeName} (`)}))`, 'Eigener Typ zur Zuordnung')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Typ der eigenen Kategorie zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(deleteTypeName)}))`, 'Eigene Typzuordnung angelegt')

    await navigateDirect(`${baseUrl}${K.unitUnderTestCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitUnderTestCreatePath )} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für US-2.26')
    await fill('#unit-under-test-name', deleteUnitName); await fill('[role=combobox]', deleteCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(deleteCategoryName)})`, 'Eigene Kategorie als Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt für US-2.26 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deleteUnitName)}))`, 'Eigenes Prüfobjekt für US-2.26')

    await navigateDirect(`${baseUrl}${deleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteCategoryPath)} && !!document.querySelector('[role=combobox]')`, 'Kategorie mit Typzuordnung')
    await navigateDirect(`${baseUrl}${deleteUnitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity')`, 'Prüfmerkmalformular des eigenen Prüfobjekts')
    await fill('[role=combobox]', deleteTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${deleteTypeName} (`)}))`, 'Eigener Typ als Prüfmerkmal verfügbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal für US-2.26 anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(deleteTypeName)}))`, 'Eigenes Prüfmerkmal für US-2.26')
    return 'Eigene Kategorie, Typ, Zuordnung und Prüfobjekt mit einem Prüfmerkmal angelegt'
  })

  await step('US-2.26 direkt öffnen -> Zähler, Abbrechen und Escape unverändert', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${deleteUnitName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${deleteUnitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Eigenes Prüfobjekt mit geladenem Zähler')
    const initialDeletes = unitUnderTestDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüfobjekt löschen öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Prüfobjekt ‚${deleteUnitName}‘ löschen?`)}`, 'Bestätigungsdialog benennt Prüfobjekt')
    await waitExpression(`document.querySelector('dialog[open] p')?.textContent.trim() === 'Das Prüfobjekt und sein 1 Prüfmerkmal werden endgültig entfernt. Das lässt sich nicht rückgängig machen.'`, 'Löschfolge und Anzeigestand im Dialog')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--secondary') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Dialog beginnt mit sicherer Aktion Abbrechen')
    await clickText('dialog[open] button', 'Abbrechen', 'Prüfobjektlöschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen schließt Dialog und stellt Fokus wieder her')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)' && !document.querySelector('[role=alert]')`), 'Abbrechen hat Zustand verändert oder Meldung hinterlassen')

    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüfobjektlöschung für Escape öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus vor Escape')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus wieder her')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)' && !document.querySelector('[role=alert]')`), 'Escape hat Prüfobjekt verändert')
    await require(unitUnderTestDeleteRequests.length === initialDeletes, `Abbruch hat DELETE gesendet (${unitUnderTestDeleteRequests.length - initialDeletes})`)
    return 'Dialog benennt Prüfobjekt und 1 Prüfmerkmal; Abbrechen/Escape ohne Mutation und mit Rückfokus'
  })

  await step('US-2.26 320 px -> Dialog bedienbar und bestätigtes Löschen führt zur Liste', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${deleteUnitName}‘ löschen`)}]`
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${deleteUnitPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Detailseite mit eigenem Prüfmerkmal bei 320 px')
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] button.button--secondary') && document.activeElement === document.querySelector('dialog[open] button.button--secondary')`, 'Bedienbarer Löschdialog und sicherer Fokus bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog bei 320 px: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await clickText('dialog[open] button', 'Abbrechen', 'Löschdialog bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }

    await navigateDirect(`${baseUrl}${deleteUnitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Eigenes Prüfobjekt vor bestätigtem Löschen')
    const before = unitUnderTestDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Löschdialog für Bestätigung öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Bestätigungsschaltfläche vor Klick')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Prüfobjektlöschung bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && !!document.querySelector('h1') && !document.querySelector('dialog[open]')`, 'Prüfobjektliste nach Löschen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf h1 nach Navigation zur Liste')
    await waitExpression(`!!document.querySelector('table') && ![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deleteUnitName)}))`, 'Gelöschtes Prüfobjekt fehlt in geladener Liste')
    await require(unitUnderTestDeleteRequests.length === before + 1, `Erwartet genau ein DELETE, erhalten ${unitUnderTestDeleteRequests.length - before}`)
    await require(!unitUnderTestDeleteRequests.at(-1)?.includes('?'), 'DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Unnötige Erfolgsmeldung nach Listenwechsel')
    return '320 px bedienbar; eine DELETE-Anfrage ohne Version; Eintrag entfernt, Listen-h1 fokussiert'
  })

  await step('US-2.26 gelöschten Namen in anderer Schreibweise erneut anlegen', async () => {
    const recreatedName = deleteUnitName.toLocaleUpperCase('de')
    await navigateDirect(`${baseUrl}${K.unitUnderTestCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitUnderTestCreatePath )} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Formular für wiederverwendeten Namen')
    await fill('#unit-under-test-name', recreatedName); await fill('[role=combobox]', deleteCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(deleteCategoryName)})`, 'Eigene Kategorie für erneutes Anlegen')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt gleichen Namens neu anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLowerCase().includes(${JSON.stringify(recreatedName.toLowerCase())}))`, 'Neu angelegter gleichnamiger Eintrag')
    return 'Gleichnamiges Prüfobjekt mit anderer Schreibweise erneut angelegt'
  })

  const cascadeCategoryName = `Kaskadenkategorie ${K.clientSuffix }`

  const cascadeTypeName = `Kaskadentyp ${K.clientSuffix }`

  const cascadeUnitName = `Kaskadenobjekt ${K.clientSuffix }`

  const cascadeCategoryPath = `${K.categoriesPath }/${encodeURIComponent(cascadeCategoryName)}`

  const cascadeUnitPath = `${K.unitsUnderTestPath }/${encodeURIComponent(cascadeUnitName)}`

  await step('US-2.27 eigene Kategorie, Typ, Zuordnung und Prüfobjekt anlegen', async () => {
    await navigateDirect(`${baseUrl}${K.categoriesCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.27')
    await fill('#category-name', cascadeCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.27 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(cascadeCategoryName)}))`, 'Eigene Kategorie für US-2.27 geladen')

    await navigateDirect(`${baseUrl}${K.checkElementTypeCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypeCreatePath )} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular für US-2.27')
    await fill('#check-element-type-name', cascadeTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.27 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeTypeName)}))`, 'Eigener Prüfmerkmaltyp für US-2.27 geladen')

    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Eigene Kategorie-Detailseite mit Zuordnungsformular')
    await fill('[role=combobox]', cascadeTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${cascadeTypeName} (`)}))`, 'Eigener Typ auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Typ eigener Kategorie zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(cascadeTypeName)}))`, 'Eigene Zuordnung geladen')

    await navigateDirect(`${baseUrl}${K.unitUnderTestCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitUnderTestCreatePath )} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für US-2.27')
    await fill('#unit-under-test-name', cascadeUnitName); await fill('[role=combobox]', cascadeCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(cascadeCategoryName)})`, 'Eigene Kategorie als Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt für US-2.27 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeUnitName)}))`, 'Eigenes Prüfobjekt für US-2.27 geladen')
    return 'Eigene Kategorie, Typ, Zuordnung und Prüfobjekt unabhängig von früheren Abschnitten angelegt'
  })

  await step('US-2.27 Abbrechen und Escape -> Zuordnungszahl, Rückfokus und kein DELETE', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`, 'Kategorie-Detail mit geladener Zuordnung')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie löschen öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen?`)}`, 'Dialog nennt eigene Kategorie')
    await waitExpression(`document.querySelector('dialog[open] p')?.textContent.trim() === 'Die Kategorie und die Zuordnung ihres 1 Prüfmerkmaltyps werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.'`, 'Dialog nennt Folge und eine Zuordnung')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--secondary') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus wieder her')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie erneut zur Abbrechenprüfung öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'Kategorie löschen abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen lässt Kategorie bestehen')
    await require(categoryDeleteRequests.length === before, 'Abbrechen oder Escape hat DELETE gesendet')
    return 'Dialog nennt Kategorie und 1 Zuordnung; Escape/Abbrechen ohne Mutation und mit Rückfokus'
  })

  await step('US-2.27 Blockade -> Prüfobjektname, Dialogfokus, unveränderte Zuordnung und Wiederholung', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && !!document.querySelector('.category-types__list li')`, 'Eigene Kategorie vor blockiertem Löschen')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockierten Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Löschaktion vor Bestätigung bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockiertes Löschen bestätigen')
    await waitExpression(`document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(cascadeUnitName)})`, 'Blockade nennt eigenes Prüfobjekt')
    await waitExpression(`(() => { const button=document.querySelector('dialog[open] button.button--danger'); return Boolean(button && !button.disabled && document.activeElement===button) })()`, 'Fokus nach Blockade bleibt auf Hauptaktion im Dialog')
    await require(await evaluate(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(cascadeUnitName)} && !!document.querySelector('.category-types__list li')`), 'Dialog, Prüfobjektname oder unveränderte Zuordnung fehlt')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Blockadedialog hat horizontalen Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Meldung, Namensliste oder beide Aktionen fehlen bei 320 px')
    } finally { await restoreWindowViewport() }
    await clickText('dialog[open] button', 'Abbrechen', 'Blockade abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Blockadedialog schließen')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Alte Blockademeldung gelöscht')
    await clickText('dialog[open] button', 'Abbrechen', 'Erneuten Versuch abbrechen')
    await require(categoryDeleteRequests.length === before + 1, `Blockade muss genau ein DELETE ergeben, erhielt ${categoryDeleteRequests.length - before}`)
    return 'CATEGORY_IN_USE nennt Prüfobjekt, Zuordnung bleibt; Fokus im Dialog und Meldung wird beim erneuten Öffnen geleert'
  })

  await step('US-2.27 404 im Dialog bleibt offen', async () => {
    const notFoundCategoryName = `404-Kategorie ${K.clientSuffix }`
    const notFoundCategoryPath = `${K.categoriesPath }/${encodeURIComponent(notFoundCategoryName)}`
    await navigateDirect(`${baseUrl}${K.categoriesCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Kategorieformular für 404-Gegenprobe')
    await fill('#category-name', notFoundCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für 404-Gegenprobe anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(notFoundCategoryName)}))`, 'Eigene 404-Kategorie angelegt')
    await navigateDirect(`${baseUrl}${notFoundCategoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${notFoundCategoryName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(notFoundCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie-Detail für 404-Schritt')
    const result = await evaluate(`(async () => { const session = await fetch('/api/auth/session', {cache:'no-store'}); const body = await session.json(); const response = await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(K.managerClientName )}/categories/${encodeURIComponent(notFoundCategoryName)}`)}, {method:'DELETE',headers:{'X-CSRF-Token':body.csrfToken},cache:'no-store'}); return response.status })()`)
    await require(result === 204, `Vorbereitendes konkurrierendes Löschen ergab ${result}, nicht 204`)
    await click(`document.querySelector(${JSON.stringify(trigger)})`, '404-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Löschaktion vor 404-Anfrage')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Kategorie löschen mit 404')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.textContent.trim() === 'Diese Kategorie existiert nicht mehr.'`, '404-Meldung bleibt im Dialog')
    await require(await evaluate(`!!document.querySelector('dialog[open]')`), '404 hat den Dialog geschlossen')
    await clickText('dialog[open] button', 'Abbrechen', '404-Dialog schließen')
    await waitExpression(`location.pathname === ${JSON.stringify(notFoundCategoryPath)} && document.querySelector('h1')?.textContent.trim() === 'Diese Kategorie existiert nicht mehr.'`, 'Seite nach 404 beim Schließen neu geladen')
    return 'CATEGORY_NOT_FOUND bleibt im Dialog sichtbar; Schließen lädt die Detailseite neu'
  })

  await step('US-2.27 Prüfobjekt löschen und Kategorie erfolgreich löschen -> Liste, h1-Fokus und Nebenbedingungen', async () => {
    await navigateDirect(`${baseUrl}${cascadeUnitPath}`)
    const unitDeleteTrigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${cascadeUnitName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeUnitPath)} && !!document.querySelector(${JSON.stringify(unitDeleteTrigger)})`, 'Eigenes Prüfobjekt-Detail zum Auflösen der Blockade')
    await click(`document.querySelector(${JSON.stringify(unitDeleteTrigger)})`, 'Eigenes Prüfobjekt löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Prüfobjekt-Löschaktion bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Eigenes Prüfobjekt löschen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && !!document.querySelector('table') && ![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeUnitName)}))`, 'Eigenes Prüfobjekt entfernt')

    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`, 'Kategorie mit Typzuordnung vor Erfolg')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie endgültig löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Kategorie-Löschaktion vor Klick bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Kategorie endgültig löschen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Kategorienliste nach Löschen geladen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorien-h1 nach Löschen')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeCategoryName)}))`, 'Gelöschte Kategorie fehlt in der geladenen Liste')
    await require(categoryDeleteRequests.length === before + 1, `Erwartet genau ein Kategorie-DELETE, erhalten ${categoryDeleteRequests.length - before}`)
    await require(!categoryDeleteRequests.at(-1)?.includes('?'), 'Kategorie-DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')
    await navigateDirect(`${baseUrl}${K.checkElementTypesPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !!document.querySelector('table') && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeTypeName)}))`, 'Prüfmerkmaltyp besteht nach Kategorienlöschung weiter')
    await navigateDirect(`${baseUrl}${K.categoriesCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Formular für wiederverwendbaren Kategorienamen')
    await fill('#category-name', cascadeCategoryName.toLocaleUpperCase('de'))
    await click(`document.querySelector('button[type=submit]')`, 'Gleichnamige Kategorie in anderer Schreibweise anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(cascadeCategoryName.toLocaleUpperCase('de').toLocaleLowerCase('de'))}))`, 'Gleichnamige Kategorie erneut angelegt')
    return 'Prüfobjekt entfernt; ein Kategorie-DELETE ohne Version; Liste und h1-Fokus; Typ bleibt, Name wieder vergebbar'
  })

  await step('US-2.27 Löschdialog, Konfliktliste und Aktionen bei 320 px', async () => {
    const recreatedCategoryName = cascadeCategoryName.toLocaleUpperCase('de')
    const recreatedCategoryPath = `${K.categoriesPath }/${encodeURIComponent(recreatedCategoryName)}`
    await navigateDirect(`${baseUrl}${recreatedCategoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${recreatedCategoryName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Wieder angelegte Kategorie bei schmalem Viewport')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie-Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && !!document.querySelector('dialog[open] button.button--secondary')`, 'Dialog bei 320 px und sichere Aktion')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await clickText('dialog[open] button', 'Abbrechen', 'Löschdialog bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }
    return '320 px; Dialog und beide Aktionen bedienbar, kein horizontaler Seitenscroll'
  })

  const typeDeleteCategoryName = `Typloeschkategorie ${K.clientSuffix }`

  const typeDeleteName = `Typloeschung ${K.clientSuffix }`

  const typeDeleteCategoryPath = `${K.categoriesPath }/${encodeURIComponent(typeDeleteCategoryName)}`

  await step('US-2.28 eigene Kategorie, Prüfmerkmaltyp und Zuordnung anlegen', async () => {
    await navigateDirect(`${baseUrl}${K.categoriesCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.28')
    await fill('#category-name', typeDeleteCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.28 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(typeDeleteCategoryName)}))`, 'Eigene Kategorie für US-2.28 geladen')

    await navigateDirect(`${baseUrl}${K.checkElementTypeCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypeCreatePath )} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular für US-2.28')
    await fill('#check-element-type-name', typeDeleteName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.28 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Eigener Prüfmerkmaltyp für US-2.28 geladen')

    await navigateDirect(`${baseUrl}${typeDeleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeDeleteCategoryPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Eigene Kategorie für Zuordnung')
    await fill('[role=combobox]', typeDeleteName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${typeDeleteName} (`)}))`, 'Eigener Prüfmerkmaltyp ist zuordenbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp eigener Kategorie zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Eigene Zuordnung für US-2.28 geladen')
    return 'Eigene Kategorie, Prüfmerkmaltyp und Zuordnung aus diesem Abschnitt angelegt'
  })

  const typeEditPath = `${K.checkElementTypesPath }/${encodeURIComponent(typeDeleteName)}/edit`

  const typeDeleteTrigger = `button[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${typeDeleteName}‘ löschen`)}]`

  await step('US-2.28 Abbrechen und Escape -> Dialog nennt Typ, nichts gelöscht, Fokus zurück', async () => {
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeEditPath)} && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Typ-Pflege für Abbruch/Escape')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Prüfmerkmaltyp löschen öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Prüfmerkmaltyp ‚${typeDeleteName}‘ löschen?`)}`, 'Löschdialog nennt den Prüfmerkmaltyp')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus beim Typ-Löschen')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Escape schließt Dialog und stellt Fokus auf Auslöser wieder her')
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Prüfmerkmaltyp zur Abbrechenprüfung erneut öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'Typ-Löschdialog abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Abbrechen erhält den Prüfmerkmaltyp')
    await require(checkElementTypeDeleteRequests.length === before, 'Abbrechen oder Escape hat DELETE gesendet')
    return 'Dialog benennt den Typ; Abbrechen/Escape ohne Mutation und mit Rückfokus'
  })

  await step('US-2.28 Blockade -> Kategorienamen, Dialogfokus, Wiederholung und Auflösung', async () => {
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeEditPath)} && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Typ-Pflege vor blockiertem Löschen')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Blockierten Typ-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Löschaktion vor Bestätigung bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockiertes Typ-Löschen bestätigen')
    await waitExpression(`document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(typeDeleteCategoryName)})`, 'Blockade nennt eigene Kategorie')
    await waitExpression(`(() => { const button=document.querySelector('dialog[open] button.button--danger'); return Boolean(button && !button.disabled && document.activeElement===button) })()`, 'Fokus nach Blockade bleibt auf Hauptaktion im Dialog')
    await require(await evaluate(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(typeDeleteCategoryName)}`), 'Dialog oder Kategoriename in Referenzmeldung fehlt')
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Typ-Löschdialog abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Blockade abbrechen erhält Typ')
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Alte Blockademeldung beim erneuten Öffnen gelöscht')
    await clickText('dialog[open] button', 'Abbrechen', 'Erneuten blockierten Versuch schließen')
    await require(checkElementTypeDeleteRequests.length === before + 1, `Blockade muss genau ein DELETE ergeben, erhielt ${checkElementTypeDeleteRequests.length - before}`)

    await navigateDirect(`${baseUrl}${typeDeleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeDeleteCategoryPath)} && !!document.querySelector('.category-types__list li')`, 'Eigene Zuordnung zum Auflösen der Blockade')
    const assignmentRemove = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${typeDeleteName}‘ entfernen`)}]`
    await click(`document.querySelector(${JSON.stringify(assignmentRemove)})`, 'Blockierende Typzuordnung entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !!document.querySelector('dialog[open] button.button--danger')`, 'Zuordnungsdialog zum Auflösen der Blockade')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierende Typzuordnung entfernen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Blockierende Zuordnung entfernt')
    return 'CHECK_ELEMENT_TYPE_IN_USE nennt Kategorie und fokussiert Dialog; Zuordnung lässt sich gezielt entfernen'
  })

  await step('US-2.28 Typ löschen -> Liste, ein DELETE, h1-Fokus und Name wieder vergebbar', async () => {
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeEditPath)} && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Typ-Pflege nach Auflösen der Blockade')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Prüfmerkmaltyp endgültig löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Typ-Löschaktion vor Klick bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Prüfmerkmaltyp endgültig löschen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Prüfmerkmaltypenliste nach Löschen geladen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfmerkmaltypen-h1 nach Löschen')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Gelöschter Prüfmerkmaltyp fehlt in Liste')
    await require(checkElementTypeDeleteRequests.length === before + 1, `Erwartet genau ein Typ-DELETE, erhalten ${checkElementTypeDeleteRequests.length - before}`)
    await require(!checkElementTypeDeleteRequests.at(-1)?.includes('?'), 'Typ-DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')

    await navigateDirect(`${baseUrl}${K.checkElementTypeCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypeCreatePath )} && !!document.querySelector('#check-element-type-name')`, 'Formular für erneut vergebbaren Typnamen')
    await fill('#check-element-type-name', typeDeleteName.toLocaleUpperCase('de'))
    await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Gleichnamigen Prüfmerkmaltyp in anderer Schreibweise anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(typeDeleteName.toLocaleUpperCase('de').toLocaleLowerCase('de'))}))`, 'Gleichnamiger Prüfmerkmaltyp erneut angelegt')
    return 'Ein DELETE ohne Version; Liste und h1-Fokus; keine Erfolgsmeldung; Typname wieder vergebbar'
  })

  await step('US-2.28 Löschdialog, Blockademeldung, Namensliste und Aktionen bei 320 px', async () => {
    const recreatedTypeName = typeDeleteName.toLocaleUpperCase('de')
    const recreatedTypePath = `${K.checkElementTypesPath }/${encodeURIComponent(recreatedTypeName)}/edit`
    const recreatedTypeTrigger = `button[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${recreatedTypeName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await navigateDirect(`${baseUrl}${recreatedTypePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedTypePath)} && !!document.querySelector(${JSON.stringify(recreatedTypeTrigger)})`, 'Neu angelegter Prüfmerkmaltyp bei schmalem Viewport')
    await navigateDirect(`${baseUrl}${typeDeleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeDeleteCategoryPath)} && !!document.querySelector('[role=combobox]')`, 'Kategorie für 320-px-Blockade vorbereiten')
    await fill('[role=combobox]', recreatedTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(typeDeleteName.toLocaleLowerCase('de'))}))`, 'Wieder angelegter Typ für erneute Zuordnung')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Typ für 320-px-Blockade zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(typeDeleteName.toLocaleLowerCase('de'))}))`, 'Zuordnung für 320-px-Blockade geladen')
    await navigateDirect(`${baseUrl}${recreatedTypePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedTypePath)} && !!document.querySelector(${JSON.stringify(recreatedTypeTrigger)})`, 'Typ-Pflege für 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(`document.querySelector(${JSON.stringify(recreatedTypeTrigger)})`, 'Typ-Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && !!document.querySelector('dialog[open] button.button--secondary')`, 'Typ-Löschdialog bei 320 px und sichere Aktion')
      await click(`document.querySelector('dialog[open] button.button--danger')`, 'Typ-Löschung bei 320 px blockieren')
      await waitExpression(`!!document.querySelector('.reference-conflict ul') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(typeDeleteCategoryName)})`, 'Kategoriename im 320-px-Dialog')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Meldung, Namensliste oder beide Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Typ-Löschdialog bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }
    return '320 px; Dialog, Meldung, Kategorie und beide Aktionen bedienbar, kein horizontaler Seitenscroll'
  })

  const deletableEmptyClientName = `Leermandant ${K.clientSuffix }`

  const deletableBlockedClientName = `Inhaltsmandant ${K.clientSuffix }`

  const deletableEmptyClientPath = `/clients/${encodeURIComponent(deletableEmptyClientName)}/rename`

  const deletableBlockedClientPath = `/clients/${encodeURIComponent(deletableBlockedClientName)}/rename`

  const deletableCategoryName = `Löschinhalt ${K.clientSuffix }`

  const recreatedClientName = deletableEmptyClientName.toLocaleUpperCase('de')

  const recreatedClientPath = `/clients/${encodeURIComponent(recreatedClientName)}/rename`

  const deletionTrigger = (name) => `button[aria-label=${JSON.stringify(`Mandant ‚${name}‘ mit allen Daten löschen`)}]`

  await step('US-2.29 eigene Benutzer und zwei eigene Mandanten anlegen', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table') || location.pathname === '/login' && !!document.querySelector('#username') || document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Administratorzugriff für eigene Löschtestdaten')
    const needsAdminLogin = await evaluate(`location.pathname !== '/users' || !document.querySelector('table')`)
    if (needsAdminLogin) {
      if (await evaluate(`location.pathname !== '/login'`)) {
        await logout('Für Löschtestdaten als Administrator anmelden')
        await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Löschtestdaten')
      }
      await fill('#username', 'security_admin')
      await fill('#password', newPassword)
      await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für Löschtestdaten anmelden')
      await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste als Administrator für Löschtestdaten')
      S.loggedIn  = true
    }
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('.users-create-link')`, 'Benutzerliste für Löschmanager')
    await click(`document.querySelector('.users-create-link')`, 'Benutzer für Löschmanager anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Benutzerformular für Löschmanager')
    await fill('#new-username', S.deletionManagerName )
    await fill('#initial-password', deletionManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Löschmanager anlegen')
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(S.deletionManagerName )}))`, 'Eigener Löschmanager in Benutzerliste')
    S.deletionManagerCreated  = true
    await click(`document.querySelector('.users-create-link')`, 'Zweiten Benutzer für inhaltsreichen Mandanten anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular für zweiten eigenen Benutzer')
    await fill('#new-username', S.deletionOtherManagerName )
    await fill('#initial-password', deletionOtherManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten eigenen Benutzer anlegen')
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(S.deletionOtherManagerName )}))`, 'Zweiter eigener Benutzer in Benutzerliste')
    S.deletionOtherManagerCreated  = true

    const createClient = async (name, label) => {
      await navigateDirect(`${baseUrl}/clients/new`)
      await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, `${label}: Mandantenformular`)
      await fill('#client-name', name)
      await click(`document.querySelector('button[type=submit]')`, `${label} anlegen`)
      await waitExpression(`location.pathname === '/clients' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(name)}))`, `${label} in Mandantenliste`)
    }
    await createClient(deletableEmptyClientName, 'Leerer eigener Mandant')
    await createClient(deletableBlockedClientName, 'Eigener Mandant mit Inhalt')

    const emptyManagerPath = `/clients/${encodeURIComponent(deletableEmptyClientName)}/managers`
    await navigateDirect(`${baseUrl}${emptyManagerPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyManagerPath)} && !!document.querySelector('[role=combobox]')`, 'Managerzuordnung für leeren eigenen Mandanten')
    await fill('[role=combobox]', S.deletionManagerName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(S.deletionManagerName )})`, 'Eigener Löschmanager als Option')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Löschmanager dem leeren Mandanten zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(S.deletionManagerName )}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`, 'Löschmanager dem leeren Mandanten zugeordnet')

    const blockedManagerPath = `/clients/${encodeURIComponent(deletableBlockedClientName)}/managers`
    await navigateDirect(`${baseUrl}${blockedManagerPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(blockedManagerPath)} && !!document.querySelector('[role=combobox]')`, 'Managerzuordnung für inhaltsreichen Mandanten')
    await fill('[role=combobox]', S.deletionOtherManagerName )
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(S.deletionOtherManagerName )})`, 'Zweiter eigener Benutzer als Manageroption')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten Benutzer dem inhaltsreichen Mandanten zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(S.deletionOtherManagerName )}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`, 'Zweiter Benutzer dem inhaltsreichen Mandanten zugeordnet')
    await logout('Zum Managerwechsel abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Inhaltsmanager')
    S.loggedIn  = false
    await fill('#username', S.deletionOtherManagerName )
    await fill('#password', deletionOtherManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Inhaltsmanager anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('#current-password')`, 'Inhaltsmanager muss Passwort ändern')
    await fill('#current-password', deletionOtherManagerInitialPassword)
    await fill('#new-password', deletionOtherManagerNewPassword)
    await fill('#repeat-password', deletionOtherManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Inhaltsmanagerpasswort ändern')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(S.deletionOtherManagerName )})`, 'Inhaltsmanager nach Passwortwechsel angemeldet')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des Inhaltsmanagers')
    const blockedCategoriesPath = `/my-clients/${encodeURIComponent(deletableBlockedClientName)}/categories`
    const blockedCategoriesCreatePath = `${blockedCategoriesPath}/new`
    await navigateDirect(`${baseUrl}${blockedCategoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(blockedCategoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorieformular zum Füllen des blockierten Mandanten')
    await fill('#category-name', deletableCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für blockierten Mandanten anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(blockedCategoriesPath)} && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(deletableCategoryName)}))`, 'Kategorie im Manager-Mandanten angelegt')

    await logout('Zum Manager von A wechseln')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Manager von A')
    S.loggedIn  = false
    await fill('#username', S.deletionManagerName )
    await fill('#password', deletionManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager von A anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('#current-password')`, 'Manager von A muss Initialpasswort ändern')
    await fill('#current-password', deletionManagerInitialPassword)
    await fill('#new-password', deletionManagerNewPassword)
    await fill('#repeat-password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Passwort des Managers von A ändern')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(S.deletionManagerName )})`, 'Manager von A nach Passwortwechsel angemeldet')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des Managers von A')
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table') && document.querySelectorAll('tbody tr').length === 1`, 'Manager von A sieht genau einen Mandanten')
    await require(await evaluate(`document.querySelector('tbody tr')?.textContent.includes(${JSON.stringify(deletableEmptyClientName)}) && !document.body.innerText.includes(${JSON.stringify(deletableBlockedClientName)})`), 'Anna verwaltet nicht ausschließlich Mandant A')

    await logout('Zur Administratoranmeldung zurückkehren')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Administrator wiederherstellen')
    S.loggedIn  = false
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Mandanten')`, 'Administrator nach Manager-Sitzungswechsel')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${deletableBlockedClientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableBlockedClientPath)} && !!document.querySelector(${JSON.stringify(deletionTrigger(deletableBlockedClientName))})`, 'Pflegeansicht des inhaltsreichen eigenen Mandanten')
    return 'Eigener Manager anna und zwei eigene Mandanten; B hat eine Kategorie'
  })

  await step('US-2.29 Abbrechen und Escape -> nichts gelöscht, Auslöser wieder fokussiert', async () => {
    await navigateDirect(`${baseUrl}${deletableEmptyClientPath}`)
    const trigger = deletionTrigger(deletableEmptyClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableEmptyClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Pflegeansicht des leeren Mandanten')
    await waitExpression(`(() => { const button=document.querySelector(${JSON.stringify(trigger)}); return Boolean(button && !button.disabled) })()`, 'Löschschaltfläche vor Dialogklick bedienbar')
    const before = clientDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Leeren Mandanten löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Mandant ‚${deletableEmptyClientName}‘ mit allen Daten löschen?`)}`, 'Dialog nennt Mandant und alle Daten')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus beim Mandantenlöschen')
    await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.trim() === 'Der Mandant wird endgültig entfernt. Das lässt sich nicht rückgängig machen.'`), 'Bestätigungsdialog benennt die Löschfolge nicht vollständig')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus auf Auslöser wieder her')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Mandantenlöschdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('[role=alert]')`, 'Dialog ohne alte Meldung erneut geöffnet')
    await clickText('dialog[open] button', 'Abbrechen', 'Mandantenlöschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen erhält den Mandanten')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`), 'Fokus nach Abbrechen nicht auf dem auslösenden Löschknopf')
    await require(clientDeleteRequests.length === before, `Abbrechen oder Escape hat DELETE gesendet (${clientDeleteRequests.length - before})`)
    return 'Dialog benennt den Mandanten; Escape und Abbrechen unverändert mit Rückfokus'
  })

  await step('US-2.29 Mandant mit Inhalt -> Löschdialog nennt Folge, Abbruch erhält Daten', async () => {
    await navigateDirect(`${baseUrl}${deletableBlockedClientPath}`)
    const trigger = deletionTrigger(deletableBlockedClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableBlockedClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Pflegeansicht vor Blockade')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Löschdialog für Mandant mit Inhalt öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Mandantenlöschaktion bedienbar')
    const description=await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`)
    await require(description.includes('Endgültig entfernt werden: 1 Kategorie'), `Dialog nennt den Mandanteninhalt nicht: ${description}`)
    await clickText('dialog[open] button','Abbrechen','Mandantenlöschung sicher abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(trigger)})`, 'Abbruch erhält inhaltsreichen Mandanten')
    await logout('Zur Zugriffsprüfung des B-Managers abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Manager des inhaltsreichen Mandanten')
    S.loggedIn  = false
    await fill('#username', S.deletionOtherManagerName )
    await fill('#password', deletionOtherManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager des inhaltsreichen Mandanten anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(S.deletionOtherManagerName )})`, 'B-Manager nach Anmeldung')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des B-Managers')
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table') && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableBlockedClientName)}))`, 'Meine Mandanten zeigt den weiterhin zugeordneten B-Manager')
    await require(await evaluate(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableEmptyClientName)}))`), 'Liste des B-Managers enthält den Mandanten A')
    await logout('Zur Administratorbereinigung der B-Managerzuordnung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Administrator nach Zugriffsprüfung')
    S.loggedIn  = false
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator zur Bereinigung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator zur Bereinigung angemeldet')
    S.loggedIn  = true
    const blockedManagersPath = `/clients/${encodeURIComponent(deletableBlockedClientName)}/managers`
    await navigateDirect(`${baseUrl}${blockedManagersPath}`)
    const blockedManagerRevoke = `button[aria-label=${JSON.stringify(`Manager entziehen: ${S.deletionOtherManagerName }`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(blockedManagersPath)} && !!document.querySelector(${JSON.stringify(blockedManagerRevoke)})`, 'B-Managerzuordnung zum Entfernen geladen')
    await click(`document.querySelector(${JSON.stringify(blockedManagerRevoke)})`, 'B-Managerzuordnung zum Aufräumen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus beim Aufräumen der B-Zuordnung')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'B-Managerzuordnung aufräumen')
    await waitExpression(`!document.querySelector(${JSON.stringify(blockedManagerRevoke)}) && document.querySelector('.clients-count')?.textContent.trim() === '0 Manager'`, 'B-Managerzuordnung entfernt')
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(S.deletionOtherManagerName )}))`, 'Inhaltsmanager besteht als Benutzer')
    return 'Inhaltsreicher Mandant zeigt Löschfolgen; Abbruch erhält Inhalt und Zuordnung'
  })

  await step('US-2.29 leeren Mandanten löschen -> Liste, ein DELETE, Fokus und Name wiedervergebbar', async () => {
    await navigateDirect(`${baseUrl}${deletableEmptyClientPath}`)
    const trigger = deletionTrigger(deletableEmptyClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableEmptyClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Eigener leerer Mandant zum Löschen geladen')
    const before = clientDeleteRequests.length
    await waitExpression(`(() => { const button=document.querySelector(${JSON.stringify(trigger)}); return Boolean(button && !button.disabled) })()`, 'Mandantenlöschschaltfläche vor Bestätigung bedienbar')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Leeren Mandanten-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Bestätigungsaktion vor dem Löschen bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Leeren Mandanten endgültig löschen')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Mandantenliste nach Löschen geladen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandantenlisten-h1 nach Löschen')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableEmptyClientName)}))`, 'Gelöschter Mandant fehlt in geladener Liste')
    await require(clientDeleteRequests.length === before + 1 && clientDeleteRequests.at(-1)?.status === 204, `Erwartet genau ein DELETE mit 204, erhalten ${clientDeleteRequests.length - before} / ${clientDeleteRequests.at(-1)?.status}`)
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')

    await logout('Zum Zugriff des gelöschten Mandantenmanagers wechseln')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Manager nach Löschen von A')
    S.loggedIn  = false
    await fill('#username', S.deletionManagerName )
    await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager des gelöschten Mandanten anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(S.deletionManagerName )})`, 'A-Manager nach Anmeldung')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des A-Managers nach Löschung')
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && (!!document.querySelector('table') || document.body.innerText.includes('Ihnen ist noch kein Mandant zugeordnet.'))`, 'Meine Mandanten nach Löschung von A geladen')
    await require(await evaluate(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableEmptyClientName)})) && !document.body.innerText.includes(${JSON.stringify(deletableEmptyClientName)})`), 'Manager anna sieht A nach dessen Löschung weiterhin')
    await logout('Zum gelöschten Manager wechseln')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Administrator nach Manager')
    S.loggedIn  = false
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für alten Link anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administratoranmeldung nach Managerwechsel')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${deletableEmptyClientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableEmptyClientPath)} && document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, 'Alte Mandantenadresse zeigt nicht mehr vorhanden')
    await require(await evaluate(`[...document.querySelectorAll('a')].some((link) => link.getAttribute('href') === '/clients' && link.textContent.trim() === 'Zur Mandantenliste')`), 'Listenrückweg bei alter Adresse fehlt')

    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular für wiedervergebbaren Mandantennamen')
    await fill('#client-name', recreatedClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant gleichen Namens in anderer Schreibweise anlegen')
    await waitExpression(`location.pathname === '/clients' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(deletableEmptyClientName.toLocaleLowerCase('de'))}))`, 'Gleichnamiger Mandant nach Löschung neu angelegt')
    await navigateDirect(`${baseUrl}${recreatedClientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedClientPath)} && !!document.querySelector(${JSON.stringify(deletionTrigger(recreatedClientName))})`, 'Neue Pflegeansicht für gleichnamigen Mandanten')
    const recreatedManagersPath = `/clients/${encodeURIComponent(recreatedClientName)}/managers`
    await navigateDirect(`${baseUrl}${recreatedManagersPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedManagersPath)} && document.body.innerText.includes('Dieser Mandant hat noch keinen Manager.')`, 'Gleichnamiger neuer Mandant hat keine Manager')
    await clickText('nav a', 'Benutzer')
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(S.deletionManagerName )}))`, 'Eigener Löschmanager bleibt als Testbenutzer vorhanden')
    return 'Ein DELETE 204; Liste und h1-Fokus ohne Erfolgsmeldung; Manager bleibt, verliert Zugriff; alte Adresse und Neuanlage geprüft'
  })

  await step('US-2.29 Löschdialog und Zahlen bei 320 px', async () => {
    await navigateDirect(`${baseUrl}${deletableBlockedClientPath}`)
    const trigger = deletionTrigger(deletableBlockedClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableBlockedClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Inhaltsmandant für 320-px-Dialog geladen')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`(() => { const button=document.querySelector(${JSON.stringify(trigger)}); return Boolean(button && !button.disabled) })()`, 'Löschschaltfläche bei 320 px bedienbar')
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Mandantenlöschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !!document.querySelector('dialog[open] button.button--secondary')`, 'Löschdialog und sichere Aktion bei 320 px')
      await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus bei 320 px')
      await waitExpression(`!!document.querySelector('dialog[open] p')?.textContent.includes('Endgültig entfernt werden: 1 Kategorie')`, 'Anzahl der Inhalte bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog oder Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Mandantenlöschdialog bei 320 px abbrechen')
      await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Dialog bei 320 px ohne Löschen geschlossen')
    } finally { await restoreWindowViewport() }
    await logout('Zum bestehenden Managerpfad zurückkehren')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für folgenden Managerabschnitt')
    S.loggedIn  = false
    await fill('#username', S.userName )
    await fill('#password', managerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Bestehenden Managerpfad anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(S.userName )})`, 'Bestehender Managerpfad angemeldet')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Meine Mandanten')`, 'Bestehender Managerpfad nach US-2.29')
    S.loggedIn  = true
    return '320 px; Zahlen und beide Aktionen bedienbar, kein horizontaler Seitenscroll'
  })
}

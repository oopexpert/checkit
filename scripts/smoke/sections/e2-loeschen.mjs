export async function run(ctx) {
  const { step, navigateDirect, baseUrl, categoriesCreatePath, waitExpression, fill, click, categoriesPath, checkElementTypeCreatePath, checkElementTypesPath, pressKey, unitUnderTestCreatePath, unitsUnderTestPath, categoryTypeDeleteRequests, require, evaluate, pressEscape, clickText, send, restoreWindowViewport, clientSuffix, unitUnderTestDeleteRequests, categoryDeleteRequests, managerClientName, checkElementTypeDeleteRequests, logout, newPassword, loggedIn, deletionManagerName, deletionManagerInitialPassword, deletionManagerCreated, deletionOtherManagerName, deletionOtherManagerInitialPassword, deletionOtherManagerCreated, deletionOtherManagerNewPassword, deletionManagerNewPassword, clientDeleteRequests, userName, managerNewPassword, S, K } = ctx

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
}

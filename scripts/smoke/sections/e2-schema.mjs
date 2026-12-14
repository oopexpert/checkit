export async function run(ctx) {
  const { step, clickText, waitExpression, categoriesPath, require, evaluate, managerClientName, categoriesCreatePath, click, fill, categoryName, focusDescription, clientSuffix, pressEscape, navigateDirect, baseUrl, send, restoreWindowViewport, userName, pageState, pressKey, clickFirstLine, S, K } = ctx

  await step('US-2.17 Kategorienbereich -> Leerzustand, Aktion und h1-Fokus', async () => {
    await clickText('a', 'Kategorien', 'Bereich Kategorien')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && document.querySelector('h1')?.textContent.trim() === 'Kategorien'`, 'Kategorienseite')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorien-h1')
    await waitExpression(`document.body.innerText.includes('Noch keine Kategorien.')`, 'Kategorien-Leerzustand')
    await require(await evaluate(`document.title === ${JSON.stringify(`Kategorien von ${K.managerClientName } – CheckIt`)}`), 'Dokumenttitel nennt Kategorien und Mandant nicht')
    await require(await evaluate(`document.querySelector('a[href=${JSON.stringify(K.categoriesCreatePath )}]')?.textContent.trim() === 'Kategorie anlegen'`), 'Aktion Kategorie anlegen fehlt')
    await require(await evaluate(`!document.body.innerText.includes('0 Kategorien')`), 'Leerzustand zeigt eine Nullzählung')
    return 'Leerzustand, Aktion und h1-Fokus'
  })

  await step('US-2.17 Umlaut und & anlegen -> markierter, fokussierter Eintrag', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(K.categoriesCreatePath )}]')`, 'Kategorie anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Kategorienformular')
    await fill('#category-name', K.categoryName )
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(K.categoryName )}))`, 'Neue Kategorie in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(K.categoryName )})`, 'Fokus auf neuem Kategorieeintrag')
    const row = await evaluate(`[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(K.categoryName )}))?.textContent.trim()`)
    await require(row === `${K.categoryName } Neu angelegt`, `Name oder Markierung weicht ab: ${row}`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Kategorie'`), 'Zähler nennt nicht 1 Kategorie')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung nach Rückkehr zur Liste')
    return `Fokus=${await focusDescription()}; ${row}; 1 Kategorie`
  })

  await step('US-2.17 Duplikat mit anderer Schreibweise -> Feldfehler und Eingabe bleibt', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(K.categoriesCreatePath )}]')`, 'Kategorie erneut anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Formular für Duplikat')
    await fill('#category-name', K.categoryName .toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatmeldung am Kategorienfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(K.categoryName .toUpperCase())}`), 'Fokus oder Eingabe nach Duplikatfehler verloren')
    return 'CATEGORY_ALREADY_EXISTS/NAME_TAKEN mit Eingabeerhalt und Feldfokus'
  })

  await step('US-2.17 leerer Name -> Pflichtfehler und Fokus', async () => {
    await fill('#category-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leere Kategorie speichern')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Namen eingeben.'`, 'Pflichtfehler am Kategorienfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name')`), 'Fokus nach Pflichtfehler nicht auf dem Kategorienamen')
    return 'Pflichtfehler und Feldfokus'
  })

  await step('US-2.17 Abbrechen mit Eingabe -> Dialog, Escape bleibt', async () => {
    await fill('#category-name', `Verwerfen ${K.clientSuffix }`)
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog für Kategorie')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Sicherer Dialogfokus')
    await require(await evaluate(`document.querySelector('dialog[open]')?.innerText.includes('Die Angaben für die neue Kategorie gehen verloren.')`), 'Dialog benennt Konsequenz nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schließt Verwerfungsdialog')
    await require(await evaluate(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && document.querySelector('#category-name').value === ${JSON.stringify(`Verwerfen ${K.clientSuffix }`)}`), 'Escape hat Formular oder Eingabe verlassen')
    await require(await evaluate(`document.querySelector('form')?.contains(document.activeElement)`), `Fokus bleibt nach Escape nicht im Formular: ${await focusDescription()}`)
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Dialog erneut für Verwerfen')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && !document.querySelector('dialog[open]')`, 'Kategorienliste nach Abbruch')
    return 'Escape bearbeitet weiter; Verwerfen kehrt zur Liste zurück'
  })

  await step('US-2.18 Schreibweise ändern -> Marker und Fokus', async () => {
    const link = `a[aria-label=${JSON.stringify(`Kategorie ‚${K.categoryName }‘ umbenennen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(link)})`, 'Umbenennen-Link der Kategorie')
    await click(`document.querySelector(${JSON.stringify(link)})`, 'Kategorie umbenennen')
    await waitExpression(`!!document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(K.categoryName )}`, 'vorbelegtes Umbenennen-Formular')
    await fill('#category-name', K.categoryName .toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie umbenennen')
    const renamed = K.categoryName .toUpperCase()
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(renamed)}))`, 'umbenannte Kategorie in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(renamed)})`, 'Fokus auf umbenannter Kategorie')
    await require(await evaluate(`[...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.trim() === ${JSON.stringify(`${renamed} Umbenannt`)})`), 'Marker Umbenannt fehlt')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung nach Umbenennen')
    return `Fokus=${await focusDescription()}; ${renamed} Umbenannt`
  })

  const secondCategoryName = `Andere ${K.clientSuffix }`

  await step('US-2.18 Duplikat -> Feldfehler und Abbrechen', async () => {
    await navigateDirect(`${baseUrl}${K.categoriesCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesCreatePath )} && !!document.querySelector('#category-name')`, 'Formular für zweite Kategorie')
    await fill('#category-name', secondCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Zweite Kategorie anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && !!document.querySelector('table')`, 'Kategorienliste nach zweiter Anlage')
    const renamed = K.categoryName .toUpperCase()
    const renameLink = `a[aria-label=${JSON.stringify(`Kategorie ‚${renamed}‘ umbenennen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(renameLink)})`, 'Umbenennen-Link für zweite Prüfung')
    await click(`document.querySelector(${JSON.stringify(renameLink)})`, 'Kategorie mit Duplikat umbenennen')
    await waitExpression(`!!document.querySelector('#category-name')`, 'Umbenennen-Formular für Duplikat')
    await fill('#category-name', secondCategoryName.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat umbenennen')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler beim Umbenennen')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(secondCategoryName.toUpperCase())}`), 'Eingabe/Fokus nach Duplikat verloren')
    await fill('#category-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog beim Umbenennen')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && !document.querySelector('dialog[open]')`, 'Liste nach Abbrechen')
    return 'Duplikatfeldfehler mit Eingabeerhalt; Abbrechen fragt nach und verwirft'
  })

  const checkElementTypesPath = K.checkElementTypesPath = `/my-clients/${encodeURIComponent(K.managerClientName )}/check-element-types`

  const checkElementTypeCreatePath = K.checkElementTypeCreatePath = `${K.checkElementTypesPath }/new`

  const checkElementTypeName = `Fenster ${K.clientSuffix }`

  await step('US-2.19 Prüfmerkmaltypen öffnen -> Leerzustand und feste Aktion', async () => {
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(K.managerClientName )}`)
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(K.managerClientName )}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(K.managerClientName )} && !!document.querySelector('a[href=${JSON.stringify(K.checkElementTypesPath )}]')`, 'Mandantenübersicht vor Prüfmerkmaltypen')
    await click(`document.querySelector('a[href=${JSON.stringify(K.checkElementTypesPath )}]')`, 'Bereich Prüfmerkmaltypen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && document.querySelector('h1')?.textContent.trim() === 'Prüfmerkmaltypen'`, 'Prüfmerkmaltypenliste')
    await waitExpression(`document.body.innerText.includes('Noch keine Prüfmerkmaltypen.')`, 'Leerzustand Prüfmerkmaltypen')
    await require(await evaluate(`document.activeElement === document.querySelector('h1') && !!document.querySelector('a[href=${JSON.stringify(K.checkElementTypeCreatePath )}]')`), 'Fokus oder feste Aktion fehlt')
    return 'Leerzustand, Aktion und h1-Fokus'
  })

  await step('US-2.19 mit Einheit anlegen -> markiert, fokussiert und Stück', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(K.checkElementTypeCreatePath )}]')`, 'Prüfmerkmaltyp anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypeCreatePath )} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular')
    await fill('#check-element-type-name', checkElementTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.includes(${JSON.stringify(checkElementTypeName)}))`, 'Neuer Typ in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(checkElementTypeName)})`, 'Fokus auf neuem Typ')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))?.innerText ?? ''`)
    await require(row.toLowerCase().includes(checkElementTypeName.toLowerCase()) && row.includes('Neu angelegt') && row.includes('Stück'), `Markierung oder Einheit fehlt: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung')
    return `Markierter Eintrag mit Stück und Fokus=${await focusDescription()}`
  })

  await step('US-2.19 Duplikat -> Feldfehler, Einheit zu lang und Pflichtfeld', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(K.checkElementTypeCreatePath )}]')`, 'Prüfmerkmaltyp erneut anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypeCreatePath )} && !!document.querySelector('#check-element-type-name')`, 'Neues Prüfmerkmaltypformular')
    await fill('#check-element-type-name', checkElementTypeName.toUpperCase()); await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#cet-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-name') && document.querySelector('#check-element-type-name').value === ${JSON.stringify(checkElementTypeName.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#check-element-type-name', `Länge ${K.clientSuffix }`); await fill('#check-element-type-unit', 'x'.repeat(21))
    await click(`document.querySelector('button[type=submit]')`, 'Ungültige Einheit speichern')
    await waitExpression(`document.querySelector('#cet-unit-error')?.textContent.trim() === 'Die Einheit darf höchstens 20 Zeichen lang sein.'`, 'Einheitsfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-unit')`), 'Fokus nicht auf ungültiger Einheit')
    await fill('#check-element-type-name', ''); await fill('#check-element-type-unit', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Namen speichern')
    await waitExpression(`!!document.querySelector('#cet-name-error') && document.activeElement === document.querySelector('#check-element-type-name')`, 'Pflichtfehler und Fokus')
    return 'Duplikat und zu lange Einheit mit erhaltener Eingabe/Fokus; Pflichtfeld'
  })

  await step('US-2.19 Eingaben abbrechen -> Verwerfungsdialog', async () => {
    await fill('#check-element-type-name', `Verwerfen ${K.clientSuffix }`); await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog')
    await require(await evaluate(`document.querySelector('dialog[open]')?.innerText.includes('Die Angaben für den neuen Prüfmerkmaltyp gehen verloren.')`), 'Dialog benennt verworfene Angaben nicht')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !document.querySelector('dialog[open]')`, 'Liste nach Verwerfen')
    return 'Verwerfen bestätigt und zur Liste zurückgekehrt'
  })

  await step('US-2.19 ohne Einheit -> Strich und zugängliche Beschriftung', async () => {
    const withoutUnitName = `Fläche ${K.clientSuffix }`
    await navigateDirect(`${baseUrl}${K.checkElementTypeCreatePath }`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Formular ohne Einheit')
    await fill('#check-element-type-name', withoutUnitName); await click(`document.querySelector('button[type=submit]')`, 'Typ ohne Einheit speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(withoutUnitName.toLowerCase())}))`, 'Typ ohne Einheit gelistet')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(withoutUnitName.toLowerCase())}) && [...row.querySelectorAll('td')].some((cell) => cell.textContent.trim() === '–' && cell.querySelector('[aria-label="ohne Einheit"]')))`), 'Strich oder zugänglicher Text ohne Einheit fehlt')
    return 'Ohne Einheit als – mit zugänglicher Beschriftung'
  })

  await step('US-2.19 Prüfmerkmaltypen bei 320 px und Rücklink', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${K.checkElementTypesPath }`)
      await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !!document.querySelector('table')`, 'Typenliste bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Typenliste: Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(K.managerClientName )}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(K.managerClientName )}`, 'Mandantenübersicht nach Typenbereich')
    return '320 px ohne horizontalen Seitenscroll; Mandanten-Rücklink'
  })

  await step('US-2.20 Einheit ändern -> Geändert-Marker, persistiert nach Neuladen und Fokus', async () => {
    await navigateDirect(`${baseUrl}${K.checkElementTypesPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !!document.querySelector('tbody tr')`, 'Typenliste vor dem Aendern')
    const editLink = `a[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${checkElementTypeName}‘ ändern`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(editLink)})`, 'Ändern-Link des Prüfmerkmaltyps')
    await click(`document.querySelector(${JSON.stringify(editLink)})`, 'Prüfmerkmaltyp ändern')
    const editPath = `${K.checkElementTypesPath }/${encodeURIComponent(checkElementTypeName)}/edit`
    await waitExpression(`location.pathname === ${JSON.stringify(editPath)} && !!document.querySelector('#check-element-type-unit')`, 'vorbelegtes Bearbeitungsformular')
    await require(await evaluate(`document.querySelector('#check-element-type-unit').value === 'Stück'`), 'Vorhandene Einheit fehlt')
    await fill('#check-element-type-unit', 'm²')
    await click(`document.querySelector('button[type=submit]')`, 'Änderungen speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !!document.querySelector('tbody tr')`, 'Prüfmerkmaltypenliste nach Änderung')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))?.innerText ?? ''`)
    await require(row.toLowerCase().includes(checkElementTypeName.toLowerCase()) && row.includes('Geändert') && row.includes('m²'), `Änderungsmarker oder Einheit fehlt: ${row}`)
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())})`, 'Fokus auf geändertem Prüfmerkmaltyp')
    await navigateDirect(`${baseUrl}${K.checkElementTypesPath }`)
    await waitExpression(`[...document.querySelectorAll('tbody tr')].some((item) => item.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}) && item.innerText.includes('m²'))`, 'Einheit nach Neuladen gespeichert')
    return `m² bleibt nach Neuladen; Fokus=${await focusDescription()}`
  })

  await step('US-2.20 Einheit leeren -> ohne Einheit; Duplikat und zu lange Einheit zeigen Feldfehler', async () => {
    const editLink = `a[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${checkElementTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(editLink)})`, 'Einheit erneut ändern')
    await waitExpression(`!!document.querySelector('#check-element-type-unit')`, 'Einheitenformular')
    await fill('#check-element-type-unit', '')
    await click(`document.querySelector('button[type=submit]')`, 'Einheit leeren')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}) && row.querySelector('[aria-label="ohne Einheit"]'))`, 'Typ ohne Einheit in Liste')
    await click(`document.querySelector(${JSON.stringify(editLink)})`, 'Bearbeitung für Duplikat öffnen')
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Bearbeitungsformular für Duplikat')
    await fill('#check-element-type-name', `Fläche ${K.clientSuffix }`)
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#cet-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Namensfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-name')`), 'Fokus nach Duplikatfehler fehlt')
    await fill('#check-element-type-name', checkElementTypeName)
    await fill('#check-element-type-unit', 'x'.repeat(21))
    await click(`document.querySelector('button[type=submit]')`, 'Zu lange Einheit speichern')
    await waitExpression(`document.querySelector('#cet-unit-error')?.textContent.trim() === 'Die Einheit darf höchstens 20 Zeichen lang sein.'`, 'Einheitsfehler am Feld')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-unit')`), 'Fokus nach Einheitsfehler fehlt')
    await fill('#check-element-type-unit', 'm²')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog für Prüfmerkmaltyp')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !document.querySelector('dialog[open]')`, 'Liste nach Verwerfen')
    return 'Einheit leer, Duplikat und Einheit >20 mit Feldfehler; Abbrechen fragt nach'
  })

  const unitsUnderTestPath = K.unitsUnderTestPath = `/my-clients/${encodeURIComponent(K.managerClientName )}/units-under-test`

  const unitUnderTestCreatePath = K.unitUnderTestCreatePath = `${K.unitsUnderTestPath }/new`

  const unitUnderTestName = `Raum ${K.clientSuffix }`

  await step('US-2.21 Prüfobjekteliste direkt öffnen -> Leerzustand und feste Aktion', async () => {
    await navigateDirect(`${baseUrl}${K.unitsUnderTestPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && document.querySelector('h1')?.textContent.trim() === 'Prüfobjekte'`, 'Prüfobjekte h1')
    await waitExpression(`document.body.innerText.includes('Noch keine Prüfobjekte.')`, 'Prüfobjekt-Leerzustand')
    await require(await evaluate(`!!document.querySelector('a[href=${JSON.stringify(K.unitUnderTestCreatePath )}]') && document.activeElement === document.querySelector('h1')`), 'Feste Aktion oder Seitenfokus fehlt')
    return 'Leerzustand, Aktion und h1-Fokus'
  })

  await step('US-2.21 Kategorieauswahl per Tastatur, Umlaut und Fokusmarker', async () => {
    await navigateDirect(`${baseUrl}${K.unitUnderTestCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitUnderTestCreatePath )} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular und Kategorieauswahl')
    await fill('#unit-under-test-name', unitUnderTestName)
    await fill('[role=combobox]', K.categoryName )
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(unitUnderTestName.toLowerCase())}))`, 'Neu angelegtes Prüfobjekt')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.toLowerCase().includes(${JSON.stringify(unitUnderTestName.toLowerCase())})`, 'Fokus auf neuem Prüfobjekt')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.innerText.toLowerCase().includes(${JSON.stringify(unitUnderTestName.toLowerCase())}))?.innerText ?? ''`)
    await require(row.toLowerCase().includes(unitUnderTestName.toLowerCase()) && row.includes('Neu angelegt') && row.toLowerCase().includes(K.categoryName .toLowerCase()), `Marker, Name oder Kategorie fehlt: ${row}`)
    return 'Umlaut-Kategorie gewählt; neuer Eintrag markiert und fokussiert'
  })

  await step('US-2.21 Duplikat, Pflichtfehler, Verwerfen und 320 px', async () => {
    await navigateDirect(`${baseUrl}${K.unitUnderTestCreatePath }`)
    await waitExpression(`!!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für Fehlerpfade')
    await fill('#unit-under-test-name', unitUnderTestName.toUpperCase())
    await fill('[role=combobox]', K.categoryName )
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#unit-under-test-name')?.parentElement?.querySelector('.field-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#unit-under-test-name') && document.querySelector('#unit-under-test-name').value === ${JSON.stringify(unitUnderTestName.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#unit-under-test-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Namen absenden')
    await waitExpression(`!!document.querySelector('#unit-under-test-name').parentElement.querySelector('.field-error') && document.activeElement === document.querySelector('#unit-under-test-name')`, 'Namenspflichtfehler')
    await fill('#unit-under-test-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Angaben für das neue Prüfobjekt gehen verloren.')`, 'Verwerfungsdialog')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && !document.querySelector('dialog[open]')`, 'Zurück zur Prüfobjektliste')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try { await navigateDirect(`${baseUrl}${K.unitsUnderTestPath }`); await waitExpression(`!!document.querySelector('table')`, 'Prüfobjekttabelle bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüfobjekte: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await navigateDirect(`${baseUrl}${K.unitsUnderTestPath }`)
    await waitExpression(`!!document.querySelector('a.manager-back-link--top') && document.querySelector('a.manager-back-link--top').textContent.trim() === 'Zur Mandantenübersicht'`, 'Mandanten-Rücklink oben im Inhalt')
    return 'Duplikat und Pflichtfehler erhalten Eingabe/Fokus; Abbruchdialog, 320 px und Rücklink'
  })

  const renamedUnitName = unitUnderTestName.toLocaleUpperCase('de')

  const duplicateUnitName = `Zweitraum ${K.clientSuffix }`

  const unitUnderTestRenamePath = (name) => `${K.unitsUnderTestPath }/${encodeURIComponent(name)}/rename`

  await step('US-2.22 direkt öffnen und Schreibweise ändern -> Marker und Fokus', async () => {
    await navigateDirect(`${baseUrl}${unitUnderTestRenamePath(unitUnderTestName)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestRenamePath(unitUnderTestName))} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('#unit-under-test-category')`, 'Prüfobjekt-Umbenennen-Seite')
    await require(await evaluate(`document.querySelector('#unit-under-test-name').value === ${JSON.stringify(unitUnderTestName)} && document.querySelector('#unit-under-test-category').readOnly && document.querySelector('#unit-under-test-category-hint')?.textContent.includes('Die Kategorie lässt sich nicht ändern.')`), 'Vorbelegung oder schreibgeschützte Kategorie fehlt')
    await fill('#unit-under-test-name', renamedUnitName)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt umbenennen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.toLowerCase().includes(${JSON.stringify(renamedUnitName.toLowerCase())}) && cell.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.toLowerCase().includes(${JSON.stringify(renamedUnitName.toLowerCase())})`, 'Fokus auf umbenanntem Prüfobjekt')
    return 'Schreibweise geändert, Kategorie blieb lesbar, Marker und Fokus vorhanden'
  })

  await step('US-2.22 Duplikatfehler und Abbrechen', async () => {
    await navigateDirect(`${baseUrl}${K.unitUnderTestCreatePath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitUnderTestCreatePath )} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Formular für zweites Prüfobjekt')
    await fill('#unit-under-test-name', duplicateUnitName)
    await fill('[role=combobox]', K.categoryName )
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await click(`document.querySelector('button[type=submit]')`, 'Zweites Prüfobjekt anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.includes(${JSON.stringify(duplicateUnitName)}))`, 'Zweites Prüfobjekt steht in der Liste')
    await navigateDirect(`${baseUrl}${unitUnderTestRenamePath(renamedUnitName)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestRenamePath(renamedUnitName))} && !!document.querySelector('#unit-under-test-name')`, 'Umbenennen für Duplikat')
    await fill('#unit-under-test-name', duplicateUnitName.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat umbenennen')
    await waitExpression(`document.querySelector('#unit-under-test-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Namensfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#unit-under-test-name') && document.querySelector('#unit-under-test-name').value === ${JSON.stringify(duplicateUnitName.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#unit-under-test-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Änderungen am Prüfobjekt gehen verloren.')`, 'Verwerfungsdialog für Prüfobjekt')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && !document.querySelector('dialog[open]')`, 'Liste nach Abbrechen')
    return 'Namenskonflikt zeigt Feldfehler und Eingabe; Abbrechen mit Rückfrage'
  })

  await step('US-2.32 Startseite listet zuletzt bearbeitete Objekte', async () => {
    const expectedPath = `${K.unitsUnderTestPath }/${encodeURIComponent(duplicateUnitName)}`
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && [...document.querySelectorAll('section')].some((section) => section.querySelector('h2')?.textContent.trim() === 'Zuletzt bearbeitet' && !!section.querySelector('li a'))`, 'Konkreter Zuletzt-bearbeitet-Abschnitt mit Eintrag auf Manager-Startseite')
    const details = await evaluate(`(() => { const section=[...document.querySelectorAll('section')].find((item)=>item.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet'); const rows=[...section.querySelectorAll('li')].map((row)=>({text:row.innerText,link:row.querySelector('a')?.getAttribute('href'),time:row.querySelector('time')?.textContent.trim(),dateTime:row.querySelector('time')?.getAttribute('datetime')})); return {rows,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth} })()`)
    await require(details.rows.length >= 1 && details.rows.length <= 5, `Erwartet 1 bis 5 Einträge: ${details.rows.length}`)
    await require(details.rows.every((row) => row.link?.startsWith('/my-clients/') && !row.link.split('/').some((segment) => /^\d+$/.test(segment))), `Link enthält keinen Mandantenpfad oder eine ID: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => row.text.includes('Kategorie') || row.text.includes('Prüfmerkmaltyp') || row.text.includes('Prüfobjekt')), `Art fehlt: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => /^\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr$/.test(row.time ?? '') && !!row.dateTime), `Zeitformat oder dateTime ungültig: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => row.text.includes(`von ${S.userName }`)), `Bearbeiter ist nicht ${S.userName }: ${JSON.stringify(details.rows)}`)
    await require(details.rows[0].link === expectedPath && details.rows[0].text.includes(duplicateUnitName), `Zuletzt bearbeitetes Prüfobjekt steht nicht vorn: ${JSON.stringify(details.rows[0])}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    let mobileWidths
    try {
      await waitExpression(`!![...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet')?.querySelector('li a')`, 'Eintragslink bei 320 px')
      mobileWidths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(mobileWidths.scroll <= mobileWidths.client && mobileWidths.client <= 320, `Startseite mit zuletzt bearbeitetem Abschnitt scrollt horizontal: ${JSON.stringify(mobileWidths)}`)
    } finally { await restoreWindowViewport() }
    await waitExpression(`location.pathname === '/' && !![...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet')?.querySelector('li a')`, 'Konkreter Eintrag nach Viewport-Wiederherstellung')
    await click(`[...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet').querySelector('li a')`, 'Zuletzt bearbeitetes Objekt öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(expectedPath)} && document.querySelector('h1')?.textContent.includes(${JSON.stringify(duplicateUnitName)})`, 'Prüfobjektseite des ersten Eintrags')
    const destination = await evaluate(`({path:location.pathname,heading:document.querySelector('h1')?.textContent.trim()})`)
    await click(`document.querySelector('.app-brand')`, 'Logo zur Startseite')
    await waitExpression(`location.pathname === '/' && [...document.querySelectorAll('section')].some((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet' && !!section.querySelector('li a'))`, 'Zurück auf Manager-Startseite mit Eintrag')
    return `Manager=${S.userName }; Anzahl=${details.rows.length}; zuerst=${details.rows[0].link}; Ziel=${destination.path}; 320 px=${mobileWidths.scroll}/${mobileWidths.client}`
  })

  // US-2.32 endet im Managerpfad nach der Rueckkehr ueber den Logo-Link auf '/' mit Eintraegen.
  const categoryDetailName = K.categoryName .toUpperCase()

  const categoryDetailPath = `${K.categoriesPath }/${encodeURIComponent(categoryDetailName)}`

  await step('US-2.23 Kategorie über Namenslink öffnen -> h1, Titel und Zuordnungsformular', async () => {
    await navigateDirect(`${baseUrl}${K.checkElementTypesPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && !!document.querySelector('table')`, 'Prüfmerkmaltypen für Kategoriezuordnung')
    const typeExists = await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))`)
    if (!typeExists) {
      await navigateDirect(`${baseUrl}${K.checkElementTypeCreatePath }`)
      await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypeCreatePath )} && !!document.querySelector('#check-element-type-name')`, 'Formular zum Anlegen des fehlenden Typs')
      await fill('#check-element-type-name', checkElementTypeName)
      await fill('#check-element-type-unit', 'Stück')
      await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für Kategorie anlegen')
      await waitExpression(`location.pathname === ${JSON.stringify(K.checkElementTypesPath )} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.includes(${JSON.stringify(checkElementTypeName)}))`, 'Fehlender Prüfmerkmaltyp angelegt')
    }
    await navigateDirect(`${baseUrl}${K.categoriesPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && !![...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(categoryDetailName)})`, 'Kategoriename als Detail-Link')
    await click(`[...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(categoryDetailName)})`, 'Kategorie öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoryDetailPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Kategorie-Detail und Zuordnungsformular')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorie-h1')
    await require(await evaluate(`document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Kategorie ‚${categoryDetailName}‘`)}`), 'Detailseitenüberschrift weicht ab')
    await require(await evaluate(`document.title === ${JSON.stringify(`Kategorie ${categoryDetailName} – ${K.managerClientName } – CheckIt`)}`), 'Dokumenttitel nennt Kategorie und Mandant nicht')
    return await pageState()
  })

  await step('US-2.23 Typ zuordnen -> Neu-Marker, Zähler und Auswahlfokus', async () => {
    const typeInput = '[role=combobox]'
    await fill(typeInput, checkElementTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Prüfmerkmaltyp mit aktueller Einheit in Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.innerText.includes(${JSON.stringify(checkElementTypeName)}) && item.innerText.includes('Neu zugeordnet'))`, 'Neu zugeordneter Prüfmerkmaltyp')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus nach Zuordnung im Auswahlfeld')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`), 'Zuordnungszähler ist nicht 1')
    await require(await evaluate(`document.querySelector('[role=combobox]').value === '' && document.querySelector('#category-type-importance').value === ''`), 'Zuordnungsformular wurde nicht geleert')
    return 'Neu zugeordnet; 1 Prüfmerkmaltyp; Auswahlfeld fokussiert'
  })

  await step('US-2.23 Gewichtung ändern -> Zahl gespeichert und Fokus zum Auslöser', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Gewichtung von ‚${checkElementTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtung ändern')
    await waitExpression(`!!document.querySelector('.category-types__edit input[type=number]')`, 'Inline-Gewichtungsfeld')
    await waitExpression(`document.activeElement === document.querySelector('.category-types__edit input[type=number]')`, 'Fokus im Zahlenfeld')
    await fill('.category-types__edit input[type=number]', '7')
    await clickText('.category-types__edit button', 'Gewichtung speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Fokus zurück auf Gewichtungsauslöser')
    await require(await evaluate(`[...document.querySelectorAll('.category-types__list li')].some((item) => item.innerText.includes(${JSON.stringify(checkElementTypeName)}) && item.innerText.includes('Gewichtung 7'))`), 'Neue Gewichtung wird nicht angezeigt')
    return 'Gewichtung 7; Auslöser fokussiert'
  })

  await step('US-2.23 Gewichtung 11 und leer -> Feldfehler mit Eingabe und Fokus', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Gewichtung von ‚${checkElementTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtung erneut ändern')
    await waitExpression(`!!document.querySelector('.category-types__edit input[type=number]')`, 'Zahlenfeld für Gewichtungsfehler')
    const input = '.category-types__edit input[type=number]'
    await fill(input, '11')
    await clickText('.category-types__edit button', 'Gewichtung speichern')
    await waitExpression(`document.querySelector('.category-types__edit .field-error')?.textContent.trim() === 'Die Gewichtung muss eine ganze Zahl von 1 bis 10 sein.'`, 'Bereichsfehler an der Gewichtung')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(input)}) && document.querySelector(${JSON.stringify(input)}).value === '11'`), 'Fokus oder Eingabe bei Gewichtung 11 verloren')
    await fill(input, '')
    await clickText('.category-types__edit button', 'Gewichtung speichern')
    await waitExpression(`document.querySelector('.category-types__edit .field-error')?.textContent.trim() === 'Geben Sie eine Gewichtung an.'`, 'Pflichtfehler an der Gewichtung')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(input)}) && document.querySelector(${JSON.stringify(input)}).value === ''`), 'Fokus oder leere Eingabe verloren')
    await clickText('.category-types__edit button', 'Abbrechen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtungszeile nach Abbrechen')
    return 'Gewichtung 11 und leer zeigen exakten Feldfehler; Feldfokus und Eingabe bleiben'
  })

  await step('US-2.23 Detailseite bei 320 px und Rückweg zur Kategorienliste', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${categoryDetailPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(categoryDetailPath)} && !!document.querySelector('.category-types')`, 'Kategorie-Detail bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kategorie-Detail: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zurück zu den Kategorien')
    await waitExpression(`location.pathname === ${JSON.stringify(K.categoriesPath )} && !!document.querySelector('table')`, 'Kategorienliste als Rückweg')
    return '320 px ohne horizontalen Seitenscroll; Kategorienliste erreichbar'
  })

  const checkElementUnitName = renamedUnitName

  const checkElementDetailPath = `${K.unitsUnderTestPath }/${encodeURIComponent(checkElementUnitName)}`

  const removalCategoryName = K.removalCategoryName = `Löschkategorie ${K.clientSuffix }`

  const removalTypeName = K.removalTypeName = `Löschtyp ${K.clientSuffix }`

  const removalUnitName = K.removalUnitName = `Löschraum ${K.clientSuffix }`

  const removalCategoryPath = K.removalCategoryPath = `${K.categoriesPath }/${encodeURIComponent(K.removalCategoryName )}`

  const removalUnitPath = K.removalUnitPath = `${K.unitsUnderTestPath }/${encodeURIComponent(K.removalUnitName )}`

  await step('US-2.24 Prüfobjekt über Namenslink öffnen -> Detail und Kategoriezuordnung bereitstellen', async () => {
    await navigateDirect(`${baseUrl}${K.unitsUnderTestPath }`)
    const nameLink = `a[href=${JSON.stringify(checkElementDetailPath)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && !!document.querySelector(${JSON.stringify(nameLink)})`, 'Prüfobjekt-Namenslink')
    const linkDetails = await evaluate(`(() => { const link=document.querySelector(${JSON.stringify(nameLink)}); return link ? {text:link.textContent.trim(), href:link.getAttribute('href'), absolute:link.href} : null })()`)
    await require(linkDetails?.text.toLowerCase() === checkElementUnitName.toLowerCase(), `Namenslinktext stimmt nicht: ${JSON.stringify(linkDetails)}`)
    await require(linkDetails?.href === checkElementDetailPath, `Namenslinkziel stimmt nicht: ${JSON.stringify(linkDetails)}`)
    await clickFirstLine(`document.querySelector(${JSON.stringify(nameLink)})`, 'Prüfobjekt öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementDetailPath)}`, `Navigation zum Namenslinkziel ${checkElementDetailPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfobjekt ‚${checkElementUnitName}‘`)}`, 'Prüfobjektdetailseite')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfobjekt-h1')
    await require(await evaluate(`document.title === ${JSON.stringify(`Prüfobjekt ${checkElementUnitName} – ${K.managerClientName } – CheckIt`)}`), 'Dokumenttitel nennt Prüfobjekt und Mandant nicht')

    // Frühere Storyabschnitte dürfen Zuordnungen geändert haben. Stelle den erwarteten Typ hier über die UI sicher.
    await navigateDirect(`${baseUrl}${categoryDetailPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoryDetailPath)} && !!document.querySelector('.category-types h2') && !!document.querySelector('.category-types__list li, .category-types [role=combobox]')`, 'Kategorie mit geladenem Zuordnungsabschnitt')
    const assigned = await evaluate(`[...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))`)
    if (!assigned) {
      await fill('[role=combobox]', checkElementTypeName)
      await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Prüfmerkmaltyp für Kategoriezuordnung')
      await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
      await fill('#category-type-importance', '5')
      await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp zuordnen')
      await waitExpression(`[...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))`, 'Typ der Kategorie zugeordnet')
    }
    await navigateDirect(`${baseUrl}${checkElementDetailPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementDetailPath)} && !!document.querySelector('.check-elements h2') && !!document.querySelector('[role=combobox]')`, 'Detailseite mit Auswahlfeld')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus nach direkter Detailnavigation')
    return 'Namenslink öffnet Detail; Typzuordnung wird im eigenen Abschnitt bereitgestellt'
  })

  await step('US-2.24 Prüfmerkmal anlegen -> Neu-Marker, Zähler und Fokus', async () => {
    const typeInput = '[role=combobox]'
    await fill(typeInput, checkElementTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Zugeordneter Prüfmerkmaltyp verfügbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    const choice = await evaluate(`document.querySelector(${JSON.stringify(typeInput)}).value`)
    await fill('#check-element-default-quantity', '12')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(checkElementTypeName)}) && item.textContent.includes('Neu angelegt'))`, 'Neu angelegtes Prüfmerkmal')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('.check-elements__list li .check-elements__name')].find((item) => item.textContent.includes(${JSON.stringify(checkElementTypeName)}) && item.textContent.includes('Neu angelegt'))`, 'Fokus auf neuem Prüfmerkmal bei letztem Typ')
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`), 'Prüfmerkmalszähler nach Anlegen ist nicht 1')
    await require(await evaluate(`!document.querySelector(${JSON.stringify(typeInput)}) && !document.querySelector('#check-element-default-quantity') && document.body.innerText.includes('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')`), 'Formular oder Hinweis für vollständig verwendete Typen stimmt nicht')
    await require(await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(`${choice} – Standardmenge 12`)}))`), 'Prüfmerkmal mit Standardmenge 12 fehlt')
    const accessibleName = await evaluate(`document.activeElement?.getAttribute('aria-label')`)
    await require(accessibleName?.startsWith(`Prüfmerkmal ‚${checkElementTypeName}‘ (`) && accessibleName.endsWith('), Neu angelegt'), `Der neue Eintrag hat keinen zugänglichen Namen mit Typ und Markierung: ${accessibleName}`)
    return `Neu-Marker; Prüfmerkmale (1); letzter Typ, Formular ausgeblendet und Eintrag fokussiert; ${choice}`
  })

  await step('US-2.24 Standardmenge ändern und leeren -> Fokus zum Auslöser', async () => {
    const accessibleName = `Standardmenge von ‚${checkElementTypeName}‘ ändern`
    const trigger = `button[aria-label=${JSON.stringify(accessibleName)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Standardmenge ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity') && document.activeElement === document.querySelector('#check-element-edit-default-quantity')`, 'Inline-Standardmengenfeld')
    await fill('#check-element-edit-default-quantity', '24')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Fokus zurück auf Standardmengen-Auslöser')
    await require(await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(`${checkElementTypeName} (`)}) && item.textContent.includes('Standardmenge 24'))`), 'Standardmenge 24 wird nicht angezeigt')

    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Standardmenge erneut ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')`, 'Inline-Feld zum Leeren')
    await fill('#check-element-edit-default-quantity', '')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)}) && [...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(`${checkElementTypeName} (`)}) && item.textContent.includes('ohne Standardmenge'))`, 'Leere Standardmenge und Auslöserfokus')
    return 'Standardmenge 24 gespeichert, dann geleert; Fokus jeweils zum Auslöser'
  })

  await step('US-2.24 Prüfmerkmal entfernen -> Dialogfokus, bestätigte Entfernung und Abschnittsfokus', async () => {
    const removeName = `Prüfmerkmal ‚${checkElementTypeName}‘ entfernen`
    await click(`[...document.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === ${JSON.stringify(removeName)})`, 'Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes(${JSON.stringify(`Prüfmerkmal ‚${checkElementTypeName}‘ von ‚${checkElementUnitName}‘ entfernen?`)})`, 'Prüfmerkmal-Bestätigungsdialog')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus Abbrechen')
    await require(await evaluate(`document.querySelector('dialog[open]').innerText.includes('Das Prüfmerkmal und seine Standardmenge werden endgültig entfernt. Der Prüfmerkmaltyp bleibt der Kategorie zugeordnet.')`), 'Gezielte Löschfolge fehlt im Dialog')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen')
    await waitExpression(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)' && document.activeElement === document.querySelector('.check-elements h2')`, 'Prüfmerkmalszähler und Fokus nach Entfernen')
    await require(await evaluate(`!document.querySelector('.check-elements__list li') && !document.querySelector('[role=alert]')`), 'Prüfmerkmal bleibt stehen oder Erfolgsmeldung wird angezeigt')
    return 'Abbrechen zuerst fokussiert; bestätigt entfernt; Prüfmerkmale (0), Abschnittsüberschrift fokussiert'
  })

  await step('US-2.24 Standardmenge 0 -> Feldfehler, Fokus und Eingabe bleiben', async () => {
    await waitExpression(`!!document.querySelector('#check-element-default-quantity') && !!document.querySelector('[role=combobox]')`, 'Formular nach Entfernen wieder verfügbar')
    // Typ zuerst waehlen: Ohne Typ meldet die Schnittstelle beide Feldfehler und der Fokus geht korrekt auf das Typfeld (AC3).
    await fill('[role=combobox]', checkElementTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Prüfmerkmaltyp für den Fehlerpfad verfügbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#check-element-default-quantity', '0')
    await click(`document.querySelector('button[type=submit]')`, 'Ungültige Standardmenge anlegen')
    await waitExpression(`document.querySelector('#check-element-default-quantity-error')?.textContent.trim() === 'Die Standardmenge muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.'`, 'Fehler zur Standardmenge am Feld')
    const failureState = await evaluate(`({focused:document.activeElement === document.querySelector('#check-element-default-quantity'), value:document.querySelector('#check-element-default-quantity').value, describedBy:document.querySelector('#check-element-default-quantity').getAttribute('aria-describedby'), error:document.querySelector('#check-element-default-quantity-error').textContent.trim()})`)
    await require(failureState.focused && failureState.value === '0' && failureState.describedBy.includes('check-element-default-quantity-error'), `Fokus, Eingabe oder Fehlerverknüpfung nach Standardmengenfehler falsch: ${JSON.stringify(failureState)}`)
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)'`), 'Ungültige Standardmenge hat ein Prüfmerkmal angelegt')
    return 'Exakter Feldfehler; Feld bleibt fokussiert, Wert 0 erhalten und nichts angelegt'
  })

  await step('US-2.24 Detailseite bei 320 px ohne Seitenscroll und Rückweg', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${checkElementDetailPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(checkElementDetailPath)} && !!document.querySelector('.check-elements')`, 'Prüfobjektdetail bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüfobjektdetail: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zurück zu den Prüfobjekten')
    await waitExpression(`location.pathname === ${JSON.stringify(K.unitsUnderTestPath )} && !!document.querySelector('table')`, 'Prüfobjektliste als Rückweg')
    return '320 px ohne horizontalen Seitenscroll; Prüfobjektliste erreichbar'
  })
}

export async function run(ctx) {
  const { step, clickText, waitExpression, categoriesPath, require, evaluate, managerClientName, categoriesCreatePath, click, fill, categoryName, focusDescription, clientSuffix, pressEscape, navigateDirect, baseUrl, send, restoreWindowViewport, K } = ctx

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

}

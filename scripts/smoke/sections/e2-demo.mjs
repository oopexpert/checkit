import { E2_DEMO } from '../dataset.mjs'

// Die E2-Demo-Reise verwendet die beiden Mandanten der Datenbasis. Die Schritte
// werden in Phase 3 je Konto vorbereitet; die drei anna-Schritte sind gekoppelt.
export async function run(ctx) {
  const { step, send, settle, baseUrl, navigateDirect, waitExpression, evaluate, require, fill, pressKey, click, clickText, doubleClick, categoryTypeDeleteRequests, categoryDeleteRequests } = ctx
  const clientPath = `/my-clients/${encodeURIComponent(E2_DEMO.empty)}`
  const categoriesPath = `${clientPath}/categories`
  const typesPath = `${clientPath}/check-element-types`
  const unitsPath = `${clientPath}/units-under-test`
  const categoryPath = `${categoriesPath}/${encodeURIComponent(E2_DEMO.category)}`
  const unitPath = `${unitsPath}/${encodeURIComponent(E2_DEMO.unit)}`
  const readyClientPath = `/my-clients/${encodeURIComponent(E2_DEMO.ready)}`
  const readyCategoriesPath = `${readyClientPath}/categories`
  const readyTypesPath = `${readyClientPath}/check-element-types`
  const readyUnitsPath = `${readyClientPath}/units-under-test`
  const readyCategoryPath = `${readyCategoriesPath}/${encodeURIComponent(E2_DEMO.category)}`
  const readyUnitPath = `${readyUnitsPath}/${encodeURIComponent(E2_DEMO.unit)}`

  await step('E2 admin E2-Demo Mandant und Manager zuordnen', async () => {
    const managersPath = `/clients/${encodeURIComponent(E2_DEMO.empty)}/managers`
    await navigateDirect(`${baseUrl}${managersPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(managersPath)} && !!document.querySelector('[role=combobox]')`, 'Managerzuordnung für Demo Leer')
    await require(await evaluate(`![...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.includes('anna'))`), 'Demo Leer hat vor der Zuordnung bereits eine Managerin')
    await fill('[role=combobox]', 'anna')
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === 'anna')`, 'anna als Managerkandidatin')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'anna Demo Leer zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes('anna') && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`, 'anna als einzige Managerin angezeigt')
    return 'Datenbasis-Mandant Demo Leer; anna zugeordnet, 1 Manager'
  })

  await step('E2 anna E2-Demo Reise Schema anlegen', async () => {
    await navigateDirect(`${baseUrl}${categoriesPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${categoriesPath}/new`)} && !!document.querySelector('#category-name')`, 'Kategorieformular für Demo Leer')
    await fill('#category-name', E2_DEMO.category)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie Sanitär anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_DEMO.category)}))`, 'Kategorie Sanitär gespeichert')

    await navigateDirect(`${baseUrl}${typesPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${typesPath}/new`)} && !!document.querySelector('#check-element-type-name') && !!document.querySelector('#check-element-type-unit')`, 'Prüfmerkmaltypformular')
    await fill('#check-element-type-name', E2_DEMO.type)
    await fill('#check-element-type-unit', E2_DEMO.unitType)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp Sauberkeit anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(typesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_DEMO.type)}) && row.textContent.includes(${JSON.stringify(E2_DEMO.unitType)}))`, 'Sauberkeit mit Einheit Stück gespeichert')

    await navigateDirect(`${baseUrl}${unitsPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${unitsPath}/new`)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular')
    await fill('#unit-under-test-name', E2_DEMO.unit)
    await waitExpression(`document.querySelector('[role=combobox]')?.disabled === false`, 'Kategorien im Prüfobjektformular geladen')
    await settle(400, 4000)
    // Beim Laden der Kategorien wird resetKey geändert; settle vermeidet, dass
    // die zeitgleich eingegebene Combobox-Suche dabei zurückgesetzt wird.
    await fill('[role=combobox]', E2_DEMO.category)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(E2_DEMO.category)})`, 'Sanitär als Prüfobjektkategorie')
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await require(await evaluate(`document.querySelector('[role=combobox]')?.value === ${JSON.stringify(E2_DEMO.category)}`), 'Sanitär wurde nicht als Kategorie übernommen')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt WC anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_DEMO.unit)}) && row.textContent.includes(${JSON.stringify(E2_DEMO.category)}))`, 'WC in Kategorie Sanitär gespeichert')
    return 'Sanitär, Sauberkeit (Stück) und WC angelegt'
  })

  await step('E2 anna E2-Demo Reise Gewichtung und Prüfmerkmal', async () => {
    await navigateDirect(`${baseUrl}${categoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoryPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Zuordnungsformular für Sauberkeit')
    await settle(400, 4000)
    await fill('[role=combobox]', E2_DEMO.type)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${E2_DEMO.type} (`)}))`, 'Sauberkeit auswählbar')
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await fill('#category-type-importance', String(E2_DEMO.importance))
    await click(`document.querySelector('button[type=submit]')`, 'Sauberkeit mit Gewichtung 5 zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(E2_DEMO.type)}) && item.textContent.includes('Gewichtung 5'))`, 'Gewichtung 5 gespeichert')

    await navigateDirect(`${baseUrl}${unitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity')`, 'Prüfmerkmalformular für WC')
    await click(`document.querySelector('[role=combobox]')`, 'Prüfmerkmaltyp-Auswahl öffnen')
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${E2_DEMO.type} (`)}))`, 'Sauberkeit-Optionen geladen')
    // Die Detailseite erhöht resetKey nach Laden der Typoptionen; erst danach suchen.
    await settle(400, 4000)
    await fill('[role=combobox]', E2_DEMO.type)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${E2_DEMO.type} (`)}))`, 'Sauberkeit für WC auswählbar')
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await fill('#check-element-default-quantity', String(E2_DEMO.quantity))
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal mit Standardmenge 3 anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(E2_DEMO.type)}) && item.textContent.includes('Standardmenge 3'))`, 'Prüfmerkmal Sauberkeit mit Standardmenge 3')
    return 'Gewichtung 5; Prüfmerkmal Sauberkeit mit Standardmenge 3'
  })

  await step('E2 anna E2-Demo Fertig Zuordnung entfernen: blockiert', async () => {
    await navigateDirect(`${baseUrl}${readyUnitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(readyUnitPath)} && !!document.querySelector('.check-elements__list li')`, 'Prüfmerkmal in Demo Fertig')
    await require(await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(E2_DEMO.type)}) && item.textContent.includes('Standardmenge 3'))`), 'Positivkontrolle: Demo Fertig hat das Prüfmerkmal mit Standardmenge 3 nicht')
    await navigateDirect(`${baseUrl}${readyCategoryPath}`)
    const removeAssignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${E2_DEMO.type}‘ entfernen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(readyCategoryPath)} && !!document.querySelector(${JSON.stringify(removeAssignment)})`, 'Vorbelegte Sauberkeit-Zuordnung in Demo Fertig')
    const before = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung trotz Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(E2_DEMO.unit)})`, 'Dialog bleibt bei CATEGORY_TYPE_IN_USE offen und nennt WC')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt im Dialog bei der Hauptaktion')
    await require(categoryTypeDeleteRequests.length === before + 1, `Blockierung muss genau ein DELETE ergeben, erhielt ${categoryTypeDeleteRequests.length - before}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierte Zuordnungsentfernung schließen')
    return 'CATEGORY_TYPE_IN_USE nennt WC; genau ein DELETE; Dialog bleibt offen'
  })

  await step('E2 anna E2-Demo Fertig Doppelter Name', async () => {
    await navigateDirect(`${baseUrl}${readyCategoriesPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(readyCategoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste von Demo Fertig')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_DEMO.category)}))`), 'Positivkontrolle: Sanitär ist in Demo Fertig nicht vorhanden')
    await navigateDirect(`${baseUrl}${readyCategoriesPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${readyCategoriesPath}/new`)} && !!document.querySelector('#category-name')`, 'Kategorieformular für doppelten Namen')
    await fill('#category-name', 'sanitär')
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Kategorienamen absenden')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await waitExpression(`document.activeElement === document.querySelector('#category-name')`, 'Fokus auf fehlerhaftem Kategorienamen')
    await require(await evaluate(`document.querySelector('#category-name').value === 'sanitär'`), 'Eingabe beim Feldfehler nicht erhalten')
    return 'Dieser Name ist bereits vergeben.; Eingabe und Feldfokus erhalten'
  })

  await step('E2 anna E2-Demo Fertig Löschen mit Abhängigkeit', async () => {
    await clickText('a', 'Abbrechen', 'Doppeltes Kategorienformular verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Angaben für die neue Kategorie gehen verloren.')`, 'Verwerfungsdialog nach Duplikatfehler')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Doppeltes Kategorienformular verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(readyCategoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste nach Verwerfen')

    await navigateDirect(`${baseUrl}${readyUnitPath}`)
    const removeCheckElement = `button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${E2_DEMO.type}‘ entfernen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(readyUnitPath)} && !!document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Vorbelegtes Prüfmerkmal zum Auflösen der Abhängigkeit')
    const initialElement = await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(E2_DEMO.type)}) && item.textContent.includes('Standardmenge 3'))`)
    await require(initialElement, 'Positivkontrolle: Prüfmerkmal war vor dem Löschpfad nicht vorhanden')
    await click(`document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Prüfmerkmal entfernen öffnen')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen', 'Prüfmerkmal entfernen bestätigen')
    await waitExpression(`![...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(E2_DEMO.type)}))`, 'Prüfmerkmal entfernt')

    const removeAssignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${E2_DEMO.type}‘ entfernen`)}]`
    await navigateDirect(`${baseUrl}${readyCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(readyCategoryPath)} && !!document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung nach Entfernung des Prüfmerkmals')
    const assignmentBefore = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung entfernen bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]') && ![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(E2_DEMO.type)}))`, 'Zuordnung entfernt')
    await require(categoryTypeDeleteRequests.length === assignmentBefore + 1, `Erwartet genau ein Zuordnungs-DELETE, erhielt ${categoryTypeDeleteRequests.length - assignmentBefore}`)

    const categoryTrigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${E2_DEMO.category}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${readyCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(readyCategoryPath)} && !!document.querySelector(${JSON.stringify(categoryTrigger)})`, 'Sanitär in Demo Fertig zum Löschen')
    await click(`document.querySelector(${JSON.stringify(categoryTrigger)})`, 'Kategorie löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Bestätigungsdialog für Sanitär')
    const categoryDeleteBefore = categoryDeleteRequests.length
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`, 'Abhängige Kategorie löschen (Doppelklick)')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(E2_DEMO.unit)})`, 'Dialog bleibt mit betroffenem WC offen')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`, 'Fokus im offenen Dialog')
    await require(categoryDeleteRequests.length === categoryDeleteBefore + 1, `Erwartet genau ein Kategorie-DELETE, erhielt ${categoryDeleteRequests.length - categoryDeleteBefore}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Kategoriedialog schließen')
    return 'Prüfmerkmal und Zuordnung entfernt; Kategorie nennt WC und bleibt offen (ein DELETE)'
  })
}

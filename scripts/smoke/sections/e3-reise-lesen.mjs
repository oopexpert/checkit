import { PROFILE_REISE } from '../dataset.mjs'

// US-3.10 B18/B19: rein lesende und idempotente Prüfungen in Profile Reise.
// Die Datenbasis enthält bereits Schema, Qualitätsmerkmaltypen und vier Matrixzellen;
// nur die Tastaturprüfung toggelt die Fensterzelle aus und wieder an.
// Position: Phase 3 nach den drei verbrauchenden Reiseabschnitten und vor Rollen anna.
// Folgezustand: anna auf der Vorschau von Standard, Fensterzelle gesetzt, keine Daten verbraucht.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, fill, click, clickText, doubleClick, pressKey, send, restoreWindowViewport, categoryTypeDeleteRequests, checkElementTypeDeleteRequests, apiSession } = ctx
  const clientName = PROFILE_REISE.nameJourney
  const profileName = PROFILE_REISE.profile
  const clientPath = `/my-clients/${encodeURIComponent(clientName)}`
  const profileListPath = `${clientPath}/profiles`
  const profilePath = `${profileListPath}/${encodeURIComponent(profileName)}`
  const profileApiPath = `/api/clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profileName)}`
  const categoryPath = `${clientPath}/categories/${encodeURIComponent(PROFILE_REISE.categorySanitary)}`
  const categoriesPath = `${clientPath}/categories`
  const categoriesApiPath = `/api/clients/${encodeURIComponent(clientName)}/categories`
  const unitsPath = `${clientPath}/units-under-test`
  const ratingsUrl = `${baseUrl}${profilePath}?tab=required-ratings`
  const matrixUrl = `${baseUrl}${profilePath}?tab=quality-elements`
  const profileRow = (name) => `[...document.querySelectorAll('tbody tr')].find(row=>[...row.querySelectorAll('a')].some(link=>link.textContent.trim()===${JSON.stringify(name)}))`
  const categoryTypeRemove = (type) => `button[aria-label=${JSON.stringify(`Zuordnung von ‚${type}‘ entfernen`)}]`
  const expectedVisibleQuality = PROFILE_REISE.qualityVisible
  const expectedOdorQuality = PROFILE_REISE.qualityOdorFree
  const expectedCategoryTypeLabels = [
    PROFILE_REISE.labelCategoryTypeClean.replace(', ', ' / '),
    PROFILE_REISE.labelCategoryTypeHall.replace(', ', ' / '),
  ]
  const expectedBlockedLabel = expectedCategoryTypeLabels.join('; ')
  const expectedBlockedQualityCount = 2
  const keyboardCellLabel = `${PROFILE_REISE.categorySanitary}, ${PROFILE_REISE.typeWindow}, ${PROFILE_REISE.qualityOdorFree}`
  const keyboardCell = `input[type=checkbox][aria-label=${JSON.stringify(keyboardCellLabel)}]`
  const summary = '7 notwendige Bewertungen für 4 Prüfobjekte'
  const expectedWcQuantity = PROFILE_REISE.quantityWc1
  const expectedGroups = [PROFILE_REISE.unitHall, PROFILE_REISE.unitWc1, PROFILE_REISE.unitWc2]

  await step('US-3.10 Reise Lesen nicht abgedeckt und Standardmenge', async () => {
    const preview = await evaluate(`fetch(${JSON.stringify(`${profileApiPath}/required-ratings`)},{cache:'no-store'}).then(async response=>({status:response.status,body:await response.json()}))`)
    await require(preview.status === 200 && preview.body.total === 7
      && preview.body.uncoveredUnitsUnderTest?.some((unit) => unit.name === PROFILE_REISE.unitOffice),
      `API-Vorschau erwartet 7 Bewertungen und nicht abgedecktes ${PROFILE_REISE.unitOffice}: ${JSON.stringify(preview)}`)
    await navigateDirect(ratingsUrl)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&!!document.querySelector('.required-ratings__summary')&&!!document.querySelector('.required-ratings__uncovered')`, 'Vorschau und nicht abgedeckte Prüfobjekte geladen')
    await require(await evaluate(`document.querySelector('.required-ratings__summary')?.textContent.trim()===${JSON.stringify(summary)}&&document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(PROFILE_REISE.unitOffice)})`), `Vorschauwerte weichen ab: ${await evaluate(`document.querySelector('.required-ratings')?.innerText??''`)}`)
    await require(await evaluate(`JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map(heading=>heading.textContent.trim()))===JSON.stringify(${JSON.stringify(expectedGroups)})`), 'Prüfobjektgruppen sind nicht alphabetisch sortiert')
    await navigateDirect(`${baseUrl}${unitsPath}/${encodeURIComponent(PROFILE_REISE.unitWc1)}`)
      await waitExpression(`location.pathname===${JSON.stringify(`${unitsPath}/${encodeURIComponent(PROFILE_REISE.unitWc1)}`)}&&[...document.querySelectorAll('.check-elements__list li')].some(item=>item.textContent.includes(${JSON.stringify(PROFILE_REISE.typeClean)})&&item.textContent.includes(${JSON.stringify(`Standardmenge ${expectedWcQuantity}`)})&&item.textContent.includes(${JSON.stringify(PROFILE_REISE.unitPiece)}))`, 'WC 1 zeigt Sauberkeit mit Standardmenge 5 und Stück')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await navigateDirect(ratingsUrl)
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('.required-ratings__summary')&&!!document.querySelector('.required-ratings__uncovered')`, 'Vorschau und Büro bei 320 px geladen')
      await require(await evaluate(`document.querySelector('.required-ratings__summary')?.textContent.trim()===${JSON.stringify(summary)}&&document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(PROFILE_REISE.unitOffice)})`), `Vorschau bei 320 px weicht ab: ${await evaluate(`document.querySelector('.required-ratings')?.innerText??''`)}`)
    } finally { await restoreWindowViewport() }
    return 'Profile Reise: Büro 1 nicht abgedeckt; WC 1 Sauberkeit, Menge 5 Stück; Vorschau 7/3 und 320 px geprüft'
  })

  await step('US-3.10 Reise Lesen doppelter Profilname', async () => {
    await navigateDirect(`${baseUrl}${profileListPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(profileListPath)}&&!!(${profileRow(profileName)})`, 'Profil Standard in der Positivkontrolle vorhanden')
    await navigateDirect(`${baseUrl}${profileListPath}/new`)
    await waitExpression(`location.pathname===${JSON.stringify(`${profileListPath}/new`)}&&!!document.querySelector('#profile-name')`, 'Profilformular nach Direktnavigation')
    await fill('#profile-name', profileName.toLowerCase())
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim()==='Dieser Name ist bereits vergeben.'&&document.activeElement===document.querySelector('#profile-name')&&document.querySelector('#profile-name').value===${JSON.stringify(profileName.toLowerCase())}`, 'NAME_TAKEN am Feld, Fokus und Eingabe bleiben erhalten')
    return 'Standard bleibt sichtbar; standard wird mit NAME_TAKEN am Feld abgelehnt'
  })

  await step('US-3.10 Reise Lesen Zuordnung entfernen blockiert', async () => {
    const manager = await apiSession('anna')
    await navigateDirect(`${baseUrl}${categoryPath}`)
    const removeButton = categoryTypeRemove(PROFILE_REISE.typeClean)
    await waitExpression(`location.pathname===${JSON.stringify(categoryPath)}&&!!document.querySelector(${JSON.stringify(removeButton)})&&[...document.querySelectorAll('.category-types__list li')].some(item=>item.textContent.includes(${JSON.stringify(PROFILE_REISE.typeClean)})&&item.textContent.includes('Gewichtung 5'))`, 'Sanitär/Sauberkeit-Zuordnung mit Gewichtung 5 als Positivkontrolle')
    const before = categoryTypeDeleteRequests.length
    const beforeDeleteNames = (await manager.get(`${categoriesApiPath}/${encodeURIComponent(PROFILE_REISE.categorySanitary)}/check-element-types`)).checkElementTypes.map((assignment) => assignment.name)
    await require(beforeDeleteNames.includes(PROFILE_REISE.typeClean), 'Sanitär/Sauberkeit-Zuordnung fehlt als Ausgangszustand')
    await click(`document.querySelector(${JSON.stringify(removeButton)})`, 'Sauberkeit-Zuordnung entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]').innerText.includes(${JSON.stringify(PROFILE_REISE.typeClean)})`, 'Gezielter Dialog für die Sauberkeit-Zuordnung')
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`, 'Sauberkeit trotz Profil-Referenz entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] .reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(profileName)})`, 'Blockadedialog bleibt offen und nennt Standard')
    await waitExpression(`document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt auf der blockierten Zuordnungsaktion')
    await require(categoryTypeDeleteRequests.length===before+1, `Doppelklick muss genau ein DELETE erzeugen, erhielt ${categoryTypeDeleteRequests.length-before}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Zuordnungsdialog schließen')
    await navigateDirect(`${baseUrl}${categoryPath}`)
    const afterDeleteNames = (await manager.get(`${categoriesApiPath}/${encodeURIComponent(PROFILE_REISE.categorySanitary)}/check-element-types`)).checkElementTypes.map((assignment) => assignment.name)
    await require(afterDeleteNames.includes(PROFILE_REISE.typeClean), 'Sanitär/Sauberkeit-Zuordnung wurde trotz Blockade entfernt')
    return 'Blockade nennt Standard, Dialog/Fokus bleiben; Doppelklick ergibt genau ein DELETE und Zuordnung bleibt'
  })

  await step('US-3.10 Reise Lesen Kategorie löschen blockiert', async () => {
    await navigateDirect(`${baseUrl}${categoriesPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(categoriesPath)}&&[...document.querySelectorAll('tbody a')].some(link=>link.textContent.trim()===${JSON.stringify(PROFILE_REISE.categorySanitary)})`, 'Sanitär in der Kategorienliste als Positivkontrolle')
    await navigateDirect(`${baseUrl}${categoryPath}`)
    const deleteButton = `button[aria-label=${JSON.stringify(`Kategorie ‚${PROFILE_REISE.categorySanitary}‘ löschen`)}]`
    await waitExpression(`location.pathname===${JSON.stringify(categoryPath)}&&!!document.querySelector(${JSON.stringify(deleteButton)})`, 'Sanitär-Löschaktion auf der Detailseite')
    await click(`document.querySelector(${JSON.stringify(deleteButton)})`, 'Sanitär löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Sanitär mit Standard-Profil löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] .reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(profileName)})`, 'Blockierter Kategorie-Dialog nennt Standard')
    await clickText('dialog[open] button', 'Abbrechen', 'Blockiertes Sanitär-Löschen schließen')
    await navigateDirect(`${baseUrl}${categoriesPath}`)
    await waitExpression(`[...document.querySelectorAll('tbody a')].some(link=>link.textContent.trim()===${JSON.stringify(PROFILE_REISE.categorySanitary)})`, 'Sanitär bleibt nach der Löschblockade in der Liste')
    return 'Standard blockiert das Löschen; Sanitär bleibt nach Abbruch bestehen'
  })

  await step('US-3.10 Reise Lesen Qualitätsmerkmaltyp löschen blockiert', async () => {
    const manager = await apiSession('anna')
    await navigateDirect(`${baseUrl}${profilePath}`)
    const removeButton = `button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${PROFILE_REISE.qualityVisible}‘ löschen`)}]`
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&!!document.querySelector(${JSON.stringify(removeButton)})&&document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (2)'`, 'Qualitätsmerkmaltyp und Zähler (2) als Positivkontrolle')
    await click(`document.querySelector(${JSON.stringify(removeButton)})`, 'sichtbar sauber löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Verwendeten Qualitätsmerkmaltyp löschen')
    await waitExpression(`!!document.querySelector('dialog[open] [role=alert]')`, 'Qualitätsmerkmaltyp-Blockademeldung ist sichtbar')
    const blockText = await evaluate(`document.querySelector('dialog[open] [role=alert]')?.innerText??''`)
    const matrix = await manager.get(`${profileApiPath}/quality-elements`)
    const referencedCategoryLabels = matrix.categories.flatMap((category) => category.rows
      .filter((row) => row.selected.includes(expectedVisibleQuality) || row.selected.includes(expectedOdorQuality))
      .map((row) => `${category.name} / ${row.checkElementType}`))
    await require(expectedCategoryTypeLabels.every((label) => referencedCategoryLabels.includes(label)),
      `Datenbasis muss die erwarteten Kategorie/Prüfmerkmal-Paare (${expectedBlockedLabel}) enthalten: ${JSON.stringify(referencedCategoryLabels)}`)
    await require(blockText.includes(`Betroffene Qualitätsmerkmale (${expectedBlockedQualityCount}):`) && blockText.includes('im Tab ‚Qualitätsmerkmale‘'),
      `Typblockade muss Anzahl und nächste Handlung nennen: ${blockText}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockiertes Qualitätsmerkmaltyp-Löschen schließen')
    await navigateDirect(`${baseUrl}${profilePath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeButton)})&&document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (2)'`, 'Qualitätsmerkmaltyp bleibt nach der Löschblockade erhalten')
    return 'Blockade nennt Sanitär/Sauberkeit und Flur/Sauberkeit; zwei Typen bleiben'
  })

  await step('US-3.10 Reise Lesen Tastaturhaken bleibt gesetzt', async () => {
    await navigateDirect(matrixUrl)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&!!document.querySelector(${JSON.stringify(keyboardCell)})&&document.querySelector(${JSON.stringify(keyboardCell)}).checked`, 'Fensterzelle gesetzt als Positivkontrolle')
    await evaluate(`document.querySelector(${JSON.stringify(keyboardCell)}).focus()`)
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(keyboardCell)})`, 'Tastaturfokus auf der Fensterzelle')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`!document.querySelector(${JSON.stringify(keyboardCell)}).checked&&document.activeElement===document.querySelector(${JSON.stringify(keyboardCell)})`, 'Leertaste entfernt den Haken und hält den Fokus')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`document.querySelector(${JSON.stringify(keyboardCell)}).checked&&document.activeElement===document.querySelector(${JSON.stringify(keyboardCell)})`, 'Leertaste setzt den Haken erneut und hält den Fokus')
    await navigateDirect(matrixUrl)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&document.querySelector(${JSON.stringify(keyboardCell)})?.checked`, 'Tastaturhaken bleibt nach Neuladen gesetzt')
    return 'Fensterhaken per Leertaste aus/an, Fokus und Persistenz geprüft; Endzustand gesetzt'
  })

  await step('US-3.10 Reise Lesen Prüfprofile bei 320 px', async () => {
    await navigateDirect(`${baseUrl}${profilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&!!document.querySelector('#profile-tab-types')&&!!document.querySelector('.profile-detail h1')`, 'Profildetail nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('.profile-detail h1')`, 'Profildetail bei 320 px ohne Seitenscroll')
      await navigateDirect(matrixUrl)
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelectorAll('.quality-matrix__category').length>=2&&[...document.querySelectorAll('.quality-matrix__table tbody td')].every(cell=>getComputedStyle(cell.querySelector('.quality-matrix__mobile-name')).display!=='none')`, 'Matrixgruppen bei 320 px ohne Seitenscroll')
      await navigateDirect(ratingsUrl)
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelector('.required-ratings__summary')?.textContent.trim()===${JSON.stringify(summary)}&&document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(PROFILE_REISE.unitOffice)})`, 'Vorschau mit Büro 1 bei 320 px ohne Seitenscroll')
    } finally { await restoreWindowViewport() }
    return 'Profildetail, Matrix und Vorschau mit nicht abgedecktem Büro 1 bei 320 px ohne Seitenscroll'
  })
}

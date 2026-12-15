import { E2_LOESCHEN } from '../dataset.mjs'

const clientPath = `/my-clients/${encodeURIComponent(E2_LOESCHEN.schema)}`
const categoriesPath = `${clientPath}/categories`
const typesPath = `${clientPath}/check-element-types`
const unitsPath = `${clientPath}/units-under-test`
const categoryPath = (name) => `${categoriesPath}/${encodeURIComponent(name)}`
const unitPath = (name) => `${unitsPath}/${encodeURIComponent(name)}`

// Die Abschnitte lesen Schema Loeschen aus der Datenbasis. US-2.25 räumt die
// Zuordnung LZ Frei auf; US-2.26 löscht LO Loeschen und legt den Namen danach
// in anderer Schreibweise wieder an (gekoppelte Folge).
export async function run25_26(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    pressEscape, send, restoreWindowViewport, categoryTypeDeleteRequests, unitUnderTestDeleteRequests,
    fill, pressKey, settle } = ctx

  await step('E2 anna US-2.25 Zuordnung ohne Abhängigkeit -> Escape, Abbrechen und genau ein DELETE', async () => {
    const category = E2_LOESCHEN.freeCategory
    const type = E2_LOESCHEN.freeType
    const path = categoryPath(category)
    const trigger = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${type}‘ entfernen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Seed-Zuordnung LZ Frei geladen')
    const before = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung entfernen öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Zuordnung ‚${type}‘ aus Kategorie ‚${category}‘ entfernen?`)}`, 'Bestätigungsdialog für Zuordnung')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus')
    await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify('Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (5) geht verloren. Das lässt sich nicht rückgängig machen.')}`), 'Dialog benennt Folge und Gewichtungsverlust nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Escape erhält die Zuordnung')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnungsdialog erneut öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'Zuordnungsentfernung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen erhält die Zuordnung')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung endgültig entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung endgültig entfernen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(type)})) && document.activeElement === document.querySelector('.category-types h2')`, 'Zuordnung entfernt und Abschnittsüberschrift fokussiert')
    await require(categoryTypeDeleteRequests.length === before + 1, `Erwartet genau ein DELETE, erhalten ${categoryTypeDeleteRequests.length - before}`)
    await require(!categoryTypeDeleteRequests.at(-1)?.includes('?'), 'DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (0)' && !document.querySelector('[role=alert]')`), 'Zähler falsch oder Erfolgsmeldung sichtbar')
    return 'Escape/Abbrechen unverändert; genau ein DELETE; Zuordnung weg, Prüfmerkmaltypen (0), Abschnittsüberschrift fokussiert'
  })

  await step('E2 anna US-2.25 Zuordnung mit Prüfmerkmal blockiert -> Namen, Fokus, 320 px und auflösen', async () => {
    const category = E2_LOESCHEN.blockedCategory
    const type = E2_LOESCHEN.blockedType
    const unit = E2_LOESCHEN.blockedObject
    const path = categoryPath(category)
    const detailPath = unitPath(unit)
    const trigger = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${type}‘ entfernen`)}]`
    const elementTrigger = `button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${type}‘ entfernen`)}]`

    // Erst beide Negativkontrollen vollständig lesen, bevor die Seed-Zuordnung
    // und das Prüfmerkmal durch das anschließende Auflösen verbraucht werden.
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !!document.querySelector('.check-elements__list li')`, 'Seed-Prüfmerkmal LZ Blockiert geladen')
    await require(await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(type)}))`), 'Positivkontrolle: blockierendes Prüfmerkmal fehlt')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Seed-Zuordnung LZ Blockiert geladen')
    await require(await evaluate(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(type)}) && item.textContent.includes('Gewichtung 5'))`), 'Positivkontrolle: Zuordnung mit Gewichtung 5 fehlt')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockierten Zuordnungsdialog öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Zuordnung ‚${type}‘ aus Kategorie ‚${category}‘ entfernen?`)} && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Bestätigungsdialog und sicherer Anfangsfokus')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierte Zuordnung entfernen versuchen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(unit)})`, 'Blockademeldung nennt LZ Blockiert Objekt')
    await require(await evaluate(`document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(unit)} && document.querySelector('.category-types__list li')?.textContent.includes('Gewichtung 5')`), 'Prüfobjektname oder unveränderte Zuordnung fehlt')
    await require(await evaluate(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`), 'Fokus nach Blockade nicht auf der Hauptaktion')
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Zuordnungsdialog schließen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Blockade abbrechen erhält Zuordnung')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockierten Zuordnungsdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Alte Blockademeldung beim erneuten Öffnen gelöscht')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierten Versuch wiederholen')
    await waitExpression(`!!document.querySelector('.reference-conflict[role=alert]') && document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(unit)}`, 'Erneuter Versuch zeigt die Blockade erneut')
    await require(await evaluate(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`), 'Fokus beim wiederholten blockierten Versuch nicht auf Hauptaktion')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Blockadedialog hat horizontalen Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Prüfobjektname oder beide Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Blockade bei 320 px schließen')
    } finally { await restoreWindowViewport() }

    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !!document.querySelector(${JSON.stringify(elementTrigger)})`, 'Prüfmerkmal zum Auflösen der Blockade')
    await click(`document.querySelector(${JSON.stringify(elementTrigger)})`, 'Prüfmerkmal-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Prüfmerkmal-Löschdialog')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen', 'Blockierendes Prüfmerkmal entfernen')
    await waitExpression(`![...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(type)}))`, 'Blockierendes Prüfmerkmal entfernt')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung nach Entfernen des Prüfmerkmals')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung nach Auflösen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung nach Auflösen entfernen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(type)})) && document.activeElement === document.querySelector('.category-types h2')`, 'Entfernung nach Auflösen erfolgreich')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (0)' && !document.querySelector('[role=alert]')`), 'Falscher Zähler oder Blockademeldung nach erfolgreicher Entfernung')
    return 'Blockade nennt Prüfobjekt und hält Fokus im Dialog; 320 px bedienbar; nach Prüfmerkmalentfernung Zuordnung erfolgreich entfernt'
  })

  await step('E2 anna US-2.26 Prüfobjekt löschen: sein 1 Prüfmerkmal, Abbrechen und Escape', async () => {
    const name = E2_LOESCHEN.cancelObject
    const path = unitPath(name)
    const trigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${name}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Seed-Prüfobjekt LO Abbrechen mit einem Prüfmerkmal')
    await require(await evaluate(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(E2_LOESCHEN.cancelType)}))`), 'Positivkontrolle: Prüfmerkmal von LO Abbrechen fehlt')
    const before = unitUnderTestDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüfobjektlöschung öffnen')
    await waitExpression(`document.querySelector('dialog[open] p')?.textContent.trim() === 'Das Prüfobjekt und sein 1 Prüfmerkmal werden endgültig entfernt. Das lässt sich nicht rückgängig machen.'`, 'Dialog nennt sein 1 Prüfmerkmal und die Löschfolge')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus')
    await clickText('dialog[open] button', 'Abbrechen', 'Prüfobjektlöschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen stellt Auslöserfokus wieder her')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`), 'Abbrechen hat Zustand verändert')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüfobjektlöschung für Escape öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Fokus vor Escape')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus wieder her')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)' && !document.querySelector('[role=alert]')`), 'Escape hat Prüfobjekt verändert oder eine Meldung hinterlassen')
    await require(unitUnderTestDeleteRequests.length === before, `Abbrechen oder Escape hat DELETE gesendet (${unitUnderTestDeleteRequests.length - before})`)
    return 'Dialog nennt sein 1 Prüfmerkmal; Abbrechen/Escape ohne Mutation mit Rückfokus'
  })

  await step('E2 anna US-2.26 Prüfobjekt LO Loeschen bei 320 px bestätigen -> Liste und h1-Fokus', async () => {
    const name = E2_LOESCHEN.deleteObject
    const path = unitPath(name)
    const trigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${name}‘ löschen`)}]`
    const cancelPath = unitPath(E2_LOESCHEN.cancelObject)
    const cancelTrigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${E2_LOESCHEN.cancelObject}‘ löschen`)}]`
    const beforeResponsiveCheck = unitUnderTestDeleteRequests.length
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${cancelPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(cancelPath)} && !!document.querySelector(${JSON.stringify(cancelTrigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Seed-Prüfobjekt LO Abbrechen bei 320 px')
      await click(`document.querySelector(${JSON.stringify(cancelTrigger)})`, 'Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open] button.button--secondary') && document.activeElement === document.querySelector('dialog[open] button.button--secondary')`, 'Dialog und sicherer Fokus bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog bei 320 px: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await clickText('dialog[open] button', 'Abbrechen', '320-px-Löschdialog schließen')
      await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(cancelTrigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, '320-px-Abbrechen erhält LO Abbrechen')
    } finally { await restoreWindowViewport() }
    await require(unitUnderTestDeleteRequests.length === beforeResponsiveCheck, `320-px-Abbruch hat DELETE gesendet (${unitUnderTestDeleteRequests.length - beforeResponsiveCheck})`)

    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'LO Loeschen vor bestätigtem Löschen')
    const before = unitUnderTestDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Löschdialog für Bestätigung öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Löschaktion vor Bestätigung bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Prüfobjekt endgültig löschen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Prüfobjektliste nach Löschen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Listen-h1')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(name)}))`, 'Gelöschtes Prüfobjekt fehlt in der Liste')
    await require(unitUnderTestDeleteRequests.length === before + 1, `Erwartet genau ein DELETE, erhalten ${unitUnderTestDeleteRequests.length - before}`)
    await require(!unitUnderTestDeleteRequests.at(-1)?.includes('?'), 'DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Unnötige Erfolgsmeldung nach Listenwechsel')
    return '320 px bedienbar; ein DELETE ohne Version; Eintrag entfernt, Listen-h1 fokussiert'
  })

  // Gekoppelte Folge: LO Loeschen wurde gerade gelöscht; erst danach darf der
  // Name erneut in abweichender Schreibweise vergeben werden.
  await step('E2 anna US-2.26 gelöschten Prüfobjektnamen in anderer Schreibweise erneut anlegen', async () => {
    const recreatedName = E2_LOESCHEN.deleteObject.toLocaleUpperCase('de')
    await navigateDirect(`${baseUrl}${unitsPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${unitsPath}/new`)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Formular für erneut vergebbaren Prüfobjektnamen')
    await click(`document.querySelector('[role=combobox]')`, 'Kategorieauswahl öffnen')
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(E2_LOESCHEN.deleteCategory)})`, 'Kategorie LO Loeschen geladen')
    await fill('[role=combobox]', E2_LOESCHEN.deleteCategory)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(E2_LOESCHEN.deleteCategory)})`, 'Kategorie LO Loeschen auswählbar')
    await click(`[...document.querySelectorAll('[role=option]')].find((option) => option.textContent.trim() === ${JSON.stringify(E2_LOESCHEN.deleteCategory)})`, 'Kategorie LO Loeschen auswählen')
    await waitExpression(`document.querySelector('[role=combobox]')?.value === ${JSON.stringify(E2_LOESCHEN.deleteCategory)}`, 'Kategorie LO Loeschen übernommen')
    await fill('#unit-under-test-name', recreatedName)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt mit erneut vergebbarem Namen anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(recreatedName.toLocaleLowerCase('de'))}))`, 'Prüfobjektname in anderer Schreibweise wieder angelegt')
    return 'Gelöschter Name in anderer Schreibweise erneut vergeben'
  })
}

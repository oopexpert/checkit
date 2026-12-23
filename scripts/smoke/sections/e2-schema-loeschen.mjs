import { E2_LOESCHEN } from '../dataset.mjs'

const clientPath = `/my-clients/${encodeURIComponent(E2_LOESCHEN.schema)}`
const categoriesPath = `${clientPath}/categories`
const typesPath = `${clientPath}/check-element-types`
const typePath = (name) => `${typesPath}/${encodeURIComponent(name)}`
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
    await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify('Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (5) und die Ebene (5) gehen verloren. Das lässt sich nicht rückgängig machen.')}`), 'Dialog benennt Folge, Gewichtungs- und Ebenenverlust nicht')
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
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !!document.querySelector(${JSON.stringify(elementTrigger)})`, 'Prüfmerkmal zum Auflösen der Blockade (erscheint erst mit den geladenen Prüfmerkmaltypen, Layout endgültig)')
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

export async function run27_28(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    pressEscape, send, restoreWindowViewport, fill, pressKey, categoryDeleteRequests,
    checkElementTypeDeleteRequests, unitUnderTestDeleteRequests, categoryTypeDeleteRequests } = ctx

  await step('E2 anna US-2.27 Abbrechen und Escape -> Zuordnungszahl, Rückfokus und kein DELETE', async () => {
    const category = E2_LOESCHEN.cancelLinkCategory
    const type = E2_LOESCHEN.cancelLinkType
    const path = categoryPath(category)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${category}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`, 'Seed-Kategorie LK Abbrechen mit einer Zuordnung')
    await require(await evaluate(`!![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(type)}))`), 'Positivkontrolle: Zuordnung von LK Abbrechen fehlt')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorielöschdialog öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Kategorie ‚${category}‘ löschen?`)}`, 'Dialog nennt LK Abbrechen')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus wieder her')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorielöschdialog erneut öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'Kategorielöschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen erhält Kategorie')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`), 'Abbrechen hat die Zuordnungszahl verändert')
    await require(categoryDeleteRequests.length === before, `Abbrechen oder Escape hat DELETE gesendet (${categoryDeleteRequests.length - before})`)

    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'LK-Abbrechen-Dialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Löschdialog mit sicherem Fokus bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog bei 320 px scrollt horizontal ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)}) && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Kategorie oder beide Dialogaktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', '320-px-Dialog schließen')
    } finally { await restoreWindowViewport() }
    await require(categoryDeleteRequests.length === before, '320-px-Abbruch hat DELETE gesendet')
    return 'Escape/Abbrechen mit Rückfokus, Zuordnungszahl 1 und kein DELETE; Dialog bei 320 px bedienbar'
  })

  await step('E2 anna US-2.27 Blockade -> Prüfobjektname, Dialogfokus, unveränderte Zuordnung und Wiederholung', async () => {
    const category = E2_LOESCHEN.blockedLinkCategory
    const object = E2_LOESCHEN.blockedLinkObject
    const path = categoryPath(category)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${category}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)}) && !!document.querySelector('.category-types__list li')`, 'Seed-Kategorie LK Blockiert mit Zuordnung')
    const objectPath = unitPath(object)
    await navigateDirect(`${baseUrl}${objectPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(objectPath)} && document.querySelector('h1')?.textContent.includes(${JSON.stringify(object)})`, 'Seed-Prüfobjekt LK Blockiert Objekt vorhanden')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'LK Blockiert vor Löschversuch')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockierten Kategorielöschdialog öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockiertes Löschen versuchen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(object)})`, 'Blockademeldung nennt LK Blockiert Objekt')
    await require(await evaluate(`document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(object)} && !!document.querySelector(${JSON.stringify(trigger)}) && !!document.querySelector('.category-types__list li')`), 'Prüfobjektname oder unveränderte Kategoriezuordnung fehlt')
    await require(await evaluate(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`), 'Fokus nach Blockade nicht auf Hauptaktion')
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Dialog schließen')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Vorherige Blockademeldung beim erneuten Öffnen gelöscht')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockade wiederholen')
    await waitExpression(`!!document.querySelector('.reference-conflict ul') && document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(object)}`, 'Erneuter Versuch nennt wieder das Prüfobjekt')
    await require(categoryDeleteRequests.length === before + 2, `Erwartet zwei blockierte DELETE-Versuche, erhalten ${categoryDeleteRequests.length - before}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Wiederholte Blockade schließen')
    return 'Blockade nennt LK Blockiert Objekt, Fokus bleibt im Dialog, Zuordnung bleibt; erneuter Versuch meldet Blockade erneut'
  })

  await step('E2 anna US-2.27 404 im Dialog bleibt offen', async () => {
    const category = E2_LOESCHEN.missingLinkCategory
    const path = categoryPath(category)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${category}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Seed-Kategorie LK 404 vor konkurrierendem DELETE')
    const result = await evaluate(`(async () => { const session = await fetch('/api/auth/session', {cache:'no-store'}); const body = await session.json(); const response = await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(E2_LOESCHEN.schema)}/categories/${encodeURIComponent(category)}`)}, {method:'DELETE',headers:{'X-CSRF-Token':body.csrfToken},cache:'no-store'}); return response.status })()`)
    await require(result === 204, `Vorbereitendes DELETE ergab ${result}, nicht 204`)
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Dialog für inzwischen gelöschte Kategorie öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Löschen der nicht mehr vorhandenen Kategorie versuchen')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.textContent.trim() === 'Diese Kategorie existiert nicht mehr.'`, '404-Meldung bleibt im Dialog')
    await require(await evaluate(`!!document.querySelector('dialog[open]')`), '404 hat den Dialog geschlossen')
    await clickText('dialog[open] button', 'Abbrechen', '404-Dialog schließen')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === 'Diese Kategorie existiert nicht mehr.'`, 'Schließen lädt 404-Detailseite neu')
    return 'Seed-Kategorie per fetch gelöscht; erneutes Löschen zeigt 404 im offenen Dialog, Schließen lädt Seite neu'
  })

  await step('E2 anna US-2.27 Prüfobjekt und Kategorie löschen -> Liste, ein DELETE, Typ bleibt und Name wieder vergebbar', async () => {
    const category = E2_LOESCHEN.deleteLinkCategory
    const type = E2_LOESCHEN.deleteLinkType
    const object = E2_LOESCHEN.deleteLinkObject
    const path = categoryPath(category)
    const objectPath = unitPath(object)
    const objectTrigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${object}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${objectPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(objectPath)} && !!document.querySelector(${JSON.stringify(objectTrigger)})`, 'Seed-Prüfobjekt LK Loeschen Objekt vorhanden')
    await require(await evaluate(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(object)})`), 'Positivkontrolle: LK Loeschen Objekt fehlt')
    const unitsBefore = unitUnderTestDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(objectTrigger)})`, 'Prüfobjekt löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Prüfobjekt löschen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && !!document.querySelector('table') && ![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(object)}))`, 'Prüfobjektliste nach Entfernen des blockierenden Objekts')
    await require(unitUnderTestDeleteRequests.length === unitsBefore + 1, `Erwartet ein Prüfobjekt-DELETE, erhalten ${unitUnderTestDeleteRequests.length - unitsBefore}`)
    await navigateDirect(`${baseUrl}${path}`)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${category}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`, 'LK Loeschen mit Zuordnung vor Löschen')
    await require(await evaluate(`!![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(type)}))`), 'Positivkontrolle: Prüfmerkmaltypzuordnung fehlt')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie-Löschdialog öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Kategorie löschen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Kategorienliste nach Löschen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorienlisten-h1')
    await require(categoryDeleteRequests.length === before + 1, `Erwartet genau ein Kategorie-DELETE, erhalten ${categoryDeleteRequests.length - before}`)
    await require(!categoryDeleteRequests.at(-1)?.includes('?'), 'Kategorie-DELETE enthält unerwartete Version')
    await require(await evaluate(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(category)})) && !document.querySelector('[role=alert]')`), 'Kategorie bleibt in Liste oder Erfolgsmeldung erscheint')
    await navigateDirect(`${baseUrl}${typesPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(type)}))`, 'Prüfmerkmaltyp bleibt nach Kategorienlöschung erhalten')
    await navigateDirect(`${baseUrl}${categoriesPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${categoriesPath}/new`)} && !!document.querySelector('#category-name')`, 'Formular für erneut vergebbaren Kategorienamen')
    await fill('#category-name', category.toLocaleUpperCase('de'))
    await click(`document.querySelector('button[type=submit]')`, 'Gelöschten Kategorienamen in Großschreibung neu vergeben')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(category.toLocaleUpperCase('de').toLocaleLowerCase('de'))}))`, 'Kategoriename wieder vergeben')
    return 'Prüfobjekt gelöscht; Kategorie mit genau einem DELETE entfernt, h1 fokussiert; Typ bleibt und Name wieder vergebbar'
  })

  await step('E2 anna US-2.28 Abbrechen und Escape -> Dialog nennt Typ, nichts gelöscht und Fokus zurück', async () => {
    const name = E2_LOESCHEN.cancelTypeDelete
    const path = `${typePath(name)}/edit`
    const trigger = `button[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${name}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Seed-Typ LT Abbrechen vorhanden')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Typ-Löschdialog öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Prüfmerkmaltyp ‚${name}‘ löschen?`)}`, 'Dialog nennt LT Abbrechen')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape stellt Auslöserfokus wieder her')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Dialog erneut öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'Typ-Löschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen erhält Prüfmerkmaltyp')
    await require(checkElementTypeDeleteRequests.length === before, 'Abbrechen/Escape hat DELETE gesendet')
    return 'Dialog nennt LT Abbrechen; Escape/Abbrechen ohne Mutation und mit Rückfokus'
  })

  await step('E2 anna US-2.28 Blockade und 320 px -> Kategoriename, Fokus, Wiederholung, danach Zuordnung auflösen', async () => {
    const name = E2_LOESCHEN.blockedTypeDelete
    const category = E2_LOESCHEN.blockedTypeCategory
    const path = `${typePath(name)}/edit`
    const trigger = `button[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${name}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Seed-Typ LT Blockiert vorhanden')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockierten Typ-Löschdialog öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockiertes Typ-Löschen versuchen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(category)})`, 'Blockademeldung nennt LT Blockiert Kategorie')
    await require(await evaluate(`document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(category)} && document.activeElement === document.querySelector('dialog[open] button.button--danger')`), 'Kategoriename fehlt oder Dialogfokus nicht auf Hauptaktion')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Blockadedialog scrollt bei 320 px horizontal ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Meldung, Kategoriename oder Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Blockade bei 320 px schließen')
      await navigateDirect(`${baseUrl}${typesPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(typesPath)} && !!document.querySelector('table')`, 'Typen-Namensliste bei 320 px')
      const listWidths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(listWidths.scroll <= listWidths.client && listWidths.client <= 320, `Typen-Namensliste scrollt bei 320 px horizontal ${JSON.stringify(listWidths)}`)
      await require(await evaluate(`!![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(name)}))`), 'LT Blockiert fehlt in der Typen-Namensliste bei 320 px')
    } finally { await restoreWindowViewport() }
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'LT Blockiert vor wiederholtem Versuch')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Vorherige Blockademeldung beim erneuten Öffnen gelöscht')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierten Versuch wiederholen')
    await waitExpression(`!!document.querySelector('.reference-conflict ul') && document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(category)}`, 'Wiederholung nennt die blockierende Kategorie')
    await require(checkElementTypeDeleteRequests.length === before + 2, `Erwartet zwei blockierte DELETE-Versuche, erhalten ${checkElementTypeDeleteRequests.length - before}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Wiederholte Blockade schließen')
    await navigateDirect(`${baseUrl}${categoryPath(category)}`)
    const assignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${name}‘ entfernen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(categoryPath(category))} && !!document.querySelector(${JSON.stringify(assignment)})`, 'LT-Blockiert-Zuordnung zum Auflösen')
    const assignmentBefore = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(assignment)})`, 'Blockierende Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierende Zuordnung entfernen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(name)}))`, 'Blockierende Zuordnung nach Bestätigung entfernt')
    await require(categoryTypeDeleteRequests.length === assignmentBefore + 1, `Erwartet genau ein Zuordnungs-DELETE, erhalten ${categoryTypeDeleteRequests.length - assignmentBefore}`)
    return 'LT Blockiert nennt Kategorie und behält Dialog/Fokus; bei 320 px bedienbar; Wiederholung vor Auflösen, Zuordnung danach entfernt'
  })

  await step('E2 anna US-2.28 Typ löschen -> Liste, ein DELETE, h1-Fokus und Name wieder vergebbar', async () => {
    const name = E2_LOESCHEN.deleteType
    const path = `${typePath(name)}/edit`
    const trigger = `button[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${name}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Seed-Typ LT Loeschen nach Blockadelösung')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Typ-Löschdialog öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Prüfmerkmaltyp löschen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(typesPath)} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Prüfmerkmaltypenliste nach Löschen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Listen-h1')
    await require(checkElementTypeDeleteRequests.length === before + 1, `Erwartet genau ein Typ-DELETE, erhalten ${checkElementTypeDeleteRequests.length - before}`)
    await require(!checkElementTypeDeleteRequests.at(-1)?.includes('?'), 'Typ-DELETE enthält unerwartete Version')
    await require(await evaluate(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(name)})) && !document.querySelector('[role=alert]')`), 'Gelöschter Typ bleibt sichtbar oder Erfolgsmeldung erscheint')
    await navigateDirect(`${baseUrl}${typesPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${typesPath}/new`)} && !!document.querySelector('#check-element-type-name')`, 'Formular für erneut vergebbaren Typnamen')
    await fill('#check-element-type-name', name.toLocaleUpperCase('de'))
    await click(`document.querySelector('button[type=submit]')`, 'Gelöschten Typnamen in Großschreibung neu vergeben')
    await waitExpression(`location.pathname === ${JSON.stringify(typesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(name.toLocaleUpperCase('de').toLocaleLowerCase('de'))}))`, 'Prüfmerkmaltypname wieder vergeben')
    return 'Ein DELETE ohne Version; Typenliste und h1-Fokus, keine Erfolgsmeldung; Name wieder vergebbar'
  })

  await step('E2 anna US-2.28 320 px -> Dialog, Blockademeldung und Namensliste', async () => {
    await navigateDirect(`${baseUrl}${typesPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typesPath)} && !!document.querySelector('table')`, 'Typen-Namensliste für 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Typenliste scrollt bei 320 px horizontal ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('table') && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_LOESCHEN.deleteType.toLocaleUpperCase('de'))}))`), 'Wieder vergebener Prüfmerkmaltyp fehlt in der 320-px-Namensliste')
    } finally { await restoreWindowViewport() }
    return 'Neu vergebener Prüfmerkmaltyp in der Namensliste bei 320 px ohne horizontalen Seitenscroll'
  })
}

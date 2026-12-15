import { E2_SCHEMA } from '../dataset.mjs'

const clientPath = (name) => `/my-clients/${encodeURIComponent(name)}`
const categoriesPath = (name) => `${clientPath(name)}/categories`
const categoryForm = (name) => `${categoriesPath(name)}/new`
const typesPath = (name) => `${clientPath(name)}/check-element-types`
const typeForm = (name) => `${typesPath(name)}/new`
const editTypePath = (client, name) => `${typesPath(client)}/${encodeURIComponent(name)}/edit`
const renameCategoryPath = (client, name) => `${categoriesPath(client)}/${encodeURIComponent(name)}/rename`

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    fill, pressEscape, focusDescription } = ctx
  const categoriesClient = E2_SCHEMA.categories
  const typesClient = E2_SCHEMA.types
  const changeClient = E2_SCHEMA.change

  await step('E2 anna US-2.17 Kategorien Leerzustand auf Schema Leer', async () => {
    const path = categoriesPath(E2_SCHEMA.empty)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === 'Kategorien'`, 'Kategorien-Leerzustand')
    await waitExpression(`document.activeElement === document.querySelector('h1') && document.body.innerText.includes('Noch keine Kategorien.')`, 'Leerzustand und h1-Fokus')
    await require(await evaluate(`!!document.querySelector('a[href=${JSON.stringify(`${path}/new`)}]') && !document.querySelector('tbody tr') && !document.body.innerText.includes('0 Kategorien')`), 'Feste Aktion oder leere Liste fehlt')
    return 'Schema Leer: Kategorien-Leerzustand, Aktion und h1-Fokus'
  })

  await step('E2 anna US-2.17 Umlaut und & anlegen -> markierter, fokussierter Eintrag', async () => {
    const path = categoriesPath(categoriesClient)
    const form = categoryForm(categoriesClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('.clients-count')?.textContent.trim() === '1 Kategorie' && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.categoryExisting)}))`, 'Positivkontrolle: 1 Kategorie, Vorhanden K')
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`location.pathname === ${JSON.stringify(form)} && !!document.querySelector('#category-name')`, 'Kategorieformular')
    await fill('#category-name', E2_SCHEMA.categoryUmlaut)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(E2_SCHEMA.categoryUmlaut)}))`, 'Neue Kategorie in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(E2_SCHEMA.categoryUmlaut)})`, 'Fokus auf neuem Eintrag')
    const row = await evaluate(`[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(E2_SCHEMA.categoryUmlaut)}))?.textContent.trim()`)
    await require(row === `${E2_SCHEMA.categoryUmlaut} Neu angelegt`, `Name oder Markierung weicht ab: ${row}`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Kategorien'`), 'Zähler nennt nicht 2 Kategorien')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung nach sichtbarer Anlage')
    return `Positivkontrolle Vorhanden K; ${row}; 2 Kategorien; Fokus=${await focusDescription()}`
  })

  await step('E2 anna US-2.17 Duplikat VORHANDEN K -> Feldfehler und Eingabe bleibt', async () => {
    const path = categoriesPath(categoriesClient)
    const form = categoryForm(categoriesClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.categoryExisting)}))`, 'Positivkontrolle Vorhanden K')
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`location.pathname === ${JSON.stringify(form)} && !!document.querySelector('#category-name')`, 'Formular für Duplikat')
    await fill('#category-name', E2_SCHEMA.categoryExisting.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Kategorienfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(E2_SCHEMA.categoryExisting.toUpperCase())}`), 'Fokus oder Eingabe nach Duplikatfehler verloren')
    return 'Vorhanden K als Positivkontrolle; Duplikatfehler, Eingabe und Feldfokus'
  })

  await step('E2 anna US-2.17 leerer Kategoriename -> Pflichtfehler und Fokus', async () => {
    const form = categoryForm(categoriesClient)
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`location.pathname === ${JSON.stringify(form)} && !!document.querySelector('#category-name')`, 'Kategorieformular für Pflichtfehler')
    await fill('#category-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leere Kategorie speichern')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Namen eingeben.'`, 'Pflichtfehler am Kategorienfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name')`), 'Fokus nach Pflichtfehler nicht auf dem Kategorienamen')
    return 'Pflichtfehler und Feldfokus'
  })

  await step('E2 anna US-2.17 Kategorie abbrechen -> Dialog, Escape bleibt', async () => {
    const path = categoriesPath(categoriesClient)
    const form = categoryForm(categoriesClient)
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`!!document.querySelector('#category-name')`, 'Kategorieformular zum Verwerfen')
    await fill('#category-name', 'Verwerfen Kategorie')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog und sicherer Fokus')
    await require(await evaluate(`document.querySelector('dialog[open]')?.innerText.includes('Die Angaben für die neue Kategorie gehen verloren.')`), 'Dialog benennt Konsequenz nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && location.pathname === ${JSON.stringify(form)} && document.querySelector('#category-name')?.value === 'Verwerfen Kategorie'`, 'Escape erhält Formular und Eingabe')
    await require(await evaluate(`document.querySelector('form')?.contains(document.activeElement)`), `Fokus bleibt nach Escape nicht im Formular: ${await focusDescription()}`)
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Dialog erneut öffnen')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !document.querySelector('dialog[open]')`, 'Kategorienliste nach Verwerfen')
    return 'Escape bearbeitet weiter; gezieltes Verwerfen kehrt zur Liste zurück'
  })

  await step('E2 anna US-2.17 Kategorienseite bei 320 px ohne Seitenscroll', async () => {
    const path = categoriesPath(categoriesClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('table')`, 'Kategorienliste vor 320 px')
    await ctx.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${path}`)
      await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('table')`, 'Kategorienliste bei 320 px')
      await require(await evaluate(`[...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(E2_SCHEMA.categoryExisting)}))`), 'Vorhanden K bei 320 px nicht erreichbar')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kategorienliste scrollt horizontal (${JSON.stringify(widths)})`)
    } finally { await ctx.restoreWindowViewport() }
    return 'Kategorien Anlegen bei 320 px ohne horizontalen Seitenscroll'
  })

  await step('E2 anna US-2.17 Rücklink zur Mandantenübersicht', async () => {
    const path = categoriesPath(categoriesClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`!!document.querySelector('a.manager-back-link--top')`, 'Rücklink zur Mandantenübersicht')
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(clientPath(categoriesClient))} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(categoriesClient)}`, 'Mandantenübersicht nach Rücklink')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rücklink nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht nach Rücklink mit h1-Fokus'
  })

  await step('E2 anna US-2.18 kategorie schreibweise ändern -> Marker und Fokus', async () => {
    const path = categoriesPath(changeClient)
    const edit = renameCategoryPath(changeClient, E2_SCHEMA.spellingCategory)
    await navigateDirect(`${baseUrl}${edit}`)
    await waitExpression(`location.pathname === ${JSON.stringify(edit)} && document.querySelector('#category-name')?.value === ${JSON.stringify(E2_SCHEMA.spellingCategory)}`, 'Vorbelegtes Kategorieformular')
    const renamed = E2_SCHEMA.spellingCategory.toUpperCase()
    await fill('#category-name', renamed)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie umbenennen')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(renamed)}))`, 'Umbenannte Kategorie in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(renamed)})`, 'Fokus auf umbenannter Kategorie')
    await require(await evaluate(`[...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.trim() === ${JSON.stringify(`${renamed} Umbenannt`)}) && !document.querySelector('[role=alert]')`), 'Umbenannt-Marker fehlt oder Erfolgsmeldung wiederholt sichtbares Ergebnis')
    return `${renamed} Umbenannt; Fokus auf Eintrag`
  })

  await step('E2 anna US-2.18 Kategorie Quelle -> Kategorie Ziel Duplikat und Abbrechen', async () => {
    const path = categoriesPath(changeClient)
    const edit = renameCategoryPath(changeClient, E2_SCHEMA.sourceCategory)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.sourceCategory)})) && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.targetCategory)}))`, 'Positivkontrolle Kategorie Quelle und Ziel')
    await navigateDirect(`${baseUrl}${edit}`)
    await waitExpression(`location.pathname === ${JSON.stringify(edit)} && !!document.querySelector('#category-name')`, 'Umbenennenformular')
    const duplicate = E2_SCHEMA.targetCategory.toUpperCase()
    await fill('#category-name', duplicate)
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat umbenennen')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(duplicate)}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#category-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog mit sicherem Fokus')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !document.querySelector('dialog[open]')`, 'Liste nach Abbrechen')
    return 'Kategorie Quelle/Ziel als Positivkontrolle; Duplikatfeldfehler; Abbrechen fragt nach und verwirft'
  })

  await step('E2 anna US-2.19 Typen Leerzustand auf Schema Leer', async () => {
    const path = typesPath(E2_SCHEMA.empty)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === 'Prüfmerkmaltypen'`, 'Prüfmerkmaltypen-Leerzustand')
    await waitExpression(`document.body.innerText.includes('Noch keine Prüfmerkmaltypen.') && document.activeElement === document.querySelector('h1')`, 'Leerzustand und h1-Fokus')
    await require(await evaluate(`!!document.querySelector('a[href=${JSON.stringify(`${path}/new`)}]') && !document.querySelector('tbody tr')`), 'Feste Aktion oder leere Typenliste fehlt')
    return 'Schema Leer: Typen-Leerzustand, feste Aktion und Fokus'
  })

  await step('E2 anna US-2.19 Fenster mit Stück anlegen -> markiert, fokussiert', async () => {
    const path = typesPath(typesClient)
    const form = typeForm(typesClient)
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`location.pathname === ${JSON.stringify(form)} && !!document.querySelector('#check-element-type-name')`, 'Typformular')
    await fill('#check-element-type-name', E2_SCHEMA.typeWindow)
    await fill('#check-element-type-unit', E2_SCHEMA.typeWindowUnit)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.typeWindow)}))`, 'Neuer Typ in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(E2_SCHEMA.typeWindow)})`, 'Fokus auf neuem Typ')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.textContent.includes(${JSON.stringify(E2_SCHEMA.typeWindow)}))?.innerText ?? ''`)
    await require(row.includes('Neu angelegt') && row.includes(E2_SCHEMA.typeWindowUnit), `Markierung oder Einheit fehlt: ${row}`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Prüfmerkmaltypen' && !document.querySelector('[role=alert]')`), 'Zähler oder Rückmeldung nach Anlage falsch')
    return `Positivkontrolle Vorhanden T; ${row}; 2 Prüfmerkmaltypen`
  })

  await step('E2 anna US-2.19 Duplikat VORHANDEN T, 21 Zeichen und Pflichtfeld', async () => {
    const form = typeForm(typesClient)
    const path = typesPath(typesClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.typeExisting)}))`, 'Positivkontrolle Vorhanden T')
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Formular für Fehlerpfade')
    await fill('#check-element-type-name', E2_SCHEMA.typeExisting.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#cet-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-name') && document.querySelector('#check-element-type-name').value === ${JSON.stringify(E2_SCHEMA.typeExisting.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#check-element-type-name', 'Fenster Fehler')
    await fill('#check-element-type-unit', 'x'.repeat(21))
    await click(`document.querySelector('button[type=submit]')`, 'Ungültige Einheit speichern')
    await waitExpression(`document.querySelector('#cet-unit-error')?.textContent.trim() === 'Die Einheit darf höchstens 20 Zeichen lang sein.'`, 'Einheitsfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-unit') && document.querySelector('#check-element-type-unit').value.length === 21`), 'Fokus oder ungültige Einheit verloren')
    await fill('#check-element-type-name', '')
    await fill('#check-element-type-unit', 'm²')
    await require(await evaluate(`document.querySelector('#check-element-type-unit').value === 'm²'`), 'Eingabe m² wurde nicht übernommen')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Namen speichern')
    await waitExpression(`!!document.querySelector('#cet-name-error') && document.activeElement === document.querySelector('#check-element-type-name')`, 'Pflichtfehler und Fokus')
    return 'Vorhanden T als Positivkontrolle; Duplikat, zu lange Einheit, Pflichtfeld und jeweiliger Fokus'
  })

  await step('E2 anna US-2.19 Typ-Eingaben abbrechen -> Verwerfungsdialog', async () => {
    const path = typesPath(typesClient)
    const form = typeForm(typesClient)
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Typformular zum Verwerfen')
    await fill('#check-element-type-name', 'Verwerfen Typ')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog und sicherer Fokus')
    await require(await evaluate(`document.querySelector('dialog[open]')?.innerText.includes('Die Angaben für den neuen Prüfmerkmaltyp gehen verloren.')`), 'Dialog benennt verworfene Angaben nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && location.pathname === ${JSON.stringify(form)} && document.querySelector('#check-element-type-name')?.value === 'Verwerfen Typ'`, 'Escape erhält Typformular und Eingabe')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut öffnen')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !document.querySelector('dialog[open]')`, 'Liste nach Verwerfen')
    return 'Gezieltes Verwerfen kehrt zur Typenliste zurück'
  })

  await step('E2 anna US-2.19 Fläche ohne Einheit -> Strich und zugängliche Beschriftung', async () => {
    const path = typesPath(typesClient)
    const form = typeForm(typesClient)
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Formular für Typ ohne Einheit')
    await fill('#check-element-type-name', E2_SCHEMA.typeArea)
    await click(`document.querySelector('button[type=submit]')`, 'Typ ohne Einheit speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.typeArea)}))`, 'Typ ohne Einheit gelistet')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.typeArea)}) && [...row.querySelectorAll('td')].some((cell) => cell.textContent.trim() === '–' && cell.querySelector('[aria-label="ohne Einheit"]')))`), 'Strich oder zugänglicher Text ohne Einheit fehlt')
    return 'Fläche ohne Einheit als – mit zugänglicher Beschriftung'
  })

  await step('E2 anna US-2.19 Typenliste bei 320 px und Rücklink zur Mandantenübersicht', async () => {
    const path = typesPath(typesClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('table')`, 'Typenliste vor 320 px')
    await ctx.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('table')`, 'Typenliste bei 320 px')
      await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.typeExisting)}))`), 'Vorhanden T bei 320 px fehlt')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Typenliste scrollt horizontal (${JSON.stringify(widths)})`)
    } finally { await ctx.restoreWindowViewport() }
    return 'Typen Anlegen bei 320 px ohne horizontalen Seitenscroll'
  })

  await step('E2 anna US-2.19 Rücklink zur Mandantenübersicht', async () => {
    const path = typesPath(typesClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`!!document.querySelector('a.manager-back-link--top')`, 'Rücklink zur Mandantenübersicht')
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(clientPath(typesClient))} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(typesClient)}`, 'Mandantenübersicht nach Rücklink')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rücklink nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht nach Rücklink mit h1-Fokus'
  })

  await step('E2 anna US-2.20 Einheit Aendern -> m², Geändert-Marker, Fokus und Neuladen', async () => {
    const path = typesPath(changeClient)
    const form = editTypePath(changeClient, E2_SCHEMA.sourceUnit)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('a[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${E2_SCHEMA.sourceUnit}‘ ändern`)}]')`, 'Positivkontrolle Einheit Aendern')
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`location.pathname === ${JSON.stringify(form)} && !!document.querySelector('#check-element-type-unit')`, 'Einheitenformular')
    await require(await evaluate(`document.querySelector('#check-element-type-unit').value === ${JSON.stringify(E2_SCHEMA.typeUnit)}`), 'Vorhandene Einheit fehlt')
    await fill('#check-element-type-unit', 'm²')
    await require(await evaluate(`document.querySelector('#check-element-type-unit').value === 'm²'`), 'Eingabe m² wurde nicht übernommen')
    await click(`document.querySelector('button[type=submit]')`, 'Änderungen speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.sourceUnit)}) && row.textContent.includes('Geändert'))`, 'Geänderter Typ in Liste')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.sourceUnit)}) && row.textContent.includes('m²'))`), 'Einheit m² fehlt nach dem Speichern')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(E2_SCHEMA.sourceUnit)})`, 'Fokus auf geändertem Typ')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.sourceUnit)}) && row.textContent.includes('m²'))`, 'Einheit nach Neuladen gespeichert')
    return `m² und Geändert nach Neuladen; Fokus=${await focusDescription()}`
  })

  await step('E2 anna US-2.20 Einheit Leeren -> ohne Einheit, Typ Ziel Duplikat, 21 Zeichen und Abbrechen', async () => {
    const path = typesPath(changeClient)
    const form = editTypePath(changeClient, E2_SCHEMA.emptyUnit)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.targetType)}))`, 'Positivkontrolle Typ Ziel')
    await navigateDirect(`${baseUrl}${form}`)
    await waitExpression(`location.pathname === ${JSON.stringify(form)} && !!document.querySelector('#check-element-type-unit')`, 'Einheit Leeren bearbeiten')
    await fill('#check-element-type-unit', '')
    await click(`document.querySelector('button[type=submit]')`, 'Einheit leeren')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.emptyUnit)}) && row.querySelector('[aria-label="ohne Einheit"]'))`, 'Typ ohne Einheit in Liste')
    const edit = editTypePath(changeClient, E2_SCHEMA.emptyUnit)
    await navigateDirect(`${baseUrl}${edit}`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Formular für Duplikat')
    await fill('#check-element-type-name', E2_SCHEMA.targetType.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#cet-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Namensfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-name') && document.querySelector('#check-element-type-name').value === ${JSON.stringify(E2_SCHEMA.targetType.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#check-element-type-name', E2_SCHEMA.emptyUnit)
    await fill('#check-element-type-unit', 'x'.repeat(21))
    await click(`document.querySelector('button[type=submit]')`, 'Zu lange Einheit speichern')
    await waitExpression(`document.querySelector('#cet-unit-error')?.textContent.trim() === 'Die Einheit darf höchstens 20 Zeichen lang sein.'`, 'Einheitsfehler am Feld')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-unit') && document.querySelector('#check-element-type-unit').value.length === 21`), 'Fokus oder zu lange Einheit verloren')
    await fill('#check-element-type-unit', 'm²')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog für Prüfmerkmaltyp')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !document.querySelector('dialog[open]')`, 'Liste nach Verwerfen')
    return 'Typ Ziel als Positivkontrolle; Einheit geleert; Duplikat/21 Zeichen mit Feldfehler; Abbrechen'
  })
}

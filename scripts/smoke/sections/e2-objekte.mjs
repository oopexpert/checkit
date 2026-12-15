import { E2_SCHEMA } from '../dataset.mjs'

const clientPath = `/my-clients/${encodeURIComponent(E2_SCHEMA.objects)}`
const emptyClientPath = `/my-clients/${encodeURIComponent(E2_SCHEMA.empty)}`
const changeClientPath = `/my-clients/${encodeURIComponent(E2_SCHEMA.change)}`
const unitsPath = `${clientPath}/units-under-test`
const emptyUnitsPath = `${emptyClientPath}/units-under-test`
const changeUnitsPath = `${changeClientPath}/units-under-test`
const createPath = `${unitsPath}/new`
const renamePath = (name) => `${changeUnitsPath}/${encodeURIComponent(name)}/rename`

async function selectCategory(ctx, name) {
  const { waitExpression, fill, pressKey, settle, click } = ctx
  const input = '[role=combobox]'
  await waitExpression(`document.querySelector(${JSON.stringify(input)})?.disabled === false`, 'Kategorieoptionen geladen')
  await click(`document.querySelector(${JSON.stringify(input)})`, 'Kategorieoptionen öffnen')
  await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(name)})`, `Kategorieoption ${name} geladen`)
  await settle(400, 4000)
  await fill(input, name)
  await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(name)})`, `Kategorie ${name} verfügbar`)
  await pressKey('ArrowDown', 'ArrowDown', 40)
  await pressKey('Enter', 'Enter', 13)
  await waitExpression(`document.querySelector(${JSON.stringify(input)})?.value === ${JSON.stringify(name)}`, `Kategorie ${name} ausgewählt`)
}

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    fill, send, restoreWindowViewport } = ctx

  await step('E2 anna US-2.21 Prüfobjekteliste: Leerzustand, Aktion und h1-Fokus', async () => {
    await navigateDirect(`${baseUrl}${emptyUnitsPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyUnitsPath)} && document.querySelector('h1')?.textContent.trim() === 'Prüfobjekte'`, 'Prüfobjekteliste')
    await waitExpression(`document.body.innerText.includes('Noch keine Prüfobjekte.')`, 'Prüfobjekt-Leerzustand')
    const emptyCreatePath = `${emptyUnitsPath}/new`
    await require(await evaluate(`!!document.querySelector('a[href=${JSON.stringify(emptyCreatePath)}]') && document.activeElement === document.querySelector('h1')`), 'Feste Aktion oder Seitenfokus fehlt')
    await require(await evaluate(`!document.querySelector('tbody tr')`), 'Positivkontrolle: Seed-Prüfobjekt wird im Leerzustand angezeigt')
    return 'Leerzustand, feste Aktion und h1-Fokus'
  })

  await step('E2 anna US-2.21 Kategorieauswahl per Tastatur, Umlaut und Fokusmarker', async () => {
    await navigateDirect(`${baseUrl}${createPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(createPath)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular und Kategorieauswahl')
    await fill('#unit-under-test-name', E2_SCHEMA.objectCreate)
    await selectCategory(ctx, E2_SCHEMA.objectCategory)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt Raum anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.objectCreate)}))`, 'Neues Prüfobjekt in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(E2_SCHEMA.objectCreate)})`, 'Fokus auf neuem Prüfobjekt')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.textContent.includes(${JSON.stringify(E2_SCHEMA.objectCreate)}))?.innerText ?? ''`)
    await require(row.includes('Neu angelegt') && row.includes(E2_SCHEMA.objectCategory), `Name, Kategorie oder Marker fehlt: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung nach sichtbarer Anlage')
    return `Kategorie per Tastatur ausgewählt; ${row}; Fokus auf Eintrag`
  })

  await step('E2 anna US-2.21 Duplikat, Pflichtfehler, Verwerfen, 320 px und Rücklink', async () => {
    await navigateDirect(`${baseUrl}${unitsPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && !!document.querySelector('table')`, 'Prüfobjektliste mit vorhandenem Objekt')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.objectExisting)}))`), 'Positivkontrolle: Vorhanden O fehlt')
    await navigateDirect(`${baseUrl}${createPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(createPath)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Formular für Fehlerpfade')
    await fill('#unit-under-test-name', E2_SCHEMA.objectExisting.toUpperCase())
    await selectCategory(ctx, E2_SCHEMA.objectCategory)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Prüfobjektnamen absenden')
    await waitExpression(`document.querySelector('#unit-under-test-name')?.parentElement?.querySelector('.field-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Namensfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#unit-under-test-name') && document.querySelector('#unit-under-test-name').value === ${JSON.stringify(E2_SCHEMA.objectExisting.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#unit-under-test-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Prüfobjektnamen absenden')
    await waitExpression(`!!document.querySelector('#unit-under-test-name').parentElement.querySelector('.field-error') && document.activeElement === document.querySelector('#unit-under-test-name')`, 'Pflichtfehler mit Fokus')
    await fill('#unit-under-test-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Angaben für das neue Prüfobjekt gehen verloren.')`, 'Verwerfungsdialog')
    await require(await evaluate(`document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`), 'Sicherer Anfangsfokus im Verwerfungsdialog fehlt')
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await waitExpression(`!document.querySelector('dialog[open]') && document.querySelector('#unit-under-test-name')?.value === 'Verwerfen'`, 'Escape erhält Formular und Eingabe')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut geöffnet')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && !!document.querySelector('table')`, 'Liste nach Verwerfen')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${unitsPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && !!document.querySelector('table')`, 'Prüfobjektliste bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüfobjektliste scrollt horizontal ${JSON.stringify(widths)}`)
      await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.objectExisting)}))`), 'Vorhanden O fehlt bei 320 px')
    } finally { await restoreWindowViewport() }
    await navigateDirect(`${baseUrl}${unitsPath}`)
    await waitExpression(`!!document.querySelector('a.manager-back-link--top') && document.querySelector('a.manager-back-link--top').textContent.trim() === 'Zur Mandantenübersicht'`, 'Rücklink zur Mandantenübersicht')
    return 'Duplikat und Pflichtfehler mit Eingabe/Fokus; Escape/Verwerfen; 320 px und Rücklink'
  })

  await step('E2 anna US-2.22 direkt öffnen und Schreibweise ändern -> Marker und Fokus', async () => {
    await navigateDirect(`${baseUrl}${changeUnitsPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(changeUnitsPath)} && !!document.querySelector('table')`, 'Prüfobjektliste für Schreibweise')
    const name = await evaluate(`[...document.querySelectorAll('tbody tr')].map((row) => row.querySelector('td')?.textContent.trim()).find((value) => value?.toLocaleLowerCase('de') === ${JSON.stringify(E2_SCHEMA.spellingUnit.toLocaleLowerCase('de'))}) ?? ''`)
    await require(name.toLocaleLowerCase('de') === E2_SCHEMA.spellingUnit.toLocaleLowerCase('de'), `Positivkontrolle: Prüfobjekt ${E2_SCHEMA.spellingUnit} fehlt in Schema Aendern`)
    const path = renamePath(name)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('#unit-under-test-category')`, 'Prüfobjekt-Umbenennen-Seite')
    await require(await evaluate(`document.querySelector('#unit-under-test-name').value === ${JSON.stringify(name)} && document.querySelector('#unit-under-test-category').readOnly && document.querySelector('#unit-under-test-category-hint')?.textContent.includes('Die Kategorie lässt sich nicht ändern.')`), 'Vorbelegung oder schreibgeschützte Kategorie fehlt')
    const renamed = name.toLocaleUpperCase('de')
    await fill('#unit-under-test-name', renamed)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt umbenennen')
    await waitExpression(`location.pathname === ${JSON.stringify(changeUnitsPath)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.toLowerCase().includes(${JSON.stringify(renamed.toLowerCase())}) && cell.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.toLowerCase().includes(${JSON.stringify(renamed.toLowerCase())})`, 'Fokus auf umbenanntem Prüfobjekt')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung nach sichtbarer Umbenennung')
    return `${renamed} Umbenannt; Fokus auf Eintrag`
  })

  await step('E2 anna US-2.22 Duplikatfehler und Abbrechen', async () => {
    const name = E2_SCHEMA.spellingUnit.toLocaleUpperCase('de')
    const duplicate = E2_SCHEMA.targetObject.toLocaleUpperCase('de')
    await navigateDirect(`${baseUrl}${changeUnitsPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(changeUnitsPath)} && !!document.querySelector('table')`, 'Prüfobjektliste vor Duplikatfehler')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.sourceObject)})) && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_SCHEMA.targetObject)}))`), 'Positivkontrolle: Objekt Quelle oder Objekt Ziel fehlt')
    await navigateDirect(`${baseUrl}${renamePath(name)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(renamePath(name))} && !!document.querySelector('#unit-under-test-name')`, 'Umbenennenformular für Duplikat')
    await fill('#unit-under-test-name', duplicate)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Namen absenden')
    await waitExpression(`document.querySelector('#unit-under-test-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Namensfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#unit-under-test-name') && document.querySelector('#unit-under-test-name').value === ${JSON.stringify(duplicate)}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#unit-under-test-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Änderungen am Prüfobjekt gehen verloren.')`, 'Verwerfungsdialog für Prüfobjekt')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(changeUnitsPath)} && !!document.querySelector('table')`, 'Liste nach Abbrechen')
    return 'Duplikatfehler mit Eingabeerhalt und Feldfokus; Abbrechen fragt nach und verwirft'
  })
}

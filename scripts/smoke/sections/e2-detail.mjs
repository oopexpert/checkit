import { E2_SCHEMA } from '../dataset.mjs'

const clientPath = `/my-clients/${encodeURIComponent(E2_SCHEMA.detail)}`
const categoriesPath = `${clientPath}/categories`
const typesPath = `${clientPath}/check-element-types`
const unitsPath = `${clientPath}/units-under-test`
const categoryPath = (name) => `${categoriesPath}/${encodeURIComponent(name)}`
const unitPath = (name) => `${unitsPath}/${encodeURIComponent(name)}`
// Stabiles Signal der Prüfobjektseite: Der Abschnitt Prüfmerkmale trägt bis zum Eintreffen der Typen `check-elements--loading`
// (nur Überschrift und Ladehinweis); erst danach stehen Formular, Liste und "Prüfobjekt löschen" an ihrer endgültigen Stelle.
const DETAIL_READY = '.check-elements:not(.check-elements--loading)'

async function openCategory(ctx, name) {
  const { baseUrl, navigateDirect, waitExpression, clickFirstLine } = ctx
  const path = categoryPath(name)
  const link = `a[href=${JSON.stringify(path)}]`
  await navigateDirect(`${baseUrl}${categoriesPath}`)
  await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !!document.querySelector(${JSON.stringify(link)})`, `Kategorie-Link ${name}`)
  await clickFirstLine(`document.querySelector(${JSON.stringify(link)})`, `Kategorie ${name} öffnen`)
  await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('.category-types')`, `Kategorie-Detail ${name}`)
  return path
}

async function openUnit(ctx, name) {
  const { baseUrl, navigateDirect, waitExpression, clickFirstLine } = ctx
  const path = unitPath(name)
  const link = `a[href=${JSON.stringify(path)}]`
  await navigateDirect(`${baseUrl}${unitsPath}`)
  await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && !!document.querySelector(${JSON.stringify(link)})`, `Prüfobjekt-Link ${name}`)
  await clickFirstLine(`document.querySelector(${JSON.stringify(link)})`, `Prüfobjekt ${name} öffnen`)
  await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('${DETAIL_READY}')`, `Prüfobjekt-Detail ${name}`)
  return path
}

async function chooseType(ctx, name) {
  const { waitExpression, fill, pressKey, settle, click } = ctx
  const input = '[role=combobox]'
  await waitExpression(`!!document.querySelector(${JSON.stringify(input)}) && document.querySelector(${JSON.stringify(input)}).disabled === false`, 'Prüfmerkmaltypen geladen')
  await click(`document.querySelector(${JSON.stringify(input)})`, 'Prüfmerkmaltyp-Auswahl öffnen')
  await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${name} (`)}))`, `Option für ${name}`)
  await settle(400, 4000)
  await fill(input, name)
  await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${name} (`)}))`, `${name} auswählbar`)
  await pressKey('ArrowDown', 'ArrowDown', 40)
  await pressKey('Enter', 'Enter', 13)
  await waitExpression(`document.querySelector(${JSON.stringify(input)}).value.startsWith(${JSON.stringify(`${name} (`)})`, `${name} übernommen`)
}

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    fill, pressKey, send, restoreWindowViewport, until } = ctx
  const A = E2_SCHEMA.typeA
  const B = E2_SCHEMA.typeB
  const C = E2_SCHEMA.typeC

  await step('E2 anna US-2.23 Kategorie über Namenslink öffnen -> h1, Titel und Zuordnungsformular', async () => {
    const path = await openCategory(ctx, E2_SCHEMA.assignCategory)
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorie-h1')
    await require(await evaluate(`document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Kategorie ‚${E2_SCHEMA.assignCategory}‘`)}`), 'Detailseitenüberschrift weicht ab')
    await require(await evaluate(`document.title === ${JSON.stringify(`Kategorie ${E2_SCHEMA.assignCategory} – ${E2_SCHEMA.detail} – CheckIt`)}`), 'Dokumenttitel nennt Kategorie und Mandant nicht')
    await require(await evaluate(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`), 'Zuordnungsformular fehlt')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (0)' && !document.querySelector('.category-types__list li')`), 'Positivkontrolle: Zuordnen-Kategorie ist nicht leer')
    return `Namenslink ${path}; h1, Titel und leeres Zuordnungsformular`
  })

  await step('E2 anna US-2.23 Typ A zuordnen -> Neu-Marker, Prüfmerkmaltypen (1) und Auswahlfokus', async () => {
    await openCategory(ctx, E2_SCHEMA.assignCategory)
    await chooseType(ctx, A)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(A)}) && item.textContent.includes('Neu zugeordnet'))`, 'Neu zugeordneter Prüfmerkmaltyp')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus nach Zuordnung im Auswahlfeld')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`), 'Zähler Prüfmerkmaltypen (1) fehlt')
    await require(await evaluate(`document.querySelector('[role=combobox]').value === '' && document.querySelector('#category-type-importance').value === ''`), 'Zuordnungsformular wurde nicht geleert')
    return 'Neu zugeordnet; Prüfmerkmaltypen (1); Auswahlfeld fokussiert und geleert'
  })

  await step('E2 anna US-2.23 Gewichtung B von 5 auf 7 ändern -> Fokus zum Auslöser', async () => {
    await openCategory(ctx, E2_SCHEMA.weightCategory)
    const trigger = `button[aria-label=${JSON.stringify(`Gewichtung und Ebene von ‚${B}‘ ändern`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types__list li')?.textContent.includes('Gewichtung 5')`, 'Positivkontrolle Gewichtung 5')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtung ändern')
    await waitExpression(`!!document.querySelector('.category-types__edit input[type=number]') && document.activeElement === document.querySelector('.category-types__edit input[type=number]')`, 'Fokus im Gewichtungsfeld')
    await fill('.category-types__edit input[type=number]', '7')
    await clickText('.category-types__edit button', 'Gewichtung und Ebene speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types__list li')?.textContent.includes('Gewichtung 7')`, 'Gewichtung 7 und Fokus zum Auslöser')
    return 'Gewichtung 5 -> 7 gespeichert; Fokus beim Auslöser'
  })

  await step('E2 anna US-2.23 Gewichtung 11 und leer -> Feldfehler mit Eingabe und Fokus', async () => {
    await openCategory(ctx, E2_SCHEMA.weightCategory)
    const trigger = `button[aria-label=${JSON.stringify(`Gewichtung und Ebene von ‚${B}‘ ändern`)}]`
    const input = '.category-types__edit input[type=number]'
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types__list li')?.textContent.includes('Gewichtung 7')`, 'Positivkontrolle: gespeicherte Gewichtung 7')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtung für Fehlerprüfung ändern')
    await waitExpression(`!!document.querySelector(${JSON.stringify(input)})`, 'Gewichtungsfeld für Fehlerprüfung')
    await fill(input, '11')
    await clickText('.category-types__edit button', 'Gewichtung und Ebene speichern')
    await waitExpression(`document.querySelector('.category-types__edit .field-error')?.textContent.trim() === 'Die Gewichtung muss eine ganze Zahl von 1 bis 10 sein.'`, 'Bereichsfehler bei Gewichtung 11')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(input)}) && document.querySelector(${JSON.stringify(input)}).value === '11'`), 'Fokus oder Eingabe 11 verloren')
    await fill(input, '')
    await clickText('.category-types__edit button', 'Gewichtung und Ebene speichern')
    await waitExpression(`document.querySelector('.category-types__edit .field-error')?.textContent.trim() === 'Geben Sie eine Gewichtung an.'`, 'Pflichtfehler bei leerer Gewichtung')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(input)}) && document.querySelector(${JSON.stringify(input)}).value === ''`), 'Fokus oder leere Eingabe verloren')
    await clickText('.category-types__edit button', 'Abbrechen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtungszeile nach Abbrechen')
    return 'Gewichtung 11 und leer: Feldfehler, Eingabe bleibt, Feld fokussiert'
  })

  await step('E2 anna US-2.23 Detailseite bei 320 px und Rückweg zur Kategorienliste', async () => {
    const path = categoryPath(E2_SCHEMA.singleTypeCategory)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${path}`)
      await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('.category-types')`, 'Kategorie-Detail bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kategorie-Detail: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zurück zu den Kategorien')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste als Rückweg')
    return '320 px ohne Seitenscroll; Rückweg zur Kategorienliste'
  })

  await step('E2 anna US-2.24 Prüfobjekt über Namenslink öffnen -> Detail und Formular', async () => {
    const path = await openUnit(ctx, E2_SCHEMA.unitError)
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfobjekt-h1')
    await require(await evaluate(`document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfobjekt ‚${E2_SCHEMA.unitError}‘`)}`), 'Prüfobjektüberschrift weicht ab')
    await require(await evaluate(`document.title === ${JSON.stringify(`Prüfobjekt ${E2_SCHEMA.unitError} – ${E2_SCHEMA.detail} – CheckIt`)}`), 'Dokumenttitel nennt Prüfobjekt und Mandant nicht')
    await click(`document.querySelector('[role=combobox]')`, 'Prüfmerkmaltypoptionen öffnen')
    await waitExpression(`document.querySelector('[role=combobox]')?.disabled === false && [...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${C} (`)}))`, 'Prüfmerkmaltypoptionen geladen')
    await require(await evaluate(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity') && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)'`), 'Leeres Prüfmerkmalformular fehlt')
    return `Namenslink ${path}; h1, Titel und Formular`
  })

  await step('E2 anna US-2.24 Prüfmerkmal anlegen -> Neu-Marker, Prüfmerkmale (1) und verbrauchte Typen', async () => {
    await openUnit(ctx, E2_SCHEMA.unitCreate)
    await click(`document.querySelector('[role=combobox]')`, 'Prüfmerkmaltypoptionen öffnen')
    await chooseType(ctx, C)
    const choice = await evaluate(`document.querySelector('[role=combobox]').value`)
    await fill('#check-element-default-quantity', String(E2_SCHEMA.defaultQuantity))
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(C)}) && item.textContent.includes('Neu angelegt'))`, 'Neu angelegtes Prüfmerkmal')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('.check-elements__list li .check-elements__name')].find((item) => item.textContent.includes(${JSON.stringify(C)}) && item.textContent.includes('Neu angelegt'))`, 'Fokus auf neuem Prüfmerkmal')
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`), 'Prüfmerkmale (1) fehlt')
    await require(await evaluate(`!document.querySelector('[role=combobox]') && !document.querySelector('#check-element-default-quantity') && document.body.innerText.includes('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')`), 'Hinweis für alle verwendeten Typen/Formularzustand falsch')
    await require(await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(choice)}) && item.textContent.includes(${JSON.stringify(`Standardmenge ${E2_SCHEMA.defaultQuantity}`)}))`), 'Standardmenge fehlt')
    // Zeilenmuster der Pflegeseiten: Name mit Zusatz links, Aktionen am rechten Rand, Inhalt mittig zwischen den Trennlinien; "Umbenennen" in der Kopfzeile rechts.
    const rowLayout = await evaluate(`(()=>{const list=document.querySelector('.check-elements__list').getBoundingClientRect();const row=document.querySelector('.check-elements__list li');const box=row.getBoundingClientRect();const main=row.querySelector('.entity-row__main').getBoundingClientRect();const actions=row.querySelector('.entity-row__actions').getBoundingClientRect();const head=document.querySelector('.detail-head').getBoundingClientRect();const rename=document.querySelector('.detail-head a.button').getBoundingClientRect();return {nameLeft:Math.round(main.left-list.left),actionsRight:Math.round(list.right-actions.right),above:Math.round((Math.min(main.top,actions.top))-box.top),below:Math.round(box.bottom-Math.max(main.bottom,actions.bottom)),renameRight:Math.round(head.right-rename.right)}})()`)
    await require(rowLayout.nameLeft<=16&&rowLayout.actionsRight<=1&&Math.abs(rowLayout.above-rowLayout.below)<=2&&rowLayout.renameRight<=1, `Zeilenmuster des Prüfobjekts weicht ab (Name links, Aktionen rechts, mittig zwischen den Linien, Umbenennen rechts; der neue Eintrag hat links Rand und Abstand): ${JSON.stringify(rowLayout)}`)
    const accessibleName = await evaluate(`document.activeElement?.getAttribute('aria-label')`)
    await require(accessibleName?.startsWith(`Prüfmerkmal ‚${C}‘ (`) && accessibleName.endsWith('), Neu angelegt'), `Zugänglicher Name/Marker fehlt: ${accessibleName}`)
    return 'Neu-Marker; Prüfmerkmale (1); alle Typen verwendet; Fokus auf Eintrag'
  })

  await step('E2 anna US-2.24 Standardmenge ändern und leeren -> Fokus zum Auslöser', async () => {
    await openUnit(ctx, E2_SCHEMA.unitChange)
    const trigger = `button[aria-label=${JSON.stringify(`Standardmenge von ‚${C}‘ ändern`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements__list li')?.textContent.includes('Standardmenge ${E2_SCHEMA.defaultQuantity}')`, 'Positivkontrolle vorhandene Standardmenge')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Standardmenge ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity') && document.activeElement === document.querySelector('#check-element-edit-default-quantity')`, 'Fokus im Standardmengenfeld')
    await fill('#check-element-edit-default-quantity', '24')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements__list li')?.textContent.includes('Standardmenge 24')`, 'Standardmenge 24 und Auslöserfokus')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Standardmenge erneut ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')`, 'Inline-Feld zum Leeren')
    await fill('#check-element-edit-default-quantity', '')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements__list li')?.textContent.includes('ohne Standardmenge')`, 'Leere Standardmenge und Auslöserfokus')
    return 'Standardmenge 12 -> 24 und leer; Fokus jeweils zum Auslöser'
  })

  // Layout bleibt stabil, wenn die Typen spät eintreffen. Position: nach dem Ändern der Standardmenge, vor dem Entfernen; nur lesend an
  // `Detail Menge` (Typ C ist der einzige Typ der Kategorie und schon verwendet -> Hinweis statt Formular, der größte Höhenunterschied).
  // Die Typanfrage der Seite wird per Skript beim Dokumentstart um 1,5 s verzögert (erzwungen, nicht abgewartet) und danach entfernt.
  // Folgezustand: unverändert; die nächste Navigation lädt ein neues Dokument ohne die Verzögerung.
  await step('E2 anna US-2.24 Layout bleibt stabil, wenn die Typen spät eintreffen -> Löschen und Entfernen verschieben sich nicht', async () => {
    const path = unitPath(E2_SCHEMA.unitChange)
    const deleteButton = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${E2_SCHEMA.unitChange}‘ löschen`)}]`
    const removeButton = `button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${C}‘ entfernen`)}]`
    const typesPath = `/categories/${E2_SCHEMA.singleTypeCategory}/check-element-types`
    const position = (selector) => evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return null;const r=el.getBoundingClientRect();return {top:Math.round((r.top+window.scrollY)*10)/10,left:Math.round((r.left+window.scrollX)*10)/10}})()`)
    const delayed = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const nativeFetch=window.fetch.bind(window);window.__typesAnswered=false;window.fetch=(input,init)=>{const url=decodeURIComponent(new URL(String(input&&input.url?input.url:input),location.href).pathname);if(url.endsWith(${JSON.stringify(typesPath)})){return new Promise(resolve=>setTimeout(resolve,1500)).then(()=>nativeFetch(input,init)).then((response)=>{window.__typesAnswered=true;return response})}return nativeFetch(input,init)}})()` })
    try {
      await navigateDirect(`${baseUrl}${path}`)
      await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(deleteButton)}) && !!document.querySelector(${JSON.stringify(removeButton)})`, 'Prüfobjekt löschen und Prüfmerkmal entfernen erstmals sichtbar')
      const first = { deleteButton: await position(deleteButton), removeButton: await position(removeButton) }
      await until(() => evaluate(`window.__typesAnswered === true && document.body.innerText.includes('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')`), 'Typantwort eingetroffen und Typenhinweis gezeichnet', 9000)
      const last = { deleteButton: await position(deleteButton), removeButton: await position(removeButton) }
      for (const key of ['deleteButton', 'removeButton']) {
        await require(first[key] && last[key] && Math.abs(first[key].top - last[key].top) <= 1 && Math.abs(first[key].left - last[key].left) <= 1, `${key} verschiebt sich beim Eintreffen der Typen: erst ${JSON.stringify(first[key])}, danach ${JSON.stringify(last[key])}`)
      }
      return `Positionen vor und nach der Typantwort gleich (Löschen ${JSON.stringify(last.deleteButton)}, Entfernen ${JSON.stringify(last.removeButton)})`
    } finally {
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: delayed.identifier }).catch(() => undefined)
    }
  })

  await step('E2 anna US-2.24 Prüfmerkmal entfernen -> Dialogfokus und Prüfmerkmale (0)', async () => {
    await openUnit(ctx, E2_SCHEMA.unitRemove)
    const removeName = `Prüfmerkmal ‚${C}‘ entfernen`
    const trigger = `button[aria-label=${JSON.stringify(removeName)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Positivkontrolle Prüfmerkmal vor Entfernen')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes(${JSON.stringify(`Prüfmerkmal ‚${C}‘ von ‚${E2_SCHEMA.unitRemove}‘ entfernen?`)})`, 'Prüfmerkmal-Bestätigungsdialog')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus Abbrechen')
    await require(await evaluate(`document.querySelector('dialog[open]').innerText.includes('Das Prüfmerkmal und seine Standardmenge werden endgültig entfernt. Der Prüfmerkmaltyp bleibt der Kategorie zugeordnet.')`), 'Gezielte Löschfolge fehlt im Dialog')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen')
    await waitExpression(`!document.querySelector('.check-elements__list li') && document.activeElement === document.querySelector('.check-elements h2')`, 'Liste leer und Abschnittsfokus nach Entfernen')
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)'`), 'Prüfmerkmale (0) fehlt nach Entfernen')
    await require(await evaluate(`!document.querySelector('.check-elements__list li') && !document.querySelector('[role=alert]')`), 'Prüfmerkmal verbleibt oder Erfolgsmeldung wird angezeigt')
    return 'Abbrechen zuerst fokussiert; entfernt; Prüfmerkmale (0), Abschnittsüberschrift fokussiert'
  })

  await step('E2 anna US-2.24 Standardmenge 0 -> Feldfehler, Fokus und Eingabe bleiben', async () => {
    await openUnit(ctx, E2_SCHEMA.unitError)
    await waitExpression(`!!document.querySelector('#check-element-default-quantity') && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)'`, 'Positivkontrolle: leeres Fehlerformular')
    await chooseType(ctx, C)
    await fill('#check-element-default-quantity', '0')
    await click(`document.querySelector('button[type=submit]')`, 'Ungültige Standardmenge anlegen')
    const message = 'Die Standardmenge muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.'
    await waitExpression(`document.querySelector('#check-element-default-quantity-error')?.textContent.trim() === ${JSON.stringify(message)}`, 'Fehler zur Standardmenge am Feld')
    const state = await evaluate(`({focused:document.activeElement === document.querySelector('#check-element-default-quantity'),value:document.querySelector('#check-element-default-quantity').value,describedBy:document.querySelector('#check-element-default-quantity').getAttribute('aria-describedby'),error:document.querySelector('#check-element-default-quantity-error').textContent.trim()})`)
    await require(state.focused && state.value === '0' && state.describedBy.includes('check-element-default-quantity-error'), `Fokus, Eingabe oder Fehlerverknüpfung falsch: ${JSON.stringify(state)}`)
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)'`), 'Ungültige Standardmenge hat ein Prüfmerkmal angelegt')
    return 'Feldfehler exakt; Wert 0 bleibt, Feld fokussiert, nichts angelegt'
  })

  await step('E2 anna US-2.24 Detailseite bei 320 px ohne Seitenscroll und Rückweg', async () => {
    const path = unitPath(E2_SCHEMA.unitError)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${path}`)
      await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('${DETAIL_READY}')`, 'Prüfobjektdetail bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüfobjektdetail scrollt horizontal ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zurück zu den Prüfobjekten')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsPath)} && !!document.querySelector('table')`, 'Prüfobjektliste als Rückweg')
    return '320 px ohne Seitenscroll; Rückweg zur Prüfobjektliste'
  })
}

import { F1_EBENE, alphabeticalOrder, levelOrder, levelTypes, weightOrder } from '../dataset.mjs'

// US-F1.2 Ebene am Pruefmerkmaltyp. Datenbasis: dataset/f1.mjs (F1_EBENE), je Schritt ein eigenes Objekt.
// Position: direkt nach US-F1.1 (Gruppe checks-ben), vor US-3.10 Mandantengrenze (anna, Gruppe rollen-anna).
// Zwei Datenabschnitte: `US-F1.2 Pruefung ` (ben, Gruppe checks-ben, nur lesend) und `US-F1.2 Pflege ` (anna, Gruppe rollen-anna).
// Folgezustand: anna angemeldet auf der Kategorie `Ebene Aendern` von `Ebene Pflege` (Layout Typ nicht veraendert, Dialog abgebrochen).
// Verbrauchte Objekte (vor einem erneuten Lauf Datenbasis frisch einspielen): Typ `Anlegen Typ` (zugeordnet), `Aendern Typ` (Ebene 2).
// Lesend und wiederholbar: Pruefung `Ebene Reihenfolge`, Fehlerpfade (nichts wird gespeichert), 320 px, Entfernen-Dialog.
const LEVEL_HINT = 'Ganze Zahl von 1 bis 10. Legt fest, in welcher Reihenfolge die Prüfmerkmale in der Prüfung abgefragt werden (niedrige Ebene zuerst, bei gleicher Ebene nach Name). Hat keinen Einfluss auf die Gewichtung.'
const IMPORTANCE_HINT = 'Ganze Zahl von 1 bis 10. Je höher, desto stärker zählt der Typ in der Auswertung.'
const LEVEL_RANGE_ERROR = 'Die Ebene muss eine ganze Zahl von 1 bis 10 sein.'
const LEVEL_REQUIRED_ERROR = 'Geben Sie eine Ebene an.'
const safeId = (value) => Array.from(value).map((character) => /[a-zA-Z0-9_-]/u.test(character) ? character : '-').join('')

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, fill, pressKey, pressEscape, send,
    restoreWindowViewport, settle, until, checkEntryWriteRequests } = ctx
  // until() liefert nur true: gelesenen Wert im Abschluss festhalten
  const waitValue = async (read, description) => {
    let value
    await until(async () => { value = await read(); return Boolean(value) }, description, 15000)
    return value
  }
  const order = F1_EBENE.order
  const care = F1_EBENE.care

  // ---------- US-F1.2 Pruefung (ben): Reihenfolge nach Ebene, Gewichtung bestimmt sie nicht ----------
  const checkPath = `/my-clients/${encodeURIComponent(order.name)}/checks/${order.checkId}`
  const itemPath = (type) => `${checkPath}/units/${encodeURIComponent(order.unit)}/items/${encodeURIComponent(type)}`
  const checkApi = `/api/clients/${encodeURIComponent(order.name)}/checks/${order.checkId}`
  const serverOrder = async () => evaluate(`fetch(${JSON.stringify(checkApi)},{cache:'no-store'}).then(async response=>response.ok?(await response.json()).units.find(unit=>unit.name===${JSON.stringify(order.unit)})?.items.map(item=>item.checkElementType):null)`)

  await step('US-F1.2 Pruefung Uebersicht zeigt die Pruefmerkmale nach Ebene', async () => {
    await navigateDirect(`${baseUrl}${checkPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkPath)}&&document.querySelectorAll('.check-overview__unit').length===1&&document.querySelectorAll('.check-overview__item-name').length===${levelTypes.length}`, 'Konkrete Pruefungsuebersicht mit vier Pruefmerkmalen')
    const names = await evaluate(`[...document.querySelectorAll('.check-overview__item-name')].map(element=>element.textContent.trim())`)
    await require(JSON.stringify(names) === JSON.stringify(levelOrder), `Uebersicht: erwartet Ebene aufsteigend, bei gleicher Ebene nach Name ${JSON.stringify(levelOrder)}, erhalten ${JSON.stringify(names)}`)
    const server = await waitValue(async () => { const value = await serverOrder(); return value && JSON.stringify(value) === JSON.stringify(levelOrder) ? value : false }, 'Server liefert dieselbe Reihenfolge')
    return `Uebersicht ${names.join(' < ')} (Ebenen ${levelTypes.map((type) => `${type.name} ${type.level}`).join(', ')}); Server ${JSON.stringify(server)}`
  })

  await step('US-F1.2 Pruefung Weiter durch die Erfassung folgt der Ebene', async () => {
    const first = levelOrder[0]
    const writesBefore = checkEntryWriteRequests.length
    await navigateDirect(`${baseUrl}${itemPath(first)}`)
    for (const [index, type] of levelOrder.entries()) {
      const path = itemPath(type)
      await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&document.querySelector('h1')?.textContent.trim()===${JSON.stringify(`${order.unit}: ${type}`)}`, `Erfassung von ${type} (konkretes Mengenfeld und Ueberschrift)`)
      const nextType = levelOrder[index + 1]
      const expectedLabel = nextType === undefined ? 'Zur Zusammenfassung' : `Als Nächstes: ${order.unit}, ${nextType}`
      const previousLabel = index === 0 ? null : `Zurück: ${order.unit}, ${levelOrder[index - 1]}`
      const links = await evaluate(`({next:document.querySelector('.check-capture__next-link')?.textContent.trim(),previous:document.querySelector('.check-capture__prev-link')?.textContent.trim()??null})`)
      await require(links.next === expectedLabel && links.previous === previousLabel, `Navigation bei ${type}: erwartet ${JSON.stringify({ next: expectedLabel, previous: previousLabel })}, erhalten ${JSON.stringify(links)}`)
      if (nextType !== undefined) await click(`document.querySelector('.check-capture__next-link')`, `Weiter von ${type} zu ${nextType}`)
    }
    await require(checkEntryWriteRequests.length === writesBefore, `Reines Durchgehen darf nichts schreiben: ${checkEntryWriteRequests.length - writesBefore} Schreibanfragen`)
    return `Weiter: ${levelOrder.join(' -> ')} -> Zusammenfassung, zurueck-Link jeweils auf den Vorgaenger; nichts geschrieben`
  })

  await step('US-F1.2 Pruefung Gewichtung bestimmt die Reihenfolge nicht, Fortsetzen beginnt bei der niedrigsten Ebene', async () => {
    await require(JSON.stringify(levelOrder) !== JSON.stringify(alphabeticalOrder) && JSON.stringify(levelOrder) !== JSON.stringify(weightOrder),
      `Datenbasis: die Ebenenreihenfolge muss von der alphabetischen und der Gewichtsreihenfolge abweichen: ${JSON.stringify({ levelOrder, alphabeticalOrder, weightOrder })}`)
    await navigateDirect(`${baseUrl}${checkPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkPath)}&&!!document.querySelector('a.check-overview__continue')&&document.querySelectorAll('.check-overview__item-name').length===${levelTypes.length}`, 'Fortsetzen-Link und Pruefmerkmale der Uebersicht')
    const served = await serverOrder()
    await require(JSON.stringify(served) === JSON.stringify(levelOrder) && JSON.stringify(served) !== JSON.stringify(weightOrder) && JSON.stringify(served) !== JSON.stringify(alphabeticalOrder),
      `Server-Reihenfolge ${JSON.stringify(served)} folgt weder der Gewichtung ${JSON.stringify(weightOrder)} noch dem Alphabet ${JSON.stringify(alphabeticalOrder)}`)
    const target = await evaluate(`new URL(document.querySelector('a.check-overview__continue').href).pathname`)
    await require(decodeURIComponent(target) === decodeURIComponent(itemPath(levelOrder[0])), `Fortsetzen fuehrt zu ${target}, erwartet ${itemPath(levelOrder[0])}`)
    return `Reihenfolge ${served.join(', ')} (Gewichtung absteigend waere ${weightOrder.join(', ')}); Fortsetzen -> ${levelOrder[0]}`
  })

  // ---------- US-F1.2 Pflege (anna): Ebene anlegen, aendern, Fehlerpfade, 320 px ----------
  const clientPath = `/my-clients/${encodeURIComponent(care.name)}`
  const categoryPath = (name) => `${clientPath}/categories/${encodeURIComponent(name)}`
  const listApi = (category) => `/api/clients/${encodeURIComponent(care.name)}/categories/${encodeURIComponent(category)}/check-element-types`
  const serverAssignments = (category) => evaluate(`fetch(${JSON.stringify(listApi(category))},{cache:'no-store'}).then(async response=>response.ok?(await response.json()).checkElementTypes:null)`)
  const trigger = (type) => `button[aria-label=${JSON.stringify(`Gewichtung und Ebene von ‚${type}‘ ändern`)}]`
  const listRow = (type) => `([...document.querySelectorAll('.category-types__list li')].find((item) => item.querySelector('.entity-row__name')?.textContent.includes(${JSON.stringify(type)})))`
  const submit = `document.querySelector('.category-types__form button[type=submit]')`

  async function openCategory(name) {
    const path = categoryPath(name)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('.category-types')&&!!document.querySelector('#category-type-level')`, `Kategorie ${name} mit Zuordnungsformular`)
    return path
  }

  async function chooseType(name) {
    const input = '[role=combobox]'
    await waitExpression(`!!document.querySelector(${JSON.stringify(input)})&&document.querySelector(${JSON.stringify(input)}).disabled===false`, 'Prüfmerkmaltypen geladen')
    await click(`document.querySelector(${JSON.stringify(input)})`, 'Prüfmerkmaltyp-Auswahl öffnen')
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option)=>option.textContent.trim().startsWith(${JSON.stringify(`${name} (`)}))`, `Option für ${name}`)
    await settle(400, 4000)
    await fill(input, name)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option)=>option.textContent.trim().startsWith(${JSON.stringify(`${name} (`)}))`, `${name} auswählbar`)
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await waitExpression(`document.querySelector(${JSON.stringify(input)}).value.startsWith(${JSON.stringify(`${name} (`)})`, `${name} übernommen`)
  }

  await step('US-F1.2 Pflege Anlegen: Ebene mit 5 vorbelegt, Hilfetext vor dem Feld, Zuordnung ohne Änderung der Vorbelegung', async () => {
    await openCategory(care.createCategory)
    const form = await evaluate(`(()=>{const level=document.querySelector('#category-type-level');const hint=document.querySelector('#category-type-level-hint');const label=document.querySelector('label[for="category-type-level"]');const importance=document.querySelector('#category-type-importance');const importanceHint=document.querySelector('#category-type-importance-hint');const before=(first,second)=>Boolean(first.compareDocumentPosition(second)&Node.DOCUMENT_POSITION_FOLLOWING);return {value:level.value,type:level.type,tag:level.tagName,label:label?.textContent.trim(),hint:hint?.textContent.trim(),labelBeforeHint:before(label,hint),hintBeforeField:before(hint,level),describedBy:level.getAttribute('aria-describedby'),importanceLabel:document.querySelector('label[for="category-type-importance"]')?.textContent.trim(),importanceHint:importanceHint?.textContent.trim(),importanceValue:importance.value,levelAfterImportance:before(importance,level),separateFields:level!==importance}})()`)
    await require(form.tag === 'INPUT' && form.type === 'number' && form.value === '5' && form.label === 'Ebene' && form.separateFields && form.levelAfterImportance,
      `Eigenes Zahlenfeld Ebene mit Vorbelegung 5 neben der Gewichtung erwartet: ${JSON.stringify(form)}`)
    await require(form.hint === LEVEL_HINT && form.labelBeforeHint && form.hintBeforeField && form.describedBy === 'category-type-level-hint',
      `Hilfetext zur Ebene (Abgrenzung zur Gewichtung) vor dem Feld und dem Feld zugeordnet erwartet: ${JSON.stringify(form)}`)
    await require(form.importanceLabel === 'Gewichtung' && form.importanceHint === IMPORTANCE_HINT && form.importanceValue === '' && !/Reihenfolge|Ebene/.test(form.importanceHint),
      `Gewichtung bleibt eigenes Feld mit eigenem Hilfetext ohne Reihenfolge: ${JSON.stringify(form)}`)
    await chooseType(care.createType)
    await fill('#category-type-importance', '6')
    await require(await evaluate(`document.querySelector('#category-type-level').value==='5'`), 'Vorbelegung der Ebene darf sich durch die Eingabe der Gewichtung nicht ändern')
    await click(submit, 'Prüfmerkmaltyp zuordnen')
    await waitExpression(`(()=>{const row=${listRow(care.createType)};return !!row&&row.textContent.includes('Neu zugeordnet')&&row.textContent.includes('Gewichtung 6')&&row.textContent.includes('Ebene 5')})()`, 'Neu zugeordnet mit Gewichtung 6 und Ebene 5')
    await waitExpression(`document.activeElement===document.querySelector('[role=combobox]')`, 'Fokus nach dem Zuordnen im Auswahlfeld')
    await require(await evaluate(`document.querySelector('[role=combobox]').value===''&&document.querySelector('#category-type-importance').value===''&&document.querySelector('#category-type-level').value==='5'`), 'Formular nach dem Zuordnen: Auswahl und Gewichtung leer, Ebene wieder 5')
    const stored = await waitValue(async () => (await serverAssignments(care.createCategory))?.find((entry) => entry.name === care.createType), 'Server zeigt die neue Zuordnung')
    await require(stored.level === 5 && stored.importance === 6, `Server: Ebene 5 und Gewichtung 6 erwartet: ${JSON.stringify(stored)}`)
    return `Ebene 5 vorbelegt, Hilfetext vor dem Feld; zugeordnet mit Ebene 5; Server ${JSON.stringify({ level: stored.level, importance: stored.importance })}`
  })

  await step('US-F1.2 Pflege Aendern: Ebene 5 auf 2, Gewichtung bleibt, Liste zeigt Ebene, Server bestätigt', async () => {
    const type = care.changeType
    const id = safeId(type)
    await openCategory(care.changeCategory)
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger(type))})&&(()=>{const row=${listRow(type)};return !!row&&row.textContent.includes('Gewichtung ${care.changeImportance}')&&row.textContent.includes('Ebene ${care.changeLevel}')})()`, 'Positivkontrolle: Gewichtung 7 und Ebene 5')
    await click(`document.querySelector(${JSON.stringify(trigger(type))})`, 'Gewichtung und Ebene ändern')
    await waitExpression(`document.activeElement===document.querySelector('#importance-${id}')&&!!document.querySelector('#level-${id}')`, 'Bearbeiten: Fokus im Gewichtungsfeld, Ebene daneben')
    const edit = await evaluate(`(()=>{const level=document.querySelector('#level-${id}');const hint=document.querySelector('#level-${id}-hint');return {importance:document.querySelector('#importance-${id}').value,level:level.value,hint:hint?.textContent.trim(),hintBeforeField:Boolean(hint.compareDocumentPosition(level)&Node.DOCUMENT_POSITION_FOLLOWING),label:document.querySelector('label[for="level-${id}"]')?.textContent.trim()}})()`)
    await require(edit.importance === String(care.changeImportance) && edit.level === String(care.changeLevel) && edit.label === 'Ebene' && edit.hint === LEVEL_HINT && edit.hintBeforeField,
      `Bearbeiten zeigt Gewichtung ${care.changeImportance} und Ebene ${care.changeLevel} mit Hilfetext vor dem Feld: ${JSON.stringify(edit)}`)
    await fill(`#level-${id}`, '2')
    await clickText('.category-types__edit button', 'Gewichtung und Ebene speichern')
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(trigger(type))})&&(()=>{const row=${listRow(type)};return !!row&&row.textContent.includes('Gewichtung ${care.changeImportance}')&&row.textContent.includes('Ebene 2')&&!row.textContent.includes('Ebene 5')})()`, 'Liste zeigt Gewichtung 7 und Ebene 2, Fokus am Auslöser')
    const stored = await waitValue(async () => { const entry = (await serverAssignments(care.changeCategory))?.find((item) => item.name === type); return entry?.level === 2 ? entry : false }, 'Server zeigt Ebene 2')
    await require(stored.importance === care.changeImportance && stored.version === 1, `Server: Gewichtung ${care.changeImportance} unveraendert, Version 1 erwartet: ${JSON.stringify(stored)}`)
    return `Ebene 5 -> 2 gespeichert, Gewichtung ${stored.importance} unveraendert, Version ${stored.version}; Fokus am Auslöser`
  })

  await step('US-F1.2 Pflege Fehlerpfad Anlegen: Ebene 11 und leer zeigen Feldfehler, Fokus im Feld, nichts gespeichert', async () => {
    await openCategory(care.createCategory)
    await chooseType(care.createErrorType)
    await fill('#category-type-importance', '3')
    await fill('#category-type-level', '11')
    await click(submit, 'Prüfmerkmaltyp mit Ebene 11 zuordnen')
    await waitExpression(`document.querySelector('#category-type-level-error')?.textContent.trim()===${JSON.stringify(LEVEL_RANGE_ERROR)}`, 'Bereichsfehler am Ebenenfeld')
    const state = await evaluate(`(()=>{const level=document.querySelector('#category-type-level');const error=document.querySelector('#category-type-level-error');return {focus:document.activeElement===level,invalid:level.getAttribute('aria-invalid'),value:level.value,importance:document.querySelector('#category-type-importance').value,type:document.querySelector('[role=combobox]').value,describedBy:level.getAttribute('aria-describedby'),inField:level.closest('.form-field')===error.closest('.form-field'),importanceError:!!document.querySelector('#category-type-importance-error')}})()`)
    await require(state.focus && state.invalid === 'true' && state.value === '11' && state.importance === '3' && state.type.startsWith(`${care.createErrorType} (`) && state.inField && !state.importanceError
      && state.describedBy === 'category-type-level-hint category-type-level-error',
    `Ebene 11: Fokus und Eingabe im Feld, Meldung am Feld, andere Eingaben bleiben: ${JSON.stringify(state)}`)
    await fill('#category-type-level', '')
    await click(submit, 'Prüfmerkmaltyp mit leerer Ebene zuordnen')
    await waitExpression(`document.querySelector('#category-type-level-error')?.textContent.trim()===${JSON.stringify(LEVEL_REQUIRED_ERROR)}`, 'Pflichtfehler am Ebenenfeld')
    await require(await evaluate(`document.activeElement===document.querySelector('#category-type-level')&&document.querySelector('#category-type-level').value===''`), 'Leere Ebene: Fokus im Feld, Feld bleibt leer')
    await settle(400, 3000)
    const stored = await serverAssignments(care.createCategory)
    await require(Array.isArray(stored) && !stored.some((entry) => entry.name === care.createErrorType), `Nichts gespeichert: ${care.createErrorType} darf nicht zugeordnet sein: ${JSON.stringify(stored)}`)
    return 'Ebene 11 und leer: Meldung am Feld, Fokus im Feld, Eingaben bleiben; Server ohne neue Zuordnung'
  })

  await step('US-F1.2 Pflege Fehlerpfad Aendern: Ebene 11 im Bearbeiten, Fokus im Feld, Server unveraendert', async () => {
    const type = care.errorType
    const id = safeId(type)
    await openCategory(care.changeCategory)
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger(type))})&&(()=>{const row=${listRow(type)};return !!row&&row.textContent.includes('Ebene ${care.errorLevel}')})()`, `Positivkontrolle: ${type} mit Ebene ${care.errorLevel}`)
    await click(`document.querySelector(${JSON.stringify(trigger(type))})`, 'Gewichtung und Ebene für Fehlerprüfung ändern')
    await waitExpression(`!!document.querySelector('#level-${id}')`, 'Ebenenfeld im Bearbeiten')
    await fill(`#level-${id}`, '11')
    await clickText('.category-types__edit button', 'Gewichtung und Ebene speichern')
    await waitExpression(`document.querySelector('#level-${id}-error')?.textContent.trim()===${JSON.stringify(LEVEL_RANGE_ERROR)}`, 'Bereichsfehler am Ebenenfeld im Bearbeiten')
    const state = await evaluate(`(()=>{const level=document.querySelector('#level-${id}');return {focus:document.activeElement===level,invalid:level.getAttribute('aria-invalid'),value:level.value,importance:document.querySelector('#importance-${id}').value,importanceError:!!document.querySelector('#importance-${id}-error')}})()`)
    await require(state.focus && state.invalid === 'true' && state.value === '11' && state.importance === String(care.errorImportance) && !state.importanceError,
      `Ebene 11 im Bearbeiten: Fokus und Eingabe im Feld, Gewichtung unverändert: ${JSON.stringify(state)}`)
    await settle(400, 3000)
    const stored = (await serverAssignments(care.changeCategory))?.find((entry) => entry.name === type)
    await require(stored?.level === care.errorLevel && stored.importance === care.errorImportance && stored.version === 0, `Server unveraendert (Ebene ${care.errorLevel}, Version 0): ${JSON.stringify(stored)}`)
    await clickText('.category-types__edit button', 'Abbrechen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger(type))})`, 'Zeile nach Abbrechen')
    return `Ebene 11 im Bearbeiten: Meldung am Feld, Fokus im Feld; Server weiter Ebene ${stored.level}, Version ${stored.version}`
  })

  await step('US-F1.2 Pflege Entfernen-Dialog nennt Gewichtung und Ebene', async () => {
    const type = care.layoutType
    await openCategory(care.changeCategory)
    const remove = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${type}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(remove)})`, 'Entfernen-Aktion der Zuordnung')
    await click(`document.querySelector(${JSON.stringify(remove)})`, 'Zuordnung entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] p')`, 'Entfernen-Dialog')
    const description = `Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (${care.layoutImportance}) und die Ebene (${care.layoutLevel}) gehen verloren. Das lässt sich nicht rückgängig machen.`
    await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.trim()===${JSON.stringify(description)}`), 'Dialog nennt Gewichtung und Ebene als Folge des Verlusts nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(remove)})`, 'Escape erhält die Zuordnung')
    return `Dialog: Gewichtung (${care.layoutImportance}) und Ebene (${care.layoutLevel}); Escape ohne Wirkung`
  })

  await step('US-F1.2 Pflege Formular und Bearbeiten bei 320 px ohne Seitenscroll', async () => {
    const type = care.layoutType
    const id = safeId(type)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await openCategory(care.changeCategory)
      await waitExpression(`innerWidth===320&&!!document.querySelector(${JSON.stringify(trigger(type))})`, 'Auslöser bei 320 px')
      const form = await evaluate(`(()=>{const r=(selector)=>{const e=document.querySelector(selector);const b=e.getBoundingClientRect();return {x:b.x,right:b.right,top:b.top,bottom:b.bottom,width:b.width}};return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,level:r('#category-type-level'),hint:r('#category-type-level-hint'),label:r('label[for="category-type-level"]'),importance:r('#category-type-importance')}})()`)
      await require(form.scroll <= form.client && form.client <= 320 && form.level.x >= 0 && form.level.right <= form.client && form.hint.right <= form.client && form.label.bottom <= form.hint.top && form.hint.bottom <= form.level.top && form.importance.bottom <= form.label.top,
        `320 px Anlegen-Formular: Gewichtung, dann Label, Hilfetext und Ebenenfeld untereinander im Viewport: ${JSON.stringify(form)}`)
      await click(`document.querySelector(${JSON.stringify(trigger(type))})`, 'Gewichtung und Ebene bei 320 px ändern')
      await waitExpression(`!!document.querySelector('#level-${id}')`, 'Ebenenfeld im Bearbeiten bei 320 px')
      const edit = await evaluate(`(()=>{const r=(selector)=>{const e=document.querySelector(selector);const b=e.getBoundingClientRect();return {x:b.x,right:b.right,top:b.top,bottom:b.bottom,width:b.width}};return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,level:r('#level-${id}'),hint:r('#level-${id}-hint'),label:r('label[for="level-${id}"]'),importance:r('#importance-${id}'),save:r('.category-types__edit .button:not(.button--secondary)')}})()`)
      await require(edit.scroll <= edit.client && edit.level.x >= 0 && edit.level.right <= edit.client && edit.hint.right <= edit.client && edit.label.bottom <= edit.hint.top && edit.hint.bottom <= edit.level.top && edit.importance.bottom <= edit.label.top && edit.save.right <= edit.client,
        `320 px Bearbeiten: Felder untereinander, nichts ragt aus dem Viewport: ${JSON.stringify(edit)}`)
      await clickText('.category-types__edit button', 'Abbrechen')
      await waitExpression(`!!document.querySelector(${JSON.stringify(trigger(type))})`, 'Zeile nach Abbrechen bei 320 px')
      return `320 px: Formular und Bearbeiten ohne Seitenscroll (Breite ${form.client}, Ebenenfeld ${Math.round(form.level.width)} px)`
    } finally { await restoreWindowViewport() }
  })
}

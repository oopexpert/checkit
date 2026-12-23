import { F1_STANDARDMENGE, category } from '../dataset.mjs'

// US-F1.3 Standardmenge implizit nachfuehren. Datenbasis: dataset/f1.mjs (F1_STANDARDMENGE), je Schritt ein eigenes Objekt:
//   Basis (Mandant `Standardmenge Basis`, Pruefobjekt `WC Menge`, Pruefung `erste` fuer ben): `Menge Ohne Zeile` (keine check_element-Zeile),
//     `Menge Ohne Menge` (Zeile ohne Standardmenge), `Menge Mit Menge` (Zeile mit Standardmenge 4)
//   Entfernen (Mandant `Standardmenge Entfernen`) und Zuordnung (Mandant `Standardmenge Zuordnung`): je ein Item ohne Zeile.
// Position: direkt nach US-F1.2 (smoke.mjs: nach runF1Ebene), vor US-3.10 Mandantengrenze. Zwei Datenabschnitte, in dieser Reihenfolge:
//   `US-F1.3 Pruefung ` (ben, Gruppe checks-ben): schreibt Mengen in der Pruefung; `US-F1.3 Pflege ` (anna, Gruppe rollen-anna): liest und
//   veraendert die dadurch nachgefuehrten Zeilen. Pflege setzt die Schritte von Pruefung voraus (Kette `F1.3` in lib/parallel.mjs).
// Folgezustand: anna angemeldet auf der Kategorie `Sanitaer` von `Standardmenge Zuordnung` (Zuordnung `Zuordnung Typ` entfernt, Profilzelle frei).
// Verbrauchte Objekte (vor einem erneuten Lauf Datenbasis frisch einspielen): alle drei Pruefungen (Mengen), die zweite Pruefung in Basis,
//   Pruefmerkmal `Entfernen Typ` (entfernt), Zuordnung `Zuordnung Typ` samt Profilzelle (entfernt).
const HINT = 'Die Menge wird für die nächste Prüfung vorgeschlagen.'
const MANAGER_HINT_FRAGMENTS = ['Eine in einer Prüfung eingetragene Menge wird sofort als neue Standardmenge übernommen', 'hier lässt sie sich von Hand setzen',
  'Entfernen des Prüfmerkmals leert sie, die nächste Prüfung führt sie wieder nach', 'Die Standardmenge gehört nicht zur Version und löst keine neue Freigabe aus']

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, fill, send, restoreWindowViewport, settle, until, checkEntryWriteRequests } = ctx
  const basis = F1_STANDARDMENGE.basis
  const remove = F1_STANDARDMENGE.remove
  const assignment = F1_STANDARDMENGE.assignment
  const enc = encodeURIComponent
  const waitValue = async (read, description) => {
    let value
    await until(async () => { value = await read(); return Boolean(value) }, description, 15000)
    return value
  }

  // ---------- Pruefung (ben) ----------
  const checkApi = (data, id = data.checkId) => `/api/clients/${enc(data.name)}/checks/${id}`
  const itemPath = (data, id, unit, type) => `/my-clients/${enc(data.name)}/checks/${id}/units/${enc(unit)}/items/${enc(type)}`
  const readItem = (data, id, unit, type) => evaluate(`fetch(${JSON.stringify(checkApi(data, id))},{cache:'no-store'}).then(async response=>{if(!response.ok)return null;const detail=await response.json();const item=detail.units.find(unit=>unit.name===${JSON.stringify(unit)})?.items.find(item=>item.checkElementType===${JSON.stringify(type)});return item?{quantity:item.quantity,defaultQuantity:item.defaultQuantity}:null})`)
  const waitItem = (data, id, unit, type, predicate, description) => waitValue(async () => { const item = await readItem(data, id, unit, type); return item && predicate(item) ? item : false }, description)
  const openItem = async (data, id, unit, type, expectedValue, label) => {
    const path = itemPath(data, id, unit, type)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-quantity')?.value===${JSON.stringify(expectedValue)}&&!!document.querySelector('.check-capture__quantity-hint')&&document.querySelector('h1')?.textContent.trim()===${JSON.stringify(`${unit}: ${type}`)}`, label)
  }
  const waitQuantityWrite = async (fromIndex, id) => {
    const started = Date.now()
    while (Date.now() - started < 10000) {
      const request = checkEntryWriteRequests.slice(fromIndex).find((entry) => entry.path.includes(id) && entry.path.endsWith('/quantity') && entry.status !== undefined)
      if (request) return request
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(`Schreibantwort .../quantity fehlt: ${JSON.stringify(checkEntryWriteRequests.slice(fromIndex).filter((entry) => entry.path.includes(id)))}`)
  }
  const leaveField = () => click(`document.querySelector('h1')`, 'Mengenfeld verlassen und speichern')
  const enterQuantity = async (data, id, unit, type, text, expectedValue, label) => {
    await openItem(data, id, unit, type, expectedValue, label)
    const writesBefore = checkEntryWriteRequests.length
    await fill('#capture-quantity', text)
    await leaveField()
    const write = await waitQuantityWrite(writesBefore, id)
    await require(write.status === 200, `Menge ${text === '' ? '(leer)' : text} fuer ${type}: PUT .../quantity erwartet 200, erhielt ${write.status}`)
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Status Gespeichert')
    return write
  }

  await step('US-F1.3 Pruefung Hinweis vor dem Mengenfeld, Menge ohne vorhandene Zeile eintragen wird zur Standardmenge', async () => {
    await openItem(basis, basis.checkId, basis.unit, basis.typeWithoutRow, '', `Erfassung von ${basis.typeWithoutRow} ohne Vorbelegung`)
    const before = await evaluate(`(()=>{const hint=document.querySelector('#capture-quantity-hint');const input=document.querySelector('#capture-quantity');const rect=(e)=>{const b=e.getBoundingClientRect();return {top:b.top+scrollY,bottom:b.bottom+scrollY,left:b.left,right:b.right}};return {hint:hint?.textContent.trim(),hintBefore:Boolean(hint.compareDocumentPosition(input)&Node.DOCUMENT_POSITION_FOLLOWING),sameBox:hint.parentElement===input.parentElement,describedBy:input.getAttribute('aria-describedby'),hintRect:rect(hint),input:rect(input),visuallyBefore:rect(hint).right<=rect(input).left+1||rect(hint).bottom<=rect(input).top+1,text:document.body.innerText.includes('Standardmenge')}})()`)
    await require(before.hint === HINT && before.hintBefore && before.sameBox && before.describedBy === 'capture-quantity-hint' && before.visuallyBefore && !before.text,
      `Hinweis steht vor dem Mengenfeld im selben Feldblock, ist dem Feld zugeordnet und nennt keinen Fachbegriff Standardmenge: ${JSON.stringify(before)}`)
    const none = await readItem(basis, basis.checkId, basis.unit, basis.typeWithoutRow)
    await require(none && none.quantity === null && none.defaultQuantity === null, `Positivkontrolle: ${basis.typeWithoutRow} hat weder Menge noch Standardmenge: ${JSON.stringify(none)}`)
    const writesBefore = checkEntryWriteRequests.length
    await fill('#capture-quantity', '5')
    await leaveField()
    const write = await waitQuantityWrite(writesBefore, basis.checkId)
    await require(write.status === 200, `PUT .../quantity erwartet 200, erhielt ${write.status}`)
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Status Gespeichert')
    const after = await evaluate(`(()=>{const hint=document.querySelector('#capture-quantity-hint');const input=document.querySelector('#capture-quantity');return {top:hint.getBoundingClientRect().top+scrollY,input:input.getBoundingClientRect().top+scrollY,text:document.body.innerText,hints:document.querySelectorAll('#capture-quantity-hint').length}})()`)
    await require(Math.abs(after.top - before.hintRect.top) < 1 && Math.abs(after.input - before.input.top) < 1 && after.hints === 1 && !after.text.includes('Standardmenge') && !/nachgeführt|übernommen/u.test(after.text),
      `Kein Layoutsprung und keine zusaetzliche Meldung zur Nachfuehrung: ${JSON.stringify({ vorher: before.input.top, nachher: after.input, hintTop: [before.hintRect.top, after.top] })}`)
    const stored = await waitItem(basis, basis.checkId, basis.unit, basis.typeWithoutRow, (item) => item.quantity === 5 && item.defaultQuantity === 5, 'Server: Menge 5 gespeichert und als Standardmenge nachgefuehrt')
    return `Hinweis vor dem Feld (${JSON.stringify(HINT)}), Feld zugeordnet, kein Sprung, keine Zusatzmeldung; ${basis.typeWithoutRow} ohne Zeile: Menge 5 -> Server ${JSON.stringify(stored)}`
  })

  await step('US-F1.3 Pruefung Abweichende Menge ueberschreibt die Standardmenge, die Vorbelegung zeigt den bisherigen Wert', async () => {
    const preset = await readItem(basis, basis.checkId, basis.unit, basis.typeWithQuantity)
    await require(preset && preset.quantity === null && preset.defaultQuantity === basis.presetQuantity, `Positivkontrolle: ${basis.typeWithQuantity} mit Standardmenge ${basis.presetQuantity}: ${JSON.stringify(preset)}`)
    await enterQuantity(basis, basis.checkId, basis.unit, basis.typeWithQuantity, '6', String(basis.presetQuantity), `Erfassung von ${basis.typeWithQuantity} mit Vorbelegung ${basis.presetQuantity}`)
    const stored = await waitItem(basis, basis.checkId, basis.unit, basis.typeWithQuantity, (item) => item.quantity === 6 && item.defaultQuantity === 6, 'Server: Menge 6 ueberschreibt die Standardmenge')
    return `${basis.typeWithQuantity}: Vorbelegung ${basis.presetQuantity} -> 6 eingetragen; Server ${JSON.stringify(stored)}`
  })

  await step('US-F1.3 Pruefung Geleerte Menge laesst die Standardmenge stehen', async () => {
    await enterQuantity(basis, basis.checkId, basis.unit, basis.typeWithQuantity, '', '6', `Erfassung von ${basis.typeWithQuantity} mit gespeicherter Menge 6`)
    const cleared = await waitItem(basis, basis.checkId, basis.unit, basis.typeWithQuantity, (item) => item.quantity === null, 'Server: Menge geleert')
    await require(cleared.defaultQuantity === 6, `Geleerte Menge darf die Standardmenge nicht aendern (6): ${JSON.stringify(cleared)}`)
    await openItem(basis, basis.checkId, basis.unit, basis.typeWithQuantity, '6', 'Neu geladene Erfassung zeigt die Standardmenge 6 als Vorbelegung')
    return `Menge geleert: Server ${JSON.stringify(cleared)}; nach dem Neuladen steht 6 als Vorbelegung im Feld`
  })

  await step('US-F1.3 Pruefung Fehlerpfad: ungueltige Menge fuehrt nichts nach', async () => {
    const type = basis.typeWithoutQuantity
    await openItem(basis, basis.checkId, basis.unit, type, '', `Erfassung von ${type} (Zeile ohne Standardmenge)`)
    const writesBefore = checkEntryWriteRequests.length
    await fill('#capture-quantity', '0')
    await waitExpression(`document.querySelector('#capture-quantity')?.getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-quantity-error')?.textContent.includes('Menge 0 ist nicht möglich')&&document.activeElement===document.querySelector('#capture-quantity')`, 'Feldfehler zur Menge 0 mit Fokus im Feld')
    await require(await evaluate(`document.querySelector('#capture-quantity').getAttribute('aria-describedby')==='capture-quantity-hint capture-quantity-error'`), 'Hinweis und Fehler sind beide dem Mengenfeld zugeordnet')
    await require(checkEntryWriteRequests.length === writesBefore, `Die Menge 0 darf nicht gesendet werden: ${checkEntryWriteRequests.length - writesBefore} Schreibanfragen`)
    await fill('#capture-quantity', '')
    await waitExpression(`document.querySelector('#capture-quantity')?.value===''&&document.querySelector('#capture-quantity')?.getAttribute('aria-invalid')!=='true'`, 'Fehler verschwindet nach dem Leeren')
    // Serverseitige Ablehnung (Menge ueber 1.000.000): 422, danach weder Menge noch Standardmenge
    const rejected = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${checkApi(basis)}/units/${enc(basis.unit)}/items/${enc(type)}/quantity`)},{method:'PUT',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({quantity:1000001}),cache:'no-store'});return {status:response.status}})()`)
    await require(rejected.status === 422, `Menge 1000001 erwartet 422, erhielt ${rejected.status}`)
    await until(async () => { const item = await readItem(basis, basis.checkId, basis.unit, type); return item !== null && item.quantity === null && item.defaultQuantity === null }, 'Server: Menge und Standardmenge unveraendert (leer)', 10000)
    return `Menge 0: Feldfehler am Feld, Fokus, nichts gesendet; Menge 1000001 per API: 422; ${type} bleibt ohne Menge und ohne Standardmenge`
  })

  let secondCheckId
  await step('US-F1.3 Pruefung Zweite Pruefung ist mit den nachgefuehrten Standardmengen vorbelegt', async () => {
    const startPath = `/my-clients/${enc(basis.name)}/checks/new`
    await navigateDirect(`${baseUrl}${startPath}`)
    const begin = `[...document.querySelectorAll('.check-profile-card button')].find(button=>button.textContent.trim()==='Mit ${basis.profile} beginnen')`
    await waitExpression(`location.pathname===${JSON.stringify(startPath)}&&!!${begin}`, 'Beginnen-Aktion der freigegebenen Karte')
    await click(begin, 'Zweite Pruefung beginnen')
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(`/my-clients/${enc(basis.name)}/checks/`)})&&location.pathname!==${JSON.stringify(startPath)}&&!!document.querySelector('.check-overview__units')`, 'Uebersicht der zweiten Pruefung')
    secondCheckId = await evaluate(`location.pathname.split('/').at(-1)`)
    await require(secondCheckId !== basis.checkId && /^[0-9a-f-]{36}$/u.test(secondCheckId), `Neue Pruefungs-Kennung erwartet: ${secondCheckId}`)
    const expected = [[basis.typeWithoutRow, '5', 5], [basis.typeWithQuantity, '6', 6], [basis.typeWithoutQuantity, '', null]]
    for (const [type, shown, defaultQuantity] of expected) {
      await openItem(basis, secondCheckId, basis.unit, type, shown, `Zweite Pruefung: ${type} mit Vorbelegung ${shown === '' ? '(leer)' : shown}`)
      const item = await readItem(basis, secondCheckId, basis.unit, type)
      await require(item.quantity === null && item.defaultQuantity === defaultQuantity, `Zweite Pruefung ${type}: keine gespeicherte Menge, Standardmenge ${defaultQuantity}: ${JSON.stringify(item)}`)
    }
    const first = await readItem(basis, basis.checkId, basis.unit, basis.typeWithoutRow)
    await require(first.quantity === 5, `Die erste Pruefung behaelt ihre gespeicherte Menge 5: ${JSON.stringify(first)}`)
    return `Zweite Pruefung ${secondCheckId}: ${basis.typeWithoutRow} 5, ${basis.typeWithQuantity} 6, ${basis.typeWithoutQuantity} leer (alle ohne gespeicherte Menge); erste Pruefung unveraendert`
  })

  await step('US-F1.3 Pruefung Weitere Mengen legen die Standardmengen fuer Entfernen und Zuordnung an', async () => {
    await enterQuantity(remove, remove.checkId, remove.unit, remove.type, '3', '', `Erfassung von ${remove.type}`)
    await waitItem(remove, remove.checkId, remove.unit, remove.type, (item) => item.quantity === 3 && item.defaultQuantity === 3, `Server: ${remove.type} Standardmenge 3`)
    await enterQuantity(assignment, assignment.checkId, assignment.unit, assignment.type, '2', '', `Erfassung von ${assignment.type}`)
    await waitItem(assignment, assignment.checkId, assignment.unit, assignment.type, (item) => item.quantity === 2 && item.defaultQuantity === 2, `Server: ${assignment.type} Standardmenge 2`)
    return `${remove.type}: Menge 3, ${assignment.type}: Menge 2 gespeichert und nachgefuehrt`
  })

  await step('US-F1.3 Pruefung Hinweis bei 320 px vor dem Feld, ohne Seitenscroll und ohne Layoutsprung', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await openItem(basis, basis.checkId, basis.unit, basis.typeWithoutRow, '5', 'Erfassung bei 320 px')
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320`, 'Kein Seitenscroll bei 320 px')
      const measure = `(()=>{const r=(e)=>{const b=e.getBoundingClientRect();return {x:b.x,right:b.right,top:b.top+scrollY,bottom:b.bottom+scrollY,height:b.height}};return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,hint:r(document.querySelector('#capture-quantity-hint')),input:r(document.querySelector('#capture-quantity')),heading:r(document.querySelector('h1'))}})()`
      const before = await evaluate(measure)
      await require(before.scroll <= before.client && before.hint.x >= 0 && before.hint.right <= before.client && before.input.right <= before.client && before.hint.bottom <= before.input.top + 1,
        `320 px: Hinweis und Feld im Viewport, Hinweis ueber dem Feld: ${JSON.stringify(before)}`)
      await fill('#capture-quantity', '5')
      await settle(300, 2000)
      const after = await evaluate(measure)
      await require(Math.abs(after.hint.top - before.hint.top) < 1 && Math.abs(after.input.top - before.input.top) < 1 && after.hint.height === before.hint.height,
        `320 px: Eingabe im Feld verschiebt weder Hinweis noch Feld: ${JSON.stringify({ before, after })}`)
      await leaveField()
      return `320 px: Hinweis ${Math.round(before.hint.height)} px hoch ueber dem Feld, Feld rechts bei ${Math.round(before.input.right)} von ${before.client}, kein Seitenscroll, kein Sprung`
    } finally { await restoreWindowViewport() }
  })

  // ---------- Pflege (anna): Zeilen ansehen, keine Aenderung der Version, entfernen ----------
  const unitPath = (data) => `/my-clients/${enc(data.name)}/units-under-test/${enc(data.unit)}`
  const listApi = (data) => `/api/clients/${enc(data.name)}/units-under-test/${enc(data.unit)}/check-elements`
  const serverRows = (data) => evaluate(`fetch(${JSON.stringify(listApi(data))},{cache:'no-store'}).then(async response=>response.ok?(await response.json()).checkElements.map(row=>[row.checkElementType,row.defaultQuantity]):null)`)
  const rowOf = (type) => `[...document.querySelectorAll('.check-elements__list li')].find(item=>item.querySelector('.entity-row__name')?.textContent.includes(${JSON.stringify(type)}))`
  const openUnit = async (data, label) => {
    const path = unitPath(data)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('.check-elements')&&!!document.querySelector('#check-element-default-quantity, .check-elements__list')&&!document.querySelector('.check-elements--loading')`, label)
  }

  await step('US-F1.3 Pflege Manager sieht die nachgefuehrten Standardmengen wie jede andere Zeile, Hilfetext nennt die Nachfuehrung', async () => {
    await openUnit(basis, `Pruefobjekt ${basis.unit} mit den Pruefmerkmalen`)
    await waitExpression(`document.querySelector('.check-elements h2')?.textContent.trim()==='Prüfmerkmale (3)'&&!!(${rowOf(basis.typeWithoutRow)})`, 'Drei Pruefmerkmale, darunter die neu angelegte Zeile')
    const rows = await evaluate(`Object.fromEntries([${JSON.stringify(basis.typeWithoutRow)},${JSON.stringify(basis.typeWithoutQuantity)},${JSON.stringify(basis.typeWithQuantity)}].map(type=>[type,[...document.querySelectorAll('.check-elements__list li')].find(item=>item.querySelector('.entity-row__name')?.textContent.includes(type))?.textContent.replace(/\\s+/g,' ').trim()]))`)
    await require(rows[basis.typeWithoutRow]?.includes('Standardmenge 5') && rows[basis.typeWithQuantity]?.includes('Standardmenge 6') && rows[basis.typeWithoutQuantity]?.includes('ohne Standardmenge'),
      `Manager sieht die nachgefuehrte Standardmenge 5 und 6 wie von Hand gepflegt, die leere Zeile bleibt leer: ${JSON.stringify(rows)}`)
    const server = await serverRows(basis)
    const expectedRows = { [basis.typeWithoutRow]: 5, [basis.typeWithoutQuantity]: null, [basis.typeWithQuantity]: 6 }
    await require(Array.isArray(server) && server.length === 3 && server.every(([type, value]) => expectedRows[type] === value), `Server-Liste der Pruefmerkmale: ${JSON.stringify(server)}`)
    // Alle drei Typen haben nun eine Zeile: das Anlegen-Formular ist ausgeblendet, der Hilfetext steht im Bearbeiten-Formular.
    const changeTrigger = `button[aria-label=${JSON.stringify(`Standardmenge von ‚${basis.typeWithQuantity}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(changeTrigger)})`, 'Standardmenge ändern öffnen')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')`, 'Bearbeiten-Formular mit Hilfetext')
    const hint = await evaluate(`(()=>{const hint=document.querySelector('#check-element-edit-default-quantity-hint');const input=document.querySelector('#check-element-edit-default-quantity');return {text:hint?.textContent.trim(),before:Boolean(hint?.compareDocumentPosition(input)&Node.DOCUMENT_POSITION_FOLLOWING),describedBy:input?.getAttribute('aria-describedby'),value:input?.value}})()`)
    await require(MANAGER_HINT_FRAGMENTS.every((fragment) => hint.text?.includes(fragment)) && hint.before && hint.describedBy === 'check-element-edit-default-quantity-hint' && hint.value === '6',
      `Hilfetext der Standardmenge vor dem Feld mit Nachfuehrung, Setzen von Hand, Entfernen und Abgrenzung zur Version, Feld mit 6 vorbelegt: ${JSON.stringify(hint)}`)
    await clickText('.check-elements__edit button', 'Abbrechen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(changeTrigger)})&&!document.querySelector('#check-element-edit-default-quantity')`, 'Zeile nach Abbrechen')
    return `Zeilen ${JSON.stringify(server)}; Hilfetext vor dem Feld nennt Nachfuehrung, Handpflege, Entfernen und Version`
  })

  await step('US-F1.3 Pflege Aenderungen erkennen meldet keine Aenderung durch Standardmengen und neue Zeilen', async () => {
    const path = `/my-clients/${enc(basis.name)}/profiles/${enc(basis.profile)}`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Aktuell freigegeben: Version 1'))`, 'Freigabestatus des Profils')
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 1'))&&![...document.querySelectorAll('.profile-release button')].some(button=>!button.closest('dialog')&&button.textContent.trim()==='Prüfprofil freigeben')`, 'Keine Aenderungen seit Version 1 und keine Freigabeaktion')
    return `${basis.profile}: Standardmengen 5 und 6 sowie die neue Zeile aendern die Version nicht ("Keine Änderungen seit Version 1", keine Freigabeaktion)`
  })

  await step('US-F1.3 Pflege Manager entfernt die vom Pruefer angelegte Zeile, die Zeile verschwindet', async () => {
    await openUnit(remove, `Pruefobjekt ${remove.unit}`)
    await waitExpression(`!!(${rowOf(remove.type)})&&(${rowOf(remove.type)}).textContent.includes('Standardmenge 3')`, 'Positivkontrolle: nachgefuehrte Zeile mit Standardmenge 3')
    const trigger = `document.querySelector(${JSON.stringify(`button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${remove.type}‘ entfernen`)}]`)})`
    await click(trigger, 'Prüfmerkmal entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Entfernen-Dialog')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen', 'Prüfmerkmal entfernen bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!(${rowOf(remove.type)})&&document.querySelector('.check-elements h2')?.textContent.trim()==='Prüfmerkmale (0)'`, 'Zeile entfernt, Zaehler 0')
    await until(async () => { const rows = await serverRows(remove); return Array.isArray(rows) && rows.length === 0 }, 'Server: keine Pruefmerkmale mehr', 10000)
    return `${remove.type} (Standardmenge 3) entfernt: Liste und Server leer`
  })

  await step('US-F1.3 Pflege Zuordnung mit nur automatisch angelegter Zeile entfernen gelingt', async () => {
    await openUnit(assignment, `Pruefobjekt ${assignment.unit}`)
    await waitExpression(`!!(${rowOf(assignment.type)})&&(${rowOf(assignment.type)}).textContent.includes('Standardmenge 2')`, 'Positivkontrolle: nachgefuehrte Zeile mit Standardmenge 2')
    // erst die Profilzelle entfernen (Qualitaetsmerkmal des Profils wuerde sonst blockieren), dann die Zuordnung
    const matrixPath = `/my-clients/${enc(assignment.name)}/profiles/${enc(assignment.profile)}`
    const cell = `document.querySelector(${JSON.stringify(`input[type=checkbox][aria-label=${JSON.stringify(`${category}, ${assignment.type}, ${assignment.quality}`)}]`)})`
    await navigateDirect(`${baseUrl}${matrixPath}?tab=quality-elements`)
    await waitExpression(`location.pathname===${JSON.stringify(matrixPath)}&&!!${cell}&&${cell}.checked`, 'Matrix mit gesetzter Profilzelle')
    await click(cell, 'Profilzelle entfernen')
    await waitExpression(`!${cell}?.checked&&document.activeElement===${cell}`, 'Profilzelle entfernt, Fokus bleibt')
    const categoryPath = `/my-clients/${enc(assignment.name)}/categories/${enc(category)}`
    await navigateDirect(`${baseUrl}${categoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${assignment.type}‘ entfernen`)}]`
    await waitExpression(`location.pathname===${JSON.stringify(categoryPath)}&&!!document.querySelector(${JSON.stringify(trigger)})`, `Zuordnung ${assignment.type} in der Kategorie`)
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger')`, 'Entfernen-Dialog der Zuordnung')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung entfernen bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!document.querySelector(${JSON.stringify(trigger)})`, 'Dialog geschlossen, Zuordnung entfernt (kein Konflikt)')
    await require(await evaluate(`!document.querySelector('.reference-conflict')`), 'Es darf kein Konflikthinweis (CATEGORY_TYPE_IN_USE) erscheinen')
    const assigned = await waitValue(async () => {
      const result = await evaluate(`fetch(${JSON.stringify(`/api/clients/${enc(assignment.name)}/categories/${enc(category)}/check-element-types`)},{cache:'no-store'}).then(async response=>response.ok?(await response.json()).checkElementTypes.map(entry=>entry.name):null)`)
      return Array.isArray(result) && !result.includes(assignment.type) ? { names: result } : false
    }, 'Server: Zuordnung entfernt')
    const rows = await serverRows(assignment)
    await require(Array.isArray(rows) && rows.length === 0, `Die automatisch angelegte Zeile ist mit entfernt: ${JSON.stringify(rows)}`)
    return `Profilzelle entfernt, Zuordnung ${assignment.type} entfernt (204, kein Konflikt); Zuordnungen ${JSON.stringify(assigned.names)}, Pruefmerkmale ${JSON.stringify(rows)}`
  })

  await step('US-F1.3 Pflege Hilfetext der Standardmenge bei 320 px ohne Seitenscroll', async () => {
    const type = basis.typeWithQuantity
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await openUnit(basis, `Pruefobjekt ${basis.unit} bei 320 px`)
      const trigger = `button[aria-label=${JSON.stringify(`Standardmenge von ‚${type}‘ ändern`)}]`
      await waitExpression(`innerWidth===320&&!!document.querySelector(${JSON.stringify(trigger)})`, 'Auslöser bei 320 px')
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Standardmenge bei 320 px ändern')
      await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')`, 'Bearbeitenfeld bei 320 px')
      const state = await evaluate(`(()=>{const r=(selector)=>{const e=document.querySelector(selector);const b=e.getBoundingClientRect();return {x:b.x,right:b.right,top:b.top,bottom:b.bottom}};return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,hint:r('#check-element-edit-default-quantity-hint'),label:r('label[for="check-element-edit-default-quantity"]'),input:r('#check-element-edit-default-quantity'),text:document.querySelector('#check-element-edit-default-quantity-hint').textContent}})()`)
      await require(state.scroll <= state.client && state.hint.x >= 0 && state.hint.right <= state.client && state.input.right <= state.client && state.label.bottom <= state.hint.top + 1 && state.hint.bottom <= state.input.top + 1 && MANAGER_HINT_FRAGMENTS.every((fragment) => state.text.includes(fragment)),
        `320 px: Label, vollstaendiger Hilfetext und Feld untereinander im Viewport: ${JSON.stringify(state)}`)
      await clickText('.check-elements__edit button', 'Abbrechen')
      await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Zeile nach Abbrechen')
      return `320 px: Hilfetext (${state.text.length} Zeichen) zwischen Label und Feld, kein Seitenscroll`
    } finally { await restoreWindowViewport() }
  })
}

import { captureType, odorFreeQuality, wc2Unit } from '../dataset.mjs'

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, click, clickText, fill, require,
    send, pressKey, pressEnter, restoreWindowViewport, CAPTURE_IDS, checkEntryWriteRequests } = ctx
  const client = 'Erfassung'
  const itemName = captureType
  const unitName = wc2Unit
  const reason = 'Baustelle'
  const capturePath = (key) => `/my-clients/${encodeURIComponent(client)}/checks/${encodeURIComponent(CAPTURE_IDS[key])}/units/${encodeURIComponent(unitName)}/items/${encodeURIComponent(itemName)}`
  const captureApi = (key) => `/api/clients/${encodeURIComponent(client)}/checks/${encodeURIComponent(CAPTURE_IDS[key])}`
  const waitCapture = async (key, label) => {
    const path = capturePath(key)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-item-not-rated')`, label)
  }
  const getItem = async (key) => evaluate(`fetch(${JSON.stringify(captureApi(key))},{cache:'no-store'}).then(async response=>({status:response.status,detail:response.ok?await response.json():null})).then(({status,detail})=>({status,item:detail?.units.find(unit=>unit.name===${JSON.stringify(unitName)})?.items.find(item=>item.checkElementType===${JSON.stringify(itemName)}),summary:detail?.summary}))`)
  const waitItem = async (key, matches, label) => {
    const started = Date.now()
    let result
    while (Date.now() - started < 15000) {
      result = await getItem(key)
      if (result.status === 200 && matches(result.item)) return result
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(`Zeitlimit: ${label}; letzter API-Zustand ${JSON.stringify(result)}`)
  }
  const reasonToggle = '#capture-item-not-rated'
  const reasonField = '#capture-reason'
  // Das Begründungsfeld bleibt im DOM (aria-controls), ist aber ohne Zustand "nicht bewertet" versteckt: Sichtbarkeit prüfen, nicht Vorhandensein.
  const reasonVisible = "(()=>{const field=document.querySelector('#capture-reason-field');return Boolean(field)&&!field.hidden&&field.getBoundingClientRect().height>0})()"
  const clickToggle = async (label) => click(`document.querySelector(${JSON.stringify(reasonToggle)})`, label)
  const modeState = () => evaluate(`(()=>{const toggle=document.querySelector(${JSON.stringify(reasonToggle)});const quantity=document.querySelector('#capture-quantity');const ratings=[...document.querySelectorAll('.check-capture__rating-input input')];const bulk=[...document.querySelectorAll('.check-capture__actions button, .check-capture__primary')].filter(button=>button.textContent.includes('erfüllt'));return {pressed:toggle?.getAttribute('aria-pressed'),toggleText:toggle?.textContent.trim(),quantity:{disabled:quantity?.disabled,value:quantity?.value},ratings:ratings.map(input=>({disabled:input.disabled,value:input.value})),bulk:bulk.map(button=>({disabled:button.disabled,text:button.textContent.trim()})),next:!!document.querySelector('a.check-capture__next-link')&&![...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Weiter'),reason:document.querySelector(${JSON.stringify(reasonField)})?.value,reasonError:document.querySelector('#capture-reason-error')?.textContent.trim()}})()`)
  const reasonWrites = (key, fromIndex) => checkEntryWriteRequests.slice(fromIndex).filter((entry) => entry.path.includes(CAPTURE_IDS[key]) && entry.path.endsWith(`/items/${captureType}/reason`))
  const reasonedState = (item) => item?.reason === reason && item.quantity === null
    && item.ratings.every((rating) => rating.value === null && rating.reasonLevel === 'ITEM' && rating.state === 'REASONED')
  const emptyState = (item) => item?.reason == null && item.quantity === null
    && item.ratings.every((rating) => rating.value === null && rating.reason == null && rating.reasonLevel == null && rating.state === 'MISSING')
  const clickToggleAndWait = async (label, pressed) => {
    await clickToggle(label)
    await waitExpression(`document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='${pressed}'`, `Umschalter meldet aria-pressed=${pressed}`)
  }

  // Phase 3 direkt nach US-4.30a; eigener Seed-Mandantabschnitt nach US-4.30a.
  // Folgezustand: Pruefungen pruefmerkmal, zurueck wurden serverseitig veraendert; leer, layout und fokus bleiben unveraendert.
  // Vor einem erneuten Lauf Datenbasis basis frisch einspielen; danach folgen US-4.31 und der Volllauf-Aufraeumsabschnitt.
  await step('US-4.30b Prüfmerkmal: Begründung verdrängt Menge und Zeilenwerte', async () => {
    await waitCapture('nichtBewertetPruefmerkmal', 'Konkrete Erfassungsfelder des vorbelegten Prüfmerkmals')
    const before = await getItem('nichtBewertetPruefmerkmal')
    await require(before.status === 200 && before.item?.quantity === 3 && before.item.ratings.find(rating=>rating.qualityElementType===odorFreeQuality)?.value === 1,
      `Seed-Vorbelegung Menge 3 und geruchsfrei 1 fehlt: ${JSON.stringify(before)}`)
    const writesBefore = checkEntryWriteRequests.length
    const tag = async (name, fn) => { try { return await fn() } catch (error) { throw new Error('[' + name + '] ' + error.message) } }
    await tag('klick', () => clickToggleAndWait('Prüfmerkmal WC 2 Erfassung nicht bewerten', 'true'))
    await waitExpression(`document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='true'&&document.querySelector('#capture-quantity')?.disabled&&document.querySelector('#capture-quantity')?.value===''&&[...document.querySelectorAll('.check-capture__rating-input input')].length===3&&[...document.querySelectorAll('.check-capture__rating-input input')].every(input=>input.disabled&&input.value==='')&&[...document.querySelectorAll('.check-capture__actions button, .check-capture__primary')].filter(button=>button.textContent.includes('erfüllt')).length===0&&!!document.querySelector('a.check-capture__next-link')&&![...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Weiter')`, 'Menge und Felder gesperrt und leer, kein Sammelklick und kein Weiter-Knopf, Link Als Nächstes vorhanden')
    await waitExpression(`${reasonVisible}`, 'Begründungsfeld sichtbar')
    await tag('fill', () => fill(reasonField, reason))
    await tag('tab', () => pressKey('Tab', 'Tab', 9))
    await tag('gespeichert', () => waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='true'`, 'Prüfmerkmalbegründung gespeichert'))
    const fields = await tag('modeState', () => modeState())
    await require(fields.pressed === 'true' && fields.quantity.disabled && fields.quantity.value === ''
      && fields.ratings.length === 3 && fields.ratings.every((field) => field.disabled && field.value === '')
      && fields.bulk.length === 0 && fields.next === true,
    `Menge/Zeilen nicht leer und gesperrt, Sammelklick oder Weiter-Knopf vorhanden oder Link Als Nächstes fehlt: ${JSON.stringify(fields)}`)
    const stored = await waitItem('nichtBewertetPruefmerkmal', reasonedState, 'API bestätigt ITEM-Begründung ohne Menge und Zeilenwerte')
    const writes = reasonWrites('nichtBewertetPruefmerkmal', writesBefore)
    await require(stored.status === 200 && reasonedState(stored.item)
      && writes.length === 1 && writes[0].status === 200,
    `Prüfmerkmal nicht exklusiv begründet gespeichert: ${JSON.stringify({stored,writes})}`)
    const path = capturePath('nichtBewertetPruefmerkmal')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='true'&&document.querySelector(${JSON.stringify(reasonField)})?.value===${JSON.stringify(reason)}`, 'Persistierte Auswahl und Begründung nach Neuladen')
    const reloaded = await modeState()
    await require(reloaded.quantity.disabled && reloaded.quantity.value === '' && reloaded.ratings.every((field) => field.disabled && field.value === ''),
      `Gesperrte/geleerte Felder nach Neuladen unerwartet: ${JSON.stringify(reloaded)}`)
    return 'API: reasonLevel ITEM, Menge null und drei Zeilenwerte null; Felder gesperrt/leer, Sammelklick gesperrt, Weiter bedienbar; nach Neuladen erhalten'
  })

  await step('US-4.30b leere Begründung zeigt Feldfehler und speichert nichts', async () => {
    await waitCapture('nichtBewertetLeer', 'Konkrete leere Erfassungsprüfung')
    const writesBefore = checkEntryWriteRequests.length
    await clickToggleAndWait('Nicht bewertet für Prüfmerkmal auswählen', 'true')
    await waitExpression(`document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='true'&&${reasonVisible}`, 'Leeres Begründungsfeld sichtbar')
    await fill(reasonField, '   ')
    await click(`document.querySelector('a.check-capture__next-link')`, 'Leere Begründung über den Link Als Nächstes verlassen')
    await waitExpression(`document.querySelector('#capture-reason-error')?.textContent.trim()==='Begründung eintragen.'&&document.activeElement===document.querySelector(${JSON.stringify(reasonField)})`, 'Verständlicher Pflichtfehler am Feld mit Fokus')
    const stored = await getItem('nichtBewertetLeer')
    const writes = reasonWrites('nichtBewertetLeer', writesBefore)
    await require(stored.status === 200 && stored.item?.reason == null && stored.item?.reasonLevel == null && writes.length === 0,
      `Leere Begründung wurde gesendet oder gespeichert: ${JSON.stringify({stored,writes})}`)
    return 'Inline-Fehler „Begründung eintragen.“ und Feldfokus; kein Schreibrequest, API ohne Prüfmerkmalbegründung'
  })

  await step('US-4.30b Zurücknehmen löscht die Begründung ohne Werte wiederherzustellen', async () => {
    await waitCapture('nichtBewertetZurueck', 'Konkrete Erfassungsprüfung mit Menge und Zeilenwert')
    const writesBefore = checkEntryWriteRequests.length
    await clickToggleAndWait('Prüfmerkmal nicht bewerten', 'true')
    await waitExpression(`document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='true'&&${reasonVisible}`, 'Begründungsfeld sichtbar')
    await fill(reasonField, reason)
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Begründung beim Verlassen gespeichert')
    const setState = await waitItem('nichtBewertetZurueck', (item) => item?.reason === reason, 'API bestätigt gespeicherte Prüfmerkmalbegründung')
    await require(setState.status === 200, `Vorbedingung wurde nicht persistiert: ${JSON.stringify(setState)}`)
    await clickToggleAndWait('Prüfmerkmal zurück auf bewertet setzen', 'false')
    try {
      await waitExpression(`document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='false'&&!${reasonVisible}`, 'Prüfmerkmalbegründung zurückgenommen')
    } catch (error) {
      throw new Error(`${error.message} | Seite=${JSON.stringify(await modeState())} | API=${JSON.stringify(await getItem('nichtBewertetZurueck'))} | Schreibzugriffe=${JSON.stringify(reasonWrites('nichtBewertetZurueck', writesBefore))}`)
    }
    const fields = await modeState()
    await require(!fields.quantity.disabled && fields.quantity.value === '' && fields.ratings.every((field) => !field.disabled && field.value === ''),
      `Wieder bedienbare Felder sind nicht leer: ${JSON.stringify(fields)}`)
    const stored = await waitItem('nichtBewertetZurueck', emptyState, 'API bestätigt Zurücknahme ohne Wiederherstellung entfernter Werte')
    const writes = reasonWrites('nichtBewertetZurueck', writesBefore)
    await require(stored.status === 200 && emptyState(stored.item) && writes.length === 2 && writes.every((entry) => entry.status === 200),
      `Setzen und Zurücknehmen waren nicht jeweils erfolgreich: ${JSON.stringify({stored,writes})}`)
    return 'Begründung entfernt; API bleibt ohne Menge und Zeilenwerte, Eingaben wieder bedienbar aber leer'
  })

  await step('US-4.30b Prüfmerkmalbedienung bei 320 px ohne Seitenscroll', async () => {
    await waitCapture('nichtBewertetLayout', 'Konkrete Erfassungsfelder vor 320-px-Ansicht')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await clickToggleAndWait('Nicht bewertet bei 320 px auswählen', 'true')
      await waitExpression(`innerWidth===320&&${reasonVisible}&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Begründung und Bildschirminhalte bei 320 px ohne Seitenscroll')
      const state = await evaluate(`(()=>{const elements=[document.querySelector(${JSON.stringify(reasonToggle)}),document.querySelector(${JSON.stringify(reasonField)}),document.querySelector('.check-capture__status')];const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {width:innerWidth,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,elements:elements.map(e=>e&&rect(e)),visible:elements.map(e=>Boolean(e&&getComputedStyle(e).visibility!=='hidden'&&e.getBoundingClientRect().width>0))}})()`)
      await require(state.width === 320 && state.scrollWidth <= state.clientWidth && state.visible.every(Boolean)
        && state.elements.every((rect) => rect && rect.x >= 0 && rect.right <= state.clientWidth),
      `Schaltfläche, Begründung und Statuszeile sind nicht vollständig erreichbar: ${JSON.stringify(state)}`)
      return `320 px ohne Seitenscroll; Umschalter, Begründungsfeld und Statuszeile im Viewport: ${JSON.stringify(state)}`
    } finally { await restoreWindowViewport() }
  })

  await step('US-4.30b Umschalter mit Maus und Tastatur bedienen', async () => {
    await waitCapture('nichtBewertetFokus', 'Konkreter Umschalter nach Direktnavigation')
    await clickToggleAndWait('Umschalter mit echtem Mausereignis bedienen', 'true')
    // Wie bisher bei der Checkbox springt der Fokus nach dem Setzen auf die Pflichtbegründung; der Umschalter selbst wird nie deaktiviert.
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(reasonField)})`, 'Fokus liegt nach dem Klick auf dem Pflichtfeld Begründung')
    const toggleState = await evaluate(`(()=>{const toggle=document.querySelector(${JSON.stringify(reasonToggle)});return {disabled:toggle.disabled,ariaDisabled:toggle.getAttribute('aria-disabled')}})()`)
    await require(toggleState.disabled === false, `Umschalter wurde deaktiviert (Fokusverlust im echten Browser): ${JSON.stringify(toggleState)}`)
    await evaluate(`document.querySelector(${JSON.stringify(reasonToggle)})?.focus()`)
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(reasonToggle)})`, 'Umschalter ist fokussierbar')
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
    await waitExpression(`document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='false'`, 'Leertaste nimmt den Zustand zurück')
    await evaluate(`document.querySelector(${JSON.stringify(reasonToggle)})?.focus()`)
    await pressEnter()
    await waitExpression(`document.querySelector(${JSON.stringify(reasonToggle)})?.getAttribute('aria-pressed')==='true'`, 'Enter setzt den Zustand erneut')
    return 'Mausklick setzt den Zustand und fokussiert die Pflichtbegründung; Umschalter bleibt aktiv; Leertaste und Enter bedienen ihn'
  })
}

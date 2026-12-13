export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, click, fill, require, pressEscape,
    send, restoreWindowViewport, CAPTURE_IDS, checkEntryWriteRequests } = ctx
  const client = 'Erfassung'
  const itemName = 'Erfassung'
  const unitName = 'WC 2'
  const nextUnitName = 'WC 10'
  const reason = 'Baustelle'
  const capturePath = (key, unit = unitName) => `/my-clients/${encodeURIComponent(client)}/checks/${encodeURIComponent(CAPTURE_IDS[key])}/units/${encodeURIComponent(unit)}/items/${encodeURIComponent(itemName)}`
  const checkPath = (key) => `/my-clients/${encodeURIComponent(client)}/checks/${encodeURIComponent(CAPTURE_IDS[key])}`
  const checkApi = (key) => `/api/clients/${encodeURIComponent(client)}/checks/${encodeURIComponent(CAPTURE_IDS[key])}`
  const unitReasonWritePath = (unit = unitName) => `/units/${encodeURIComponent(unit)}/reason`
  const reasonAction = '.check-capture__unit-reason'
  const reasonField = '#capture-unit-reason'
  const dialog = 'dialog[open]'
  const description = 'WC 2 fällt komplett aus allen Bewertungen heraus.'
  const capturePage = async (key, unit = unitName, label = 'Konkrete Erfassungsfelder') => {
    const path = capturePath(key, unit)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&document.querySelectorAll('.check-capture__rating').length===3`, label)
  }
  const readCheck = async (key) => evaluate(`fetch(${JSON.stringify(checkApi(key))},{cache:'no-store'}).then(async response=>({status:response.status,detail:response.ok?await response.json():null}))`)
  const waitCheck = async (key, matches, label) => {
    const started = Date.now()
    let result
    while (Date.now() - started < 15000) {
      result = await readCheck(key)
      if (result.status === 200 && matches(result.detail)) return result
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(`Zeitlimit: ${label}; letzter API-Zustand ${JSON.stringify(result)}`)
  }
  const unitWrites = (key, fromIndex) => checkEntryWriteRequests.slice(fromIndex)
    .filter((entry) => entry.path.includes(CAPTURE_IDS[key]) && entry.path.endsWith(unitReasonWritePath()))
  const waitForUnitWrite = async (key, fromIndex) => {
    const started = Date.now()
    while (Date.now() - started < 10000) {
      const request = unitWrites(key, fromIndex).find((entry) => entry.status !== undefined)
      if (request) return request
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(`Schreibantwort ${unitReasonWritePath()} für ${key} fehlt: ${JSON.stringify(unitWrites(key, fromIndex))}`)
  }
  const snapshot = (detail) => detail?.units.map((unit) => ({
    name: unit.name,
    reason: unit.reason ?? null,
    items: unit.items.map((item) => ({
      name: item.checkElementType,
      quantity: item.quantity,
      reason: item.reason ?? null,
      ratings: item.ratings.map((rating) => ({
        quality: rating.qualityElementType, value: rating.value, reason: rating.reason ?? null,
        reasonLevel: rating.reasonLevel ?? null, state: rating.state,
      })),
    })),
  }))
  const excludedUnitSnapshot = (detail) => detail?.units.find((unit) => unit.name === unitName)
  const excludedNames = (detail) => detail?.summary.excludedUnitNames ?? []
  const findButton = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find(button=>button.getClientRects().length>0&&button.textContent.trim()===${JSON.stringify(text)})`
  const visibleReasonField = "(()=>{const field=document.querySelector('#capture-unit-reason');return Boolean(field)&&field.getBoundingClientRect().width>0&&field.getBoundingClientRect().height>0})()"
  const excludedUnitIsCleared = (unit) => unit?.reason === reason && unit.items.length === 1
    && unit.items[0].quantity === null && unit.items[0].reason == null
    && unit.items[0].ratings.length === 3
    && unit.items[0].ratings.every((rating) => rating.value === null && rating.reason === reason
      && rating.reasonLevel === 'UNIT' && rating.state === 'REASONED')
  const excludedUnitIsEmpty = (unit) => unit?.reason == null && unit.items.length === 1
    && unit.items[0].quantity === null && unit.items[0].reason == null
    && unit.items[0].ratings.length === 3
    && unit.items[0].ratings.every((rating) => rating.value === null && rating.reason == null
      && rating.reasonLevel == null && rating.state === 'MISSING')
  const seededUnitIsUnchanged = (detail) => {
    const unit = detail?.units.find((entry) => entry.name === unitName)
    const nextUnit = detail?.units.find((entry) => entry.name === nextUnitName)
    return unit?.reason == null && unit?.items[0]?.quantity === 3
      && unit.items[0]?.ratings.find((rating) => rating.qualityElementType === 'Geruch')?.value === 1
      && nextUnit?.reason == null && nextUnit?.items[0]?.quantity === 1
      && nextUnit?.items[0]?.ratings.find((rating) => rating.qualityElementType === 'Geruch')?.value === 1
  }

  // Phase 3 direkt nach US-4.30b; jedes Setzen und Zurücknehmen hat eine eigene Prüfung.
  // Position: nach US-4.30b und US-4.31/US-4.33, vor dem Altlauf-Aufräumschritt.
  // Folgezustand: Abbruch, Fehlerpfad und Layout unverändert; Speichern und Wiederaktivieren verbrauchen ihre eigenen Prüfungen;
  // die separat vorab ausgeschlossene Zusammenfassungsprüfung bleibt ausgeschlossen.
  // Vor einem erneuten Lauf die Datenbasis frisch einspielen; danach folgt US-4.31.
  await step('US-4.30c Prüfobjekt-Dialog: Escape und Abbrechen ändern nichts', async () => {
    await capturePage('pruefobjektDialogAbbrechen', unitName, 'Konkrete Erfassungsseite mit Prüfobjekt-Aktion')
    const before = await readCheck('pruefobjektDialogAbbrechen')
    await require(before.status === 200 && seededUnitIsUnchanged(before.detail), `Vorbelegte Mengen/Werte für WC 2 und WC 10 fehlen: ${JSON.stringify(before)}`)
    const writesBefore = checkEntryWriteRequests.length
    const trigger = `document.querySelector(${JSON.stringify(reasonAction)})`
    await require(await evaluate(`${trigger}?.textContent.trim()==='WC 2 komplett nicht bewerten'`), 'Prüfobjekt-Aktion hat nicht den erwarteten Wortlaut')
    await click(trigger, 'WC 2 komplett nicht bewerten öffnen')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.open===true&&document.activeElement===document.querySelector(${JSON.stringify(reasonField)})&&${visibleReasonField}&&document.querySelector(${JSON.stringify(dialog)})?.textContent.includes(${JSON.stringify(description)})`, 'Dialog sichtbar, Fokus im Begründungsfeld und Hinweis vollständig')
    await pressEscape()
    await waitExpression(`document.querySelector('dialog')?.open!==true&&document.activeElement===${trigger}`, 'Escape schließt Dialog und stellt Fokus auf der Aktion wieder her')
    await click(trigger, 'Dialog erneut öffnen')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.open===true&&document.activeElement===document.querySelector(${JSON.stringify(reasonField)})`, 'Begründungsfeld nach erneutem Öffnen fokussiert')
    await click(findButton('dialog[open] button', 'Abbrechen'), 'Dialog ohne Änderung abbrechen')
    await waitExpression(`document.querySelector('dialog')?.open!==true&&document.activeElement===${trigger}`, 'Abbrechen schließt Dialog und stellt Fokus auf der Aktion wieder her')
    const after = await readCheck('pruefobjektDialogAbbrechen')
    const writes = checkEntryWriteRequests.slice(writesBefore).filter((entry) => entry.path.includes(CAPTURE_IDS.pruefobjektDialogAbbrechen))
    await require(after.status === 200 && JSON.stringify(snapshot(after.detail)) === JSON.stringify(snapshot(before.detail)) && writes.length === 0,
      `Abbruch hat den Zustand oder Schreibanfragen verändert: ${JSON.stringify({ writes, before: snapshot(before.detail), after: snapshot(after.detail) })}`)
    return 'Escape und Abbrechen stellen den Auslöserfokus her; API-Werte bleiben unverändert, kein Schreibrequest'
  })

  await step('US-4.30c leere Prüfobjekt-Begründung zeigt Pflichtfehler und sendet nichts', async () => {
    await capturePage('pruefobjektLeer', unitName, 'Konkrete Erfassungsseite für den Pflichtfehler')
    const before = await readCheck('pruefobjektLeer')
    await require(before.status === 200 && seededUnitIsUnchanged(before.detail), `Vorbelegte Mengen/Werte fehlen: ${JSON.stringify(before)}`)
    const writesBefore = checkEntryWriteRequests.length
    await click(`document.querySelector(${JSON.stringify(reasonAction)})`, 'Prüfobjekt-Dialog für den Fehlerpfad öffnen')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.open===true&&document.activeElement===document.querySelector(${JSON.stringify(reasonField)})&&${visibleReasonField}`, 'Dialog und sichtbares Begründungsfeld')
    await click(findButton('dialog[open] button', 'Prüfobjekt nicht bewerten'), 'Leere Begründung bestätigen')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.open===true&&document.querySelector('dialog[open] [role=alert]')?.textContent.trim()==='Begründung eintragen.'&&document.activeElement===document.querySelector(${JSON.stringify(reasonField)})`, 'Pflichtfehler im offenen Dialog mit Fokus auf dem Feld')
    const after = await readCheck('pruefobjektLeer')
    const writes = checkEntryWriteRequests.slice(writesBefore).filter((entry) => entry.path.includes(CAPTURE_IDS.pruefobjektLeer))
    await require(after.status === 200 && JSON.stringify(snapshot(after.detail)) === JSON.stringify(snapshot(before.detail)) && writes.length === 0,
      `Leere Begründung wurde gesendet oder hat Daten verändert: ${JSON.stringify({ writes, before: snapshot(before.detail), after: snapshot(after.detail) })}`)
    await click(findButton('dialog[open] button', 'Abbrechen'), 'Fehlerdialog schließen und den nächsten Schritt vorbereiten')
    await waitExpression(`document.querySelector('dialog')?.open!==true`, 'Fehlerdialog nach der Prüfung geschlossen')
    return '„Begründung eintragen.“ am Feld, Dialog offen und Feld fokussiert; kein PUT und unveränderte API-Werte'
  })

  await step('US-4.30c Prüfobjekt komplett nicht bewerten und zu WC 10 springen', async () => {
    await capturePage('pruefobjektSpeichern', unitName, 'Konkrete Erfassungsseite mit zwei vorbelegten Prüfobjekten')
    const writesBefore = checkEntryWriteRequests.length
    await click(`document.querySelector(${JSON.stringify(reasonAction)})`, 'Prüfobjekt-Dialog für WC 2 öffnen')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.open===true&&document.activeElement===document.querySelector(${JSON.stringify(reasonField)})`, 'Begründungsdialog vor dem Speichern')
    await fill(reasonField, reason)
    await click(findButton('dialog[open] button', 'Prüfobjekt nicht bewerten'), 'WC 2 mit Begründung aus der Wertung nehmen')
    const nextPath = capturePath('pruefobjektSpeichern', nextUnitName)
    const write = await waitForUnitWrite('pruefobjektSpeichern', writesBefore)
    await waitExpression(`location.pathname===${JSON.stringify(nextPath)}&&!!document.querySelector('#capture-quantity')&&document.querySelector('h1')?.textContent.trim()==='WC 10: Erfassung'`, 'Konkretes Erfassungsfeld WC 10 nach dem Sprung')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach dem Seitenwechsel auf der WC-10-Überschrift')
    const stored = await waitCheck('pruefobjektSpeichern', (detail) => excludedUnitIsCleared(detail?.units.find((unit) => unit.name === unitName)), 'API bestätigt UNIT-Begründung und entfernte untere Ebenen')
    const nextUnit = stored.detail.units.find((unit) => unit.name === nextUnitName)
    await require(write.status === 200 && stored.status === 200 && excludedUnitIsCleared(stored.detail.units.find((unit) => unit.name === unitName))
      && nextUnit?.items[0]?.quantity === 1 && nextUnit.items[0].ratings.find((rating) => rating.qualityElementType === 'Geruch')?.value === 1,
    `Ausschluss oder Sprungziel hat nicht den erwarteten API-Zustand: ${JSON.stringify({ write: write.status, units: snapshot(stored.detail) })}`)

    await capturePage('pruefobjektSpeichern', unitName, 'Direktaufruf des ausgeschlossenen Prüfobjekts')
    await waitExpression(`document.querySelector('#capture-quantity')?.disabled&&document.querySelector('#capture-quantity')?.value===''&&document.querySelectorAll('.check-capture__rating-input input').length===3&&[...document.querySelectorAll('.check-capture__rating-input input')].every(input=>input.disabled&&input.value==='')&&[...document.querySelectorAll('.check-capture__rating-mode button')].length===6&&[...document.querySelectorAll('.check-capture__rating-mode button')].every(button=>button.disabled)&&[...document.querySelectorAll('.check-capture__everything-ok')].length===3&&[...document.querySelectorAll('.check-capture__everything-ok')].every(button=>button.disabled)&&(!document.querySelector('#capture-item-not-rated')||document.querySelector('#capture-item-not-rated').disabled||document.querySelector('#capture-item-not-rated').getAttribute('aria-disabled')==='true')&&[...document.querySelectorAll('.check-capture__actions button, .check-capture__primary')].some(button=>button.textContent.trim()==='Weiter'&&!button.disabled)&&document.body.innerText.includes('Nicht bewertet: Baustelle')`, 'Ausgeschlossene Felder leer/gesperrt, keine bedienbare Zeilen- oder Prüfmerkmalaktion, Hinweis und Weiter erreichbar')
    return 'API: WC 2 reason=Baustelle, Menge/Werte entfernt, REASONED/UNIT; Sprung und Fokus auf WC 10; Direktaufruf gesperrt und leer'
  })

  await step('US-4.30c Prüfobjekt in der Übersicht wieder in die Wertung nehmen', async () => {
    const path = checkPath('pruefobjektReaktivieren')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!![...document.querySelectorAll('.check-overview__unit h2')].find(heading=>heading.textContent.trim().split(' (')[0]==='WC 2')&&!![...document.querySelectorAll('.check-overview__unit button')].find(button=>button.textContent.trim()==='Wieder in die Wertung nehmen')`, 'Konkrete Übersicht mit WC 2 und Wiederaktivieren-Aktion')
    const before = await readCheck('pruefobjektReaktivieren')
    await require(before.status === 200 && excludedUnitSnapshot(before.detail)?.reason === reason,
      `Seed-Prüfung hat WC 2 nicht vorab ausgeschlossen: ${JSON.stringify(before)}`)
    const writesBefore = checkEntryWriteRequests.length
    const heading = `[...document.querySelectorAll('.check-overview__unit h2')].find(element=>element.textContent.trim().split(' (')[0]==='WC 2')`
    const includeAction = `[...document.querySelectorAll('.check-overview__unit button')].find(button=>button.textContent.trim()==='Wieder in die Wertung nehmen')`
    await click(includeAction, 'WC 2 ohne Rückfrage wieder aktivieren')
    await waitExpression(`!document.querySelector('dialog[open]')&&!([...document.querySelectorAll('.check-overview__unit button')].some(button=>button.textContent.trim()==='Wieder in die Wertung nehmen'))`, 'Wiederaktivieren erfolgt ohne Rückfrage und Aktion entfällt')
    await waitExpression(`document.activeElement===${heading}`, 'Fokus nach dem Entfernen der Aktion auf der WC-2-Überschrift')
    const write = await waitForUnitWrite('pruefobjektReaktivieren', writesBefore)
    const stored = await waitCheck('pruefobjektReaktivieren', (detail) => excludedUnitIsEmpty(excludedUnitSnapshot(detail)),
      'API bestätigt zurückgenommene Prüfobjektbegründung')
    const restoredUnit = excludedUnitSnapshot(stored.detail)
    await require(write.status === 200 && excludedUnitIsEmpty(restoredUnit),
    `Zurücknehmen hat entfernte Werte wiederhergestellt oder nicht geleert: ${JSON.stringify({ write: write.status, unit: snapshot({ units: [restoredUnit] }) })}`)

    await capturePage('pruefobjektReaktivieren', unitName, 'WC 2 nach Wiederaktivierung erneut erfassen')
    const fields = await evaluate(`(()=>({quantity:{disabled:document.querySelector('#capture-quantity')?.disabled,value:document.querySelector('#capture-quantity')?.value},ratings:[...document.querySelectorAll('.check-capture__rating-input input')].map(input=>({disabled:input.disabled,value:input.value})),modes:[...document.querySelectorAll('.check-capture__rating-mode button')].map(button=>({disabled:button.disabled,text:button.textContent.trim()}))}))()`)
    await require(fields.quantity?.disabled === false && fields.quantity.value === '3'
      && fields.ratings.length === 3 && fields.ratings.every((field) => !field.disabled && field.value === '')
      && fields.modes.length === 6 && fields.modes.every((button) => !button.disabled),
    `WC 2 ist nicht wieder bedienbar oder Zeilen sind nicht leer (Menge erwartet: Vorbelegung 3): ${JSON.stringify(fields)}`)
    return 'Wiederaktivierung ohne Rückfrage; API reason=null und keine Werte wiederhergestellt; Zeilen leer und bedienbar, Menge mit Standardmenge 3 vorbelegt (gespeichert ist null)'
  })

  await step('US-4.30c Zusammenfassung nennt ausgeschlossenes WC 2 getrennt von fehlenden Bewertungen', async () => {
    const path = `${checkPath('pruefobjektZusammenfassung')}/summary`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('.check-summary__content')&&document.querySelector('.check-summary__content')?.innerText.includes('1 Prüfobjekt komplett nicht bewertet: WC 2')&&document.querySelector('.check-summary__missing')?.textContent.trim()==='2 Bewertungen fehlen.'`, 'Konkrete Zusammenfassung mit Ausschlusszeile und getrenntem Fehlzähler')
    const stored = await readCheck('pruefobjektZusammenfassung')
    await require(stored.status === 200 && stored.detail.summary.excludedUnits === 1
      && excludedNames(stored.detail).includes(unitName)
      && stored.detail.summary.missing === 2
      && stored.detail.units.find((unit) => unit.name === unitName)?.reason === reason,
    `API-Zusammenfassung trennt Ausschluss nicht von fehlenden Bewertungen: ${JSON.stringify({ summary: stored.detail?.summary, wc2: stored.detail?.units.find((unit) => unit.name === unitName)?.reason })}`)
    return 'Zusammenfassung zeigt „1 Prüfobjekt komplett nicht bewertet: WC 2“ separat von „2 Bewertungen fehlen“; API nennt WC 2'
  })

  await step('US-4.30c Begründungsdialog bei 320 px vollständig erreichbar', async () => {
    await capturePage('pruefobjektLayout', unitName, 'Konkrete Erfassungsseite vor 320-px-Ansicht')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(`document.querySelector(${JSON.stringify(reasonAction)})`, 'Prüfobjekt-Dialog bei 320 px öffnen')
      await waitExpression(`innerWidth===320&&document.querySelector(${JSON.stringify(dialog)})?.open===true&&${visibleReasonField}&&!!${findButton('dialog[open] button', 'Abbrechen')}&&!!${findButton('dialog[open] button', 'Prüfobjekt nicht bewerten')}&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Sichtbarer Dialog, Feld und Aktionen ohne horizontalen Seitenscroll')
      const state = await evaluate(`(()=>{const dialog=document.querySelector('dialog[open]');const field=document.querySelector(${JSON.stringify(reasonField)});const buttons=[...dialog.querySelectorAll('button')];const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {width:innerWidth,height:innerHeight,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,open:dialog.open,dialog:rect(dialog),field:rect(field),buttons:buttons.map(button=>({text:button.textContent.trim(),rect:rect(button)})),visible:[dialog,field,...buttons].map(element=>getComputedStyle(element).visibility!=='hidden'&&element.getBoundingClientRect().width>0&&element.getBoundingClientRect().height>0)}})()`)
      await require(state.width === 320 && state.open && state.scrollWidth <= state.clientWidth
        && state.visible.every(Boolean) && [state.dialog, state.field, ...state.buttons.map((button) => button.rect)]
          .every((rect) => rect.x >= 0 && rect.right <= state.clientWidth && rect.top >= 0 && rect.bottom <= state.height),
      `Dialog, Begründungsfeld oder Abbrechen/Bestätigen liegen bei 320 px außerhalb des Viewports: ${JSON.stringify(state)}`)
      return `Dialog, Begründungsfeld sowie Abbrechen/Bestätigen vollständig im 320-px-Viewport, kein Seitenscroll: ${JSON.stringify(state)}`
    } finally {
      if (await evaluate(`document.querySelector(${JSON.stringify(dialog)})?.open===true`)) {
        await click(findButton('dialog[open] button', 'Abbrechen'), 'Dialog nach der Layoutprüfung schließen')
      }
      await restoreWindowViewport()
    }
  })
  await step('US-4.30d Übersicht: Prüfobjekt komplett nicht bewerten (Dialog, Pflichtbegründung, Fokus)', async () => {
    // Nutzt die Prüfung pruefobjektLayout (der 320-px-Schritt davor öffnet den Dialog nur). Folgezustand: WC 2 ausgeschlossen.
    const path = checkPath('pruefobjektLayout')
    await navigateDirect(`${baseUrl}${path}`)
    const trigger = `[...document.querySelectorAll('.check-overview__unit button')].find(button=>button.textContent.trim()==='WC 2 komplett nicht bewerten')`
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!(${trigger})`, 'Übersicht mit Aktion zum Ausschließen von WC 2')
    const writesBefore = checkEntryWriteRequests.length
    await click(trigger, 'WC 2 komplett nicht bewerten in der Übersicht öffnen')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.open===true&&${visibleReasonField}`, 'Dialog mit Begründungsfeld offen')
    await click(findButton('dialog[open] button', 'Prüfobjekt nicht bewerten'), 'Leere Begründung absenden')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.textContent.includes('Begründung eintragen.')`, 'Pflichtfehler im Dialog')
    await require(checkEntryWriteRequests.slice(writesBefore).filter((entry) => entry.path.includes(CAPTURE_IDS.pruefobjektLayout)).length === 0, 'Leere Begründung wurde gesendet')
    await fill(reasonField, reason)
    await click(findButton('dialog[open] button', 'Prüfobjekt nicht bewerten'), 'Begründung absenden')
    await waitExpression(`!document.querySelector(${JSON.stringify(dialog)})&&document.querySelector('.check-overview__unit-reason')?.textContent.includes(${JSON.stringify(reason)})&&!!${findButton('.check-overview__unit button', 'Wieder in die Wertung nehmen')}&&document.activeElement===[...document.querySelectorAll('.check-overview__unit h2')].find(heading=>heading.textContent.trim().split(' (')[0]==='WC 2')`, 'Dialog zu, Grund und Wiederaufnahme-Aktion sichtbar, Fokus auf der Überschrift von WC 2')
    const stored = await waitCheck('pruefobjektLayout', (detail) => detail.units.find((unit) => unit.name === unitName)?.reason === reason, 'API bestätigt den Ausschluss von WC 2')
    const writes = checkEntryWriteRequests.slice(writesBefore).filter((entry) => entry.path.includes(CAPTURE_IDS.pruefobjektLayout) && entry.path.endsWith(unitReasonWritePath()))
    await require(writes.length === 1, `Erwartet genau einen Schreibaufruf für den Ausschluss, erhalten ${writes.length}`)
    return `Ausschluss in der Übersicht: Pflichtfehler ohne Schreibaufruf, dann ein PUT; API reason=${stored.detail.units.find((unit) => unit.name === unitName).reason}; Fokus auf der Überschrift`
  })
}

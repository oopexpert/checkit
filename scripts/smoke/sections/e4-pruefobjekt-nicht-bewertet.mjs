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
  const overviewTrigger = `[...document.querySelectorAll('.check-overview__unit button')].find(button=>button.textContent.trim()===${JSON.stringify(`${unitName} komplett nicht bewerten`)})`
  const overviewPage = async (key, label) => {
    const path = checkPath(key)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!(${overviewTrigger})`, label)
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
    await overviewPage('pruefobjektDialogAbbrechen', 'Übersicht mit Prüfobjekt-Aktion')
    const before = await readCheck('pruefobjektDialogAbbrechen')
    await require(before.status === 200 && seededUnitIsUnchanged(before.detail), `Vorbelegte Mengen/Werte für WC 2 und WC 10 fehlen: ${JSON.stringify(before)}`)
    const writesBefore = checkEntryWriteRequests.length
    const trigger = `(${overviewTrigger})`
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
    await overviewPage('pruefobjektLeer', 'Übersicht für den Pflichtfehler')
    const before = await readCheck('pruefobjektLeer')
    await require(before.status === 200 && seededUnitIsUnchanged(before.detail), `Vorbelegte Mengen/Werte fehlen: ${JSON.stringify(before)}`)
    const writesBefore = checkEntryWriteRequests.length
    await click(overviewTrigger, 'Prüfobjekt-Dialog für den Fehlerpfad öffnen')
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

  await step('US-4.30c Prüfobjekt in der Übersicht komplett nicht bewerten, Direktaufruf der Erfassung gesperrt', async () => {
    await overviewPage('pruefobjektSpeichern', 'Übersicht mit zwei vorbelegten Prüfobjekten')
    const writesBefore = checkEntryWriteRequests.length
    await click(overviewTrigger, 'Prüfobjekt-Dialog für WC 2 öffnen')
    await waitExpression(`document.querySelector(${JSON.stringify(dialog)})?.open===true&&document.activeElement===document.querySelector(${JSON.stringify(reasonField)})`, 'Begründungsdialog vor dem Speichern')
    await fill(reasonField, reason)
    await click(findButton('dialog[open] button', 'Prüfobjekt nicht bewerten'), 'WC 2 mit Begründung aus der Wertung nehmen')
    const write = await waitForUnitWrite('pruefobjektSpeichern', writesBefore)
    await waitExpression(`!document.querySelector(${JSON.stringify(dialog)})&&document.querySelector('.check-overview__unit-heading .check-overview__reasoned-hint')?.getAttribute('title')===${JSON.stringify(`Nicht bewertet: ${reason}`)}&&!!${findButton('.check-overview__unit button', 'Wieder in die Wertung nehmen')}&&document.activeElement===[...document.querySelectorAll('.check-overview__unit h2')].find(heading=>heading.textContent.trim().split(' (')[0]===${JSON.stringify(unitName)})`, 'Dialog zu, zugänglicher Grundhinweis und Wiederaufnahme-Aktion sichtbar, Fokus auf der Überschrift von WC 2')
    const excludedCard = await evaluate(`(()=>{const card=[...document.querySelectorAll('.check-overview__unit')].find(entry=>entry.querySelector('h2')?.textContent.trim().split(' (')[0]===${JSON.stringify(unitName)});const heading=card?.querySelector('h2');const hint=card?.querySelector('.check-overview__unit-heading .check-overview__reasoned-hint');const icon=hint?.querySelector('svg');const row=card?.querySelector('th[scope="row"]');return {reason:hint?.getAttribute('aria-label'),description:hint?.querySelector('.visually-hidden')?.textContent.trim(),tooltip:hint?.getAttribute('data-tooltip'),title:hint?.getAttribute('title'),sameHeadingRow:!!heading&&heading.parentElement===hint?.parentElement,iconRight:!!heading&&!!icon&&icon.getBoundingClientRect().left>=heading.getBoundingClientRect().right-1,reasonParagraph:card?.querySelector('.check-overview__unit-reason')!==null,rowHeader:row?.textContent.trim(),rowControl:row?.querySelector('a,button')!==null,rowHint:row?.closest('tr')?.querySelector('.check-overview__reasoned-hint')!==null,quantity:row?.closest('tr')?.querySelector('.check-overview__item-quantity')?.textContent.trim(),status:row?.closest('tr')?.querySelector('.check-overview__item-status')?.textContent.trim()}})()`)
    await require(excludedCard.reason === `Nicht bewertet: ${reason}`, `Ausschlussdreieck neben der Kartenüberschrift nennt den Grund nicht: ${JSON.stringify(excludedCard)}`)
    await require(excludedCard.description === `Nicht bewertet: ${reason}` && excludedCard.title === excludedCard.description && excludedCard.tooltip === excludedCard.description,
      `Grundhinweis ist nicht für Tastatur und Screenreader zugänglich: ${JSON.stringify(excludedCard)}`)
    await require(excludedCard.sameHeadingRow && excludedCard.iconRight, `Ausschlussdreieck steht nicht rechts neben der Überschrift: ${JSON.stringify(excludedCard)}`)
    await require(excludedCard.reasonParagraph === false, `Der frühere Absatz mit Ausschlussgrund steht noch in der Karte: ${JSON.stringify(excludedCard)}`)
    await require(excludedCard.rowHeader === itemName && excludedCard.rowControl === false,
      `Prüfmerkmal der ausgeschlossenen Karte ist keine reine Tabellenzeile ohne Link oder Knopf: ${JSON.stringify(excludedCard)}`)
    await require(excludedCard.rowHint === false && excludedCard.quantity === '3 Stück' && excludedCard.status === 'Bewertet',
      `Zeilenhinweis, Menge oder Zustandssymbol der ausgeschlossenen Karte weicht von der Vorgabe ab: ${JSON.stringify(excludedCard)}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Ausschlusskarte bei 320 px ohne horizontalen Seitenscroll')
      const mobileCard = await evaluate(`(()=>{const card=[...document.querySelectorAll('.check-overview__unit')].find(entry=>entry.querySelector('h2')?.textContent.trim().split(' (')[0]===${JSON.stringify(unitName)});const heading=card?.querySelector('h2');const icon=card?.querySelector('.check-overview__unit-heading .check-overview__reasoned-icon');const viewport=document.documentElement.clientWidth;return {viewport,scrollWidth:document.documentElement.scrollWidth,heading:heading?.getBoundingClientRect().toJSON(),icon:icon?.getBoundingClientRect().toJSON(),card:card?.getBoundingClientRect().toJSON()}})()`)
      await require(mobileCard.scrollWidth <= mobileCard.viewport, `Horizontales Scrollen bei 320 px: ${JSON.stringify(mobileCard)}`)
      await require(mobileCard.heading?.left >= mobileCard.card?.left && mobileCard.heading?.right <= mobileCard.card?.right,
        `Überschrift der ausgeschlossenen Karte ragt bei 320 px aus der Karte: ${JSON.stringify(mobileCard)}`)
      await require(mobileCard.icon?.left >= mobileCard.card?.left && mobileCard.icon?.right <= mobileCard.card?.right,
        `Ausschlussdreieck ragt bei 320 px aus der Karte: ${JSON.stringify(mobileCard)}`)
    } finally { await restoreWindowViewport() }
    const stored = await waitCheck('pruefobjektSpeichern', (detail) => excludedUnitIsCleared(detail?.units.find((unit) => unit.name === unitName)), 'API bestätigt UNIT-Begründung und entfernte untere Ebenen')
    const nextUnit = stored.detail.units.find((unit) => unit.name === nextUnitName)
    await require(write.status === 200 && stored.status === 200 && excludedUnitIsCleared(stored.detail.units.find((unit) => unit.name === unitName))
      && nextUnit?.items[0]?.quantity === 1 && nextUnit.items[0].ratings.find((rating) => rating.qualityElementType === 'Geruch')?.value === 1,
    `Ausschluss hat nicht den erwarteten API-Zustand: ${JSON.stringify({ write: write.status, units: snapshot(stored.detail) })}`)

    await capturePage('pruefobjektSpeichern', unitName, 'Direktaufruf des ausgeschlossenen Prüfobjekts')
    await waitExpression(`document.querySelector('#capture-quantity')?.disabled&&document.querySelector('#capture-quantity')?.value===''&&document.querySelectorAll('.check-capture__rating-input input').length===3&&[...document.querySelectorAll('.check-capture__rating-input input')].every(input=>input.disabled&&input.value==='')&&[...document.querySelectorAll('.check-capture__rating-mode button')].length===6&&[...document.querySelectorAll('.check-capture__rating-mode button')].every(button=>button.disabled)&&[...document.querySelectorAll('.check-capture__everything-ok')].length===3&&[...document.querySelectorAll('.check-capture__everything-ok')].every(button=>button.disabled)&&(!document.querySelector('#capture-item-not-rated')||document.querySelector('#capture-item-not-rated').disabled||document.querySelector('#capture-item-not-rated').getAttribute('aria-disabled')==='true')&&[...document.querySelectorAll('.check-capture__actions button, .check-capture__primary')].some(button=>button.textContent.trim()==='Weiter'&&!button.disabled)&&document.body.innerText.includes('Nicht bewertet: Baustelle')`, 'Ausgeschlossene Felder leer/gesperrt, keine bedienbare Zeilen- oder Prüfmerkmalaktion, Hinweis und Weiter erreichbar')
    return 'API: WC 2 reason=Baustelle, Menge/Werte entfernt, REASONED/UNIT; Grunddreieck neben h2 mit Screenreader-/Tastaturtext statt Absatz, Tabellenzeile ohne Link/Knopf/Zeilendreieck bei erhaltener Menge und Zustand; Fokus auf h2; Direktaufruf der Erfassung gesperrt und leer'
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
    await overviewPage('pruefobjektLayout', 'Übersicht vor 320-px-Ansicht')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(overviewTrigger, 'Prüfobjekt-Dialog bei 320 px öffnen')
      await waitExpression(`innerWidth===320&&document.querySelector(${JSON.stringify(dialog)})?.open===true&&${visibleReasonField}&&!!${findButton('dialog[open] button', 'Abbrechen')}&&!!${findButton('dialog[open] button', 'Prüfobjekt nicht bewerten')}&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Sichtbarer Dialog, Feld und Aktionen ohne horizontalen Seitenscroll')
      const state = await evaluate(`(()=>{const dialog=document.querySelector('dialog[open]');const field=document.querySelector(${JSON.stringify(reasonField)});const buttons=[...dialog.querySelectorAll('button')];const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {width:innerWidth,height:innerHeight,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,open:dialog.open,dialog:rect(dialog),field:rect(field),buttons:buttons.map(button=>({text:button.textContent.trim(),rect:rect(button)})),visible:[dialog,field,...buttons].map(element=>getComputedStyle(element).visibility!=='hidden'&&element.getBoundingClientRect().width>0&&element.getBoundingClientRect().height>0)}})()`)
      const typography = await evaluate(`(()=>{const dialog=document.querySelector('dialog[open]');const heading=dialog.querySelector('h2');const paragraph=dialog.querySelector('p');const label=dialog.querySelector('label[for="capture-unit-reason"]');const field=dialog.querySelector('#capture-unit-reason');const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,height:r.height}};const style=getComputedStyle(field);const captureField=document.querySelector('.check-capture__reason-field textarea');const captureStyle=getComputedStyle(captureField);const lines=Math.round(heading.getBoundingClientRect().height/parseFloat(getComputedStyle(heading).lineHeight));return {heading:{text:heading.textContent.trim(),size:parseFloat(getComputedStyle(heading).fontSize),lineHeight:parseFloat(getComputedStyle(heading).lineHeight),lines,rect:rect(heading)},paragraph:{size:parseFloat(getComputedStyle(paragraph).fontSize)},label:{weight:parseFloat(getComputedStyle(label).fontWeight),rect:rect(label)},field:{...rect(field),radius:parseFloat(style.borderTopLeftRadius),captureRadius:parseFloat(captureStyle.borderTopLeftRadius),border:style.borderTopWidth+' '+style.borderTopStyle+' '+style.borderTopColor},page:{scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth}}})()`)
      await require(typography.field.top >= typography.label.rect.bottom, `Textarea muss unter der Begründungsbeschriftung stehen: ${JSON.stringify(typography)}`)
      await require(typography.label.weight >= 600, `Begründungsbeschriftung muss fett sein: ${JSON.stringify(typography)}`)
      await require(typography.heading.size > typography.paragraph.size, `Dialogüberschrift muss größer als der Absatz sein: ${JSON.stringify(typography)}`)
      await require(typography.heading.lines <= 2, `Überschrift darf höchstens zwei kurze Zeilen benötigen: ${JSON.stringify(typography.heading)}`)
      await require(typography.field.radius > 0, `Textfeld braucht sichtbare Eckenrundung: ${JSON.stringify(typography.field)}`)
      await require(typography.field.height >= 112, `Textfeld muss mindestens 112 px hoch sein: ${JSON.stringify(typography.field)}`)
      await require(typography.page.scrollWidth <= typography.page.clientWidth, `Dialog verursacht horizontalen Seitenscroll: ${JSON.stringify(typography.page)}`)
      await require(typography.field.radius === typography.field.captureRadius, `Textfeldradius muss dem Begründungsfeld der Erfassungsseite entsprechen: ${JSON.stringify(typography.field)}`)
      await restoreWindowViewport()
      await waitExpression(`innerWidth>320&&document.querySelector('dialog[open]')!==null`, 'Dialog nach 320-px-Messung im Desktop-Viewport geöffnet')
      const desktopHeading = await evaluate(`(()=>{const heading=document.querySelector('dialog[open] h2');return {text:heading.textContent.trim(),lines:Math.round(heading.getBoundingClientRect().height/parseFloat(getComputedStyle(heading).lineHeight))}})()`)
      await require(desktopHeading.text.startsWith('WC 2 ') && desktopHeading.lines === 1,
        `WC 2-Überschrift muss im Desktop-Viewport einzeilig sein: ${JSON.stringify(desktopHeading)}`)
      const desktopPage = await evaluate(`({scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth})`)
      await require(desktopPage.scrollWidth <= desktopPage.clientWidth, `Dialog verursacht im Desktop-Viewport horizontalen Seitenscroll: ${JSON.stringify(desktopPage)}`)
      await require(state.width === 320 && state.open && state.scrollWidth <= state.clientWidth
        && state.visible.every(Boolean) && [state.dialog, state.field, ...state.buttons.map((button) => button.rect)]
          .every((rect) => rect.x >= 0 && rect.right <= state.clientWidth && rect.top >= 0 && rect.bottom <= state.height),
      `Dialog, Begründungsfeld oder Abbrechen/Bestätigen liegen bei 320 px außerhalb des Viewports: ${JSON.stringify(state)}`)
      return `Textarea unter fetter Begründungsbeschriftung, Überschrift ${typography.heading.size}px/${typography.heading.lines} Zeilen, Feld ${typography.field.height}px und Radius ${typography.field.radius}px; Dialog, Feld und Aktionen vollständig im 320-px-Viewport: ${JSON.stringify(state)}`
    } finally {
      if (await evaluate(`document.querySelector(${JSON.stringify(dialog)})?.open===true`)) {
        await click(findButton('dialog[open] button', 'Abbrechen'), 'Dialog nach der Layoutprüfung schließen')
      }
      await restoreWindowViewport()
    }
  })
}

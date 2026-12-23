import { captureType, completeQuality, odorFreeQuality, visuallyCleanQuality, wc10Unit, wc2Unit } from '../dataset.mjs'

// US-F1.1 Kommentar je Zeile. Datenbasis: Pruefung `kommentar` (Mandant Erfassung, leer, Konto ben).
// Position: nach US-4.30c (Gruppe checks-ben), vor US-3.10 Mandantengrenze (anna).
// Folgezustand: ben angemeldet auf der Erfassungsseite der Pruefung; serverseitig geaendert: WC 2 geruchsfrei und vollstaendig haben
// den Kommentar, WC 10 geruchsfrei ist begruendet nicht bewertet. Die Schritte bauen aufeinander auf (Reihenfolge 1 bis 6);
// vor einem erneuten Abschnittslauf die Datenbasis frisch einspielen.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, send, fill, click, require, pressEnter, pressKey, restoreWindowViewport, until,
    CAPTURE_IDS, checkEntryWriteRequests } = ctx
  const checkId = CAPTURE_IDS.kommentar
  const commentText = 'Spiegel gesprungen'
  const notRatedText = 'nicht zugänglich'
  const capturePath = (unit) => `/my-clients/Erfassung/checks/${encodeURIComponent(checkId)}/units/${encodeURIComponent(unit)}/items/${captureType}`
  const summaryPath = (id) => `/my-clients/Erfassung/checks/${encodeURIComponent(id)}/summary`
  const checkApi = `/api/clients/Erfassung/checks/${encodeURIComponent(checkId)}`
  const rowSelector = (quality) => `.check-capture__rating[data-quality="${quality}"]`
  const toggleExpression = (quality) => `document.querySelector(${JSON.stringify(`${rowSelector(quality)} .check-capture__comment-toggle`)})`
  const commentFieldSelector = (quality) => `${rowSelector(quality)} .check-capture__rating-comment textarea`
  const reasonFieldSelector = (quality) => `${rowSelector(quality)} .check-capture__rating-reason textarea`
  const modeButtonExpression = (quality, text) => `([...document.querySelector(${JSON.stringify(rowSelector(quality))})?.querySelectorAll('.check-capture__rating-mode button')??[]].find(button=>button.textContent.trim()===${JSON.stringify(text)}))`
  const waitCapture = async (unit, label) => {
    const path = capturePath(unit)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector(${JSON.stringify(rowSelector(odorFreeQuality))})&&!!document.querySelector(${JSON.stringify(`${rowSelector(odorFreeQuality)} .check-capture__comment-toggle, ${rowSelector(odorFreeQuality)} .check-capture__rating-reason`)})`, label)
  }
  const ratingOf = (detail, unit, quality) => detail?.units.find((entry) => entry.name === unit)?.items.find((item) => item.checkElementType === captureType)?.ratings.find((rating) => rating.qualityElementType === quality)
  const serverRating = async (unit, quality) => {
    const result = await evaluate(`fetch(${JSON.stringify(checkApi)},{cache:'no-store'}).then(async response=>({status:response.status,detail:response.ok?await response.json():null}))`)
    return { status: result.status, rating: ratingOf(result.detail, unit, quality) }
  }
  const waitServerRating = async (unit, quality, predicate, label) => {
    await until(async () => {
      const { rating } = await serverRating(unit, quality)
      return Boolean(rating) && predicate(rating)
    }, label, 15000)
    return serverRating(unit, quality)
  }
  const waitForWrite = async (fromIndex, quality) => {
    const expectedPath = `/ratings/${encodeURIComponent(quality)}/comment`
    const started = Date.now()
    while (Date.now() - started < 10000) {
      const request = checkEntryWriteRequests.slice(fromIndex).find((entry) => entry.path.includes(checkId) && entry.path.endsWith(expectedPath) && entry.status !== undefined)
      if (request) return request
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    throw new Error(`Schreibantwort ${expectedPath} fehlt: ${JSON.stringify(checkEntryWriteRequests.slice(fromIndex).filter((entry) => entry.path.includes(checkId)))}`)
  }
  const focusOnField = (quality) => `document.activeElement===document.querySelector(${JSON.stringify(commentFieldSelector(quality))})`
  const leaveField = () => click(`document.querySelector('#capture-quantity')`, 'Kommentarfeld verlassen und speichern')

  await step('US-F1.1 Kommentar aufklappen, tippen, speichern: Fokus, aria-expanded und Server zeigt comment', async () => {
    await waitCapture(wc2Unit, 'Konkrete Erfassungsfelder nach Direktnavigation')
    const rest = await evaluate(`(()=>{const row=document.querySelector(${JSON.stringify(rowSelector(odorFreeQuality))});const toggle=row.querySelector('.check-capture__comment-toggle');const input=row.querySelector('.check-capture__rating-input input').getBoundingClientRect();const controls=row.querySelector('.check-capture__rating-controls').getBoundingClientRect();const t=toggle?.getBoundingClientRect();return {expanded:toggle?.getAttribute('aria-expanded'),name:toggle?.getAttribute('aria-label'),text:toggle?.textContent.trim(),controlsId:toggle?.getAttribute('aria-controls'),field:!!row.querySelector('.check-capture__rating-comment'),labels:row.querySelectorAll('label').length,input:{x:input.x,top:input.top+scrollY,width:input.width,height:input.height},belowControls:t?t.top>=controls.bottom-1:false}})()`)
    await require(rest.expanded === 'false' && rest.name === `Kommentar zu ${odorFreeQuality}` && rest.text === 'Kommentar' && !rest.field && rest.labels === 1 && rest.belowControls,
      `Ruhezustand: Schaltflaeche eingeklappt unter den Steuerelementen, kein Textfeld, nur das Namenslabel: ${JSON.stringify(rest)}`)
    const writesBefore = checkEntryWriteRequests.length
    await click(toggleExpression(odorFreeQuality), 'Kommentar zu geruchsfrei aufklappen')
    await waitExpression(`${toggleExpression(odorFreeQuality)}?.getAttribute('aria-expanded')==='true'&&!!document.querySelector(${JSON.stringify(commentFieldSelector(odorFreeQuality))})`, 'Kommentarbereich aufgeklappt')
    await waitExpression(focusOnField(odorFreeQuality), 'Fokus liegt im Kommentarfeld')
    const open = await evaluate(`(()=>{const row=document.querySelector(${JSON.stringify(rowSelector(odorFreeQuality))});const panel=row.querySelector('.check-capture__rating-comment');const field=panel.querySelector('textarea');const hint=panel.querySelector('.check-capture__hint');const input=row.querySelector('.check-capture__rating-input input').getBoundingClientRect();return {panelId:panel.id,controlsId:row.querySelector('.check-capture__comment-toggle').getAttribute('aria-controls'),label:panel.querySelector('label')?.textContent.trim(),labelFor:panel.querySelector('label')?.getAttribute('for')===field.id,hint:hint?.textContent.trim(),hintBeforeField:Boolean(hint)&&Boolean(hint.compareDocumentPosition(field)&Node.DOCUMENT_POSITION_FOLLOWING),maxLength:field.getAttribute('maxlength'),input:{x:input.x,top:input.top+scrollY,width:input.width,height:input.height}}})()`)
    await require(open.panelId === open.controlsId && open.label === 'Kommentar (optional)' && open.labelFor && open.hint === 'Höchstens 500 Zeichen.' && open.hintBeforeField && open.maxLength === '500',
      `Aufgeklappter Bereich: Label, Hinweis vor dem Feld, 500 Zeichen: ${JSON.stringify(open)}`)
    await require(JSON.stringify(open.input) === JSON.stringify(rest.input), `Feld x darf sich beim Aufklappen nicht verschieben: ${JSON.stringify({ vorher: rest.input, nachher: open.input })}`)
    await fill(commentFieldSelector(odorFreeQuality), `  ${commentText} `)
    await leaveField()
    const write = await waitForWrite(writesBefore, odorFreeQuality)
    const stored = await waitServerRating(wc2Unit, odorFreeQuality, (rating) => rating.comment === commentText, 'Server zeigt den Kommentar')
    await require(write.status === 200 && stored.rating.comment === commentText && stored.rating.state === 'MISSING' && stored.rating.value === null && stored.rating.reason === null && stored.rating.reasonLevel === null,
      `Server: Kommentar getrimmt gespeichert, Zeile bleibt fehlend (kein Wert, nicht bewertet): ${JSON.stringify({ write: write.status, stored })}`)
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&${toggleExpression(odorFreeQuality)}?.getAttribute('aria-label')===${JSON.stringify(`Kommentar zu ${odorFreeQuality}, Kommentar eingetragen`)}&&${toggleExpression(odorFreeQuality)}?.textContent.trim()==='Kommentar eingetragen'`, 'Status Gespeichert und Schaltflaeche nennt "Kommentar eingetragen"')
    return `Aufklappen per Mausklick, Fokus im Feld, Feld x unverschoben; Server: comment ${JSON.stringify(stored.rating.comment)}, state ${stored.rating.state}`
  })

  await step('US-F1.1 Kommentar nach Neuladen wiedersehen, Einklappen und Tastatur', async () => {
    await waitCapture(wc2Unit, 'Konkrete Erfassungsfelder nach Direktnavigation')
    await waitExpression(`${toggleExpression(odorFreeQuality)}?.getAttribute('aria-expanded')==='true'&&document.querySelector(${JSON.stringify(commentFieldSelector(odorFreeQuality))})?.value===${JSON.stringify(commentText)}`, 'Bereich nach Neuladen ausgeklappt mit gespeichertem Text')
    await click(toggleExpression(odorFreeQuality), 'Kommentar einklappen')
    await waitExpression(`${toggleExpression(odorFreeQuality)}?.getAttribute('aria-expanded')==='false'&&!document.querySelector(${JSON.stringify(commentFieldSelector(odorFreeQuality))})`, 'Bereich eingeklappt')
    const collapsed = await evaluate(`(()=>{const toggle=${toggleExpression(odorFreeQuality)};return {focus:document.activeElement===toggle,text:toggle.textContent.trim(),name:toggle.getAttribute('aria-label')}})()`)
    await require(collapsed.focus && collapsed.text === 'Kommentar eingetragen' && collapsed.name === `Kommentar zu ${odorFreeQuality}, Kommentar eingetragen`,
      `Einklappen laesst den Fokus am Schalter und nennt den Status in Worten: ${JSON.stringify(collapsed)}`)
    await pressEnter()
    await waitExpression(`${toggleExpression(odorFreeQuality)}?.getAttribute('aria-expanded')==='true'&&${focusOnField(odorFreeQuality)}&&document.querySelector(${JSON.stringify(commentFieldSelector(odorFreeQuality))})?.value===${JSON.stringify(commentText)}`, 'Enter klappt auf, Fokus im Feld, Text erhalten')
    return 'Bereich nach Neuladen ausgeklappt mit Text; Einklappen: Fokus am Schalter, Status in Worten; Enter klappt wieder auf und fokussiert das Feld'
  })

  await step('US-F1.1 Fehlerpfad: Kommentar zu lang zeigt Feldfehler, Fokus im Feld, nichts gespeichert', async () => {
    await waitCapture(wc2Unit, 'Konkrete Erfassungsfelder nach Direktnavigation')
    const writesBefore = checkEntryWriteRequests.length
    await click(toggleExpression(visuallyCleanQuality), 'Kommentar zu sichtrein aufklappen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))})&&${focusOnField(visuallyCleanQuality)}`, 'Kommentarfeld offen und fokussiert')
    // Das Textfeld begrenzt die Eingabe auf 500 Zeichen (maxlength); die Pruefung der Seite wird mit entferntem Attribut ausgeloest.
    const limit = await evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))});const before=field.getAttribute('maxlength');field.removeAttribute('maxlength');return before})()`)
    await require(limit === '500', `Textfeld muss auf 500 Zeichen begrenzt sein: ${limit}`)
    await fill(commentFieldSelector(visuallyCleanQuality), 'x'.repeat(501))
    await leaveField()
    await waitExpression(`document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))})?.getAttribute('aria-invalid')==='true'&&${focusOnField(visuallyCleanQuality)}`, 'Feldfehler und Fokus im Kommentarfeld')
    const state = await evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))});const error=field.closest('.check-capture__rating-comment').querySelector('.check-capture__error');return {message:error?.textContent.trim(),describedBy:field.getAttribute('aria-describedby')?.split(' ').includes(error?.id),errorAbove:Boolean(error)&&Boolean(error.compareDocumentPosition(field)&Node.DOCUMENT_POSITION_FOLLOWING),length:field.value.length}})()`)
    const writes = checkEntryWriteRequests.slice(writesBefore).filter((entry) => entry.path.includes(checkId) && entry.path.endsWith(`/ratings/${encodeURIComponent(visuallyCleanQuality)}/comment`))
    const stored = await serverRating(wc2Unit, visuallyCleanQuality)
    await require(state.message === 'Höchstens 500 Zeichen.' && state.describedBy && state.errorAbove && state.length === 501 && writes.length === 0 && !stored.rating?.comment,
      `Fehler am Feld oberhalb, Text bleibt, nichts gesendet oder gespeichert: ${JSON.stringify({ state, writes, stored })}`)
    // Aufraeumen: den zu langen Text entfernen, damit der naechste Schritt ohne Verwerfungsabfrage (beforeunload) navigiert.
    await evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))});field.focus();field.select()})()`)
    await pressKey('Delete', 'Delete', 46)
    await waitExpression(`document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))})?.value===''&&document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))})?.getAttribute('aria-invalid')!=='true'`, 'Fehler verschwindet, sobald der Text geaendert wird')
    return `Feldfehler ${JSON.stringify(state.message)} oberhalb des Felds, Fokus im Feld, Text (501 Zeichen) bleibt; kein Schreibrequest, Server ohne Kommentar`
  })

  await step('US-F1.1 Wechsel bewertet, nicht bewertet, bewertet erhaelt den Text', async () => {
    await waitCapture(wc2Unit, 'Konkrete Erfassungsfelder nach Direktnavigation')
    await click(toggleExpression(completeQuality), 'Kommentar zu vollstaendig aufklappen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(commentFieldSelector(completeQuality))})&&${focusOnField(completeQuality)}`, 'Kommentarfeld offen und fokussiert')
    await fill(commentFieldSelector(completeQuality), commentText)
    const writesBefore = checkEntryWriteRequests.length
    await leaveField()
    await waitForWrite(writesBefore, completeQuality)
    await waitServerRating(wc2Unit, completeQuality, (rating) => rating.comment === commentText, 'Kommentar als bewertete Zeile gespeichert')
    await click(modeButtonExpression(completeQuality, 'nicht bewertet'), 'vollstaendig auf nicht bewertet setzen')
    await waitExpression(`document.querySelector(${JSON.stringify(reasonFieldSelector(completeQuality))})?.value===${JSON.stringify(commentText)}&&!${toggleExpression(completeQuality)}&&!document.querySelector(${JSON.stringify(commentFieldSelector(completeQuality))})`, 'Text steht als Begruendung im Feld, Kommentarschalter entfaellt')
    const notRated = await waitServerRating(wc2Unit, completeQuality, (rating) => rating.state === 'REASONED' && rating.reasonLevel === 'RATING', 'Server fuehrt die Zeile als nicht bewertet')
    await require(notRated.rating.reason === commentText && notRated.rating.comment === commentText && notRated.rating.value === null,
      `Nicht bewertet: Text als Begruendung, kein Wert: ${JSON.stringify(notRated)}`)
    await click(modeButtonExpression(completeQuality, 'bewertet'), 'vollstaendig wieder auf bewertet setzen')
    await waitExpression(`${toggleExpression(completeQuality)}?.getAttribute('aria-expanded')==='true'&&document.querySelector(${JSON.stringify(commentFieldSelector(completeQuality))})?.value===${JSON.stringify(commentText)}&&!document.querySelector(${JSON.stringify(reasonFieldSelector(completeQuality))})&&!document.querySelector(${JSON.stringify(`${rowSelector(completeQuality)} .check-capture__rating-input input`)})?.disabled&&document.querySelector(${JSON.stringify(`${rowSelector(completeQuality)} .check-capture__rating-input input`)})?.value===''`, 'Text steht als Kommentar im aufgeklappten Bereich, Feld x leer und bedienbar')
    const back = await waitServerRating(wc2Unit, completeQuality, (rating) => rating.state === 'MISSING' && rating.reasonLevel === null && rating.comment === commentText, 'Server fuehrt die Zeile wieder als bewertet mit Kommentar')
    await require(back.rating.reason === null && back.rating.value === null && back.rating.comment === commentText,
      `Bewertet: Kommentar bleibt, kein Wert, keine Begruendung: ${JSON.stringify(back)}`)
    return 'Text bleibt in beiden Richtungen; Server: REASONED/RATING mit Begruendung, danach MISSING mit Kommentar'
  })

  await step('US-F1.1 Zusammenfassung zeigt Kommentare nur fuer bewertete Zeilen', async () => {
    // Vorbereitung ueber die Oberflaeche: WC 10 geruchsfrei wird begruendet nicht bewertet; sein Text darf nicht bei den Kommentaren stehen.
    await waitCapture(wc10Unit, 'Konkrete Erfassungsfelder von WC 10')
    const writesBefore = checkEntryWriteRequests.length
    await click(modeButtonExpression(odorFreeQuality, 'nicht bewertet'), 'WC 10 geruchsfrei auf nicht bewertet setzen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(reasonFieldSelector(odorFreeQuality))})`, 'Begruendungsfeld sichtbar')
    await fill(reasonFieldSelector(odorFreeQuality), notRatedText)
    await leaveField()
    await waitForWrite(writesBefore, odorFreeQuality)
    await waitServerRating(wc10Unit, odorFreeQuality, (rating) => rating.state === 'REASONED' && rating.reason === notRatedText, 'Begruendung von WC 10 gespeichert')
    const path = summaryPath(checkId)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('.check-summary__comments h2')`, 'Zusammenfassung mit Kommentarabschnitt')
    const summary = await evaluate(`(()=>{const section=document.querySelector('.check-summary__comments');const heading=section.querySelector('h2');return {heading:heading.textContent.trim(),labelled:section.getAttribute('aria-labelledby')===heading.id,entries:[...section.querySelectorAll('li')].map(item=>item.textContent.trim()),notRatedParagraph:[...document.querySelectorAll('.check-summary__content p')].some(p=>p.textContent.trim()==='1 Zeile wurde begründet nicht bewertet.'),text:document.querySelector('.check-summary__comments').textContent}})()`)
    await require(summary.heading === 'Kommentare (2)' && summary.labelled
      && JSON.stringify(summary.entries) === JSON.stringify([`${wc2Unit} / ${captureType} / ${odorFreeQuality}: ${commentText}`, `${wc2Unit} / ${captureType} / ${completeQuality}: ${commentText}`])
      && !summary.text.includes(notRatedText) && summary.notRatedParagraph,
    `Kommentare nur fuer bewertete Zeilen, begruendet nicht bewertete Zeile zaehlt separat: ${JSON.stringify(summary)}`)
    // Gegenkontrolle: eine Pruefung ohne Kommentar zeigt keinen Abschnitt und keinen Zaehler 0.
    const emptyPath = summaryPath(CAPTURE_IDS.layoutError)
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(emptyPath)}&&!!document.querySelector('.check-summary__missing')`, 'Zusammenfassung einer Pruefung ohne Kommentare')
    await require(await evaluate(`!document.querySelector('.check-summary__comments')&&!document.body.textContent.includes('Kommentare (')`), 'Ohne Kommentare darf es keinen Abschnitt und keinen Zaehler geben')
    return `${JSON.stringify(summary.heading)} mit zwei Eintraegen in Strukturreihenfolge; Text der nicht bewerteten Zeile fehlt dort; Pruefung ohne Kommentar zeigt keinen Abschnitt`
  })

  await step('US-F1.1 Kommentarbereich bei 320 px ohne Seitenscroll', async () => {
    await waitCapture(wc2Unit, 'Konkrete Erfassungsfelder nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!!${toggleExpression(visuallyCleanQuality)}`, 'Schaltflaeche bei 320 px sichtbar')
      await click(toggleExpression(visuallyCleanQuality), 'Kommentar zu sichtrein bei 320 px aufklappen')
      await waitExpression(`!!document.querySelector(${JSON.stringify(commentFieldSelector(visuallyCleanQuality))})&&document.documentElement.scrollWidth<=innerWidth`, 'Kommentarbereich bei 320 px ohne Seitenscroll')
      const state = await evaluate(`(()=>{const row=document.querySelector(${JSON.stringify(rowSelector(visuallyCleanQuality))});const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};const panel=row.querySelector('.check-capture__rating-comment');const field=panel.querySelector('textarea');const label=panel.querySelector('label');const hint=panel.querySelector('.check-capture__hint');const toggle=row.querySelector('.check-capture__comment-toggle');const name=row.querySelector('.check-capture__rating-heading label');return {width:innerWidth,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,row:rect(row),toggle:rect(toggle),label:rect(label),hint:rect(hint),field:rect(field),panel:rect(panel),nameHeight:name.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(name).lineHeight)}})()`)
      const inside = [state.toggle, state.label, state.hint, state.field, state.panel].every((rect) => rect.x >= 0 && rect.right <= state.clientWidth)
      await require(state.width === 320 && state.scrollWidth <= state.width && inside && state.toggle.height >= 24 && state.field.width >= state.row.width - 2
        && state.label.bottom <= state.field.top && state.hint.bottom <= state.field.top && state.nameHeight <= state.lineHeight * 1.15,
      `320 px: Schaltflaeche, Label, Hinweis und Feld im Viewport, Feld in voller Zeilenbreite, Name einzeilig: ${JSON.stringify(state)}`)
      return `320 px ohne Seitenscroll; Feldbreite ${Math.round(state.field.width)} von ${Math.round(state.row.width)} px, Schaltflaeche ${Math.round(state.toggle.height)} px hoch`
    } finally { await restoreWindowViewport() }
  })
}

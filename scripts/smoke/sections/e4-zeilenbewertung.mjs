import { captureType, odorFreeQuality, wc2Unit } from '../dataset.mjs'

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, send, fill, click, require, pressKey, pressEnter,
    restoreWindowViewport, until, CAPTURE_IDS, checkEntryWriteRequests } = ctx
  const quality = odorFreeQuality
  const capturePath = (key) => `/my-clients/Erfassung/checks/${encodeURIComponent(CAPTURE_IDS[key])}/units/${encodeURIComponent(wc2Unit)}/items/${captureType}`
  const captureApi = (key) => `/api/clients/Erfassung/checks/${encodeURIComponent(CAPTURE_IDS[key])}`
  const rowSelector = `.check-capture__rating[data-quality="${quality}"]`
  const ratingInputSelector = `${rowSelector} .check-capture__rating-input input`
  const reasonInputSelector = `${rowSelector} .check-capture__rating-reason textarea`
  const commentInputSelector = `${rowSelector} .check-capture__rating-comment textarea`
  const reasonErrorSelector = `${rowSelector} .check-capture__rating-reason .check-capture__error`
  const evaluatedButtonExpression = `([...document.querySelector(${JSON.stringify(rowSelector)})?.querySelectorAll('button')??[]].find(button=>button.textContent.trim()==='bewertet'))`
  const notEvaluatedButtonExpression = `([...document.querySelector(${JSON.stringify(rowSelector)})?.querySelectorAll('button')??[]].find(button=>button.textContent.trim()==='nicht bewertet'))`
  const waitCapture = async (key, label) => {
    const path = capturePath(key)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector(${JSON.stringify(rowSelector)})`, label)
  }
  const serverRating = async (key) => evaluate(`fetch(${JSON.stringify(captureApi(key))},{cache:'no-store'}).then(async response=>({status:response.status,detail:response.ok?await response.json():null})).then(({status,detail})=>({status,rating:detail?.units.find(unit=>unit.name==='${wc2Unit}')?.items.find(item=>item.checkElementType==='${captureType}')?.ratings.find(rating=>rating.qualityElementType===${JSON.stringify(quality)})}))`)
  const waitServerRating = async (key, predicate, label) => {
    await until(() => evaluate(`fetch(${JSON.stringify(captureApi(key))},{cache:'no-store'}).then(async response=>{if(!response.ok)return false;const detail=await response.json();const rating=detail.units.find(unit=>unit.name==='${wc2Unit}')?.items.find(item=>item.checkElementType==='${captureType}')?.ratings.find(entry=>entry.qualityElementType===${JSON.stringify(quality)});return Boolean(rating)&&(${predicate})})`), label, 15000)
    return serverRating(key)
  }
  const waitForWrite = async (key, fromIndex, suffix) => {
    const pathPart = CAPTURE_IDS[key]
    const expectedPath = `/ratings/${encodeURIComponent(quality)}${suffix}`
    const started = Date.now()
    while (Date.now() - started < 10000) {
      const request = checkEntryWriteRequests.slice(fromIndex).find((entry) => entry.path.includes(pathPart) && entry.path.endsWith(expectedPath) && entry.status !== undefined)
      if (request) return request
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    const requests = checkEntryWriteRequests.slice(fromIndex).filter((entry) => entry.path.includes(pathPart))
    throw new Error(`Schreibantwort ${expectedPath} fuer ${key} fehlt: ${JSON.stringify(requests)}`)
  }
  const focusState = () => evaluate(`(()=>{const target=${notEvaluatedButtonExpression};return {active:document.activeElement===target,activeElement:document.activeElement?.outerHTML?.slice(0,180),pressed:target?.getAttribute('aria-pressed')}})()`)
  const reasonErrorState = () => evaluate(`(()=>{const row=document.querySelector(${JSON.stringify(rowSelector)});const error=row.querySelector('.check-capture__rating-reason .check-capture__error');const input=row.querySelector('.check-capture__rating-reason textarea');return {message:error?.textContent.trim(),input:input?.outerHTML,active:document.activeElement===input}})()`)

  // Phase 3 direkt nach US-4.33; US-4.30a nutzt sechs eigene Pruefungen, die jeweils nur ihre benannte Interaktion enthalten.
  // Folgezustand: nichtBewertet, allesOk und bewertetZurueck wurden serverseitig geaendert; error/layout/focus bleiben leer.
  // Vor erneutem Abschnittslauf die Datenbasis frisch einspielen; danach folgt der US-4.30b Abschnitt.
  await step('US-4.30a Zeile begründet nicht bewertet speichern und nach Neuladen behalten', async () => {
    await waitCapture('nichtBewertet', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const writesBefore = checkEntryWriteRequests.length
    await click(notEvaluatedButtonExpression, 'geruchsfrei auf nicht bewertet setzen')
      await waitExpression(`${notEvaluatedButtonExpression}?.getAttribute('aria-pressed')==='true'&&document.querySelector(${JSON.stringify(ratingInputSelector)})?.disabled&&document.querySelector(${JSON.stringify(ratingInputSelector)})?.value===''&&!!document.querySelector(${JSON.stringify(reasonInputSelector)})`, 'Nicht bewertet, leeres deaktiviertes Feld und Begründung')
    await fill(reasonInputSelector, 'Baustelle, Wiederverschmutzung')
    await click('document.querySelector("#capture-quantity")', 'Begründungsfeld verlassen und speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Gespeicherter Status nach Zeilenbegruendung')
    const write = await waitForWrite('nichtBewertet', writesBefore, '/comment')
    const stored = await serverRating('nichtBewertet')
    await require(write.status === 200 && stored.status === 200 && stored.rating?.state === 'REASONED'
      && stored.rating.reason === 'Baustelle, Wiederverschmutzung' && stored.rating.reasonLevel === 'RATING',
    `Backend-API bestaetigt nicht die Zeilenbegruendung: ${JSON.stringify({ write: write.status, stored })}`)
    const path = capturePath('nichtBewertet')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&${notEvaluatedButtonExpression}?.getAttribute('aria-pressed')==='true'&&document.querySelector(${JSON.stringify(reasonInputSelector)})?.value==='Baustelle, Wiederverschmutzung'`, 'Gespeicherte Auswahl und Begruendung nach Neuladen')
    return 'API: REASONED, RATING und Begruendung bestaetigt; nicht bewertet bleibt nach Neuladen aktiv'
  })

  await step('US-4.30a Leere Zeilenbegründung zeigt Feldfehler und speichert nichts', async () => {
    await waitCapture('begruendungLeer', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const writesBefore = checkEntryWriteRequests.length
    await click(notEvaluatedButtonExpression, 'geruchsfrei auf nicht bewertet setzen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(reasonInputSelector)})`, 'Begruendungsfeld der Zeile sichtbar')
    await fill(reasonInputSelector, '   ')
    await click('document.querySelector("#capture-quantity")', 'Leere Begründung verlassen')
    try {
      await waitExpression(`document.querySelector(${JSON.stringify(reasonInputSelector)})?.getAttribute('aria-invalid')==='true'&&!!document.querySelector(${JSON.stringify(reasonErrorSelector)})?.textContent.trim()`, 'Inline-Fehler am Begruendungsfeld')
    } catch (error) {
      throw new Error(`${error.message}; Feldzustand ${JSON.stringify(await reasonErrorState())}`)
    }
    const stored = await serverRating('begruendungLeer')
    const requests = checkEntryWriteRequests.slice(writesBefore).filter((entry) => entry.path.includes(CAPTURE_IDS.begruendungLeer))
    const errorState = await reasonErrorState()
    await require(stored.status === 200 && stored.rating?.state !== 'REASONED' && requests.length === 0,
      `Leere Begruendung wurde gespeichert oder API-Zustand ist unerwartet: ${JSON.stringify({ stored, requests, errorState })}`)
    return `Inline-Fehler ${JSON.stringify(errorState.message)} am Begruendungsfeld; kein Schreibrequest und API-Zeile nicht REASONED`
  })

  await step('US-4.30a Alles ok setzt eine bewertete Zeile auf die Menge', async () => {
    await waitCapture('allesOk', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const writesBefore = checkEntryWriteRequests.length
    await require(await evaluate(`document.querySelector('#capture-quantity')?.value==='3'`), 'Vorbelegte Menge 3 fehlt')
    await click(`document.querySelector(${JSON.stringify(`${rowSelector} .check-capture__everything-ok`)})`, 'Alles ok für geruchsfrei ausführen')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&document.querySelector(${JSON.stringify(ratingInputSelector)})?.value==='3'`, 'Alles-ok-Wert und Speicherstatus')
    const write = await waitForWrite('allesOk', writesBefore, '')
    const stored = await serverRating('allesOk')
    await require(write.status === 200 && stored.status === 200 && stored.rating?.value === 3 && stored.rating?.state === 'RATED',
      `Alles ok wurde nicht als bewerteter Wert 3 gespeichert: ${JSON.stringify({ write: write.status, stored })}`)
    return 'geruchsfrei bleibt bewertet; Browser-API bestaetigt Wert 3'
  })

  await step('US-4.30a Begründete Zeile zurück auf bewertet setzen', async () => {
    await waitCapture('bewertetZurueck', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const writesBefore = checkEntryWriteRequests.length
    await click(notEvaluatedButtonExpression, 'geruchsfrei auf nicht bewertet setzen')
    await fill(reasonInputSelector, 'Baustelle, Wiederverschmutzung')
    await click('document.querySelector("#capture-quantity")', 'Begruendung speichern')
    const savedReason = await waitForWrite('bewertetZurueck', writesBefore, '/comment')
    await require(savedReason.status === 200, `Zeilenbegruendung vor dem Wechsel wurde nicht gespeichert: ${JSON.stringify(savedReason)}`)
    const reasonedState = await waitServerRating('bewertetZurueck', `rating.state==='REASONED'&&rating.reason==='Baustelle, Wiederverschmutzung'&&rating.reasonLevel==='RATING'`, 'Backend hat Zeilenbegruendung vor dem Zuruecksetzen bestaetigt')
    await require(reasonedState.rating?.state === 'REASONED', `Vorbedingung fuer Zuruecksetzen nicht persistiert: ${JSON.stringify(reasonedState)}`)
    const clearWriteIndex = checkEntryWriteRequests.length
    await click(evaluatedButtonExpression, 'geruchsfrei wieder auf bewertet setzen')
    const write = await waitForWrite('bewertetZurueck', clearWriteIndex, '/comment')
    await require(write.status === 200, `Wechsel auf bewertet wurde nicht gespeichert: ${JSON.stringify(write)}`)
    const stored = await waitServerRating('bewertetZurueck', `rating.state!=='REASONED'&&rating.reason===null&&rating.value===null&&rating.comment==='Baustelle, Wiederverschmutzung'`, 'Backend hat Zuruecksetzen bestaetigt: Text bleibt als Kommentar')
    await waitExpression(`${evaluatedButtonExpression}?.getAttribute('aria-pressed')==='true'&&!!document.querySelector(${JSON.stringify(ratingInputSelector)})&&!document.querySelector(${JSON.stringify(ratingInputSelector)})?.disabled&&document.querySelector(${JSON.stringify(ratingInputSelector)})?.value===''&&!document.querySelector(${JSON.stringify(reasonInputSelector)})&&document.querySelector(${JSON.stringify(commentInputSelector)})?.value==='Baustelle, Wiederverschmutzung'`, 'Leeres bedienbares Feld, Text bleibt als Kommentar im aufgeklappten Bereich')
    await require(write.status === 200 && stored.status === 200 && stored.rating?.state !== 'REASONED'
      && stored.rating?.reason === null && stored.rating?.value === null && stored.rating?.comment === 'Baustelle, Wiederverschmutzung',
    `Zuruecksetzen hat den Text nicht als Kommentar behalten (AC9): ${JSON.stringify({ write: write.status, stored })}`)
    return 'Text bleibt als Kommentar: API-Zeile ist nicht REASONED, ohne Wert, mit Kommentar; Kommentarbereich ausgeklappt'
  })

  await step('US-4.30a Zeilenbedienung bei 320 px ohne Seitenscroll', async () => {
    await waitCapture('layoutNichtBewertet', 'Konkrete Erfassungsfelder nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(notEvaluatedButtonExpression, 'geruchsfrei bei 320 px auf nicht bewertet setzen')
      await waitExpression(`innerWidth===320&&!!document.querySelector(${JSON.stringify(reasonInputSelector)})&&document.documentElement.scrollWidth<=innerWidth`, 'Begruendung und gesamte Zeile bei 320 px ohne Seitenscroll')
      const state = await evaluate(`(()=>{const row=document.querySelector(${JSON.stringify(rowSelector)});const name=row.querySelector('label');const input=row.querySelector('.check-capture__rating-input input');const controls=row.querySelector('.check-capture__rating-controls');const reason=row.querySelector('.check-capture__rating-reason textarea');const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {width:innerWidth,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,name:name.textContent.trim(),nameRect:rect(name),inputRect:rect(input),controlsRect:rect(controls),reasonRect:rect(reason),lineHeight:parseFloat(getComputedStyle(name).lineHeight),buttons:[...row.querySelectorAll('button')].map(button=>({text:button.textContent.trim(),rect:rect(button)}))}})()`)
      await require(state.width === 320 && state.scrollWidth <= state.width && state.name === quality
        && state.nameRect.bottom <= state.inputRect.top && state.nameRect.height <= state.lineHeight * 1.15
        && [state.nameRect, state.inputRect, state.controlsRect, state.reasonRect, ...state.buttons.map((button) => button.rect)].every((rect) => rect.x >= 0 && rect.right <= state.clientWidth),
      `Zeilenbedienung passt nicht vollstaendig in 320 px oder der Name bricht um: ${JSON.stringify(state)}`)
      return `320 px ohne Seitenscroll; Zeilenname einzeilig oberhalb, Umschalter, Feld und Begruendung im Viewport: ${JSON.stringify(state)}`
    } finally { await restoreWindowViewport() }
  })

  await step('US-4.30a Fokus bleibt auf dem Umschalter und Tastaturbedienung funktioniert', async () => {
    await waitCapture('fokusNichtBewertet', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const toggle = notEvaluatedButtonExpression
    await click(toggle, 'geruchsfrei mit echtem Mausereignis auf nicht bewertet setzen')
    await waitExpression(`${toggle}?.getAttribute('aria-pressed')==='true'`, 'Nicht bewertet aktiv nach Mausklick')
    const focus = await focusState()
    await require(focus.active && focus.pressed === 'true', `Fokus bleibt auf dem Umschalter nach dem Klick; ermittelt: ${JSON.stringify(focus)}`)

    await click(evaluatedButtonExpression, 'Bewertet-Umschalter fuer Tastaturbedienung fokussieren')
    await pressKey('Tab', 'Tab', 9)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 })
    await waitExpression(`${toggle}?.getAttribute('aria-pressed')==='true'`, 'Leertaste aktiviert nicht bewertet per Tastatur')
    await click(evaluatedButtonExpression, 'Bewertet-Umschalter fuer Enter-Bedienung fokussieren')
    await pressKey('Tab', 'Tab', 9)
    await pressEnter()
    await waitExpression(`${toggle}?.getAttribute('aria-pressed')==='true'`, 'Enter aktiviert nicht bewertet per Tastatur')
    return 'Mausklick behaelt echten Fokus; Enter und Leertaste wechseln den Zeilenzustand'
  })

  // Datenbasis: begruendungLeer bleibt serverseitig unveraendert. Beide Schritte enden auf der Uebersicht.
  await step('UX1 E8 Übersicht fragt bei leerer Zeilenbegründung nach und bleibt auf Wunsch hier', async () => {
    await waitCapture('begruendungLeer', 'Konkrete Erfassungsfelder für den Verwerfungsdialog')
    await click(notEvaluatedButtonExpression, 'geruchsfrei auf nicht bewertet setzen')
    await waitExpression(`${notEvaluatedButtonExpression}?.getAttribute('aria-pressed')==='true'&&!!document.querySelector(${JSON.stringify(reasonInputSelector)})`, 'Nicht bewertet und leeres Begründungsfeld')
    const capturePathBefore = await evaluate('location.pathname')
    await click(`document.querySelector('.check-capture__overview-link')`, 'Übersicht bei leerer Begründung öffnen')
    await waitExpression(`document.querySelector('dialog[open]')?.textContent.includes('Ihre Angaben zu ${odorFreeQuality} sind noch nicht vollständig: eine Begründung fehlt.')&&document.activeElement===document.querySelector('dialog[open] button:not(:disabled)')`, 'Dialogtext zum Prüfmerkmal und Fokus auf der sicheren Aktion')
    const dialog = await evaluate(`(()=>{const dialog=document.querySelector('dialog[open]');return {open:dialog?.open===true,text:dialog?.textContent.trim(),safe:dialog?.querySelector('button')?.textContent.trim(),active:document.activeElement?.textContent?.trim()}})()`)
    await require(dialog.open, `Dialog muss mit dialog[open] sichtbar sein: ${JSON.stringify(dialog)}`)
    await require(dialog.text.includes(odorFreeQuality), `Dialog muss das betroffene Prüfmerkmal nennen: ${JSON.stringify(dialog)}`)
    await require(dialog.safe === 'Auf der Seite bleiben' && dialog.active === 'Auf der Seite bleiben', `Sichere Aktion muss benannt und fokussiert sein: ${JSON.stringify(dialog)}`)
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Auf der Seite bleiben')`, 'Auf der Seite bleiben')
    await waitExpression(`!document.querySelector('dialog[open]')&&location.pathname===${JSON.stringify(capturePath('begruendungLeer'))}`, 'Dialog geschlossen und Erfassungsadresse unverändert')
    const focus = await evaluate(`(()=>({overview:document.activeElement===document.querySelector('.check-capture__overview-link'),input:document.activeElement===document.querySelector(${JSON.stringify(reasonInputSelector)})}))()`)
    await require(focus.overview || focus.input, `Fokus muss zum Auslöser oder Begründungsfeld zurückkehren: ${JSON.stringify(focus)}`)
    await require(await evaluate(`location.pathname===${JSON.stringify(capturePath('begruendungLeer'))}`), `Adresse hat sich beim Bleiben geändert: ${capturePathBefore}`)
    await click(evaluatedButtonExpression, 'geruchsfrei nach dem Abbruch wieder als bewertet markieren')
    await waitExpression(`${evaluatedButtonExpression}?.getAttribute('aria-pressed')==='true'&&!document.querySelector('dialog[open]')`, 'Abgebrochene lokale Auswahl zurückgesetzt')
    return 'Dialog nennt geruchsfrei; sichere Aktion fokussiert; Abbrechen bleibt auf Erfassung und gibt Fokus zurück; lokaler Zustand zurückgesetzt'
  })

  await step('UX1 E8 Angaben zur leeren Zeilenbegründung verwerfen, ohne Serveränderung', async () => {
    await waitCapture('nichtBewertetFokus', 'Konkrete Erfassungsfelder der unabhängigen Prüfung')
    await click(notEvaluatedButtonExpression, 'geruchsfrei erneut auf nicht bewertet setzen')
    await waitExpression(`${notEvaluatedButtonExpression}?.getAttribute('aria-pressed')==='true'&&!!document.querySelector(${JSON.stringify(reasonInputSelector)})`, 'Nicht bewertet und leeres Begründungsfeld vor dem Verwerfen')
    const writesBefore = checkEntryWriteRequests.length
    await click(`document.querySelector('.check-capture__overview-link')`, 'Übersicht erneut öffnen')
    await waitExpression(`document.querySelector('dialog[open]')?.textContent.includes('${odorFreeQuality}')`, 'Verwerfungsdialog für geruchsfrei geöffnet')
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Angaben verwerfen')`, 'Angaben verwerfen')
    const overviewPath = `/my-clients/Erfassung/checks/${encodeURIComponent(CAPTURE_IDS.nichtBewertetFokus)}`
    await waitExpression(`location.pathname===${JSON.stringify(overviewPath)}&&!!document.querySelector('.check-overview__units')`, 'Prüfungsübersicht nach dem Verwerfen geladen')
    const stored = await until(() => evaluate(`fetch(${JSON.stringify(captureApi('nichtBewertetFokus'))},{cache:'no-store'}).then(async response=>{if(!response.ok)return false;const detail=await response.json();const item=detail.units.find(unit=>unit.name==='${wc2Unit}')?.items.find(entry=>entry.checkElementType==='${captureType}');const rating=item?.ratings.find(entry=>entry.qualityElementType===${JSON.stringify(quality)});return Boolean(item)&&item.reason===null&&rating?.reason===null&&rating?.value===null})`), 'Serverzustand ohne Zeilenbegründung und Wert', 10000)
    const writes = checkEntryWriteRequests.slice(writesBefore).filter((entry) => entry.path.includes(CAPTURE_IDS.nichtBewertetFokus))
    await require(stored === true, `Verworfene Begründung oder Wert wurde serverseitig gespeichert: ${JSON.stringify(await serverRating('nichtBewertetFokus'))}`)
    await require(writes.length === 0, `Beim Verwerfen darf kein Schreibrequest gesendet werden: ${JSON.stringify(writes)}`)
    await require(await evaluate(`location.pathname===${JSON.stringify(overviewPath)}`), `Adresse muss nach Verwerfen die Übersicht sein: ${await evaluate('location.pathname')}`)
    return 'Übersicht erreicht; API bestätigt weiterhin leere, nicht begründete geruchsfrei-Zeile; kein Schreibrequest'
  })
}

import { captureType, completeQuality, odorFreeQuality, visuallyCleanQuality, wc10Unit, wc2Unit } from '../dataset.mjs'

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, send, restoreWindowViewport, apiSession,
    fill, click, clickText, require, until, CAPTURE_IDS, checkEntryWriteRequests } = ctx
  const capturePath = (key) => `/my-clients/Erfassung/checks/${encodeURIComponent(CAPTURE_IDS[key])}/units/${encodeURIComponent(wc2Unit)}/items/${captureType}`
  const waitCapture = async (key, label) => {
    const path = capturePath(key)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, label)
  }
  const setNetworkOffline = async (offline) => {
    await send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    await evaluate(`Object.defineProperty(navigator,'onLine',{configurable:true,value:${!offline}});window.dispatchEvent(new Event(${JSON.stringify(offline ? 'offline' : 'online')}))`)
    await waitExpression(`navigator.onLine===${!offline}`, `Browser meldet Netz ${offline ? 'offline' : 'online'}`)
  }
  const ratingLayout = async (expectedWidth, label) => {
    await waitExpression(`innerWidth===${expectedWidth}&&document.querySelectorAll('.check-capture__rating label').length===3&&document.querySelectorAll('.check-capture__rating-input input').length===3`, `${label}: alle Zeilenfelder geladen`)
    const rows = await evaluate(`([...document.querySelectorAll('.check-capture__rating')].map(row=>{const name=row.querySelector('label');const input=row.querySelector('.check-capture__rating-input input');const n=name.getBoundingClientRect();const i=input.getBoundingClientRect();return {name:name.textContent.trim(),nameRect:{x:n.x,y:n.y,width:n.width,height:n.height,bottom:n.bottom},inputRect:{x:i.x,y:i.y,width:i.width,height:i.height,top:i.top},lineHeight:parseFloat(getComputedStyle(name).lineHeight)}}))`)
    await require(rows.every((row) => [visuallyCleanQuality, odorFreeQuality, completeQuality].includes(row.name) && row.nameRect.bottom <= row.inputRect.top && row.nameRect.height <= row.lineHeight * 1.15),
      `${label}: Name jeder Zeile muss oberhalb des Felds auf höchstens einer Textzeile stehen: ${JSON.stringify(rows)}`)
    return rows
  }

  // Phase 3: direkt nach US-4.12 bis US-4.16. Nutzt vier eigene offene Prüfungen aus der Datenbasis.
  // Folgezustand: layout enthält nur den Fehlerwert aus dem Feldtest; toast hat sichtrein=1; offline bleibt lokal im Browserprofil.
  // Vor jedem erneuten Abschnittslauf Datenbasis basis frisch einspielen; ohne --only ueberspringt step() die Datenbasis-Schritte.
  await step('US-4.31 Name oberhalb des Felds bei 320 px', async () => {
    await waitCapture('layout', 'Konkrete Erfassungsfelder nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false })
    try {
      const rows = await ratingLayout(320, '320 px')
      return `Alle ${rows.length} Namen enden oberhalb ihres Felds bei 320 px und bleiben jeweils einzeilig`
    } finally { await restoreWindowViewport() }
  })

  await step('US-4.31 Name oberhalb des Felds bei 200 % Zoom', async () => {
    await waitCapture('layout', 'Konkrete Erfassungsfelder nach Direktnavigation')
    // 640 CSS-px emulieren bei DPR 2 als 200-%-Zoom-Annäherung; kein echter Browser-Zoom.
    await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 900, deviceScaleFactor: 2, mobile: false })
    try {
      const rows = await ratingLayout(640, '640 CSS-px bei deviceScaleFactor 2')
      return `640 CSS-px/DPR 2: alle ${rows.length} Namen enden oberhalb ihres Felds und bleiben jeweils einzeilig`
    } finally { await restoreWindowViewport() }
  })

  await step('US-4.31 Toast erscheint erst nach erfolgreicher Speicherantwort', async () => {
    const path = capturePath('toast')
    const delayedFetch = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const nativeFetch=window.fetch.bind(window);window.__us431FetchStarted=false;window.__us431DelayWaiting=false;window.fetch=(input,init)=>{const url=String(input&&input.url?input.url:input);const method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();if(method==='PUT'&&url.includes(${JSON.stringify(CAPTURE_IDS.toast)})&&url.endsWith('/ratings/${odorFreeQuality}')){window.__us431FetchStarted=true;window.__us431DelayWaiting=true;return new Promise(resolve=>setTimeout(resolve,2000)).then(()=>{window.__us431DelayWaiting=false;return nativeFetch(input,init)}).then(response=>{window.__us431ResponseAt=performance.now();return response})}return nativeFetch(input,init)}})()` })
    try {
      await waitCapture('toast', 'Konkretes Toast-Erfassungsfeld nach Direktnavigation')
      await send('Emulation.setDeviceMetricsOverride', { width: 900, height: 800, deviceScaleFactor: 1, mobile: false })
      const before = checkEntryWriteRequests.length
      await fill('#capture-rating-0', '1')
      await click(`document.querySelector('#capture-quantity')`, 'Bewertungsfeld verlassen und Speichern auslösen')
      await waitExpression(`window.__us431FetchStarted===true&&window.__us431DelayWaiting===true&&!document.querySelector('.check-capture__toast')`, 'Zwei-Sekunden-Verzögerung läuft und noch kein Toast sichtbar')
      await require(!checkEntryWriteRequests.slice(before).some((entry) => entry.path.includes(CAPTURE_IDS.toast) && entry.path.endsWith(`/ratings/${odorFreeQuality}`)),
        `Speicheranfrage wurde vor Ende der erzwungenen Verzögerung gesendet: ${JSON.stringify(checkEntryWriteRequests.slice(before))}`)
      await until(() => checkEntryWriteRequests.some((entry) => entry.path.includes(CAPTURE_IDS.toast) && entry.path.endsWith(`/ratings/${odorFreeQuality}`)), 'Verzögerte PUT-Anfrage nach zwei Sekunden abgesendet', 5000)
      await waitExpression(`window.__us431ResponseAt!==undefined`, 'Verzögerte Speicherantwort ist im Browser eingetroffen', 5000)
      await waitExpression(`document.querySelector('.check-capture__toast')!==null`, 'Toast nach Speicherantwort sichtbar', 3000)
      const response = checkEntryWriteRequests.findLast((entry) => entry.path.includes(CAPTURE_IDS.toast) && entry.path.endsWith(`/ratings/${odorFreeQuality}`))
      const toast = await evaluate(`(()=>{const e=document.querySelector('.check-capture__toast');const r=e?.getBoundingClientRect();return e&&r?{text:e.innerText.trim(),rect:{right:r.right,top:r.top,width:r.width,height:r.height},viewport:{width:document.documentElement.clientWidth,height:innerHeight},responseAt:window.__us431ResponseAt,observedAt:performance.now()}:null})()`)
      await require(response?.status === 200, `Speicherantwort war nicht 200 vor Toast-Erscheinen: ${JSON.stringify({status:response?.status,toast})}`)
      await require(toast && toast.responseAt <= toast.observedAt && toast.text === '' && toast.rect.right >= toast.viewport.width - 24 && toast.rect.top <= 24,
        `Toast ist nicht textlos am rechten oberen Sichtbereichsrand: ${JSON.stringify(toast)}`)
      await waitExpression(`!document.querySelector('.check-capture__toast')`, 'Toast spätestens drei Sekunden nach Antwort verschwunden', 3000)
      return 'PUT 200 nach erzwungener 2-s-Antwortverzögerung; vorher kein Toast, danach textlos rechts oben sichtbar und innerhalb 3 s verschwunden'
    } finally {
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: delayedFetch.identifier }).catch(() => undefined)
      await restoreWindowViewport()
    }
  })

  await step('US-4.31 Offline kein Toast, lokaler Hinweis oberhalb des Felds', async () => {
    await waitCapture('offline', 'Konkretes Erfassungsfeld für Offline-Prüfung')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false })
    try {
      await setNetworkOffline(true)
      await fill('#capture-rating-0', '1')
      await click(`document.querySelector('#capture-quantity')`, 'Bewertungsfeld offline verlassen')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.includes('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.')`, 'Offline-Speicherstatus erscheint')
      await waitExpression(`document.querySelector('.check-capture__quantity-local-hint')?.textContent.trim()==='nur auf diesem Gerät gespeichert'`, 'Lokaler Mengenhinweis nach Offline-Speichern')
      const state = await evaluate(`(()=>{const hint=document.querySelector('.check-capture__quantity-local-hint');const field=document.querySelector('#capture-rating-0');const row=field.closest('.check-capture__rating');const h=hint.getBoundingClientRect();const f=field.getBoundingClientRect();return {hint:hint.textContent.trim(),hintRect:{x:h.x,y:h.y,bottom:h.bottom,width:h.width},fieldRect:{top:f.top},rowWidth:row.getBoundingClientRect().width,toast:!!document.querySelector('.check-capture__toast')}})()`)
      await require(state.hint === 'nur auf diesem Gerät gespeichert', `Unerwarteter Offlinehinweis: ${JSON.stringify(state)}`)
      await require(!state.toast && state.hintRect.bottom <= state.fieldRect.top && state.hintRect.width >= state.rowWidth / 2,
        `Offlinehinweis muss ohne Toast mindestens halb so breit wie die Bewertungszeile oberhalb des Felds stehen: ${JSON.stringify(state)}`)
      return `Offline: kein Toast; lokaler Mengenhinweis ${state.hintRect.width.toFixed(1)} px breit bei ${state.rowWidth.toFixed(1)} px Zeilenbreite und oberhalb des Bewertungsfelds`
    } finally {
      await setNetworkOffline(false)
      await restoreWindowViewport()
    }
  })

  await step('US-4.31 Fehler und Feld bei 300 px Sichtbereich gleichzeitig sichtbar', async () => {
    const path = capturePath('layoutError')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-rating-0')&&!!document.querySelector('#capture-quantity')`, 'Konkrete Erfassungsfelder nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 300, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&innerHeight===300`, '320 px breiter und 300 px hoher Sichtbereich')
      await fill('#capture-rating-0', '4')
      await click(`document.querySelector('#capture-quantity')`, 'Wert über der Menge verlassen')
      await waitExpression(`!!document.querySelector('#capture-rating-error-0')?.textContent.trim()&&document.querySelector('#capture-rating-0')?.getAttribute('aria-invalid')==='true'&&document.activeElement===document.querySelector('#capture-rating-0')`, 'Mengenfehler am Bewertungsfeld, Fokus nach der Serverablehnung auf dem Feld')
      const state = await evaluate(`(()=>{const field=document.querySelector('#capture-rating-0');const error=document.querySelector('#capture-rating-error-0');const f=field.getBoundingClientRect();const e=error.getBoundingClientRect();return {message:error.textContent.trim(),field:{top:f.top,bottom:f.bottom},error:{top:e.top,bottom:e.bottom},viewport:{width:innerWidth,height:innerHeight},focus:document.activeElement===field}})()`)
      await require(state.message.length > 0 && state.field.top >= 0 && state.field.bottom <= state.viewport.height && state.error.top >= 0 && state.error.bottom <= state.viewport.height && state.focus,
        `Feld und Fehlermeldung muessen bei 300 px gleichzeitig vollstaendig sichtbar sein: ${JSON.stringify(state)}`)
      return `Feld ${state.field.top.toFixed(1)}–${state.field.bottom.toFixed(1)} px, Fehler ${state.error.top.toFixed(1)}–${state.error.bottom.toFixed(1)} px im 300-px-Sichtbereich; Fokus bleibt am Feld`
    } finally { await restoreWindowViewport() }
  })
  await step('US-4.31 Desktop: Feld und Knöpfe einer Bewertung in einer Zeile, Name nah am Feld', async () => {
    await waitCapture('layout', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const row = await evaluate(`(()=>{const r=document.querySelector('.check-capture__rating');const name=r.querySelector('label').getBoundingClientRect();const input=r.querySelector('.check-capture__rating-input input').getBoundingClientRect();const buttons=[...r.querySelectorAll('.check-capture__rating-mode button,.check-capture__everything-ok')].map(b=>{const x=b.getBoundingClientRect();return {top:x.top,bottom:x.bottom}});return {width:innerWidth,gap:input.top-name.bottom,toggleGap:r.querySelector('.check-capture__comment-toggle').getBoundingClientRect().top-Math.max(...buttons.map(b=>b.bottom)),below:r.getBoundingClientRect().bottom-r.querySelector('.check-capture__comment-toggle').getBoundingClientRect().bottom,input:{top:input.top,bottom:input.bottom,width:input.width},buttons}})()`)
    await require(row.buttons.length === 3 && row.buttons.every((button) => button.top < row.input.bottom && button.bottom > row.input.top),
      `Feld und drei Knöpfe müssen bei ${row.width} px in einer Zeile stehen: ${JSON.stringify(row)}`)
    await require(row.gap >= 0 && row.gap <= 16, `Name muss höchstens 16 px über dem Feld enden: ${row.gap}`)
    // US-F1.1: Letztes Element der Zeile ist die Schaltfläche "Kommentar"; zwischen Knöpfen und Schaltfläche liegt nur die reservierte Fehlerzeile.
    await require(row.toggleGap >= 0 && row.toggleGap <= 40, `Zwischen den Knöpfen und der Kommentar-Schaltfläche darf höchstens die reservierte Fehlerzeile (40 px) liegen: ${row.toggleGap}`)
    await require(row.below >= 0 && row.below <= 16, `Unter der Kommentar-Schaltfläche darf höchstens der Zeilenabstand (16 px) liegen: ${row.below}`)
    return `Feld ${row.input.width.toFixed(0)} px breit, drei Knöpfe in derselben Zeile, Abstand Name-Feld ${row.gap.toFixed(1)} px (höchstens 16 px), zwischen Knöpfen und Kommentar-Schaltfläche ${row.toggleGap.toFixed(1)} px einschließlich reservierter Fehlerzeile (höchstens 40 px), darunter ${row.below.toFixed(1)} px (höchstens 16 px)`
  })
  await step('US-4.31 Begründungsfeld des Prüfmerkmals nur nach Aktivieren sichtbar', async () => {
    await waitCapture('layout', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const visible = `(()=>{const f=document.querySelector('#capture-reason-field');return !!f&&f.getBoundingClientRect().height>0&&getComputedStyle(f).display!=='none'})()`
    await require(!(await evaluate(visible)), 'Begründungsfeld ist ohne Aktivierung sichtbar')
    await click(`document.querySelector('#capture-item-not-rated')`, 'Prüfmerkmal nicht bewerten aktivieren')
    await waitExpression(visible, 'Begründungsfeld nach Aktivierung sichtbar')
    const ratingsVisible = `(()=>{const r=document.querySelector('.check-capture__ratings');return !!r&&r.getBoundingClientRect().height>0&&getComputedStyle(r).display!=='none'})()`
    await require(await evaluate(`document.querySelector('#capture-item-not-rated').getAttribute('aria-pressed')==='true'`), 'Umschalter ist nach dem Klick nicht gedrückt')
    await require(!(await evaluate(ratingsVisible)), 'Bereich Bewertungen ist bei aktivierter Begründung noch sichtbar')
    await click(`document.querySelector('#capture-item-not-rated')`, 'Prüfmerkmal nicht bewerten wieder abwählen')
    await waitExpression(`!(${visible})`, 'Begründungsfeld nach Abwählen wieder ausgeblendet')
    await waitExpression(ratingsVisible, 'Bereich Bewertungen nach Abwählen wieder sichtbar')
    return 'Begründungsfeld ausgeblendet, nach Klick sichtbar und Bewertungen ausgeblendet (Umschalter gedrückt), nach erneutem Klick umgekehrt'
  })
  await step('US-4.31 Desktop: "Als Nächstes" als Link rechts auf Höhe von "Übersicht"', async () => {
    await waitCapture('layout', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const bar = await evaluate(`(()=>{const top=document.querySelector('.check-capture__topbar');const links=[...top.querySelectorAll('a')];const overview=links.find(a=>a.textContent.trim()==='Übersicht')?.getBoundingClientRect();const next=top.querySelector('a.check-capture__next-link');const n=next?.getBoundingClientRect();return {nextText:next?.textContent.trim()??'',href:next?.getAttribute('href')??'',overview:overview&&{top:overview.top,bottom:overview.bottom,left:overview.left},next:n&&{top:n.top,bottom:n.bottom,left:n.left,right:n.right},width:innerWidth,graueWeiter:[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Weiter').length}})()`)
    await require(bar.nextText.startsWith('Als Nächstes:') && bar.href.includes('/units/') && bar.overview && bar.next, `Link "Als Nächstes" oder "Übersicht" fehlt: ${JSON.stringify(bar)}`)
    await require(bar.next.top < bar.overview.bottom && bar.next.bottom > bar.overview.top && bar.next.left > bar.overview.left, `Link muss rechts neben "Übersicht" in derselben Zeile stehen: ${JSON.stringify(bar)}`)
    await require(bar.graueWeiter === 0, `Es darf keinen normalen Knopf "Weiter" mehr geben: ${bar.graueWeiter}`)
    return `${bar.nextText} steht rechts auf Höhe von "Übersicht"; kein grauer Weiter-Knopf`
  })
  await step('US-4.31 Erledigte Bewertung grün gerahmt, offene nicht', async () => {
    // Nutzt die Prüfung toast: Der Toast-Schritt hat dort genau eine Bewertung gespeichert (Folgezustand dieses Abschnitts).
    await waitCapture('toast', 'Konkrete Erfassungsfelder der Prüfung toast')
    const rows = await evaluate(`[...document.querySelectorAll('.check-capture__rating')].map(row=>{const input=row.querySelector('.check-capture__rating-input input');const s=getComputedStyle(input);return {name:row.querySelector('label').textContent.trim(),rated:row.classList.contains('check-capture__rating--rated'),width:s.borderTopWidth,color:s.borderTopColor,shadow:s.boxShadow,hidden:row.querySelector('.visually-hidden')?.textContent.trim()??''}})`)
    const done = rows.filter((row) => row.rated)
    const rated = done[0]
    const open = rows.filter((row) => !row.rated)
    await require(done.length === 1 && rated.width === '1px' && rated.color === 'rgb(23, 105, 47)' && /rgb\(23, 105, 47\) 0px 0px 0px 2px inset/.test(rated.shadow) && rated.hidden === 'Bewertet', `Gespeicherte Bewertung braucht gruenen Rahmen (1 px Rand plus 2 px Innenschatten = 3 px, ohne Hoehenaenderung) und den Text Bewertet: ${JSON.stringify(rows)}`)
    await require(open.length === 2 && open.every((row) => row.width === '1px' && row.shadow === 'none' && row.hidden === ''), `Offene Bewertungen dürfen keinen grünen Rahmen haben: ${JSON.stringify(rows)}`)
    return `${rated.name} (gespeichert) mit grünem 3-px-Rahmen (Rand plus Innenschatten) und Text Bewertet, die zwei offenen Zeilen ohne Rahmen`
  })
  await step('US-4.31 Desktop: Mengenfeld rechts auf Höhe der Überschrift, daneben nur die Einheit', async () => {
    await waitCapture('layout', 'Konkrete Erfassungsfelder nach Direktnavigation')
    const r = await evaluate(`(()=>{const h=document.querySelector('h1').getBoundingClientRect();const f=document.querySelector('#capture-quantity').getBoundingClientRect();const unit=document.querySelector('.check-capture__unit');const u=unit?.getBoundingClientRect();const label=document.querySelector('label[for="capture-quantity"]').getBoundingClientRect();const bodyText=document.querySelector('.check-capture__body').innerText;return {width:innerWidth,heading:{top:h.top,bottom:h.bottom,left:h.left},field:{top:f.top,bottom:f.bottom,left:f.left,width:f.width},unitText:unit?.textContent.trim()??'',unit:u&&{left:u.left},labelPx:label.width*label.height,mengeSichtbar:bodyText.includes('Menge (')}})()`)
    await require(r.field.top < r.heading.bottom && r.field.bottom > r.heading.top && r.field.left > r.heading.left + 200, `Mengenfeld muss rechts in der Zeile der Überschrift stehen: ${JSON.stringify(r)}`)
    await require(r.unitText === 'Stück' && r.unit && r.unit.left >= r.field.left + r.field.width, `Einheit muss rechts neben dem Feld stehen: ${JSON.stringify(r)}`)
    await require(r.labelPx <= 1 && !r.mengeSichtbar, `Beschriftung "Menge (Stück)" darf nicht sichtbar sein: ${JSON.stringify(r)}`)
    return `Feld ${r.field.width.toFixed(0)} px breit rechts neben der Überschrift, Einheit "${r.unitText}" daneben, keine sichtbare Beschriftung`
  })
  await step('US-4.31 Desktop: "Zurück: ..." links, "Übersicht" in der Mitte, kein Zurück-Knopf unten', async () => {
    const path = capturePath('layout').replace(`/units/${encodeURIComponent(wc2Unit)}/`, `/units/${encodeURIComponent(wc10Unit)}/`)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('.check-capture__prev-link')`, 'Zweites Prüfobjekt mit Zurück-Link')
    const r = await evaluate(`(()=>{const top=document.querySelector('.check-capture__topbar');const box=top.getBoundingClientRect();const p=top.querySelector('.check-capture__prev-link');const o=top.querySelector('.check-capture__overview-link');const pr=p.getBoundingClientRect();const or=o.getBoundingClientRect();return {prevText:p.textContent.trim(),overviewText:o.textContent.trim(),prev:{top:pr.top,bottom:pr.bottom,left:pr.left,right:pr.right},overview:{top:or.top,bottom:or.bottom,left:or.left,right:or.right},bar:{left:box.left,right:box.right},zurueckKnoepfe:[...document.querySelectorAll('button')].filter(b=>b.textContent.trim()==='Zurück').length}})()`)
    const center = (r.overview.left + r.overview.right) / 2
    const barCenter = (r.bar.left + r.bar.right) / 2
    await require(r.prevText.startsWith('Zurück:') && r.overviewText === 'Übersicht' && r.prev.right <= r.overview.left && r.prev.top < r.overview.bottom && r.prev.bottom > r.overview.top, `Zurück muss links von Übersicht in derselben Zeile stehen: ${JSON.stringify(r)}`)
    await require(Math.abs(center - barCenter) <= 24, `Übersicht muss in der Mitte der Zeile stehen: Mitte ${center.toFixed(0)} px, Zeilenmitte ${barCenter.toFixed(0)} px`)
    await require(r.zurueckKnoepfe === 0, `Es darf keinen Zurück-Knopf unten mehr geben: ${r.zurueckKnoepfe}`)
    return `${r.prevText} links, Übersicht mittig (Abweichung ${Math.abs(center - barCenter).toFixed(1)} px), kein Zurück-Knopf`
  })
  await step('US-4.31 Hauptaktion unter den Bewertungen: volle Breite und Abstand (Knopf und Link)', async () => {
    // Letztes Prüfmerkmal (WC 10): dort ist die Hauptaktion ein Link ("Weiter zur Zusammenfassung"), ein <a> ist ohne display inline und ignorierte Breite und Abstand.
    const path = capturePath('layout').replace(`/units/${encodeURIComponent(wc2Unit)}/`, `/units/${encodeURIComponent(wc10Unit)}/`)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('.check-capture__primary')`, 'Letztes Prüfmerkmal mit Hauptaktion')
    const r = await evaluate(`(()=>{const p=document.querySelector('.check-capture__primary');const pr=p.getBoundingClientRect();const rows=[...document.querySelectorAll('.check-capture__rating')];const last=rows[rows.length-1].getBoundingClientRect();const body=document.querySelector('.check-capture__body').getBoundingClientRect();return {tag:p.tagName,text:p.textContent.trim(),width:pr.width,bodyWidth:body.width,gap:pr.top-last.bottom,underline:getComputedStyle(p).textDecorationLine}})()`)
    await require(r.width >= r.bodyWidth - 2 && r.gap >= 12 && r.underline === 'none', `Hauptaktion muss die volle Breite haben, mindestens 12 px Abstand zu den Bewertungen und ohne Unterstreichung: ${JSON.stringify(r)}`)
    return `${r.tag} "${r.text}": ${r.width.toFixed(0)} von ${r.bodyWidth.toFixed(0)} px breit, ${r.gap.toFixed(0)} px Abstand zu den Bewertungen, nicht unterstrichen`
  })
  await step('US-4.31 Letztes Prüfmerkmal: oben rechts "Zur Zusammenfassung", bei "nicht bewerten" kein Link darunter', async () => {
    const path = capturePath('layout').replace(`/units/${encodeURIComponent(wc2Unit)}/`, `/units/${encodeURIComponent(wc10Unit)}/`)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('a.check-capture__next-link')`, 'Letztes Prüfmerkmal mit Link oben rechts')
    const bar = await evaluate(`(()=>{const a=document.querySelector('a.check-capture__next-link');const o=document.querySelector('.check-capture__overview-link').getBoundingClientRect();const r=a.getBoundingClientRect();return {text:a.textContent.trim(),href:a.getAttribute('href'),rightOfOverview:r.left>o.right,sameRow:r.top<o.bottom&&r.bottom>o.top}})()`)
    await require(bar.text === 'Zur Zusammenfassung' && bar.href.endsWith('/summary') && bar.rightOfOverview && bar.sameRow, `Link oben rechts fehlt oder steht falsch: ${JSON.stringify(bar)}`)
    await require(await evaluate(`!!document.querySelector('a.check-capture__primary')`), 'Ohne Umschalter muss die Hauptaktion unter den Bewertungen da sein')
    await click(`document.querySelector('#capture-item-not-rated')`, 'Prüfmerkmal nicht bewerten aktivieren')
    await waitExpression(`document.querySelector('#capture-item-not-rated')?.getAttribute('aria-pressed')==='true'&&!document.querySelector('.check-capture__primary')&&!!document.querySelector('a.check-capture__next-link')`, 'Bei aktivem Umschalter keine Hauptaktion unten, Link oben bleibt')
    await click(`document.querySelector('#capture-item-not-rated')`, 'Umschalter wieder abwählen')
    await waitExpression(`document.querySelector('#capture-item-not-rated')?.getAttribute('aria-pressed')==='false'&&!!document.querySelector('a.check-capture__primary')`, 'Hauptaktion nach Abwählen wieder da')
    return 'Link "Zur Zusammenfassung" rechts neben Übersicht; bei aktivem Umschalter keine Hauptaktion unten, nach Abwählen wieder da'
  })

  // Datenbasis: layout ist vor diesem Schritt leer. Der Schritt speichert eine Bewertung und eine Zeilenbegründung;
  // vor einem erneuten Lauf diesen Schritt daher mit frisch eingespielter Datenbasis basis ausführen.
  await step('US-4.31 Rest erfüllt ohne Zahl und ohne begründet nicht bewertete Zeile', async () => {
    await waitCapture('layout', 'Prüfmerkmal mit drei Qualitätsmerkmalen für Rest erfüllt')
    await fill(`[data-quality="${odorFreeQuality}"] input`, '1')
    await click(`document.querySelector('#capture-quantity')`, 'Erste Bewertung speichern')
    await until(() => evaluate(`fetch(${JSON.stringify(`/api/clients/Erfassung/checks/${CAPTURE_IDS.layout}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}').ratings.some(r=>r.qualityElementType==='${odorFreeQuality}'&&r.value===1))`), 'Erste Bewertung ist auf dem Server gespeichert')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Erste Bewertung ist lokal als gespeichert angezeigt')
    await clickText(`[data-quality="${visuallyCleanQuality}"] button[aria-pressed="false"]`, 'nicht bewertet', 'sichtrein begründet nicht bewerten')
    await waitExpression(`document.querySelector('[data-quality="${visuallyCleanQuality}"] button[aria-pressed="true"]')?.getAttribute('aria-label')==='${visuallyCleanQuality}: nicht bewertet'`, 'Zeilenmodus nicht bewertet ist aktiv')
    await waitExpression(`!!document.querySelector('[data-quality="${visuallyCleanQuality}"] textarea')`, 'Begründungsfeld der Zeile sichtbar')
    await fill(`[data-quality="${visuallyCleanQuality}"] textarea`, 'Nicht zugänglich')
    await waitExpression(`document.querySelector('[data-quality="${visuallyCleanQuality}"] textarea')?.value==='Nicht zugänglich'`, 'Begründung in der Zeile erfasst')
    await until(() => evaluate(`fetch(${JSON.stringify(`/api/clients/Erfassung/checks/${CAPTURE_IDS.layout}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}').ratings.some(r=>r.qualityElementType==='${odorFreeQuality}'&&r.value===1))`), 'Vor Wechsel gespeicherter Wert noch vorhanden')
    await clickText(`[data-quality="${visuallyCleanQuality}"] button[aria-pressed="true"]`, 'nicht bewertet', 'Zeilenbegründung speichern')
    await until(() => evaluate(`fetch(${JSON.stringify(`/api/clients/Erfassung/checks/${CAPTURE_IDS.layout}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}').ratings.some(r=>r.reasonLevel==='RATING'&&r.reason==='Nicht zugänglich'))`), 'Zeilenbegründung ist auf dem Server gespeichert')
    const button = await evaluate(`(()=>{const e=document.querySelector('.check-capture__primary');return e?{text:e.textContent.trim(),tag:e.tagName}:null})()`)
    await require(button?.text === 'Rest erfüllt, weiter', `Rest-Aktion muss ohne Anzahl benannt sein: ${JSON.stringify(button)}`)
    const stored = await evaluate(`fetch(${JSON.stringify(`/api/clients/Erfassung/checks/${CAPTURE_IDS.layout}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}').ratings.map(r=>({name:r.qualityElementType,value:r.value,reasonLevel:r.reasonLevel})))`)
    await require(stored.some((rating) => rating.reasonLevel === 'RATING'), `Datenbasis muss die begründet nicht bewertete Zeile enthalten: ${JSON.stringify(stored)}`)
    await require(stored.filter((rating) => rating.reasonLevel !== 'RATING' && rating.value !== null).length === 1,
      `Es muss genau eine bewertete Zeile in der Prüfung vorliegen: ${JSON.stringify(stored)}`)
    await require(stored.filter((rating) => rating.reasonLevel !== 'RATING' && rating.value === null).length === 1,
      `Es muss genau eine noch leere bewertbare Zeile vorliegen: ${JSON.stringify(stored)}`)
    return 'Rest erfüllt ohne Zählung; zwei Zeilen gespeichert, davon eine begründet nicht bewertet; eine bewertbare Zeile leer'
  })

  await step('US-4.35 Meldungswechsel verschiebt keine Erfassungsfelder', async () => {
    // US-F1.3: Jede in einer Pruefung eingetragene Menge wird zur Standardmenge (US-4.14, 4.16 und 4.31 tragen sie fuer WC 10 ein). Dieser Schritt
    // braucht WC 10 ohne Standardmenge ("Menge eintragen"): die Zeile wird per Managerkonto entfernt (leert die Standardmenge, Fachregel F1-4).
    await (await apiSession('anna')).delete(`/api/clients/Erfassung/units-under-test/${encodeURIComponent(wc10Unit)}/check-elements/${encodeURIComponent(captureType)}`, [204, 404])
    const positions = `(()=>{const entries=[];const add=(selector,e)=>{if(e){const r=e.getBoundingClientRect();entries.push({selector,top:r.top,height:r.height,text:e.textContent.trim()})}};add('#capture-quantity',document.querySelector('#capture-quantity'));add('.check-capture__quantity-local-hint',document.querySelector('.check-capture__quantity-local-hint'));for(const row of document.querySelectorAll('.check-capture__rating')){const quality=row.getAttribute('data-quality');add('.heading:'+quality,row.querySelector('.check-capture__rating-heading'));add('.hint:'+quality,row.querySelector('.check-capture__local-hint'));add('.input:'+quality,row.querySelector('.check-capture__rating-input input'));add('.ok:'+quality,row.querySelector('.check-capture__everything-ok'))};add('.check-capture__primary',document.querySelector('.check-capture__primary'));return entries})()`
    const assertStable = async (before, current, label) => {
      const beforeBySelector = new Map(before.map((entry)=>[entry.selector,entry.top]))
      const currentBySelector = new Map(current.map((entry)=>[entry.selector,entry.top]))
      const sameKeys = beforeBySelector.size===currentBySelector.size&&[...beforeBySelector.keys()].every((key)=>currentBySelector.has(key))
      const shifts = [...beforeBySelector].filter(([key,top])=>currentBySelector.has(key)&&currentBySelector.get(key)!==top)
        .map(([selector,top])=>({selector,before:top,after:currentBySelector.get(selector)}))
      await require(sameKeys&&shifts.length===0, `${label}: Oberkantenabweichung ${JSON.stringify(shifts)}; gleiche Feldmenge: ${sameKeys}`)
    }
    const delayedFetch = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const nativeFetch=window.fetch.bind(window);window.__us435FetchStarted=false;window.__us435DelayWaiting=false;window.fetch=(input,init)=>{const url=String(input&&input.url?input.url:input);const method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();if(method==='PUT'&&url.includes(${JSON.stringify(CAPTURE_IDS.layout)})&&url.includes('/ratings')){window.__us435FetchStarted=true;window.__us435DelayWaiting=true;return new Promise(resolve=>setTimeout(resolve,2000)).then(()=>{window.__us435DelayWaiting=false;return nativeFetch(input,init)})}return nativeFetch(input,init)}})()` })
    try {
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 2800, deviceScaleFactor: 1, mobile: false })
      await waitExpression(`innerWidth===1280&&innerHeight===2800`, 'Hoher Desktop-Sichtbereich für Positionsmessung')
      await waitCapture('layout', 'Konkrete Erfassungsseite mit drei Bewertungsfeldern und Weiter')
      await evaluate(`window.scrollTo(0,0)`)
      await fill(`[data-quality="${odorFreeQuality}"] input`, '1')
      const resting = await evaluate(positions)
      const before = await evaluate(positions)
      await click(`document.querySelector('.check-capture__primary')`, 'Direkt auf Weiter nach Eingabe klicken')
      await waitExpression(`window.__us435FetchStarted&&window.__us435DelayWaiting`, 'Fetch-Verzögerung von 2 s läuft während Speichern')
      const during = await evaluate(positions)
      await assertStable(before, during, 'Während Speichern')
      await waitExpression(`!window.__us435DelayWaiting&&document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Verzögertes Speichern abgeschlossen')
      // Nach dem Speichern wechselt die Seite zum nächsten Prüfmerkmal: dort gibt es keinen Vergleich mit den Oberkanten der Vorseite.

      const errorPath = capturePath('layout').replace(`/units/${encodeURIComponent(wc2Unit)}/`, `/units/${encodeURIComponent(wc10Unit)}/`)
      await waitExpression(`location.pathname===${JSON.stringify(errorPath)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('.check-capture__primary')`, 'Weiter hat das nächste konkrete Prüfmerkmal erreicht')
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 2800, deviceScaleFactor: 1, mobile: false })
      await waitExpression(`innerWidth===1280&&innerHeight===2800`, 'Hoher Desktop-Sichtbereich für Mengenfehlervergleich')
      const beforeError = await evaluate(positions)
      await click(`document.querySelector('.check-capture__primary')`, 'Weiter ohne Menge')
      await waitExpression(`document.querySelector('#capture-quantity-error')?.textContent.trim()==='Menge eintragen'`, 'Fehlermeldung Menge eintragen erscheint')
      const duringError = await evaluate(positions)
      await assertStable(beforeError, duringError, 'Fehler Menge eintragen')
      await require(await evaluate(`document.querySelector('#capture-quantity').getAttribute('aria-describedby')==='capture-quantity-hint capture-quantity-error'`), 'Mengenfehler ist nicht mit dem Mengenfeld verknüpft')

      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 2800, deviceScaleFactor: 1, mobile: false })
      await waitExpression(`innerWidth===320&&innerHeight===2800`, '320-px-Ansicht für Fehlerreserve')
      await evaluate(`window.scrollTo(0,0)`)
      const mobileBeforeError = await evaluate(positions)
      await assertStable(mobileBeforeError, await evaluate(positions), '320-px-Ruhezustand mit Fehlerreserve')
      return `Ruhezustand/Eingabe/Speichern vorher-während-nachher: ${JSON.stringify({resting,before,during})}; Fehler Menge eintragen vorher/nachher: ${JSON.stringify({beforeError,duringError})}; bei 320 px: ${JSON.stringify(mobileBeforeError)}; alle Oberkanten unverändert`
    } finally {
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: delayedFetch.identifier }).catch(()=>undefined)
      await restoreWindowViewport()
    }
  })

  // Warteschlange der Erfassung: Alles ok wartet nicht auf die Speicherantwort. Position: letzter Schritt des Abschnitts; nutzt das
  // zweite Pruefmerkmal (WC 10) der Pruefung toast, das vorher unberuehrt ist. Folgezustand: dort sind beide ersten Bewertungen gespeichert.
  await step('US-4.31 Alles ok bei zwei Bewertungen hintereinander wird nicht ignoriert', async () => {
    const path = capturePath('toast').replace(`/units/${encodeURIComponent(wc2Unit)}/`, `/units/${encodeURIComponent(wc10Unit)}/`)
    const ratingPuts = () => checkEntryWriteRequests.filter((entry) => entry.path.includes(CAPTURE_IDS.toast) && entry.path.includes(`/units/${encodeURIComponent(wc10Unit)}/`) && entry.path.includes('/ratings/'))
    const delayed = await send('Page.addScriptToEvaluateOnNewDocument', { source: `(()=>{const nativeFetch=window.fetch.bind(window);window.fetch=(input,init)=>{const url=String(input&&input.url?input.url:input);const method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();if(method==='PUT'&&url.includes(${JSON.stringify(CAPTURE_IDS.toast)})&&url.includes('/ratings/')){return new Promise(resolve=>setTimeout(resolve,1500)).then(()=>nativeFetch(input,init))}return nativeFetch(input,init)}})()` })
    try {
      await navigateDirect(`${baseUrl}${path}`)
      await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&document.querySelectorAll('.check-capture__rating-input input').length===3&&document.querySelectorAll('.check-capture__everything-ok').length===3`, 'Zweites Prüfmerkmal der Prüfung toast mit drei Bewertungszeilen')
      const quantity = '3'
      await fill('#capture-quantity', quantity)
      const before = ratingPuts().length
      await click(`document.querySelectorAll('.check-capture__everything-ok')[0]`, 'Alles ok der ersten Bewertung (Menge ist noch nicht gespeichert)')
      await click(`document.querySelectorAll('.check-capture__everything-ok')[1]`, 'Alles ok der zweiten Bewertung sofort danach')
      await click(`document.querySelectorAll('.check-capture__everything-ok')[1]`, 'Alles ok der zweiten Bewertung noch einmal')
      const shown = await evaluate(`[...document.querySelectorAll('.check-capture__rating-input input')].map((input)=>input.value)`)
      await require(shown[0] === quantity && shown[1] === quantity && shown[2] === '', `Beide Felder müssen sofort die Menge zeigen, das dritte leer bleiben: ${JSON.stringify({ shown, quantity })}`)
      await until(() => evaluate(`fetch(${JSON.stringify(`/api/clients/Erfassung/checks/${CAPTURE_IDS.toast}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc10Unit}').items.find(i=>i.checkElementType==='${captureType}').ratings.filter(r=>r.value!==null).length===2)`), 'Beide Bewertungen sind auf dem Server gespeichert', 9000)
      const puts = ratingPuts().slice(before)
      const perQuality = Object.fromEntries(puts.map((entry) => [entry.path.split('/ratings/')[1], 0]))
      for (const entry of puts) perQuality[entry.path.split('/ratings/')[1]] += 1
      await require(Object.keys(perQuality).length === 2 && Object.values(perQuality).every((count) => count === 1), `Jede Bewertung darf genau einmal gesendet werden (zweiter Klick ergibt keinen weiteren Eintrag): ${JSON.stringify(perQuality)}`)
      return `Beide Felder zeigen sofort ${quantity}; Server hat beide gespeichert; je Bewertung genau eine Sendung: ${JSON.stringify(perQuality)}`
    } finally {
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: delayed.identifier }).catch(()=>undefined)
    }
  })

  // Abgelehnter Wert wird nach einer Mengenerhoehung erneut gesendet. Position: direkt nach dem Schritt davor, am selben Pruefmerkmal
  // (WC 10, Menge 3, Bewertungen 1 und 2 gespeichert). Folgezustand: Menge 5, dritte Bewertung 5 gespeichert.
  await step('US-4.31 Abgelehnter Wert wird nach Mengenerhöhung erneut gesendet, die Meldung verschwindet', async () => {
    const serverRatings = () => evaluate(`fetch(${JSON.stringify(`/api/clients/Erfassung/checks/${CAPTURE_IDS.toast}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>{const item=b.units.find(u=>u.name==='${wc10Unit}').items.find(i=>i.checkElementType==='${captureType}');return JSON.stringify({quantity:item.quantity,values:item.ratings.map(r=>r.value)})})`)
    await waitExpression(`!!document.querySelector('#capture-rating-2')&&document.querySelector('#capture-quantity').value==='3'`, 'Erfassungsseite mit Menge 3 und drei Bewertungszeilen')
    await fill('#capture-rating-2', '5')
    await click(`document.querySelector('#capture-quantity')`, 'Wert 5 bei Menge 3 absenden (Fokus verlassen)')
    await waitExpression(`document.querySelector('#capture-rating-error-2')?.textContent.trim()==='Höchstens 3 möglich, die Menge ist 3.'`, 'Meldung zum zu großen Wert erscheint')
    await require(await evaluate(`document.querySelector('#capture-rating-2').getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-quantity').getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-quantity-error').textContent.trim()===''`), 'Widerspruch: Bewertung rot mit Text, Menge rot ohne Text')
    const redBorder = await evaluate(`[document.querySelector('#capture-rating-2'),document.querySelector('#capture-quantity')].map((el)=>getComputedStyle(el).borderTopColor)`)
    await require(redBorder.every((color) => color === 'rgb(179, 38, 30)'), `Beide Felder müssen den roten Rand tragen: ${JSON.stringify(redBorder)}`)
    await fill('#capture-quantity', '5')
    await click(`document.querySelector('#capture-rating-0')`, 'Menge 5 absenden (Fokus verlassen)')
    await waitExpression(`(document.querySelector('#capture-rating-error-2')?.textContent.trim()??'')===''`, 'Veraltete Meldung zum Wert verschwindet')
    await until(async () => JSON.parse(await serverRatings()).quantity === 5 && JSON.parse(await serverRatings()).values[2] === 5, 'Server hat Menge 5 und Wert 5', 9000)
    const aria = await evaluate(`document.querySelector('#capture-rating-2').getAttribute('aria-invalid')`)
    await require(aria !== 'true', `Das Feld darf nicht mehr als fehlerhaft markiert sein: ${aria}`)
    await require(await evaluate(`document.querySelector('#capture-quantity').getAttribute('aria-invalid')!=='true'`), 'Auch die Menge darf nicht mehr rot sein')
    return `Server nach Mengenerhöhung: ${await serverRatings()}; Meldung entfernt, aria-invalid=${aria}`
  })
}

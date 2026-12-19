import { captureType, completeQuality, draftProfile, odorFreeQuality, profile, visuallyCleanQuality, wc10Unit, wc2Unit } from '../dataset.mjs'

export async function run(ctx) {
  const { until, step, navigateDirect, baseUrl, inspectionClientPath, waitExpression, hasNavigationLink, inspectionProfilePath, require, evaluate, send, restoreWindowViewport, loginAs, logout, structureCheckPath, checkCreateRequests, doubleClick, accounts, click, clientDeleteRequests, clickText, pressEscape, CAPTURE_IDS, fill, checkEntryWriteRequests, settle, pressKey, S, K } = ctx

  const assertBackLinkLayout = async (path, label, headingName, pageName) => {
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`!![...document.querySelectorAll('a.manager-back-link--top')].find(a=>a.textContent.trim()===${JSON.stringify(label)})&&document.querySelector('h1')?.textContent.trim()===${JSON.stringify(headingName)}`, `${pageName}: konkreter Rücklink und h1`)
    const layout = await evaluate(`(()=>{const a=[...document.querySelectorAll('a.manager-back-link--top')].find(link=>link.textContent.trim()===${JSON.stringify(label)}).getBoundingClientRect();const h=document.querySelector('h1').getBoundingClientRect();return {link:{top:a.top,left:a.left},heading:{top:h.top,left:h.left}}})()`)
    await require(layout.link.top < layout.heading.top && Math.abs(layout.link.left - layout.heading.left) <= 1,
      `${pageName}: Rücklink muss oberhalb der h1 und linksbündig stehen: ${JSON.stringify(layout)}`)
    return `Rücklink ${layout.link.top.toFixed(1)} px oberhalb der h1 bei gleicher linker Kante (${layout.link.left.toFixed(1)} px)`
  }

  // Neue UX1-Messungen lesen nur vorbereitete Inhalte aus der festen Datenbasis Klinik/Abschluss.
  // Aufruf: --only "UX1" --login anna; Folgezustand: anna auf der Seite „Neue Prüfung“, keine Daten geändert.
  await step('UX1 Rücklinks Mandantenübersicht: oben links über der h1', async () => {
    return assertBackLinkLayout('/my-clients/Abschluss', 'Meine Mandanten', 'Abschluss', 'Mandantenübersicht')
  })
  await step('UX1 Rücklinks Kategorien: oben links über der h1', async () =>
    assertBackLinkLayout('/my-clients/Abschluss/categories', 'Zur Mandantenübersicht', 'Kategorien', 'Kategorien'))
  await step('UX1 Rücklinks Prüfprofile: oben links über der h1', async () =>
    assertBackLinkLayout('/my-clients/Abschluss/profiles', 'Zur Mandantenübersicht', 'Prüfprofile', 'Prüfprofile'))
  await step('UX1 Rücklinks Prüfungsliste: oben links über der h1', async () =>
    assertBackLinkLayout('/my-clients/Abschluss/checks', 'Zur Mandantenübersicht', 'Prüfungen', 'Prüfungsliste'))
  await step('UX1 Rücklinks Neue Prüfung: oben links über der h1', async () =>
    assertBackLinkLayout('/my-clients/Abschluss/checks/new', 'Zu den Prüfungen', 'Neue Prüfung', 'Neue Prüfung'))

  await step('US-4.8 Prüfer sieht Prüfungen und nur das freigegebene Profil', async () => {
    await navigateDirect(`${baseUrl}${K.inspectionClientPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.inspectionClientPath )}&&${K.hasNavigationLink ('Prüfungen')}`, 'US-4.8 Prüfernavigation im Mandanten')
    await navigateDirect(`${baseUrl}${K.inspectionProfilePath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.inspectionProfilePath )}&&document.querySelector('h1')?.textContent.trim()==='Neue Prüfung'&&!![...document.querySelectorAll('.check-profile-card')].find(card=>card.textContent.includes('${profile}')&&card.textContent.includes('Version 1'))`, 'US-4.8 freigegebene Profilkarte')
    await require(await evaluate(`![...document.querySelectorAll('.check-profile-card')].some(card=>card.textContent.includes('${draftProfile}'))`), 'Nicht freigegebener Entwurf erscheint als Karte')
    return 'Prüfernavigation sichtbar; Standard Version 1 vorhanden; Entwurf nicht sichtbar'
  })

  await step('US-4.8 Profilkarte bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!![...document.querySelectorAll('.check-profile-card')].find(card=>card.textContent.includes('${profile}')&&card.textContent.includes('Version 1'))&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.8 Profilkarte bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Neue Prüfung hat bei 320 px Seitenscroll')
    } finally { await restoreWindowViewport() }
    return 'Freigegebenes Profil bei 320 px ohne Seitenscroll'
  })

  await step('US-4.8 Manager sieht Prüfungen, Administrator erhält keine Berechtigung', async () => {
    await loginAs('anna', 'US-4.8 Manager')
    await navigateDirect(`${baseUrl}${K.inspectionClientPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.inspectionClientPath )}&&${K.hasNavigationLink ('Prüfungen')}`, 'US-4.8 Managernavigation im Mandanten')
    await navigateDirect(`${baseUrl}${K.inspectionProfilePath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.inspectionProfilePath )}&&!![...document.querySelectorAll('.check-profile-card')].find(card=>card.textContent.includes('${profile}')&&card.textContent.includes('Version 1'))`, 'US-4.8 Manager sieht freigegebenes Profil')
    await loginAs('admin', 'US-4.8 Administrator')
    await require(!(await evaluate(K.hasNavigationLink ('Prüfungen'))), 'Administrator sieht keinen Navigationspunkt Prüfungen')
    const forbiddenPath = `${K.inspectionClientPath }/checks`
    await navigateDirect(`${baseUrl}${forbiddenPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(forbiddenPath)}&&document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`, 'US-4.8 Administrator erhält Keine Berechtigung')
    return 'Manager sieht Navigation und Profil; Administrator ohne Navigationspunkt und ohne Berechtigung'
  })


  await step('US-4.11 Prüfungsübersicht zeigt natürliche Reihenfolge und Zählwerte', async () => {
    await navigateDirect(`${baseUrl}${K.structureCheckPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.structureCheckPath )}&&document.querySelectorAll('.check-overview__unit').length===2`, 'US-4.11 konkrete Prüfungsübersicht mit Prüfobjekten')
    const names = await evaluate(`[...document.querySelectorAll('.check-overview__unit h2')].map(element=>element.textContent.trim().split(' (')[0])`)
    await require(JSON.stringify(names) === JSON.stringify([wc2Unit, wc10Unit]), `Prüfobjekte nicht natürlich sortiert: ${JSON.stringify(names)}`)
    await require(await evaluate(`!document.querySelector('.check-overview__counts')&&!document.querySelector('.check-overview__summary')&&document.querySelector('.check-overview__progress')?.textContent.includes('0 von 12 Bewertungen')`), 'Offene Prüfung zeigt keine Zählzeile/Zusammenfassung oder nicht "0 von 12 Bewertungen"')
    return 'WC 2 vor WC 10; ohne Zählzeile und Zusammenfassung; 0 von 12 Bewertungen'
  })

  await step('US-4.11 Prüfungsübersicht bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelectorAll('.check-overview__unit').length===2&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.11 Übersicht bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Prüfungsübersicht hat bei 320 px Seitenscroll')
    } finally { await restoreWindowViewport() }
    return 'Zwei Prüfobjekte bei 320 px ohne Seitenscroll'
  })


  // US-4.9/4.10 folgen US-4.8/4.11 in Phase 3 und stehen vor US-4.12 bis US-4.16.
  // Voraussetzung: frisch eingespielte Datenbasis basis; Aufruf: --only "US-4.9 " --login ben bzw. --only "US-4.10 " --login admin.
  // US-4.9 verbraucht Pruefung Beginnen: danach hat ben dort eine Pruefung; ein zweiter Lauf braucht eine frische Basis.
  // US-4.10 loescht ausschliesslich Pruefung Loeschen; beide Schritte navigieren selbst und erwarten keine vorherige Seite.
  // Folgezustand: Pruefung Beginnen bleibt mit einer offenen Pruefung bestehen; Pruefung Loeschen ist entfernt.
  const beginClientPath = '/my-clients/Pruefung%20Beginnen'

  const beginProfilePath = `${beginClientPath}/checks/new`

  const beginListPath = `${beginClientPath}/checks`

  const beginChecksApi = '/api/clients/Pruefung%20Beginnen/checks'

  const inspectionDeleteClientPath = '/clients/Pruefung%20Loeschen'

  const deleteRenamePath = `${inspectionDeleteClientPath}/rename`

  const deleteTrigger = `button[aria-label=${JSON.stringify('Mandant ‚Pruefung Loeschen‘ mit allen Daten löschen')}]`

  let startedCheckId

  await step('US-4.9 Prüfung beginnen: Doppelklick ergibt genau ein PUT', async () => {
    await navigateDirect(`${baseUrl}${beginProfilePath}`)
    const begin = `[...document.querySelectorAll('.check-profile-card button')].find(button=>button.textContent.trim()==='Mit ${profile} beginnen')`
    await waitExpression(`location.pathname===${JSON.stringify(beginProfilePath)}&&!!${begin}`, 'Konkrete Beginnen-Aktion der freigegebenen Karte')
    const before = checkCreateRequests.length
    await send('Network.emulateNetworkConditions', { offline: false, latency: 700, downloadThroughput: 500000, uploadThroughput: 500000, connectionType: 'wifi' })
    try { await doubleClick(begin, 'US-4.9 Prüfung beginnen (Doppelklick)') }
    finally { await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, connectionType: 'wifi' }).catch(() => undefined) }
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(`${beginClientPath}/checks/`)})&&!!document.querySelector('.check-overview__units')&&document.querySelector('h1')?.textContent.includes('${profile}')`, 'US-4.9 konkrete Prüfungsübersicht mit geladener Struktur')
    const overview = await evaluate(`({path:location.pathname,heading:document.querySelector('h1')?.textContent.trim(),focus:document.activeElement===document.querySelector('h1')})`)
    await require(overview.path.includes('/checks/') && overview.heading.includes('Version 1') && overview.focus, `US-4.9 Zieladresse, Profilüberschrift oder Fokus unerwartet: ${JSON.stringify(overview)}`)
    S.startedCheckId  = overview.path.split('/').at(-1)
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'US-4.9 Fokus nach Navigation auf h1')
    await require(checkCreateRequests.length === before + 1 && checkCreateRequests.at(-1)?.status === 201, `Doppelklick erwartet genau ein PUT 201, erhielt ${checkCreateRequests.length - before}/${checkCreateRequests.at(-1)?.status}`)
    const record = await evaluate(`fetch(${JSON.stringify(beginChecksApi)}, { cache: 'no-store' }).then(response=>response.json()).then(body=>body.checks.find(check=>check.check===${JSON.stringify(S.startedCheckId )}))`)
    await require(record?.state === 'OPEN' && record.releaseNumber === 1, `Prüfung hat unerwarteten Zustand oder Versionsstand: ${JSON.stringify(record)}`)
    return 'Genau ein PUT 201; Prüfung Version 1/offen; Übersicht und h1-Fokus'
  })

  await step('US-4.9 Listenumfang für Prüfer, Manager und fremden Prüfer prüfen', async () => {
    const ownList = await evaluate(`fetch(${JSON.stringify(beginChecksApi)}, { cache: 'no-store' }).then(response=>response.json())`)
    await require(ownList.checks.length === 1 && !('createdBy' in ownList.checks[0]), `Prüferliste zeigt nicht ausschließlich eigene Prüfung: ${JSON.stringify(ownList)}`)
    await navigateDirect(`${baseUrl}${beginListPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(beginListPath)}&&document.querySelector('.checks-list')?.innerText.includes('Offen')&&document.querySelector('.checks-list')?.innerText.includes('Version 1')`, 'US-4.9 sichtbare Prüferliste mit Offen und Version 1')

    await loginAs('cora', 'US-4.9 fremde Prüferin')
    const foreignList = await evaluate(`fetch(${JSON.stringify(beginChecksApi)}, { cache: 'no-store' }).then(response=>response.json())`)
    await require(foreignList.checks.length === 0, `Fremde Prüferin sieht Prüfung in Liste: ${JSON.stringify(foreignList)}`)
    const foreignPath = `${beginClientPath}/checks/${S.startedCheckId }`
    await navigateDirect(`${baseUrl}${foreignPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(foreignPath)}&&document.querySelector('[role=alert]')?.textContent.includes('Diese Prüfung existiert nicht oder ist nicht zugänglich.')`, 'Fremde Prüfungsadresse zeigt nicht zugänglich')

    await loginAs('anna', 'US-4.9 Managerin')
    const managerList = await evaluate(`fetch(${JSON.stringify(beginChecksApi)}, { cache: 'no-store' }).then(response=>response.json())`)
    await require(managerList.checks.length === 1 && managerList.checks[0].createdBy === accounts.ben.username && managerList.checks[0].state === 'OPEN' && managerList.checks[0].releaseNumber === 1, `Managerliste hat nicht Prüfung und Ersteller: ${JSON.stringify(managerList)}`)
    await navigateDirect(`${baseUrl}${beginListPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(beginListPath)}&&!!document.querySelector('.checks-list')`, 'US-4.9 Managerliste für 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelector('.checks-list')?.innerText.includes(${JSON.stringify(accounts.ben.username)})&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.9 Liste mit Ersteller bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Prüfungsliste erzeugt bei 320 px Seitenscroll')
      await waitExpression(`!!document.querySelector('.checks-list__item .checks-list__continue')`, 'US-4.9 Fortsetzen-Knopf der offenen Prüfung')
      const cardLayout = await evaluate(`(()=>{const item=document.querySelector('.checks-list__item');const rect=(e)=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom}};return {item:rect(item),symbol:rect(item.querySelector('.status-symbol')),title:rect(item.querySelector('.checks-list__title')),titleText:item.querySelector('.checks-list__title').textContent.trim(),time:rect(item.querySelector('time')),button:rect(item.querySelector('.checks-list__continue'))}})()`)
      await require(/\(Version 1\)$/.test(cardLayout.titleText), `Version steht nicht in Klammern hinter dem Prüfprofilnamen: ${JSON.stringify(cardLayout)}`)
      await require(cardLayout.item.right - cardLayout.symbol.right < 24 && cardLayout.symbol.top - cardLayout.item.top < 24 && cardLayout.symbol.left > cardLayout.title.left, `Statussymbol steht nicht rechts oben in der Karte: ${JSON.stringify(cardLayout)}`)
      await require(cardLayout.item.right - cardLayout.button.right < 24 && cardLayout.item.bottom - cardLayout.button.bottom < 24 && cardLayout.button.top >= cardLayout.time.bottom, `Fortsetzen-Knopf steht nicht rechts unten in der Karte: ${JSON.stringify(cardLayout)}`)
    } finally { await restoreWindowViewport() }
    return 'Prüfer sieht nur eigene; cora weder Liste noch Adresse; Managerin sieht Ersteller/Zustand/Version; 320 px ohne Seitenscroll'
  })


  await step('US-4.10 Mandant mit Prüfung: Abbrechen und Escape ohne Wirkung', async () => {
    await navigateDirect(`${baseUrl}${deleteRenamePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(deleteRenamePath)}&&!!document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.10 konkrete Mandantenlöschaktion')
    await click(`document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.10 Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.10 sicherer Dialogfokus')
    const description = await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`)
    await require(/(^|\D)1 Pr\u00fcfung(\D|$)/.test(description), `Dialog nennt nicht exakt „1 Prüfung“: ${description}`)
    const before = clientDeleteRequests.length
    await clickText('dialog[open] button', 'Abbrechen', 'US-4.10 Löschen abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.10 Abbruch erhält Mandant')
    await require(clientDeleteRequests.length === before, 'Abbrechen sendete Mandanten-DELETE')
    await click(`document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.10 Dialog für Escape erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'US-4.10 Escape-Dialog geöffnet')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.10 Escape erhält Mandant')
    await require(clientDeleteRequests.length === before, 'Escape sendete Mandanten-DELETE')
    return 'Mandantendialog nennt exakt 1 Prüfung; Abbrechen und Escape ohne DELETE'
  })

  await step('US-4.10 Mandant mit Prüfung löschen -> 204', async () => {
    await navigateDirect(`${baseUrl}${deleteRenamePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(deleteRenamePath)}&&!!document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.10 Löschaktion nach direkter Navigation')
    await click(`document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.10 Löschdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.10 Dialog vor Bestätigung')
    const before = clientDeleteRequests.length
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-4.10 Mandant endgültig löschen')
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes('Pruefung Loeschen'))&&document.activeElement===document.querySelector('h1')`, 'US-4.10 Mandant entfernt, Liste und h1-Fokus')
    await require(clientDeleteRequests.length === before + 1 && clientDeleteRequests.at(-1)?.status === 204, `US-4.10 erwartet ein DELETE 204, erhielt ${clientDeleteRequests.length - before}/${clientDeleteRequests.at(-1)?.status}`)
    return 'Genau ein DELETE 204; Mandant mit Prüfung entfernt, Administrator auf /clients'
  })


  // US-4.12 bis US-4.14 stehen in Phase 3 direkt nach US-4.10/4.11.
  // Voraussetzung: frisch eingespielte Datenbasis basis; Aufruf je Abschnitt: --only "US-4.12 " --login ben, --only "US-4.13 " --login ben oder --only "US-4.14 " --login ben.
  // Position: nach US-4.21/4.11 in Phase 3. Alle drei Abschnitte verändern ihre eigene feste Prüfung in Erfassung und verbrauchen sie.
  // Folgezustand: Prüfungen verändert; vor jedem erneuten Lauf basis frisch einspielen. Der Gruppenname checks-ben teilt die Anmeldung.
  const captureClientPath = '/my-clients/Erfassung'

  const captureCheckApi = (key) => `/api/clients/Erfassung/checks/${CAPTURE_IDS[key]}`

  const captureItemPath = (key, unit = wc2Unit) => `${captureClientPath}/checks/${encodeURIComponent(CAPTURE_IDS[key])}/units/${encodeURIComponent(unit)}/items/${captureType}`


  await step('US-4.12 Menge und x per Browser-API speichern und zurücklesen', async () => {
    const result = await evaluate(`(async()=>{
      const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());
      const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};
      const base=${JSON.stringify(`${captureCheckApi('api')}/units/${encodeURIComponent(wc2Unit)}/items/${captureType}`)};
      const quantity=await fetch(base+'/quantity',{method:'PUT',headers:h,body:JSON.stringify({quantity:3}),cache:'no-store'});
      const rating=await fetch(base+'/ratings/'+encodeURIComponent('${visuallyCleanQuality}'),{method:'PUT',headers:h,body:JSON.stringify({value:1.5}),cache:'no-store'});
      const stored=await fetch(${JSON.stringify(captureCheckApi('api'))},{cache:'no-store'}).then(r=>r.json());
      const item=stored.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}');
      return {quantity:quantity.status,rating:rating.status,storedQuantity:item.quantity,value:item.ratings.find(r=>r.qualityElementType==='${visuallyCleanQuality}').value,state:stored.state};
    })()`)
    await require(result.quantity===200&&result.rating===200&&result.storedQuantity===3&&result.value===1.5&&result.state==='OPEN', `US-4.12 Browser-API-Werte stimmen nicht: ${JSON.stringify(result)}`)
    return 'Browser-API PUT Menge 3 und x 1,5, GET bestätigt persistierte Werte; Prüfung offen'
  })


  await step('US-4.13 Dezimalkomma speichern und nach Neuladen behalten', async () => {
    const path = captureItemPath('dezimal')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-quantity')?.value==='3'&&!!document.querySelector('#capture-rating-0')`, 'US-4.13 konkrete Erfassungsfelder')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.value==='3'&&!document.body.innerText.includes('Standardmenge')&&document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`), 'Vorbelegte Menge 3, fehlender Standardmengen-Text oder Speicherstatus fehlt')
    await fill('#capture-rating-0', '1,5')
    await click(`document.querySelector('#capture-quantity')`, 'US-4.13 Feld verlassen und speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&document.querySelector('#capture-rating-0')?.value==='1,5'`, 'US-4.13 Bewertung gespeichert')
    // Die Warteschlange sendet im Hintergrund: vor dem Neuladen den Serverstand abwarten (der Status "Gespeichert" steht schon vorher).
    await until(() => evaluate(`fetch(${JSON.stringify(captureCheckApi('dezimal'))},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}').ratings[0]?.value===1.5)`), 'US-4.13 Bewertung 1,5 ist auf dem Server gespeichert')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-rating-0')?.value==='1,5'`, 'US-4.13 gespeicherter Wert nach Neuladen')
    const value = await evaluate(`({quantity:document.querySelector('#capture-quantity')?.value,rating:document.querySelector('#capture-rating-0')?.value,status:document.querySelector('.check-capture__status')?.textContent.trim()})`)
    await require(value.quantity === '3' && value.rating === '1,5' && value.status === 'Gespeichert', `Erfassungswerte nach Neuladen falsch: ${JSON.stringify(value)}`)
    return 'Menge 3 sichtbar; 1,5 gespeichert und nach Neuladen sichtbar; Status Gespeichert'
  })

  await step('US-4.13 Wert über Menge: Wortlaut und tatsächlicher Feldfokus', async () => {
    const path = captureItemPath('dezimal')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-rating-0')`, 'US-4.13 Erfassungsfelder vor Wertfehler')
    await fill('#capture-rating-0', '4')
    await click(`document.querySelector('#capture-quantity')`, 'US-4.13 Wertfehler auslösen')
    await waitExpression(`document.querySelector('#capture-rating-error-0')?.textContent.trim()==='Höchstens 3 möglich, die Menge ist 3.'&&document.activeElement===document.querySelector('#capture-rating-0')`, 'US-4.13 exakter Mengenfehler und Fokus auf Bewertungsfeld')
    await require(await evaluate(`document.querySelector('#capture-rating-0').getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-rating-0').getAttribute('aria-describedby').includes('capture-rating-error-0')`), 'Fehler ist nicht mit dem Bewertungsfeld verbunden')
    // Die Fehlermeldung darf die Zeile der Bewertung nicht verbreitern: Knöpfe bleiben innerhalb des Inhaltsbereichs, Meldung steht in einer Zeile unter dem Feld.
    const errorLayout = await evaluate(`(()=>{const body=document.querySelector('.check-capture__body').getBoundingClientRect();const controls=document.querySelector('#capture-rating-0').closest('.check-capture__rating-controls');const mode=controls.querySelector('.check-capture__rating-mode').getBoundingClientRect();const error=document.querySelector('#capture-rating-error-0').getBoundingClientRect();const input=document.querySelector('#capture-rating-0').getBoundingClientRect();return {modeRight:Math.round(mode.right),bodyRight:Math.round(body.right),errorBelow:error.top>=input.bottom-1,errorHeight:Math.round(error.height),scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth}})()`)
    await require(errorLayout.modeRight <= errorLayout.bodyRight && errorLayout.errorBelow && errorLayout.scrollWidth <= errorLayout.clientWidth, `Fehlermeldung verbreitert die Bewertungszeile (Knöpfe ragen über den Inhaltsbereich): ${JSON.stringify(errorLayout)}`)
    await fill('#capture-rating-0', '')
    await click(`document.querySelector('#capture-quantity')`, 'US-4.13 leeren und Rücknahme speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'US-4.13 Leeren gespeichert')
    await until(() => evaluate(`fetch(${JSON.stringify(captureCheckApi('dezimal'))},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}').ratings[0]?.value===null)`), 'US-4.13 Rücknahme ist auf dem Server gespeichert')
    await navigateDirect(`${baseUrl}${path}`)
    const stored = await evaluate(`fetch(${JSON.stringify(captureCheckApi('dezimal'))},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}'))`)
    await require(stored?.quantity === 3 && stored.ratings[0]?.value === null, 'Leeren hat die Bewertung nicht zurückgenommen oder die Menge verändert')
    return 'Exakter Inline-Fehler, Fokus am Feld; Leeren entfernt Wert, Menge bleibt 3'
  })

  await step('US-4.13 Erfassungsbildschirm bei 320 px ohne Seitenscroll', async () => {
    const path = captureItemPath('dezimal')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-rating-0')`, 'US-4.13 konkrete Erfassungsseite bei 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelector('#capture-rating-0')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.13 Erfassung bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Erfassung hat bei 320 px horizontalen Seitenscroll')
    } finally { await restoreWindowViewport() }
    return '320 px ohne horizontalen Seitenscroll'
  })


  await step('US-4.14 vorhandener Wert bleibt, übrige zwei mit einem PUT erfassen', async () => {
    const path = captureItemPath('sammelBestand')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Rest erfüllt, weiter')`, 'US-4.14 vorhandener Wert zeigt Rest erfüllt')
    const before = checkEntryWriteRequests.length
    await click(` [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rest erfüllt, weiter')`, 'US-4.14 übrige Werte per Sammelklick')
    const nextPath = captureItemPath('sammelBestand', wc10Unit)
    await waitExpression(`location.pathname===${JSON.stringify(nextPath)}&&!!document.querySelector('#capture-quantity')`, 'US-4.14 vom ersten Prüfmerkmal zum zweiten')
    await require(checkEntryWriteRequests.length === before + 1 && checkEntryWriteRequests.at(-1)?.path.endsWith('/ratings'), `Erwartet genau ein Sammel-PUT, erhalten ${checkEntryWriteRequests.length - before}`)
    const stored = await evaluate(`fetch(${JSON.stringify(captureCheckApi('sammelBestand'))},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name==='${wc2Unit}').items.find(i=>i.checkElementType==='${captureType}'))`)
    const savedValues = Object.fromEntries(stored.ratings.map((rating) => [rating.qualityElementType, rating.value]))
    await require(savedValues.sichtrein === 1 && [odorFreeQuality, completeQuality].every((name) => savedValues[name] === 3), `Sammelklick überschrieb Bestand oder ließ Felder offen: ${JSON.stringify(savedValues)}`)
    return 'Rest erfüllt; ein Sammel-PUT; vorhandener 1 bleibt, übrige Werte 3'
  })

  await step('US-4.14 typischer Fall: genau ein Klick pro Prüfmerkmal', async () => {
    const path = captureItemPath('sammelTypisch', wc10Unit)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')`, 'US-4.14 typischer Fall auf zweitem Prüfmerkmal')
    await fill('#capture-quantity', '3')
    await click(`document.querySelector('#capture-rating-0')`, 'US-4.14 Menge ohne Standard speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&document.querySelector('#capture-quantity')?.value==='3'`, 'US-4.14 Menge ohne Standard gespeichert')
    // Letztes Prüfmerkmal: seit US-4.17 steht hier der Link „Weiter zur Zusammenfassung“.
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('a.check-capture__primary')?.textContent.trim()==='Alle 3 erfüllt, weiter zur Zusammenfassung'`, 'US-4.14 typischer Sammelklick verfügbar')
    await settle()
    const before = checkEntryWriteRequests.filter((request) => request.path.endsWith('/ratings')).length
    await click(` document.querySelector('a.check-capture__primary')`, 'US-4.14 ein typischer Sammelklick')
    await waitExpression(`location.pathname.endsWith(${JSON.stringify(`${CAPTURE_IDS.sammelTypisch}/summary`)})`, 'US-4.14 nach letztem Prüfmerkmal zur Zusammenfassung')
    await settle()
    const bulkCount = checkEntryWriteRequests.filter((request) => request.path.endsWith('/ratings')).length
    await require(bulkCount === before + 1, `Typischer Fall braucht nicht genau einen Sammel-PUT: ${bulkCount - before}`)
    return 'Ein Klick auf „Weiter zur Zusammenfassung“ am letzten Prüfmerkmal und genau ein Sammel-PUT'
  })

  // US-4.15/4.16 stehen nach US-4.12 bis US-4.14 in Phase 3 und vor dem Datenbasis-Aufräumschritt.
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf je Abschnitt: --only "US-4.15 " --login ben bzw. --only "US-4.16 " --login ben.
  // Position im Volllauf: nach den bisherigen Erfassungsabschnitten. Beide Abschnitte verändern eigene Prüfungen und verbrauchen sie.
  // Folgezustand: pruefungswerte gesetzt; vor erneutem Lauf basis frisch einspielen. Der Schritt mit cora meldet sich explizit um;
  // jeder danach folgende Abschnitt bereitet sein registriertes Konto erneut vor (prepareDataSection prueft alreadyLoggedIn).
  const captureCheckUrl = (key, unit = wc2Unit) => `${captureClientPath}/checks/${encodeURIComponent(CAPTURE_IDS[key])}/units/${encodeURIComponent(unit)}/items/${captureType}`


  await step('US-4.15 Nicht bewertet ohne Begründung ablehnen, mit Begründung speichern', async () => {
    const path = captureCheckUrl('begruendung')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-item-not-rated')`, 'US-4.15 Schaltfläche Nicht bewertet')
    await click(`document.querySelector('#capture-item-not-rated')`, 'US-4.15 Nicht bewertet auswählen')
    await waitExpression(`document.querySelector('#capture-item-not-rated')?.getAttribute('aria-pressed')==='true'`, 'US-4.15 Schaltfläche meldet Nicht bewertet aktiv')
    await waitExpression(`!!document.querySelector('#capture-reason')`, 'US-4.15 Begründungsfeld eingeblendet')
    await fill('#capture-reason', '   ')
    await click(`document.querySelector('#capture-item-not-rated')`, 'US-4.15 lokale Auswahl zurücknehmen')
    await waitExpression(`document.querySelector('#capture-item-not-rated')?.getAttribute('aria-pressed')==='false'`, 'US-4.15 Schaltfläche meldet Auswahl zurückgenommen')
    await click(`document.querySelector('#capture-item-not-rated')`, 'US-4.15 Nicht bewertet erneut auswählen')
    await waitExpression(`document.querySelector('#capture-item-not-rated')?.getAttribute('aria-pressed')==='true'`, 'US-4.15 Schaltfläche erneut aktiv')
    await click(`document.querySelector('a.check-capture__next-link')`, 'US-4.15 leere Begründung über den Link Als Nächstes absenden')
    await waitExpression(`document.querySelector('#capture-reason-error')?.textContent.trim()==='Begründung eintragen.'&&document.activeElement===document.querySelector('#capture-reason')`, 'US-4.15 Pflichtmeldung und Fokus auf Begründung')
    await fill('#capture-reason', 'Tür verschlossen')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`document.body.innerText.includes('Begründet nicht bewertet: Tür verschlossen')&&document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'US-4.15 begründeter Zustand gespeichert')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.body.innerText.includes('Begründet nicht bewertet: Tür verschlossen')`, 'US-4.15 Begründung nach Neuladen')
    const summary = await evaluate(`fetch(${JSON.stringify(captureCheckApi('begruendung'))}, { cache: 'no-store' }).then(r => r.json()).then(b => ({ item: b.units.find(u => u.name === '${wc2Unit}').items.find(i => i.checkElementType === '${captureType}'), summary: b.summary }))`)
    await require(summary.item.reason === 'Tür verschlossen' && summary.item.ratings.every(r => r.state === 'REASONED') && summary.summary.reasonedItems === 1, `Begründung fehlt in der Übersichtsdatenstruktur: ${JSON.stringify(summary)}`)
    return 'Pflichtfehler mit Feldfokus; Begründung gespeichert und alle drei Merkmale begründet unbewertet'
  })

  await step('US-4.15 Eingabe 0 zeigt Feldfehler, speichert nichts; 320 px ohne Seitenscroll', async () => {
    const path = captureCheckUrl('eingabe0', wc10Unit)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')`, 'US-4.15 konkretes Mengenfeld ohne Standard')
    const writesBefore = checkEntryWriteRequests.length
    await fill('#capture-quantity', '0')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.value==='0'&&document.querySelector('#capture-quantity')?.getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-quantity-error')?.textContent.includes('Menge 0 ist nicht möglich')&&document.activeElement===document.querySelector('#capture-quantity')`), 'Eingabe 0 muss den verknüpften Feldfehler zeigen und fokussiert bleiben')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.getAttribute('aria-describedby')?.includes('capture-quantity-error')&&document.body.innerText.includes('WC 10 Erfassung nicht bewerten')&&document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`), 'Feldfehler muss auf Nichtbewerten verweisen, ohne Speichern')
    await require(checkEntryWriteRequests.length === writesBefore, `Eingabe 0 darf keine Schreibanfrage senden: ${JSON.stringify(checkEntryWriteRequests.slice(writesBefore))}`)
    await click(`document.querySelector('a.check-capture__next-link')`, 'US-4.15 Als Nächstes bei ungültiger Eingabe 0')
    await require(await evaluate(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-quantity')?.value==='0'&&document.activeElement===document.querySelector('#capture-quantity')`), 'Navigation muss bei Menge 0 mit Fokus am Feld blockiert bleiben')
    await require(checkEntryWriteRequests.length === writesBefore, `Navigation mit Menge 0 darf nichts senden: ${JSON.stringify(checkEntryWriteRequests.slice(writesBefore))}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelector('#capture-quantity')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.15 Bildschirm bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'US-4.15 hat bei 320 px Seitenscroll')
    } finally { await restoreWindowViewport() }
    return 'Eingabe 0 mit Feldfehler und Nichtbewerten-Hinweis; keine Schreibanfrage, Navigation blockiert; 320 px ohne Seitenscroll'
  })


  await step('US-4.16 Fortschritt aktualisiert und Abschlusszustand', async () => {
    const path = captureCheckUrl('fortschritt')
    const nextPath = captureCheckUrl('fortschritt', wc10Unit)
    const overviewPath = `${captureClientPath}/checks/${encodeURIComponent(CAPTURE_IDS.fortschritt)}`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('.check-capture__progress')?.textContent.includes('0 von 6 Bewertungen')`, 'US-4.16 anfänglicher Fortschritt')
    await fill('#capture-rating-0', '1')
    await click(`document.querySelector('#capture-quantity')`, 'US-4.16 einzelne Bewertung speichern')
    await waitExpression(`document.querySelector('.check-capture__progress')?.textContent.includes('1 von 6 Bewertungen')`, 'US-4.16 Fortschritt ohne Neuladen aktualisiert')
    await click(` [...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rest erfüllt, weiter')`, 'US-4.16 WC 2 übrige Bewertungen erfassen')
    await waitExpression(`location.pathname===${JSON.stringify(nextPath)}&&!!document.querySelector('#capture-quantity')`, 'US-4.16 nach WC 2 zum nächsten Prüfobjekt WC 10')
    await waitExpression(`document.querySelector('.check-capture__progress')?.textContent.includes('3 von 6 Bewertungen')`, 'Fortschritt nach vollständigem ersten Prüfmerkmal ist nicht 3 von 6')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')`, 'US-4.16 erledigtes Prüfmerkmal geladen')
    await require(await evaluate(`!document.querySelector('.check-capture__next-missing')&&![...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Nächste offene Bewertung')`), 'Knopf Nächste offene Bewertung darf es nicht mehr geben')
    await navigateDirect(`${baseUrl}${nextPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(nextPath)}&&document.activeElement===document.querySelector('h1')&&document.querySelector('#capture-quantity')&&document.querySelector('.check-capture__progress')?.textContent.includes('3 von 6 Bewertungen')`, 'US-4.16 Sprung fokussiert h1 und lädt nächste Bewertung mit Fortschritt')
    await fill('#capture-quantity', '3')
    await click(`document.querySelector('#capture-rating-0')`, 'US-4.16 Menge ohne Standard speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'US-4.16 Standardlose Menge gespeichert')
    await click(` document.querySelector('a.check-capture__primary')`, 'US-4.16 WC 10 voll bewerten')
    await waitExpression(`location.pathname.endsWith(${JSON.stringify(`${CAPTURE_IDS.fortschritt}/summary`)})`, 'US-4.16 letztes Prüfmerkmal führt zur Zusammenfassung')
    await navigateDirect(`${baseUrl}${overviewPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(overviewPath)}&&document.querySelector('.check-overview__progress')?.textContent.includes('6 von 6 Bewertungen')`, 'US-4.16 Fortschritt 6 von 6 in Übersicht')
    await waitExpression(`document.querySelector('.check-overview__all-done')?.textContent.includes('Alles bewertet')`, 'US-4.16 Alles bewertet')
    return 'Fortschritt ohne Neuladen aktualisiert; Sprung zur offenen Bewertung mit h1-Fokus; 6/6 und Alles bewertet in Übersicht'
  })

  await step('US-4.16 fremder Prüfer darf Einträge nicht schreiben', async () => {
    await loginAs('cora', 'US-4.16 fremde Prüferin')
    const itemPath = `${captureCheckApi('fremd')}/units/${encodeURIComponent(wc2Unit)}/items/${captureType}/quantity`
    const result = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(itemPath)},{method:'PUT',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({quantity:2}),cache:'no-store'});return {status:r.status,body:await r.json().catch(()=>({}))}})()`)
    await require(result.status === 404 && result.body.code === 'CHECK_NOT_FOUND', `Fremder Prüfer erhielt nicht 404 CHECK_NOT_FOUND: ${JSON.stringify(result)}`)
    return 'Direkter PUT mit Session der Prüferin cora: 404 CHECK_NOT_FOUND'
  })

  // US-4.34 folgt in runJ direkt auf US-4.16; DATA_SECTIONS stellt ben bereit.
  // Beide Schritte ändern keine Daten.
  // Folgezustand: derselbe Benutzer bleibt nach Wiederherstellung des Viewports auf '/' angemeldet;
  // spätere Abschnitte richten ihren eigenen Anmeldezustand wie zuvor ein.
  let logoAccountKey

  await step('US-4.34 Logo als Start', async () => {
    const username = await evaluate(`document.querySelector('.account-menu__trigger strong')?.textContent.trim()`)
    logoAccountKey = Object.entries(accounts).find(([, account]) => account.username === username)?.[0]
    await require(Boolean(logoAccountKey), `Angemeldetes Seed-Konto für den Logo-Test nicht gefunden: ${username}`)
    await navigateDirect(`${baseUrl}/account`)
    await waitExpression(`location.pathname==='/account'&&!!document.querySelector('.app-brand img')`, 'Konkreter Logo-Link auf Mein Konto')
    const before = await evaluate(`(() => { const link=document.querySelector('.app-brand'); const image=link?.querySelector('img'); return {href:link?.getAttribute('href'),label:link?.getAttribute('aria-label'),alt:image?.getAttribute('alt')} })()`)
    await require(before.href === '/' && before.label === 'CheckIt – zur Startseite' && before.alt === '', `Logo-Link vor Klick fehlerhaft: ${JSON.stringify(before)}`)
    await click(`document.querySelector('.app-brand')`, 'Logo als Startseite öffnen')
    await waitExpression(`location.pathname==='/'&&document.querySelector('h1')?.textContent.trim()==='Willkommen bei CheckIt'`, 'Konkrete Startseitenüberschrift nach Logo-Klick')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus auf Startseiten-h1 nach Logo-Klick')
    const state = await evaluate(`({path:location.pathname,heading:document.querySelector('h1')?.textContent.trim(),focus:document.activeElement===document.querySelector('h1')})`)
    await require(state.path === '/' && state.heading === 'Willkommen bei CheckIt' && state.focus, `Logo-Klick erreicht Startseite oder h1-Fokus nicht: ${JSON.stringify(state)}`)
    return `Logo-Link von /account auf /; Fokus=${await evaluate(`document.activeElement===document.querySelector('h1')`)}`
  })

  await step('US-4.34 Logo 320 px', async () => {
    await navigateDirect(`${baseUrl}/account`)
    await waitExpression(`location.pathname==='/account'&&!!document.querySelector('.app-brand img')&&!!document.querySelector('.account-menu__trigger')`, 'Konkretes Logo und Kontomenü auf /account')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!!document.querySelector('.app-brand img')&&!!document.querySelector('.account-menu__trigger')`, 'Logo und Kontomenü bei 320 px')
      const headerWidths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(headerWidths.scroll <= headerWidths.client && headerWidths.client <= 320, `Kopfbereich scrollt bei 320 px horizontal: ${JSON.stringify(headerWidths)}`)
      await logout('US-4.34 Login für 320 px')
      S.loggedIn = false
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('.login-logo')`, 'Konkretes Logo auf der Anmeldeseite bei 320 px')
      const login = await evaluate(`(() => { const image=document.querySelector('.login-logo'); const imageRect=image?.getBoundingClientRect(); const heading=document.querySelector('h1'); const headingRect=heading?.getBoundingClientRect(); const form=document.querySelector('form'); return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,imageName:image?.getAttribute('alt'),imageWidth:image?.getAttribute('width'),imageHeight:image?.getAttribute('height'),imageLeft:imageRect?.left,imageRenderedWidth:imageRect?.width,linked:!!image?.closest('a'),headingText:heading?.textContent.trim(),headingFocused:document.activeElement===heading,headingWidth:headingRect?.width,headingHeight:headingRect?.height,headingPosition:getComputedStyle(heading).position,headingClip:getComputedStyle(heading).clipPath,lockout:!!document.querySelector('#login-lockout'),formDescription:form?.getAttribute('aria-describedby'),submitText:form?.querySelector('button[type=submit]')?.textContent.trim()} })()`)
      await require(login.client <= 320 && login.scroll <= login.client, `Anmeldeseite scrollt bei 320 px horizontal: ${JSON.stringify(login)}`)
      await require(login.imageName === 'CheckIt' && login.imageWidth === '320' && login.imageHeight === '80' && login.imageRenderedWidth > 0 && Math.abs(login.imageLeft + login.imageRenderedWidth / 2 - login.client / 2) <= 1 && !login.linked, `Logo auf der Anmeldeseite nicht korrekt zentriert: ${JSON.stringify(login)}`)
      await require(login.headingText === 'Anmelden' && login.headingFocused && login.headingWidth <= 1 && login.headingHeight <= 1 && login.headingPosition === 'absolute' && login.headingClip === 'inset(50%)' && login.submitText === 'Anmelden', `Überschrift nicht verborgen/fokussiert oder Anmelden-Schaltfläche fehlt: ${JSON.stringify(login)}`)
      await require(!login.lockout && !login.formDescription, `Sperrhinweis oder sein aria-describedby-Bezug ist noch vorhanden: ${JSON.stringify(login)}`)
      await require(await evaluate(`document.querySelector('.login-logo')?.getBoundingClientRect().width>0&&document.querySelector('.login-logo')?.getBoundingClientRect().height>0`), 'Anmelde-Logo hat bei 320 px keine sichtbare Größe')
    } finally {
      await restoreWindowViewport()
      if (logoAccountKey && !S.loggedIn) await loginAs(logoAccountKey, 'US-4.34 Zustand wiederherstellen')
      else if (logoAccountKey) {
        await navigateDirect(`${baseUrl}/`)
        await waitExpression(`location.pathname==='/'&&!!document.querySelector('.app-account')&&!!document.querySelector('h1')`, 'Angemeldeter Benutzer auf / nach 320-px-Test')
      }
    }
    return 'Kopfbereich und Anmeldung ohne Seitenscroll bei 320 px; Login-Logo sichtbar, h1 verborgen, kein Sperrhinweis; ursprünglicher Benutzer auf /'
  })
}

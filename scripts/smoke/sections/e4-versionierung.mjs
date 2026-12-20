import { category, sinkType, wc2Unit } from '../dataset.mjs'

export async function run(ctx) {
  const { step, navigateDirect, baseUrl, allDeleteClientPath, waitExpression, allDeleteTrigger, click, evaluate, require, allDeleteName, clientDeleteRequests, pressEscape, send, restoreWindowViewport, clickText, apiSession, FREIGABE, releaseProfilePath, profileDeleteTrigger, profileReleaseRequests, doubleClick, releaseProfileListPath, profileDeleteRequests, fill, onlyPrefix, until, profileReleaseResponses, loginAs, inspectLogin, S, K } = ctx


  await step('US-4.6 Dialog nennt Inhalt und Abbruch stellt Fokus wieder her', async () => {
    await navigateDirect(`${baseUrl}${K.allDeleteClientPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.allDeleteClientPath )}&&!!document.querySelector(${JSON.stringify(K.allDeleteTrigger )})`, 'US-4.6 konkrete Mandantenloeschaktion')
    await click(`document.querySelector(${JSON.stringify(K.allDeleteTrigger )})`, 'US-4.6 Loeschdialog oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.6 sicherer Anfangsfokus')
      const dialog = await evaluate(`({title:document.querySelector('dialog[open] h2')?.textContent.trim(),description:document.querySelector('dialog[open] p')?.textContent.trim()})`)
      await require(dialog.title === `Mandant ‚${K.allDeleteName }‘ mit allen Daten löschen?`, `US-4.6 Dialogtitel falsch: ${dialog.title}`)
      const expectedDialogText = `Seine zugeordneten Manager, Prüfer und Zugehörigen verlieren den Zugriff. Endgültig entfernt werden: 2 Prüfprofile, davon 1 freigegebenes Prüfprofil, 1 Kategorie, 1 Prüfmerkmaltyp, 1 Prüfobjekt, 1 Prüfung. Das lässt sich nicht rückgängig machen.`
      await require(dialog.description === expectedDialogText, `US-4.6 Dialoginhalt weicht ab: ${dialog.description}`)
    const before = clientDeleteRequests.length
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===document.querySelector(${JSON.stringify(K.allDeleteTrigger )})`, 'US-4.6 Escape schliesst Dialog und stellt Fokus wieder her')
    await require(clientDeleteRequests.length === before, 'US-4.6 Abbrechen per Escape darf kein DELETE senden')
    return '2 Prüfprofile (1 freigegeben), 1 Kategorie, 1 Prüfmerkmaltyp und 1 Prüfobjekt; Escape ohne DELETE und Rückfokus'
  })

  await step('US-4.6 Dialog bei 320 px ohne horizontalen Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}${K.allDeleteClientPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.allDeleteClientPath )}&&!!document.querySelector(${JSON.stringify(K.allDeleteTrigger )})`, 'US-4.6 Dialogausloeser nach Direkturnavigation')
    await click(`document.querySelector(${JSON.stringify(K.allDeleteTrigger )})`, 'US-4.6 Dialog bei 320 px oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'US-4.6 Dialog sichtbar')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,dialog:document.querySelector('dialog[open]')?.getBoundingClientRect().width})`)
      await require(widths.scroll <= widths.client && widths.client <= 320 && widths.dialog <= 320, `US-4.6 Dialog erzeugt horizontalen Seitenscroll: ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('dialog[open] button', 'Abbrechen', 'US-4.6 responsiven Dialog abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')`, 'US-4.6 responsiver Abbruch')
    return '320 px ohne horizontalen Seitenscroll; Dialog bleibt bedienbar'
  })

  await step('US-4.6 Mandant mit sämtlichen Daten in einem DELETE löschen', async () => {
    await navigateDirect(`${baseUrl}${K.allDeleteClientPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.allDeleteClientPath )}&&!!document.querySelector(${JSON.stringify(K.allDeleteTrigger )})`, 'US-4.6 Loeschaktion nach Direkturnavigation')
    await click(`document.querySelector(${JSON.stringify(K.allDeleteTrigger )})`, 'US-4.6 Loeschdialog erneut oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.6 sicherer Fokus vor Bestaetigung')
    const before = clientDeleteRequests.length
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-4.6 Mandant endgueltig loeschen')
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(K.allDeleteName )}))&&document.activeElement===document.querySelector('h1')`, 'US-4.6 Mandant entfernt, Liste und h1-Fokus')
    await require(clientDeleteRequests.length === before + 1 && clientDeleteRequests.at(-1)?.status === 204, `US-4.6 erwartet genau ein DELETE 204, erhielt ${clientDeleteRequests.length - before}/${clientDeleteRequests.at(-1)?.status}`)
    const manager = await apiSession('anna')
    const myClients = await manager.get('/api/my/clients')
    const names = (myClients.clients ?? myClients).map((client) => client.name ?? client)
    await require(!names.includes(K.allDeleteName ), 'US-4.6 geloeschter Mandant bleibt im Managerzugang sichtbar')
    return 'Genau ein DELETE 204; Mandant aus Liste und Managerzugang entfernt; Fokus auf h1'
    })


  const deleteProfileClient = FREIGABE.loeschen.name

  const deleteProfilePath = (name) => K.releaseProfilePath (deleteProfileClient, name)

  await step('US-4.5 freigegebenes Profil bleibt auf derselben Seite unlöschbar', async () => {
    const name = FREIGABE.loeschen.release
    const path = deleteProfilePath(name)
    await navigateDirect(`${baseUrl}${path}`)
    const releaseAction = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!${releaseAction}&&${releaseAction}.getBoundingClientRect().width>0`, 'US-4.5 Freigabeaktion des Profils')
    await click(releaseAction, 'US-4.5 Freigabedialog oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.5 Freigabedialog mit sicherem Fokus')
    await clickText('dialog[open] button', 'Prüfprofil freigeben', 'US-4.5 Profil freigeben')
    const trigger = K.profileDeleteTrigger (name)
    await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')&&!document.querySelector(${JSON.stringify(trigger)})`, 'US-4.5 Profil nach Freigabe ohne Loeschaktion')
    const hint = await evaluate(`document.querySelector('.profile-detail__delete-hint')?.textContent.trim()??''`)
    await require(hint === 'Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.', `US-4.5 Hinweis weicht ab: ${hint}`)
    return 'Auf derselben Seite verschwindet die Löschaktion; Hinweis vollständig sichtbar'
  })


  const firstRelease = FREIGABE.erst

  const firstReleasePath = (name) => K.releaseProfilePath (firstRelease.name, name)

  await step('US-4.1 Freigabeabbrechen und Status des Entwurfs', async () => {
    const path = firstReleasePath(firstRelease.version)
    await navigateDirect(`${baseUrl}${path}`)
    const heading = `document.querySelector('.profile-release h2')`
    const trigger = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&${heading}?.textContent.trim()==='Freigabe'&&!!${trigger}&&${trigger}.getBoundingClientRect().width>0&&document.querySelector('.profile-release [role=status]')?.textContent.trim()==='Noch nicht freigegeben'`, 'US-4.1 Entwurf und konkrete Freigabeaktion')
    const before = profileReleaseRequests.length
    await click(trigger, 'US-4.1 Freigabedialog oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] h2')?.textContent.trim()===${JSON.stringify(`Prüfprofil „${firstRelease.version}“ freigeben?`)}&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.1 Dialog benennt Profil und startet sicher')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===${trigger}`, 'US-4.1 Escape stellt Fokus auf Ausloeser wieder her')
    await require(profileReleaseRequests.length === before, 'US-4.1 Escape darf keine Freigabe-Anfrage senden')
    return 'Status Noch nicht freigegeben; Dialog benannt, Escape ohne POST und mit Rückfokus'
  })

  await step('US-4.1 Doppelklick ergibt genau einen POST und Version 1', async () => {
    const name = firstRelease.version
    const path = firstReleasePath(name)
    await navigateDirect(`${baseUrl}${path}`)
    const heading = `document.querySelector('.profile-release h2')`
    const trigger = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!${trigger}&&${trigger}.getBoundingClientRect().width>0`, 'US-4.1 Freigabeaktion fuer Doppelklick')
    await click(trigger, 'US-4.1 Freigabedialog erneut oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.1 Dialog sicher fokussiert')
    const before = profileReleaseRequests.length
    await send('Network.emulateNetworkConditions', { offline: false, latency: 700, downloadThroughput: 500000, uploadThroughput: 500000, connectionType: 'wifi' })
    try { await doubleClick(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.1 Bestaetigung per Doppelklick') }
    finally { await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, connectionType: 'wifi' }).catch(() => undefined) }
    await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')`, 'US-4.1 Freigabe zeigt Version 1')
    await waitExpression(`document.activeElement===${heading}`, 'US-4.1 Fokus nach Freigabe auf Ueberschrift')
    await require(profileReleaseRequests.length === before + 1, `US-4.1 Doppelklick muss genau einen Freigabe-POST ergeben, erhielt ${profileReleaseRequests.length - before}`)
    await require(await evaluate(`!document.querySelector('.profile-release > button')`), 'US-4.1 Freigabeaktion wird nach Freigabe weiter angeboten')
    const status = await evaluate(`document.querySelector('.profile-release [role=status]')?.textContent.trim()`)
    await require(status && /Aktuell freigegeben: Version 1 \(am \d{2}\.\d{2}\.\d{4}, von anna\)/.test(status), `US-4.1 Unerwarteter Freigabestatus: ${status}`)
    return 'Doppelklick erzeugt genau einen POST; Version 1, Freigabe durch anna und h1-nahe Fokusprüfung'
  })

  await step('US-4.1 Version 1 in der Liste und bei 320 px', async () => {
    const name = firstRelease.version
    const listPath = K.releaseProfileListPath (firstRelease.name)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(name)})&&row.textContent.includes('Version 1'))`, 'US-4.1 Liste zeigt Version 1')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(name)}))&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.1 Profilliste bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'US-4.1 Liste erzeugt bei 320 px Seitenscroll')
    } finally { await restoreWindowViewport() }
    return 'Version 1 in Profilliste; 320 px ohne horizontalen Seitenscroll'
  })

  await step('US-4.1 konkurrierende Erstfreigabe -> 409 und Neuladen', async () => {
    const name = firstRelease.conflict
    const path = firstReleasePath(name)
    await navigateDirect(`${baseUrl}${path}`)
    const heading = `document.querySelector('.profile-release h2')`
    const action = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&${heading}?.textContent.trim()==='Freigabe'&&!!${action}&&${action}.getBoundingClientRect().width>0&&document.querySelector('.profile-release [role=status]')?.textContent.trim()==='Noch nicht freigegeben'`, 'US-4.1 Konfliktprofil ohne Freigabe')
    await click(action, 'US-4.1 Konfliktdialog oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.1 Konfliktdialog sicher fokussiert')
    await evaluate(`(() => { window.__smokeReleaseResponses=[]; window.__smokeOriginalFetch=window.fetch; window.fetch=async(...args)=>{const response=await window.__smokeOriginalFetch(...args);const request=args[0] instanceof Request?args[0]:null;const url=new URL(request?.url??args[0],location.href);const method=(args[1]?.method??request?.method??'GET').toUpperCase();if(method==='POST'&&url.pathname.endsWith('/releases'))window.__smokeReleaseResponses.push({status:response.status,body:await response.clone().json().catch(()=>({}))});return response} })()`)
    const competing = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(response=>response.json());const base=${JSON.stringify(`/api/clients/${encodeURIComponent(firstRelease.name)}/profiles/${encodeURIComponent(name)}`)};const status=await fetch(base+'/release',{cache:'no-store'}).then(response=>response.json());const response=await fetch(base+'/releases',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({changeToken:status.changeToken}),cache:'no-store'});return {status:response.status,body:await response.json().catch(()=>({}))}})()`)
    await require(competing.status === 201 && competing.body.releaseNumber === 1, `US-4.1 konkurrierende Erstfreigabe fehlgeschlagen: ${competing.status}`)
    const before = profileReleaseRequests.length
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.1 veraltete Bestaetigung ausloesen')
    await waitExpression(`!!document.querySelector('dialog[open] [role=alert]')`, 'US-4.1 NOTHING_TO_RELEASE Meldung')
    const message = await evaluate(`document.querySelector('dialog[open] [role=alert]')?.textContent.trim()`)
    await require(message === 'Seit Version 1 gibt es keine Änderungen.', `US-4.1 Unerwartete Konfliktmeldung: ${message}`)
    await require(await evaluate(`document.activeElement?.textContent.trim()==='Prüfprofil freigeben'`), 'US-4.1 Fokus nach Konflikt liegt nicht auf der Hauptaktion')
    await require(profileReleaseRequests.length === before + 1, `US-4.1 Konflikt muss genau einen POST ergeben, erhielt ${profileReleaseRequests.length - before}`)
    const responses = await evaluate(`window.__smokeReleaseResponses`)
    await require(responses.length === 2 && responses[0].status === 201 && responses[1].status === 409 && responses[1].body.code === 'NOTHING_TO_RELEASE', `US-4.1 erwartet Version 1 plus NOTHING_TO_RELEASE 409: ${JSON.stringify(responses)}`)
    await evaluate(`(() => {window.fetch=window.__smokeOriginalFetch;delete window.__smokeOriginalFetch;delete window.__smokeReleaseResponses})()`)
    await clickText('dialog[open] button', 'Abbrechen', 'US-4.1 Konfliktdialog schliessen')
    await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')`, 'US-4.1 Schliessen laedt konkurrierenden Stand')
    await require(await evaluate(`document.querySelector('.profile-release [role=status]')?.textContent.includes('von anna')`), 'US-4.1 Neugeladene Freigabe nennt anna')
    return '409 NOTHING_TO_RELEASE, Meldung und Fokus; Dialogschluss lädt Version 1 nach'
  })


  // Phase 3: nach US-4.1 und vor US-4.5. Voraussetzung: frische Datenbasis basis.
  // Aufruf: --only "US-4.3 " --login anna. US-4.5 nutzt im selben Mandanten das andere Profil Zur Freigabe;
  // die Reihenfolge beider Abschnitte ist daher unerheblich. Folgezustand: anna auf /my-clients/Freigabe%20Loeschen/profiles.
  // Verbraucht Objekt: Profil Entwurf Loeschen wird geloescht und gleichnamig neu angelegt; der Mandant bleibt.
  const profileDeleteClient = FREIGABE.loeschen.name

  const profileDeleteName = FREIGABE.loeschen.draft

  const profileDeleteListPath = K.releaseProfileListPath (profileDeleteClient)

  const profileDeleteDetailPath = K.releaseProfilePath (profileDeleteClient, profileDeleteName)

  const profileDeleteAction = K.profileDeleteTrigger (profileDeleteName)


  await step('US-4.3 Dialog ohne Versionen', async () => {
    await navigateDirect(`${baseUrl}${profileDeleteDetailPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(profileDeleteDetailPath)}&&!!document.querySelector(${JSON.stringify(profileDeleteAction)})`, 'US-4.3 konkrete Profil-Loeschaktion')
    await click(`document.querySelector(${JSON.stringify(profileDeleteAction)})`, 'US-4.3 Loeschdialog oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] h2')?.textContent.trim()===${JSON.stringify(`Prüfprofil ‚${profileDeleteName}‘ löschen?`)}&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 Dialog benennt Profil und startet sicher')
    const description = await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`)
    await require(!description.includes('Version'), `US-4.3 Dialog nennt unerwartet Versionen: ${description}`)
    return 'Löschdialog benennt das Profil, sicherer Anfangsfokus; Beschreibung ohne Versionsangabe'
  })


  await step('US-4.3 Escape schließt Dialog ohne DELETE', async () => {
    const before = profileDeleteRequests.length
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===document.querySelector(${JSON.stringify(profileDeleteAction)})`, 'US-4.3 Escape schliesst Dialog und stellt Fokus auf Ausloeser wieder her')
    await require(profileDeleteRequests.length===before, 'US-4.3 Escape darf kein DELETE senden')
    return 'Escape schließt den Dialog, stellt den Auslöserfokus her und sendet kein DELETE'
  })


  await step('US-4.3 Abbrechen erhält Profil und Auslöserfokus', async () => {
    const before = profileDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(profileDeleteAction)})`, 'US-4.3 Dialog erneut oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 sicherer Fokus nach erneutem Oeffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'US-4.3 Loeschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(profileDeleteAction)})&&document.activeElement===document.querySelector(${JSON.stringify(profileDeleteAction)})`, 'US-4.3 Abbrechen erhält Profil und Ausloeserfokus')
    await require(profileDeleteRequests.length===before, 'US-4.3 Abbrechen darf kein DELETE senden')
    return 'Abbrechen erhält das Profil, stellt den Auslöserfokus her und sendet kein DELETE'
  })


  await step('US-4.3 Bestätigen löscht Profil mit 204 und h1-Fokus', async () => {
    await click(`document.querySelector(${JSON.stringify(profileDeleteAction)})`, 'US-4.3 Bestaetigungsdialog erneut oeffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 Loeschdialog vor Bestaetigung')
    const before = profileDeleteRequests.length
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-4.3 bestaetigtes Profil loeschen')
    await waitExpression(`location.pathname===${JSON.stringify(profileDeleteListPath)}&&document.querySelector('h1')?.textContent.trim()==='Prüfprofile'&&!document.querySelector('dialog[open]')`, 'US-4.3 Rueckkehr zur Profilliste')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'US-4.3 Fokus nach Loeschen auf Listen-h1')
    await waitExpression(`![...document.querySelectorAll('tbody a')].some(a=>a.textContent.trim()===${JSON.stringify(profileDeleteName)})`, 'US-4.3 geloeschtes Profil fehlt in Liste')
    await require(profileDeleteRequests.length===before+1&&profileDeleteRequests.at(-1)?.status===204, `US-4.3 erwartet genau ein Profil-DELETE 204, erhielt ${profileDeleteRequests.length-before}/${profileDeleteRequests.at(-1)?.status}`)
    return 'Genau ein Profil-DELETE 204; Profil fehlt in der Liste; Fokus auf h1'
  })


  await step('US-4.3 gleichnamiges Profil im Formular neu anlegen', async () => {
    const formPath = `${profileDeleteListPath}/new`
    await navigateDirect(`${baseUrl}${formPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(formPath)}&&!!document.querySelector('#profile-name')`, 'US-4.3 Formular fuer gleichen Profilnamen')
    await fill('#profile-name', profileDeleteName)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 gleichnamiges Profil neu anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(profileDeleteListPath)}&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(profileDeleteName)}))`, 'US-4.3 gleichnamiges Profil in der Liste')
    await navigateDirect(`${baseUrl}${profileDeleteDetailPath}`)
    const releaseAction = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`location.pathname===${JSON.stringify(profileDeleteDetailPath)}&&document.querySelector('.profile-release [role=status]')?.textContent.trim()==='Noch nicht freigegeben'&&!!${releaseAction}`, 'US-4.3 neues Profil zeigt Nicht freigegeben')
    return 'Gleichnamiges Profil im Formular angelegt; Status Noch nicht freigegeben; Mandant bleibt bestehen'
  })


  if (!onlyPrefix) {
    await step('US-4.5 Datenbasis: freigegebenes Profil bleibt auf derselben Seite unlöschbar', async () => {
      const name = FREIGABE.loeschen.release
      const path = K.releaseProfilePath (FREIGABE.loeschen.name, name)
      await navigateDirect(`${baseUrl}${path}`)
      const releaseAction = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
      await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!${releaseAction}&&${releaseAction}.getBoundingClientRect().width>0`, 'US-4.5 Freigabeaktion des Profils')
      await click(releaseAction, 'US-4.5 Freigabedialog öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.5 Freigabedialog mit sicherem Fokus')
      await clickText('dialog[open] button', 'Prüfprofil freigeben', 'US-4.5 Profil freigeben')
      const trigger = K.profileDeleteTrigger (name)
      await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')&&!document.querySelector(${JSON.stringify(trigger)})`, 'US-4.5 Profil nach Freigabe ohne Löschaktion')
      const hint = await evaluate(`document.querySelector('.profile-detail__delete-hint')?.textContent.trim()??''`)
      await require(hint === 'Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.', `US-4.5 Hinweis weicht ab: ${hint}`)
      return 'Auf derselben Seite verschwindet die Löschaktion; Hinweis vollständig sichtbar'
    })
  }


  // Phase 3 hinter den bestehenden Datenabschnitten. Voraussetzung: frische Datenbasis basis.
  // Aufruf: --only "US-4.2 " --login anna. Folgezustand: anna auf Freigabe von Standard, Version 3.
  // Verbraucht Objekt: das Profil steht danach auf Version 3.
  const releaseChange = FREIGABE.aendern

  const releaseChangePath = K.releaseProfilePath (releaseChange.name, releaseChange.profile)

  const releaseChangeClientApi = `/api/clients/${encodeURIComponent(releaseChange.name)}`

  const releaseChangeProfileApi = `${releaseChangeClientApi}/profiles/${encodeURIComponent(releaseChange.profile)}`

  const releaseChangeHeading = `document.querySelector('.profile-release h2')`

  const releaseChangeAction = ` [...document.querySelectorAll('.profile-release button')].find(button=>!button.closest('dialog')&&button.textContent.trim()==='Prüfprofil freigeben')`


  await step('US-4.2 Erstfreigabe mit Inhalt', async () => {
    await navigateDirect(`${baseUrl}${releaseChangePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(releaseChangePath)}&&${releaseChangeHeading}?.textContent.trim()==='Freigabe'&&document.querySelector('.profile-release [role=status]')?.textContent.trim()==='Noch nicht freigegeben'&&!!${releaseChangeAction}`, 'US-4.2 Seedprofil mit Freigabeaktion')
    await click(releaseChangeAction, 'US-4.2 Erstfreigabe öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Version 1')`, 'US-4.2 Erstfreigabedialog nennt Version 1')
    await clickText('dialog[open] button', 'Prüfprofil freigeben', 'US-4.2 Erstfreigabe Version 1')
    await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 1'))&&!${releaseChangeAction}`, 'US-4.2 Version 1 ohne offene Änderung')
    return 'Seedprofil mit Inhalt erstmals zu Version 1 freigegeben'
  })


  await step('US-4.2 Änderungen erkennen und erneut freigeben', async () => {
    const manager = await apiSession('anna')
    await manager.post(`${releaseChangeClientApi}/units-under-test`, { name: wc2Unit, category: category }, [201])
    await manager.post(`${releaseChangeProfileApi}/quality-element-types`, { name: 'Geruchsfrei' }, [201])
    await navigateDirect(`${baseUrl}${releaseChangePath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema, Prüfprofil'))&&document.querySelector('.profile-release')?.innerText.includes('Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.')&&!!${releaseChangeAction}`, 'US-4.2 Änderungen an Schema und Profil erkannt')
    const beforeVersionTwo = profileReleaseRequests.length
    await click(releaseChangeAction, 'US-4.2 Freigabe Version 2 öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Version 2')`, 'US-4.2 Dialog nennt Version 2')
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.2 Version 2 bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]')&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Aktuell freigegeben: Version 2'))&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 2'))`, 'US-4.2 Version 2 ohne offene Änderungen')
    try {
      await waitExpression(`document.activeElement===${releaseChangeHeading}`, 'US-4.2 Fokus nach Version 2 auf Überschrift')
    } catch (error) {
      const focused = await evaluate(`(()=>{const a=document.activeElement;return a?{tag:a.tagName,id:a.id,text:(a.textContent||'').trim().slice(0,60),inDialog:!!a.closest('dialog'),heading:!!document.querySelector('.profile-release h2')}:null})()`)
      throw new Error(`${error.message}; Fokus liegt auf: ${JSON.stringify(focused)}`)
    }
    await require(profileReleaseRequests.length===beforeVersionTwo+1, `US-4.2 Version 2 muss genau einen POST ergeben, erhielt ${profileReleaseRequests.length-beforeVersionTwo}`)
    await until(() => Promise.resolve(profileReleaseResponses.length > beforeVersionTwo && profileReleaseResponses[beforeVersionTwo]?.status !== undefined), 'US-4.2 Version-2-HTTP-Antwort empfangen')
    await require(profileReleaseResponses[beforeVersionTwo]?.status===201, `US-4.2 Version 2 POST muss 201 ergeben, erhielt ${profileReleaseResponses[beforeVersionTwo]?.status}`)
    const listPath = K.releaseProfileListPath (releaseChange.name)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(releaseChange.profile)})&&row.textContent.includes('Version 2'))`, 'US-4.2 Profilliste zeigt Version 2')
    return 'Änderungen an Prüfschema und Prüfprofil erkannt; Dialog nennt Version 2; genau ein POST 201; Liste zeigt Version 2'
  })


  await step('US-4.2 DRAFT_CHANGED durch Kollegin und Neuladen', async () => {
    const manager = await apiSession('anna')
    const colleague = await apiSession('cora')
    await navigateDirect(`${baseUrl}${releaseChangePath}`)
    await waitExpression(`!!${releaseChangeHeading}&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 2'))`, 'US-4.2 Version 2 vor Konflikt geladen')
    await manager.post(`${releaseChangeProfileApi}/quality-element-types`, { name: 'Glänzend' }, [201])
    await navigateDirect(`${baseUrl}${releaseChangePath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 2 geändert: Prüfprofil'))&&!!${releaseChangeAction}`, 'US-4.2 Änderung vor Konfliktdialog sichtbar')
    const beforeConflict = profileReleaseRequests.length
    await click(releaseChangeAction, 'US-4.2 Konfliktdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Version 3')`, 'US-4.2 Konfliktdialog nennt Version 3')
    await colleague.post(`${releaseChangeClientApi}/units-under-test`, { name: 'WC 3', category: category }, [201])
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.2 veraltete Bestätigung auslösen')
    await waitExpression(`!!document.querySelector('dialog[open] [role=alert]')`, 'US-4.2 DRAFT_CHANGED-Meldung im Dialog')
    const draftChanged = await evaluate(`({message:document.querySelector('dialog[open] [role=alert]')?.textContent.trim(),description:document.querySelector('dialog[open] p')?.textContent.trim(),focus:document.activeElement?.textContent.trim()})`)
    await require(draftChanged.message==='Das Prüfprofil wurde inzwischen geändert. Prüfen Sie den aktuellen Stand und bestätigen Sie erneut.', `US-4.2 unerwartete DRAFT_CHANGED-Meldung: ${draftChanged.message}`)
    await require(draftChanged.description.includes('Version 3')&&draftChanged.description.includes('Prüfschema, Prüfprofil'), `US-4.2 Dialogstatus nach Kolleginnenänderung nicht aktualisiert: ${draftChanged.description}`)
    await require(draftChanged.focus==='Prüfprofil freigeben', 'US-4.2 Fokus nach DRAFT_CHANGED nicht auf Hauptaktion')
    await until(() => Promise.resolve(profileReleaseResponses.length >= beforeConflict + 1 && profileReleaseResponses.at(-1)?.status !== undefined), 'US-4.2 DRAFT_CHANGED-HTTP-Antwort empfangen')
    await require(profileReleaseResponses.at(-1)?.status===409, `US-4.2 DRAFT_CHANGED muss HTTP 409 ergeben, erhielt ${profileReleaseResponses.at(-1)?.status}`)
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.2 aktualisierten Stand erneut bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]')&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Aktuell freigegeben: Version 3'))&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 3'))`, 'US-4.2 erneute Bestätigung gibt Version 3 frei')
    await require(profileReleaseRequests.length===beforeConflict+2, `US-4.2 Konflikt und erneute Freigabe müssen genau zwei POSTs ergeben, erhielten ${profileReleaseRequests.length-beforeConflict}`)
    await until(() => Promise.resolve(profileReleaseResponses.length >= beforeConflict + 2 && profileReleaseResponses.at(-1)?.status !== undefined), 'US-4.2 erneute Freigabe-HTTP-Antwort empfangen')
    await require(profileReleaseResponses.slice(beforeConflict, beforeConflict + 2).map(response=>response.status).join(',')==='409,201', `US-4.2 erwartete DRAFT_CHANGED 409 und erneuten Freigabe-POST 201, erhielt ${JSON.stringify(profileReleaseResponses.slice(beforeConflict, beforeConflict + 2))}`)
    await navigateDirect(`${baseUrl}${releaseChangePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(releaseChangePath)}&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Aktuell freigegeben: Version 3'))`, 'US-4.2 Neuladen zeigt Version 3')
    return 'Kollegin löst DRAFT_CHANGED 409 aus; erneuter POST 201 gibt Version 3 frei; Neuladen bestätigt Version 3'
  })


  await step('US-4.2 Freigabe bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${releaseChangePath}`)
      await waitExpression(`location.pathname===${JSON.stringify(releaseChangePath)}&&${releaseChangeHeading}?.textContent.trim()==='Freigabe'&&innerWidth===320`, 'US-4.2 Freigabe bei 320 px geladen')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll<=widths.client, `US-4.2 Freigabe hat bei 320 px horizontalen Scroll: ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    return 'Freigabe bei 320 px ohne horizontalen Seitenscroll'
  })


  // Phase 3 hinter den bestehenden Datenabschnitten und inspectLogin. Voraussetzung: frische Datenbasis basis.
  // Aufruf: --only "US-4.4 " --login anna. Folgezustand: Administrator angemeldet auf dem fremden Profil.
  // Verbraucht Objekt: Schema-/Profilaenderung im Mandanten Freigabe Profile; der Rechteschritt endet als admin.
  // Der naechste Abschnitt der Gruppe/Phase 3 stellt sein Konto ueber prepareDataSection selbst her.
  const releaseBoundary = FREIGABE.fremd

  const releaseBoundaryPath = K.releaseProfilePath (releaseBoundary.name, releaseBoundary.profile)

  const releaseProfiles = FREIGABE.profile

  const releaseProfilesApi = `/api/clients/${encodeURIComponent(releaseProfiles.name)}`

  const standardProfilePath = K.releaseProfilePath (releaseProfiles.name, releaseProfiles.standard)

  const reserveProfilePath = K.releaseProfilePath (releaseProfiles.name, releaseProfiles.reserve)

  const releaseProfileAction = ` [...document.querySelectorAll('.profile-release button')].find(button=>!button.closest('dialog')&&button.textContent.trim()==='Prüfprofil freigeben')`


  await step('US-4.4 Mandantengrenze Freigabe', async () => {
    await navigateDirect(`${baseUrl}${releaseBoundaryPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(releaseBoundaryPath)}&&document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`, 'US-4.4 fremde Profiladresse zeigt Nicht-gefunden-Meldung')
    await require(await evaluate(`!document.querySelector('.profile-release')&&! [...document.querySelectorAll('button,a')].some(control=>control.textContent.includes('Prüfprofil freigeben'))`), 'US-4.4 fremde Profiladresse bietet keine Freigabeaktion')
    return 'Fremde Profiladresse zeigt „Dieser Mandant existiert nicht mehr.“; keine Freigabeaktion'
  })


  await step('US-4.4 Version-1-Profile und gemeinsames Prüfschema', async () => {
    const deleteAction = (profileName) => `button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`
    for (const [profileName, detailPath] of [[releaseProfiles.standard, standardProfilePath], [releaseProfiles.reserve, reserveProfilePath]]) {
      await navigateDirect(`${baseUrl}${detailPath}`)
      await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 1'))&&!${releaseProfileAction}&&!document.querySelector(${JSON.stringify(deleteAction(profileName))})`, `US-4.4 ${profileName} Version 1 unverändert und nicht löschbar`)
    }

    const schemaChange = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${releaseProfilesApi}/units-under-test`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:'${wc2Unit}',category:'${category}'}),cache:'no-store'});return response.status})()`)
    await require(schemaChange===201, `US-4.4 gemeinsame Schemaänderung fehlgeschlagen: ${schemaChange}`)
    for (const [profileName, detailPath] of [[releaseProfiles.standard, standardProfilePath], [releaseProfiles.reserve, reserveProfilePath]]) {
      await navigateDirect(`${baseUrl}${detailPath}`)
      await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!document.querySelector('.profile-release [role=status]')`, `US-4.4 Freigabe für ${profileName} nach Schemaänderung`)
      await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema'))&&[...document.querySelectorAll('.profile-release button')].some(button=>button.textContent.trim()==='Prüfprofil freigeben')`, `US-4.4 ${profileName} erkennt gemeinsames Prüfschema`)
    }
    const profileChange = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${releaseProfilesApi}/profiles/${encodeURIComponent(releaseProfiles.standard)}/quality-elements`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({category:'${category}',checkElementType:'${sinkType}',qualityElementType:'Standardmerkmal'}),cache:'no-store'});return response.status})()`)
    await require(profileChange===201, `US-4.4 Qualitätsmerkmaländerung an Standard fehlgeschlagen: ${profileChange}`)
    await navigateDirect(`${baseUrl}${standardProfilePath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema, Prüfprofil'))`, 'US-4.4 Standard nennt Prüfschema und Prüfprofil')
    await navigateDirect(`${baseUrl}${reserveProfilePath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema'))&&! [...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Prüfprofil'))`, 'US-4.4 Reserve nennt nur das Prüfschema, nicht Prüfprofil')
    return 'Beide Version-1-Profile erkennen die Schemaänderung; nur Standard nennt zusätzlich „Prüfprofil“'
  })


  await step('US-4.4 Prüfer und Administrator ohne Freigabe', async () => {
    await loginAs('ben', 'US-4.4 Prüfer ben')
    const profilePath = standardProfilePath
    await navigateDirect(`${baseUrl}${profilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'US-4.4 Prüfer erhält Keine Berechtigung am Profil')
    await require(await evaluate(`!document.querySelector('.profile-release')&&!document.body.innerText.includes('Freigabe')`), 'US-4.4 Prüfer sieht keinen Freigabeabschnitt')

    await K.inspectLogin ('admin', 'US-4.4 Administrator ohne Freigabe')
    await navigateDirect(`${baseUrl}${profilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'US-4.4 Administrator erhält Keine Berechtigung am Profil')
    await require(await evaluate(`!document.querySelector('.profile-release')&&!document.body.innerText.includes('Freigabe')`), 'US-4.4 Administrator sieht keinen Freigabeabschnitt')
    return 'Prüfer und Administrator erhalten am Profil Keine Berechtigung; der Freigabeabschnitt fehlt in beiden Ansichten'
  })
}

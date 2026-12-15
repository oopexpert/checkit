import { PROFILE_LOESCHEN } from '../dataset.mjs'

// US-3.9 Prüfprofil löschen (Datenabschnitt, Phase 3; Aufruf: --only "US-3.9 " --login anna).
// Ersetzt den Altlauf-Schritt "US-3.9 Prüfprofil löschen" (e3-rest-nachlauf.mjs). Nutzt nur die Datenbasis
// (Mandant "Profile Loeschen", scripts/smoke/dataset/profilkette.mjs: anna Managerin, Profil "Kaskade" mit einem
// Qualitätsmerkmaltyp und einer gesetzten Zelle, Profil "Nichtmehr" ohne Typen). Das Konto stellt prepareDataSection her
// (DATA_SECTIONS: anna, Gruppe rollen-anna); die Schritte melden NICHT selbst um, jeder navigiert selbst und wartet auf das
// konkrete Element. Es werden keine Daten für den Schritt angelegt; Schreibaktionen per fetch gibt es nur dort, wo sie die
// Aussage sind (Namenswiederverwendung, gleichzeitiges Löschen von "Nichtmehr" als Rennen).
// Je Schritt verbrauchtes Objekt:
//   1 Löschdialog bei 320 px      Kaskade: nur lesend (Dialog öffnen, Escape)
//   2 Löschen per Doppelklick     Kaskade: VERBRAUCHT (wird gelöscht)
//   3 Name wiederverwendbar       Kaskade: setzt Schritt 2 voraus (Kette, im Schritt per API-Prüfung abgesichert); legt den Namen neu an
//                                 und löscht ihn wieder
//   4 zwischenzeitlich gelöscht   Nichtmehr: VERBRAUCHT (Seite geladen, dann im Schritt per fetch gelöscht, dann 404 im Dialog)
// Entfallen gegenüber dem Altschritt: das Anlegen der Testdaten (Datenbasis) und das Aufräumen von Kategorie/Typ (die
// Datenbasis trägt das Objekt; die Kaskade der Zelle belegen der Dialog "sein 1 Qualitätsmerkmal" und CheckProfileRepositoryIT).
// Wiederholung nur nach frischer Basis (scripts\dev\db-up.ps1 -Fresh -Name basis, dann scripts\dev\backend-up.ps1).
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, doubleClick, send, restoreWindowViewport, pressEscape, profileDeleteRequests } = ctx

  const { name: clientName, profile, staleProfile } = PROFILE_LOESCHEN
  const api = `/api/clients/${encodeURIComponent(clientName)}`
  const listPath = `/my-clients/${encodeURIComponent(clientName)}/profiles`
  const detailPath = (name) => `${listPath}/${encodeURIComponent(name)}`
  const trigger = (name) => `button[aria-label=${JSON.stringify(`Prüfprofil ‚${name}‘ löschen`)}]`
  const dangerButton = `document.querySelector('dialog[open] button.button--danger')`
  const goneText = 'Dieses Prüfprofil existiert nicht mehr.'

  // Öffnet die Detailseite per Direktnavigation und wartet auf die konkrete Löschaktion (und optional die Tab-Zähler).
  const openDetail = async (name, label, counts = false) => {
    await navigateDirect(`${baseUrl}${detailPath(name)}`)
    const countCondition = counts ? `&&document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (1)'&&document.querySelector('#profile-tab-elements')?.textContent.trim()==='Qualitätsmerkmale (1)'` : ''
    await waitExpression(`location.pathname===${JSON.stringify(detailPath(name))}&&!!document.querySelector(${JSON.stringify(trigger(name))})${countCondition}`, label)
  }
  const apiStatus = (path, method = 'GET') => evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(path)},{method:${JSON.stringify(method)},headers:{'X-CSRF-Token':s.csrfToken},cache:'no-store'});return r.status})()`)

  await step('US-3.9 Prüfprofil Löschdialog bei 320 px', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await openDetail(profile, `Konkrete Detailaktion und geladene Anzahlen von ${profile} nach Direktnavigation`, true)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await click(`document.querySelector(${JSON.stringify(trigger(profile))})`, 'US-3.9 Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] h2')?.textContent.trim()===${JSON.stringify(`Prüfprofil ‚${profile}‘ löschen?`)}&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'Dialog benennt das Profil und startet sicher bei Abbrechen')
      await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.includes('sein 1 Qualitätsmerkmal')&&document.querySelector('dialog[open] p')?.textContent.includes('sein 1 Qualitätsmerkmaltyp')`), 'Dialog benennt die geladenen Anzahlen nicht singular')
      await require(await evaluate(`innerWidth===320&&document.documentElement.scrollWidth<=320&&[...document.querySelectorAll('dialog[open] button')].filter(b=>!b.disabled).length===2`), 'Dialog oder Aktionen bei 320 px nicht erreichbar')
      const before = profileDeleteRequests.length
      await pressEscape()
      await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===document.querySelector(${JSON.stringify(trigger(profile))})`, 'Escape schließt und gibt Fokus an Auslöser zurück')
      await require(profileDeleteRequests.length === before, 'Abbrechen oder Escape hat DELETE gesendet')
    } finally { await restoreWindowViewport() }
    return `Dialog „${profile}“: „sein 1 Qualitätsmerkmal“/„sein 1 Qualitätsmerkmaltyp“, Abbrechen im Fokus, 320 px erreichbar, Escape ohne DELETE mit Fokus am Auslöser; ${profile} unverändert`
  })

  await step('US-3.9 Prüfprofil löschen per Doppelklick', async () => {
    await openDetail(profile, `Konkrete Löschaktion von ${profile} nach Direktnavigation`)
    await click(`document.querySelector(${JSON.stringify(trigger(profile))})`, 'US-3.9 Bestätigungsdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'Dialog sicher geöffnet')
    const before = profileDeleteRequests.length
    await doubleClick(dangerButton, 'US-3.9 Prüfprofil löschen (Doppelklick)')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&!!document.querySelector('table')&&!document.querySelector('dialog[open]')`, 'Prüfprofilliste nach ersetzendem Löschen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Profillöschung auf Listen-h1')
    await waitExpression(`![...document.querySelectorAll('tbody a')].some(a=>a.textContent.trim()===${JSON.stringify(profile)})`, 'Gelöschtes Profil fehlt in aktualisierter Liste')
    await require(profileDeleteRequests.length === before + 1 && profileDeleteRequests.at(-1)?.status === 204,
      `Erwartet genau ein Profil-DELETE mit 204, erhielt ${profileDeleteRequests.length - before} / ${profileDeleteRequests.at(-1)?.status}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')&&!document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')
    return `${profile} per Doppelklick gelöscht: ein DELETE 204, Liste ohne Profil, Fokus auf h1, keine Meldung (verbraucht ${profile})`
  })

  // Setzt Schritt 2 voraus (Kaskade ist gelöscht): Backend-Vertrag "gleichnamig neu ohne Qualitätsmerkmaltypen" gegen die echte
  // Datenbank. Der Backend-Slice-Test CheckProfileHttpSliceTest belegt ihn nur mit Fakes, deshalb bleibt die kurze Prüfung hier.
  await step('US-3.9 Prüfprofilname nach Löschen wiederverwendbar', async () => {
    const existing = await apiStatus(`${api}/profiles/${encodeURIComponent(profile)}`)
    await require(existing === 404, `Voraussetzung: ${profile} muss durch den Vorschritt gelöscht sein, Status ${existing}`)
    const recreated = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${api}/profiles`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:${JSON.stringify(profile)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));const types=await fetch(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{cache:'no-store'});const typeBody=await types.json().catch(()=>({}));return {status:response.status,code:body.code,typeCount:typeBody.qualityElementTypes?.length}})()`)
    await require(recreated.status === 201 && recreated.typeCount === 0, `Gleichnamiges neues Profil nicht ohne Qualitätsmerkmaltypen angelegt: ${JSON.stringify(recreated)}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&!![...document.querySelectorAll('tbody a')].find(a=>a.textContent.trim()===${JSON.stringify(profile)})`, 'Neuer Profilname erscheint wieder in der Profilliste')
    const cleanup = await apiStatus(`${api}/profiles/${encodeURIComponent(profile)}`, 'DELETE')
    await require(cleanup === 204, `Gleichnamiges Profil zur Bereinigung konnte nicht gelöscht werden: ${cleanup}`)
    return `Name „${profile}“ nach dem Löschen wieder anlegbar (201, 0 Qualitätsmerkmaltypen), in der Liste sichtbar, wieder gelöscht`
  })

  await step('US-3.9 Prüfprofil zwischenzeitlich gelöscht: 404 im Dialog', async () => {
    await openDetail(staleProfile, `Konkrete Profilaktion von ${staleProfile} für zwischenzeitliches Löschen`)
    const removedElsewhere = await apiStatus(`${api}/profiles/${encodeURIComponent(staleProfile)}`, 'DELETE')
    await require(removedElsewhere === 204, `${staleProfile} wurde nicht vorab gelöscht: ${removedElsewhere}`)
    await click(`document.querySelector(${JSON.stringify(trigger(staleProfile))})`, 'US-3.9 zwischenzeitlich gelöschtes Profil öffnen')
    await click(dangerButton, 'US-3.9 404 im Löschdialog auslösen')
    await waitExpression(`!!document.querySelector('dialog[open] [role=alert]')&&document.querySelector('dialog[open] [role=alert]').textContent.trim()===${JSON.stringify(goneText)}&&!!document.querySelector('dialog[open]')`, '404 hält den Dialog mit verständlicher Meldung offen')
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.9 404-Dialog schließen')
    await waitExpression(`document.querySelector('h1')?.textContent.trim()===${JSON.stringify(goneText)}&&!![...document.querySelectorAll('a.manager-back-link--top')].find(a=>a.textContent.trim()==='Zurück zu den Prüfprofilen')`, 'Schließen des 404-Dialogs lädt den Zustand mit Listenrückweg oben im Inhalt')
    return `${staleProfile} unter der geöffneten Seite gelöscht: 404 hält den Dialog mit „${goneText}“ offen, Schließen zeigt den Nichtmehr-Zustand mit Rückweg (verbraucht ${staleProfile})`
  })

  // Position: Phase 3 nach "US-3.11 " (e3-dezimal) und vor "US-3.8 " (e3-qualitaetstyp-loeschen): gleiche Gruppe rollen-anna, keine Neuanmeldung.
  // Folgezustand: anna angemeldet auf dem (nicht mehr vorhandenen) Profil "Nichtmehr" von "Profile Loeschen"; Kaskade und Nichtmehr sind
  // verbraucht (frische Basis vor Wiederholung). Der nächste Abschnitt navigiert selbst.
}

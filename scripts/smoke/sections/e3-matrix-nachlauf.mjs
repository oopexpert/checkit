export async function run(ctx) {
  const { step, navigateDirect, baseUrl, demoProfilePath, demoCategoryName, demoFensterTypeName, demoSmellQualityName, waitExpression, evaluate, pressKey, send, restoreWindowViewport, onlyPrefix, logout, loggedIn, fill, click, seed, demoManagerName, newPassword, deletionManagerNewPassword, require, demoClientName, snapshotDir, createSnapshot, clientSuffix, profileHelperClientName, profileHelperClientCreated, readDemoClientContentCountsAsAdministrator, demoClientPath, demoClientDeleteTrigger, assertClientDeleteCounts, pressEscape, CHECK_IDS, accounts, FREIGABE, S, K } = ctx

  await step('US-3.10 Haken per Tastatur', async () => {
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=quality-elements`)
    const label=`${demoCategoryName}, ${K.demoFensterTypeName }, ${K.demoSmellQualityName }`
    const selector=`input[type=checkbox][aria-label=${JSON.stringify(label)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(selector)})&&document.querySelector(${JSON.stringify(selector)}).checked`,'Fensterhaken nach Neuladen erhalten')
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`)
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(selector)})`,'Tastaturfokus auf Fenster-Matrixzelle')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`!document.querySelector(${JSON.stringify(selector)}).checked`,'Leertaste entfernt Matrixhaken')
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(selector)})`,'Fokus nach Haken entfernen bleibt auf Kästchen')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`document.querySelector(${JSON.stringify(selector)}).checked`,'Leertaste setzt Matrixhaken erneut')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=quality-elements`)
    await waitExpression(`document.querySelector(${JSON.stringify(selector)})?.checked`,'Tastaturhaken bleibt nach Neuladen erhalten')
    return 'Fokus, Leertaste aus/an und Persistenz nach Neuladen geprüft'
  })

  await step('US-3.10 Prüfprofile bei 320 px', async () => {
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')&&!!document.querySelector('.profile-detail h1')`,'Profil-Detailseite nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('.profile-detail h1')`,'Profildetail bei 320 px ohne Seitenscroll')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=quality-elements`)
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelectorAll('.quality-matrix__category').length>=2&&[...document.querySelectorAll('.quality-matrix__table tbody td')].every(td=>getComputedStyle(td.querySelector('.quality-matrix__mobile-name')).display!=='none')`,'Matrixgruppen bei 320 px ohne Seitenscroll')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=required-ratings`)
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('.required-ratings__summary')&&document.querySelector('.required-ratings__uncovered')?.innerText.includes('Büro 1')`,'Vorschau und nicht abgedecktes Prüfobjekt bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    return 'Detailseite, Matrixgruppen und Vorschau bei 320 px ohne horizontalen Seitenscroll'
  })

  // Abzug vor dem Aufräumen: Er bleibt ein reproduzierbarer Stand für die E3-Storyschritte.
  if (snapshotDir) {
    await step('Abzug erzeugen: vor Aufräumen und Mandant löschen', async () => createSnapshot())
  }

  // US-3.11 (Dezimal-Standardmenge) läuft seit der Umstellung als Datenabschnitt in Phase 3: sections/e3-dezimal.mjs
  // (Präfix "US-3.11 ", Mandant "Profile Dezimal"). Der frühere Altlauf-Schritt legte im Hilfsmandanten Kategorie, Typen und
  // Prüfobjekt mit Zufallssuffix an und hinterließ sie dort; die Bereinigung unten braucht sie nicht (sie löscht per Auflistung).
  // S.profileHelperClientName setzen vorher die Altlauf-Schritte (einleitung-e2-mandanten.mjs, US-3.2 bis US-3.9).
  // Nach "US-3.10 Prüfprofile bei 320 px" ist anna auf der Prüfprofil-Detailseite Sanitär in Klinik Nord angemeldet.
  if (!onlyPrefix) await step('US-3.10 Prüfprofilmandant bereinigt', async () => {
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(S.profileHelperClientName )}`)
    await waitExpression(`location.pathname===${JSON.stringify(`/my-clients/${encodeURIComponent(S.profileHelperClientName )}`)}&&!!document.querySelector('h1')`,'Prüfprofil-Hilfsmandant vor Bereinigung')
    const removed = await evaluate(`(async()=>{
      const base='/api/clients/'+encodeURIComponent(${JSON.stringify(S.profileHelperClientName )});const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'X-CSRF-Token':session.csrfToken}
      const get=async(path)=>fetch(path,{cache:'no-store'}).then(async r=>({ok:r.ok,body:await r.json().catch(()=>({}))}))
      const del=async(path)=>fetch(path,{method:'DELETE',headers,cache:'no-store'}).then(r=>r.status)
      const profiles=await get(base+'/profiles');for(const p of profiles.body.profiles??[])await del(base+'/profiles/'+encodeURIComponent(p.name))
      const units=await get(base+'/units-under-test');for(const u of units.body.unitsUnderTest??[]){const d=await get(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements');for(const e of d.body.checkElements??[])await del(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements/'+encodeURIComponent(e.checkElementType));await del(base+'/units-under-test/'+encodeURIComponent(u.name))}
      const categories=await get(base+'/categories');for(const c of categories.body.categories??[]){const d=await get(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types');for(const t of d.body.checkElementTypes??[])await del(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types/'+encodeURIComponent(t.name));await del(base+'/categories/'+encodeURIComponent(c.name))}
      const types=await get(base+'/check-element-types');for(const t of types.body.checkElementTypes??[])await del(base+'/check-element-types/'+encodeURIComponent(t.name))
      await fetch('/api/auth/logout',{method:'POST',headers,cache:'no-store'})
      const loginSession=await fetch('/api/auth/session',{cache:'no-store'});const csrf=await loginSession.json();const cookie=loginSession.headers.getSetCookie().map(c=>c.split(';',1)[0]).join('; ')
      const login=await fetch('/api/auth/login',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':csrf.csrfToken},body:JSON.stringify({username:'security_admin',password:${JSON.stringify(newPassword)}}),cache:'no-store'})
      if(!login.ok)return {status:login.status}
      const current=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const deleted=await fetch(base,{method:'DELETE',headers:{'X-CSRF-Token':current.csrfToken},cache:'no-store'})
      return {status:deleted.status,username:current.user?.username}
    })()`)
    await require(removed.status===204&&removed.username==='security_admin',`Hilfsmandant nicht bereinigt: ${JSON.stringify(removed)}`)
    S.profileHelperClientCreated =false
    await logout('Administrator nach Hilfsmandantbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für die Klinik-Nord-Reise anmelden')
    S.loggedIn =false
    await fill('#username',demoManagerName);await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna zur Klinik-Nord-Reise anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna für die Klinik-Nord-Reise angemeldet')
    S.loggedIn =true
    return 'US-3.x-Hilfsmandant vollständig entfernt; anna bleibt für die Klinik-Nord-Reise angemeldet'
  })

  // Rollen-/Berechtigungsgrenzen (Prüfer, Administrator, Manager) laufen seit der Umstellung als Datenabschnitt in Phase 3:
  // sections/e3-rollen.mjs (Präfixe "Rollen anna ", "Rollen ben ", "Rollen admin "). Hier ist nach dem Hilfsmandanten anna angemeldet.

  await step('Mandant mit Inhalt -> Löschfolgen sichtbar, Abbruch ohne Wirkung', async () => {
    await logout('anna vor Mandantenlöschprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator vor Mandantenlöschprüfung anmelden')
    S.loggedIn =false
      await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Administrator vor Mandantenlöschprüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator für Mandantenlöschprüfung angemeldet')
    S.loggedIn =true
    const expectedCounts=await readDemoClientContentCountsAsAdministrator(demoClientName)
    await require(expectedCounts.status===200&&Object.values(expectedCounts.counts??{}).every(Number.isInteger),`Fachdaten des Mandanten konnten vor dem Öffnen des Dialogs nicht gelesen werden: ${JSON.stringify(expectedCounts)}`)
    await navigateDirect(`${baseUrl}${K.demoClientPath }`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(K.demoClientDeleteTrigger )})`,'Mandantenlöschaktion nach Direkturnavigation')
    await click(`document.querySelector(${JSON.stringify(K.demoClientDeleteTrigger )})`,'Klinik-Nord-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`,'Mandantenlöschdialog mit Inhalt geöffnet')
    const text=await evaluate(`document.querySelector('dialog[open]')?.innerText??''`)
    await require(text.includes(`Mandant ‚${demoClientName}‘ mit allen Daten löschen?`),`Mandantenlöschdialog nennt nicht den erwarteten Mandanten: ${text}`)
    assertClientDeleteCounts(text,expectedCounts.counts,'Mandantenlöschdialog')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`,'Escape schließt Mandantenlöschdialog')
    return `Fachdaten und Dialog stimmen überein (${JSON.stringify(expectedCounts.counts)}); Escape bricht ab`
  })

  // US-4.8 bis US-4.16 lesen ihre Prüfungsdaten aus der festen Datenbasis weiter unten.
  // US-4.17 benutzt ausschliesslich die feste Datenbasis basis (scripts/smoke/dataset.mjs), nicht Klinik Nord.
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf: --only "US-4.17" --login ben.
  // Pruefungen: luecken (320-px-Schritt liest sie vor dem Abschliessen, dann schliesst "Luecken abschliessen" sie ab),
  // komplett (nur lesen), leer (anna schliesst ab), abgeschlossen (nur lesen), doppelklick (schliesst ab),
  // parallel (hintergruendig anna-Abschluss). Folgezustand: luecken, leer, doppelklick und parallel abgeschlossen;
  // danach Datenbasis mit db-up.ps1 -Fresh -Name basis neu einspielen und Backend neu starten.
  // Ohne --only werden die Schritte in step() uebersprungen; der Volllauf hat diese Datenbasis nicht.
  const checkBase = K.checkBase = `/my-clients/Abschluss/checks`

  const checkUrl = K.checkUrl = (key, suffix = '/summary') => `${K.checkBase }/${CHECK_IDS[key]}${suffix}`

  const completionPath = K.completionPath = (key) => `/api/clients/Abschluss/checks/${CHECK_IDS[key]}/completion`

  const releaseClientPath = (clientName) => `/my-clients/${encodeURIComponent(clientName)}`

  const releaseProfileListPath = K.releaseProfileListPath = (clientName) => `${releaseClientPath(clientName)}/profiles`

  const releaseProfilePath = K.releaseProfilePath = (clientName, profileName) => `${K.releaseProfileListPath (clientName)}/${encodeURIComponent(profileName)}`

  const deleteClientPath = (clientName) => `/clients/${encodeURIComponent(clientName)}/rename`

  const clientDeleteTrigger = (clientName) => `button[aria-label=${JSON.stringify(`Mandant ‚${clientName}‘ mit allen Daten löschen`)}]`

  const profileDeleteTrigger = K.profileDeleteTrigger = (profileName) => `button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`

  const inspectLogin = K.inspectLogin = async (account, label) => {
    await logout(`${label}: abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
    S.loggedIn  = false
    await fill('#username', accounts[account].username)
    await fill('#password', accounts[account].password)
    await click(`document.querySelector('button[type=submit]')`, `${label}: anmelden`)
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(accounts[account].username)})`, `${label}: angemeldet`)
    S.loggedIn  = true
  }


  // US-4.6, US-4.5 und US-4.1 laufen nach der Datenbasis in dieser Reihenfolge.
  // Voraussetzung: Snapshot basis frisch eingespielt; Aufruf jeweils --only "US-4.n " mit dem unten genannten Konto.
  // Jeder Abschnitt navigiert selbst, veraendert oder loescht sein eigenes Seed-Objekt und verbraucht es.
  // Folgezustand: US-4.6 Mandant entfernt, US-4.5 Profil freigegeben, US-4.1 beide Profile freigegeben.
  const allDeleteName = K.allDeleteName = FREIGABE.allesLoeschen.name

  const allDeleteClientPath = K.allDeleteClientPath = deleteClientPath(K.allDeleteName )

  const allDeleteTrigger = K.allDeleteTrigger = clientDeleteTrigger(K.allDeleteName )
}

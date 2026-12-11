export async function run(ctx) {
  const { step, navigateDirect, baseUrl, demoProfilePath, demoCategoryName, demoFensterTypeName, demoSmellQualityName, waitExpression, evaluate, pressKey, send, restoreWindowViewport, onlyPrefix, logout, loggedIn, fill, demoInspectorName, demoBenNewPassword, click, demoProfileListPath, seed, demoManagerName, newPassword, demoBenInitialPassword, demoBenCreated, deletionManagerNewPassword, demoInspectorPath, require, demoManagerAssignmentPath, demoClientName, snapshotDir, createSnapshot, clientSuffix, profileHelperClientName, checkElementCreateRequests, clickText, profileHelperClientCreated, randomBytes, demoManagerClientPath, demoCategoriesPath, readDemoClientContentCountsAsAdministrator, demoClientPath, demoClientDeleteTrigger, assertClientDeleteCounts, pressEscape, CHECK_IDS, accounts, FREIGABE, S, K } = ctx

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

  await step('US-3.10 Prüfer und Administrator ohne Prüfprofile', async () => {
    if (onlyPrefix) {
      await logout('anna vor Prüferprüfung aus Snapshot abmelden')
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'ben aus Snapshot anmelden')
      S.loggedIn =false
      await fill('#username',demoInspectorName);await fill('#password',demoBenNewPassword)
      await click(`document.querySelector('button[type=submit]')`,'Als ben aus Snapshot anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoInspectorName)})`,'ben aus Snapshot angemeldet')
      S.loggedIn =true
      await navigateDirect(`${baseUrl}${K.demoProfileListPath }`)
      await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&! [...document.querySelectorAll('nav a')].some(link=>link.textContent.trim()==='Prüfprofile')`,'Prüfer sieht keine Prüfprofile')
      await logout('ben vor Administratorprüfung abmelden')
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator aus Snapshot anmelden')
      S.loggedIn =false
      await fill('#username','security_admin');await fill('#password',seed.admin.password)
      await click(`document.querySelector('button[type=submit]')`,'Als Administrator aus Snapshot anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator aus Snapshot angemeldet')
      S.loggedIn =true
      await navigateDirect(`${baseUrl}${K.demoProfileListPath }`)
      await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&! [...document.querySelectorAll('nav a')].some(link=>link.textContent.trim()==='Prüfprofile')`,'Administrator sieht keine Prüfprofile')
      await logout('Administrator vor Klinik-Nord-Prüfung abmelden')
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für Klinik Nord anmelden')
      S.loggedIn =false
      await fill('#username',demoManagerName);await fill('#password',seed.anna.password)
      await click(`document.querySelector('button[type=submit]')`,'Als anna aus Snapshot anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna aus Snapshot angemeldet')
      S.loggedIn =true
      await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
      await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand: anna auf Standard')
      return 'Seed-Teillauf: ben und Administrator sehen keine Prüfprofile; anna endet auf Standard'
    }
    await logout('anna für Benutzeranlage abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für ben')
    S.loggedIn  = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für Benutzeranlage anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Benutzeranlage angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}/users/new`)
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Benutzerformular für ben')
    await fill('#new-username', demoInspectorName); await fill('#initial-password', demoBenInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfer ben anlegen')
    await waitExpression(`location.pathname === '/users' && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoInspectorName)}))`, 'ben in Benutzerliste')
    S.demoBenCreated  = true
    // Die Pruefer-Zuordnung ist eine Manager-Funktion: anna ordnet ben zu, nicht der Administrator.
    await logout('Administrator vor Prüferzuordnung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für anna zur Prüferzuordnung')
    S.loggedIn  = false
    await fill('#username', demoManagerName); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna zur Prüferzuordnung anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`, 'anna zur Prüferzuordnung angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${K.demoInspectorPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoInspectorPath )} && !!document.querySelector('[role=combobox]')`, 'Prüferzuordnung für Klinik Nord')
    await fill('[role=combobox]', demoInspectorName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(demoInspectorName)})`, 'ben als Prüfer auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'ben zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(demoInspectorName)})`, 'ben als Prüfer zugeordnet')
    await logout('anna für Prüferanmeldung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für ben')
    S.loggedIn  = false
    await fill('#username', demoInspectorName); await fill('#password', demoBenInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als ben anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('#current-password')`, 'ben muss Passwort wechseln')
    await fill('#current-password', demoBenInitialPassword); await fill('#new-password', demoBenNewPassword); await fill('#repeat-password', demoBenNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Passwort für ben wechseln')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoInspectorName)})`, 'ben nach Passwortwechsel angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${K.demoProfileListPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung' && document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'Prüfer hat keine Pflegeberechtigung')
    await require(await evaluate(`![...document.querySelectorAll('nav a')].some((link)=>link.textContent.trim()==='Prüfprofile')`), 'Prüfer darf den Navigationspunkt Prüfprofile nicht sehen')
    await logout('ben vor Administratorprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator zur Prüfprofilprüfung anmelden')
    S.loggedIn =false
    await fill('#username','security_admin');await fill('#password',newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als Administrator für die Prüfprofilprüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator angemeldet')
    S.loggedIn =true
    await navigateDirect(`${baseUrl}${K.demoProfileListPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&![...document.querySelectorAll('nav a')].some(link=>link.textContent.trim()==='Prüfprofile')`,'Administrator sieht keine Prüfprofile')
    await logout('Administrator nach Prüfprofilprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für die Prüfprofil-Reise anmelden')
    S.loggedIn =false
    await fill('#username',demoManagerName);await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna für die Prüfprofil-Reise anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna für die Prüfprofil-Reise angemeldet')
    S.loggedIn =true
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Folgezustand: anna auf Standard')
    return 'Prüfer und Administrator ohne Prüfprofile; anna endet auf dem Prüfprofil Standard'
  })

  await step('US-3.10 Administrator ohne Prüfprofile', async () => {
    if (onlyPrefix) return 'Seed-Teillauf: Administratorprüfung im vorherigen AC5-Schritt enthalten'
    await logout('anna vor Administratorprüfung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung')
    S.loggedIn  = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${K.demoProfileListPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung' && document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'Administrator hat keinen Fachdatenzugriff')
    await require(await evaluate(`![...document.querySelectorAll('nav a')].some((link)=>link.textContent.trim()==='Prüfprofile')`), 'Administrator darf den Navigationspunkt Prüfprofile nicht sehen')
    return 'Prüfprofile-Navigation fehlt und Direktaufruf zeigt Keine Berechtigung'
  })

  await step('US-3.10 Manager ernennt keinen Manager', async () => {
    await logout('Administrator für Managergrenze abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Managergrenze')
    S.loggedIn  = false
    await fill('#username', demoManagerName); await fill('#password', onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna für Managergrenze anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`, 'anna für Managergrenze angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${K.demoManagerAssignmentPath }`)
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoManagerAssignmentPath )} && document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Managerzuordnung ist für anna nicht verfügbar')
    const response = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then((r)=>r.json()); const result=await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(demoClientName)}/managers`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({username:${JSON.stringify(demoInspectorName)}}),cache:'no-store'}); return {status:result.status,body:await result.json().catch(()=>({}))} })()`)
    await require(response.status === 403 && response.body.code === 'FORBIDDEN', `Manager-POST soll 403 FORBIDDEN liefern, erhielt ${response.status} ${response.body.code ?? ''}`)
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Folgezustand: anna auf Prüfprofil Standard')
    return 'Manageraktion nicht angeboten; direkter POST liefert 403 FORBIDDEN'
  })

  // Abzug vor US-3.11-Testdaten: Er bleibt ein reproduzierbarer Stand für die E3-Storyschritte.
  if (snapshotDir) {
    await step('Abzug erzeugen: vor Aufräumen und Mandant löschen', async () => createSnapshot())
  }

  // Das US-3.11-Teilszenario endet als anna auf dem eigenen Prüfobjekt im Hilfsmandanten.
  const decimalCategoryName = `Dezimalkategorie ${K.clientSuffix }`

  const decimalTypeName = `Dezimaltyp ${K.clientSuffix }`

  const decimalSecondTypeName = `Dezimaltyp B ${K.clientSuffix }`

  const decimalUnitName = `Dezimalraum ${K.clientSuffix }`

  await step('US-3.11 Dezimal-Standardmenge', async () => {
    const helpers = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(response=>response.json())`)
    const helper = helpers.clients?.find(client=>client.name.startsWith('Prüfprofile '))
    await require(Boolean(helper), 'Der Abzug enthält keinen dem Manager zugeordneten Prüfprofil-Hilfsmandanten')
    S.profileHelperClientName  = helper.name
    const targetUnitPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/units-under-test/${encodeURIComponent(decimalUnitName)}`
    const setup = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};const base='/api/clients/'+encodeURIComponent(${JSON.stringify(S.profileHelperClientName )})
      const post=async(path,body)=>{const response=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});return {status:response.status,body:await response.json().catch(()=>({}))}}
      const category=await post('/categories',{name:${JSON.stringify(decimalCategoryName)}});if(category.status!==201)return {where:'category',...category}
      const first=await post('/check-element-types',{name:${JSON.stringify(decimalTypeName)},unit:'m²'});if(first.status!==201)return {where:'first type',...first}
      const second=await post('/check-element-types',{name:${JSON.stringify(decimalSecondTypeName)},unit:'Stück'});if(second.status!==201)return {where:'second type',...second}
      for(const type of [${JSON.stringify(decimalTypeName)},${JSON.stringify(decimalSecondTypeName)}]){const assigned=await post('/categories/'+encodeURIComponent(${JSON.stringify(decimalCategoryName)})+'/check-element-types',{checkElementType:type,importance:5});if(assigned.status!==201)return {where:'assignment',...assigned}}
      const unit=await post('/units-under-test',{name:${JSON.stringify(decimalUnitName)},category:${JSON.stringify(decimalCategoryName)}});if(unit.status!==201)return {where:'unit',...unit}
      return {ok:true}
    })()`)
    await require(setup.ok, `Eigene Dezimal-Testdaten konnten nicht angelegt werden: ${JSON.stringify(setup)}`)
    await navigateDirect(`${baseUrl}${targetUnitPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(targetUnitPath)}&&!!document.querySelector('.check-elements h2')&&!!document.querySelector('[role=combobox]')`, 'Konkretes Prüfmerkmalformular für Dezimalwert')
    const selectType = async (name, description) => {
      await fill('[role=combobox]', name)
      await waitExpression(`[...document.querySelectorAll('[role=option]')].some(option=>option.textContent.trim().startsWith(${JSON.stringify(`${name} (`)}))`, `${description}: Auswahloption`)
      await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    }
    await selectType(decimalTypeName, 'Dezimaltyp auswählen')
    const beforeCreate = checkElementCreateRequests.length
    await fill('#check-element-default-quantity', '12,5')
    await click(`document.querySelector('button[type=submit]')`, 'Dezimalwert anlegen')
    await waitExpression(`[...document.querySelectorAll('.check-elements__list li')].some(item=>item.textContent.includes(${JSON.stringify(decimalTypeName)})&&item.textContent.includes('Standardmenge 12,5'))`, 'Anzeige der angelegten Standardmenge')
    await require(checkElementCreateRequests.length===beforeCreate+1, `Anlegen muss genau eine Anfrage erzeugen, erhalten ${checkElementCreateRequests.length-beforeCreate}`)
    const request = checkElementCreateRequests.at(-1)
    await require(request?.postData && JSON.parse(request.postData).defaultQuantity===12.5, `Anfrage enthält nicht den JSON-Dezimalwert 12.5: ${request?.postData}`)

    await navigateDirect(`${baseUrl}${targetUnitPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(targetUnitPath)}&&!![...document.querySelectorAll('.check-elements__list li')].find(item=>item.textContent.includes(${JSON.stringify(decimalTypeName)})&&item.textContent.includes('Standardmenge 12,5'))`, 'Neugeladene Standardmenge')
    await selectType(decimalSecondTypeName, 'Zweiter Dezimaltyp auswählen')
    const beforeInvalid = checkElementCreateRequests.length
    await fill('#check-element-default-quantity', '12.5')
    await click(`document.querySelector('button[type=submit]')`, 'Punkt als Dezimaltrennzeichen ablehnen')
    await waitExpression(`document.querySelector('#check-element-default-quantity-error')?.textContent.trim()==='Geben Sie die Standardmenge als Zahl mit Komma an, zum Beispiel 12,5.'&&document.activeElement===document.querySelector('#check-element-default-quantity')`, 'Formatfehler und Fokus am Standardmengenfeld')
    await require(await evaluate(`document.querySelector('#check-element-default-quantity').value==='12.5'`), 'Ungültige Eingabe blieb nicht erhalten')
    await require(checkElementCreateRequests.length===beforeInvalid, 'Formatfehler hat eine Anfrage gesendet')

    const trigger = `button[aria-label=${JSON.stringify(`Standardmenge von ‚${decimalTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Dezimalwert ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')&&document.querySelector('#check-element-edit-default-quantity').value==='12,5'`, 'Vorbelegtes Komma im Ändern-Formular')
    await fill('#check-element-edit-default-quantity', '7,125')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find(item=>item.textContent.includes(${JSON.stringify(decimalTypeName)})&&item.textContent.includes('Standardmenge 7,125'))`, 'Geänderte Standardmenge 7,125')
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim()==='Prüfmerkmale (1)'`), 'Anzahl der Prüfmerkmale nach Fehlerpfad stimmt nicht')
    // Zustand am Abschnittsende: anna ist auf dem eigenen Prüfobjekt im Prüfprofil-Hilfsmandanten angemeldet.
    return '12,5 als JSON-Zahl gespeichert und nach Neuladen angezeigt; Punkt ohne Request abgelehnt; Änderung auf 7,125 angezeigt'
  })

  // Der Abzug enthält den Hilfsmandanten vor der Bereinigung und ohne US-3.11-Testdaten.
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

  await step('US-3.10 Mandantengrenze Prüfprofile', async () => {
    await logout('Vor Mandantengrenze als Administrator anmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator für Mandantengrenze anmelden')
    S.loggedIn =false
    await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als Administrator für Mandantengrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator für Mandantengrenze angemeldet')
    S.loggedIn =true
    const boundaryClientName=`Prüfprofil fremd ${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const created=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const r=await fetch('/api/clients',{method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(boundaryClientName)}}),cache:'no-store'});return r.status})()`)
    await require(created===201,`Zweiter Mandant konnte nicht erstellt werden: ${created}`)
    await logout('Administrator vor Mandantengrenze abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für Mandantengrenze anmelden')
    S.loggedIn =false
    await fill('#username',demoManagerName);await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna zur Mandantengrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna zur Mandantengrenze angemeldet')
    S.loggedIn =true
    const path=`/my-clients/${encodeURIComponent(boundaryClientName)}/profiles`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`,'Prüfprofiladresse des fremden Mandanten zeigt Nichtvorhanden')
    await logout('anna vor temporärer Mandantenbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator zur temporären Mandantenbereinigung anmelden')
    S.loggedIn =false
    await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Administrator zur temporären Mandantenbereinigung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator zur temporären Mandantenbereinigung angemeldet')
    S.loggedIn =true
    const removed=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());return fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(boundaryClientName)}),{method:'DELETE',headers:{'X-CSRF-Token':s.csrfToken},cache:'no-store'}).then(r=>r.status)})()`)
    await require(removed===204,`Temporärer Mandant konnte nicht entfernt werden: ${removed}`)
    await logout('Administrator nach temporärer Mandantenbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für Klinik Nord anmelden')
    S.loggedIn =false
    await fill('#username',demoManagerName);await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna nach Mandantengrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna nach Mandantengrenze angemeldet')
    S.loggedIn =true
    await navigateDirect(`${baseUrl}${K.demoManagerClientPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.demoManagerClientPath )}&&document.querySelector('h1')?.textContent.trim()==='Klinik Nord'`,'Folgezustand: anna auf Klinik Nord')
    return 'Administrator erstellt und löscht den Fremdmandanten; anna sieht dessen Profiladresse nicht und endet auf Klinik Nord'
  })

  // E2-Rollenprüfungen bleiben als eigene Schritte neben den neuen Prüfprofil-Prüfungen.
  // Folgezustand: Anna ist auf dem Detail des Prüfprofils Standard angemeldet.
  await step('Prüfer ohne Pflegefunktionen', async () => {
    await logout('anna vor E2-Prüferprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'ben für E2-Prüferprüfung anmelden')
    S.loggedIn =false
    await fill('#username',demoInspectorName);await fill('#password',onlyPrefix ? seed.ben.password : demoBenNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als ben für E2-Prüferprüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoInspectorName)})`,'ben für E2-Prüferprüfung angemeldet')
    S.loggedIn =true
    await navigateDirect(`${baseUrl}${K.demoCategoriesPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`,'Prüfer hat keinen Kategoriezugriff')
    return 'ben kann die E2-Pflegefunktionen nicht öffnen'
  })

  await step('Administrator ohne Fachdaten', async () => {
    await logout('ben vor E2-Administratorprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator für E2-Prüfung anmelden')
    S.loggedIn =false
    await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als Administrator für E2-Prüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator für E2-Prüfung angemeldet')
    S.loggedIn =true
    await navigateDirect(`${baseUrl}${K.demoCategoriesPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`,'Administrator hat keinen Kategoriezugriff')
    return 'Administrator kann die E2-Fachdaten nicht öffnen'
  })

  await step('Manager ernennt keinen Manager', async () => {
    await logout('Administrator vor E2-Managergrenze abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für E2-Managergrenze anmelden')
    S.loggedIn =false
    await fill('#username',demoManagerName);await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna für E2-Managergrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna für E2-Managergrenze angemeldet')
    S.loggedIn =true
    await navigateDirect(`${baseUrl}${K.demoManagerAssignmentPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`,'Manager darf Managerzuordnung nicht öffnen')
    const response=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(demoClientName)}/managers`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({username:${JSON.stringify(demoInspectorName)}}),cache:'no-store'});return {status:r.status,body:await r.json().catch(()=>({}))}})()`)
    await require(response.status===403&&response.body.code==='FORBIDDEN',`E2-Manager-POST erwartete 403 FORBIDDEN, erhielt ${response.status} ${response.body.code??''}`)
    return 'Managerzuordnung nicht angeboten; POST bleibt mit 403 FORBIDDEN geschützt'
  })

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

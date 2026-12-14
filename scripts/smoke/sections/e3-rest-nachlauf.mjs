export async function run(ctx) {
  const { step, evaluate, require, profileHelperClientName, randomBytes, navigateDirect, baseUrl, waitExpression, click, send, restoreWindowViewport, clickText, logout, loggedIn, fill, newPassword, deletionManagerNewPassword, demoCategoryPath, demoCategoryName, profileDeleteRequests, pressEscape, doubleClick, demoClientName, demoProfileListPath, demoProfileName, demoProfilePath, demoVisibleQualityName, demoSmellQualityName, demoFlurCategoryName, demoGeruchTypeName, demoFensterTypeName, demoTypeName, demoProfileApiPath, demoManagerClientPath, demoUnitsPath, categoryTypeDeleteRequests, demoCategoriesPath, S, K } = ctx

  // US-3.6 nutzt ausschließlich den E3-Hilfsmandanten. Die angelegten Inhalte bleiben dort bewusst bestehen;
  // bestehende US-3.x-Aufräumschritte am Demo-Mandanten bleiben dadurch unverändert. Endzustand: anna auf Sanitärdetail.
  await step('US-3.6 Löschblockaden durch Prüfprofile', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.6')
    S.profileHelperClientName  = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profile = `Blockade ${suffix}`
    const category = `Löschprobe ${suffix}`
    const checkType = `Merkmal ${suffix}`
    const qualityType = `Sauber ${suffix}`
    const api = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const b=await r.json().catch(()=>({}));return {status:r.status,code:b.code}}
      const ready=(r,code)=>r.status===201||(r.status===409&&r.code===code)
      const profileResult=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profile)}})
      const categoryResult=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(category)}})
      const typeResult=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'Stück'})
      const assignmentResult=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const qualityTypeResult=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(qualityType)}})
      const cellResult=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-elements`)},{category:${JSON.stringify(category)},checkElementType:${JSON.stringify(checkType)},qualityElementType:${JSON.stringify(qualityType)}})
      return {profile:ready(profileResult,'PROFILE_ALREADY_EXISTS'),category:ready(categoryResult,'CATEGORY_ALREADY_EXISTS'),type:ready(typeResult,'CHECK_ELEMENT_TYPE_ALREADY_EXISTS'),assignment:ready(assignmentResult,'CATEGORY_TYPE_ALREADY_EXISTS'),qualityType:ready(qualityTypeResult,'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'),cell:cellResult.status===201||(cellResult.status===409&&cellResult.code==='QUALITY_ELEMENT_ALREADY_EXISTS'),profileStatus:profileResult,categoryStatus:categoryResult,typeStatus:typeResult,assignmentStatus:assignmentResult,qualityTypeStatus:qualityTypeResult,cellStatus:cellResult}
    })()`)
    await require(result.profile && result.category && result.type && result.assignment && result.qualityType && result.cell,
      `US-3.6-Daten konnten nicht angelegt werden: ${JSON.stringify(result)}`)

    const categoryPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/categories/${encodeURIComponent(category)}`
    const assignmentButton = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${checkType}‘ entfernen`)}]`
    await navigateDirect(`${baseUrl}${categoryPath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(assignmentButton)})`, 'Konkrete Zuordnung für US-3.6')
    await click(`document.querySelector(${JSON.stringify(assignmentButton)})`, 'US-3.6 Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.6 Profilblockade auslösen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(profile)})`, 'Zuordnungsdialog nennt das Prüfprofil')
    await waitExpression(`document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt auf der Zuordnungsaktion')
    const assignmentAlertText = await evaluate(`document.querySelector('.reference-conflict[role=alert]')?.innerText ?? 'kein Alert'`)
    await require(assignmentAlertText.includes('Betroffenes Prüfprofil (1):') && assignmentAlertText.includes('Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.'), `Zuordnungsblockade hat keine lesbare Einleitung oder Handlung: ${assignmentAlertText}`)
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(assignmentButton)})`), 'Zuordnung wurde trotz Prüfprofil gelöscht')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320 && document.documentElement.scrollWidth<=320 && !!document.querySelector('dialog[open] .reference-conflict[role=alert]') && !!document.querySelector('dialog[open] button')`, 'Zuordnungsblockade bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.6 Zuordnungsdialog schließen')

    const categoryButton = `button[aria-label=${JSON.stringify(`Kategorie ‚${category}‘ löschen`)}]`
    await click(`document.querySelector(${JSON.stringify(categoryButton)})`, 'US-3.6 Kategorie löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.6 Kategorieblockade auslösen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(profile)})`, 'Kategorie bleibt offen und nennt Prüfprofil')
    await waitExpression(`document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt auf der Kategorieaktion')
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.6 Kategoriedialog schließen')

    const profileOnlyClientName = `Profilblockade ${suffix}`
    await logout('anna vor US-3.6 Profilmandant abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für Profilmandant')
    S.loggedIn  = false
    await fill('#username','security_admin'); await fill('#password',newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-3.6 Profilmandant als Administrator anlegen')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Profilmandant angemeldet')
    S.loggedIn  = true
    const clientCreated = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};const client=await fetch('/api/clients',{method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(profileOnlyClientName)}}),cache:'no-store'});const body=await client.json().catch(()=>({}));if(client.status!==201)return {status:client.status,code:body.code};const assigned=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(profileOnlyClientName)})+'/managers',{method:'POST',headers,body:JSON.stringify({username:'anna'}),cache:'no-store'});const assignedBody=await assigned.json().catch(()=>({}));return {status:assigned.status,code:assignedBody.code}})()`)
    await require(clientCreated.status === 201, `Profilmandant konnte nicht erstellt/zugeordnet werden: ${clientCreated.status} ${clientCreated.code ?? ''}`)
    await logout('Administrator vor Profilanlage im Profilmandanten abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'anna für Profilanlage anmelden')
    S.loggedIn  = false
    await fill('#username','anna'); await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'anna für Profilanlage anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna für Profilanlage angemeldet')
    S.loggedIn  = true
    const profileOnlyResult = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(profileOnlyClientName)}/profiles`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(`Einzelprofil ${suffix}`)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));return {status:response.status,code:body.code}})()`)
    await require(profileOnlyResult.status === 201, `Profil für Profilmandant konnte nicht angelegt werden: ${profileOnlyResult.status} ${profileOnlyResult.code ?? ''}`)

    await logout('anna vor US-3.6 Mandantenlöschprüfung abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für US-3.6')
    S.loggedIn  = false
    await fill('#username','security_admin'); await fill('#password',newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-3.6 als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für US-3.6 angemeldet')
    S.loggedIn  = true
    const clientPath = `/clients/${encodeURIComponent(profileOnlyClientName)}/rename`
    const clientDelete = `button[aria-label=${JSON.stringify(`Mandant ‚${profileOnlyClientName}‘ mit allen Daten löschen`)}]`
    await navigateDirect(`${baseUrl}${clientPath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(clientDelete)})`, 'Konkrete Mandantenlöschaktion nach Direktnavigation')
    await click(`document.querySelector(${JSON.stringify(clientDelete)})`, 'US-3.6 Mandantenlöschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] p')?.textContent.includes('Endgültig entfernt werden: 1 Prüfprofil')`, 'US-3.6 Zählung des freigegebenen Hilfsprofils')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.6 Mandant mit Prüfprofil bestätigen')
    await waitExpression(`location.pathname==='/clients'&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(profileOnlyClientName)}))`, 'US-3.6 Hilfsmandant mitsamt Profil entfernt')
    await logout('Administrator nach US-3.6 abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'anna nach US-3.6 anmelden')
    S.loggedIn  = false
    await fill('#username','anna'); await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'anna nach US-3.6 anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna nach US-3.6 angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Sanitärdetail')
    return 'Zuordnung und Kategorie durch Profil blockiert; separater Mandant mit Profil in einem Schritt entfernt; anna endet auf Sanitärdetail'
  })

  // US-3.7 folgt auf US-3.6, anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  // Endzustand: anna ist wieder auf der Detailseite Sanitär; Profil, Kategorie, Typen, Zuordnung und Prüfobjekt
  // mit Zufallssuffix bleiben ausschließlich im Hilfsmandanten (sie blockieren dessen Löschung bewusst).
  await step('US-3.7 Notwendige Bewertungen vorbereiten', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.7')
    S.profileHelperClientName  = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profile = `Vorschau ${suffix}`
    const category = `Vorschau ${suffix}`
    const checkType = `Sauberkeit ${suffix}`
    const firstQualityType = `sichtbar sauber ${suffix}`
    const secondQualityType = `geruchsfrei ${suffix}`
    const unit = `WC ${suffix}`
    const secondUnit = `Waschbecken ${suffix}`
    const api = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const value=await response.json().catch(()=>({}));return {status:response.status,code:value.code}}
      const profile=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profile)}})
      const category=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(category)}})
      const type=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'m²'})
      const assignment=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const first=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(firstQualityType)}})
      const second=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(secondQualityType)}})
      const unit=await post(${JSON.stringify(`${api}/units-under-test`)},{name:${JSON.stringify(unit)},category:${JSON.stringify(category)}})
      const secondUnit=await post(${JSON.stringify(`${api}/units-under-test`)},{name:${JSON.stringify(secondUnit)},category:${JSON.stringify(category)}})
      return {profile,category,type,assignment,first,second,unit,secondUnit}
    })()`)
    await require(result.profile.status === 201, `Prüfprofil für US-3.7 konnte nicht angelegt werden: ${result.profile.status} ${result.profile.code ?? ''}`)
    await require(result.category.status === 201 && result.type.status === 201 && result.assignment.status === 201 && result.first.status === 201 && result.second.status === 201 && result.unit.status === 201 && result.secondUnit.status === 201,
      `Eigene Daten für US-3.7 konnten nicht vollständig angelegt werden: ${JSON.stringify(result)}`)
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(profile)}`
    await navigateDirect(`${baseUrl}${detailPath}?tab=required-ratings`)
    await waitExpression(`!!document.querySelector('[role=tab][aria-selected=true]') && document.querySelector('[role=tab][aria-selected=true]').textContent.trim()==='Notwendige Bewertungen' && document.querySelector('.required-ratings')?.innerText.includes('Dieses Prüfprofil verlangt noch keine Bewertungen.')`, 'Konkreter Leerzustand des eigenen Prüfprofils')
    await require(await evaluate(`new URLSearchParams(location.search).get('tab')==='required-ratings'`), 'Notwendige Bewertungen stehen nicht in der Adresse')
    await require(await evaluate(`document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(unit)}) && document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(secondUnit)})`), 'Beide Prüfobjekte ohne Qualitätsmerkmal werden nicht als abgedeckt angezeigt')
    await navigateDirect(`${baseUrl}${detailPath}?tab=quality-elements`)
    const firstLabel = `${category}, ${checkType}, ${firstQualityType}`
    const secondLabel = `${category}, ${checkType}, ${secondQualityType}`
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(firstLabel)}) && !![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(secondLabel)})`, 'Konkrete Zellen der eigenen Matrix nach Direktnavigation')
    await click(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(firstLabel)})+']')`, 'US-3.7 erste Zelle in der Matrix setzen')
    await waitExpression(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(firstLabel)})+']')?.checked`, 'Erste Matrixzelle gesetzt')
    await click(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(secondLabel)})+']')`, 'US-3.7 zweite Zelle in der Matrix setzen')
    await waitExpression(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(secondLabel)})+']')?.checked`, 'Zweite Matrixzelle gesetzt')
    await click('document.querySelector("#profile-tab-required-ratings")', 'US-3.7 Tab Notwendige Bewertungen öffnen')
    await waitExpression(`new URLSearchParams(location.search).get('tab')==='required-ratings' && document.querySelector('.required-ratings__summary')?.textContent.trim()==='4 notwendige Bewertungen für 2 Prüfobjekte' && document.querySelector('.required-ratings__covered')?.textContent.trim()==='Alle Prüfobjekte sind abgedeckt.'`, 'Tabwechsel lädt alle vier Bewertungen für beide Prüfobjekte und bestätigt Abdeckung')
    await require(await evaluate(`!document.documentElement.scrollWidth || document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Vorschau erzeugt horizontales Seitenscrollen')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320 && document.documentElement.scrollWidth<=320 && document.querySelector('.required-ratings__summary')?.textContent.includes('4 notwendige Bewertungen') && document.querySelectorAll('.required-ratings__group').length===2 && document.querySelector('.required-ratings__group li')?.textContent.includes(${JSON.stringify(secondQualityType)})`, 'Vorschau bei 320 px vollständig und ohne horizontales Scrollen')
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Eigene Vorschau erst leer, danach 4 Bewertungen für zwei Prüfobjekte nach Matrixänderung; URL und 320 px geprüft; eigene Daten bleiben im Hilfsmandanten'
  })

  // US-3.8 folgt auf US-3.7; Ergebniszustand bleibt anna angemeldet auf der Detailseite Sanitär.
  // Eigene Profile und Matrixdaten bleiben im Hilfsmandanten; die zwei Typen erlauben Blockade und Happy Path.
  await step('US-3.8 Qualitätsmerkmaltyp löschen', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.8')
    S.profileHelperClientName  = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profile = `Löschtest ${suffix}`
    const category = `Löschtest ${suffix}`
    const checkType = `Prüfmerkmal ${suffix}`
    const blockedType = `Blockiert ${suffix}`
    const removableType = `Frei ${suffix}`
    const api = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const value=await response.json().catch(()=>({}));return {status:response.status,code:value.code}}
      const profile=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profile)}})
      const category=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(category)}})
      const type=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'m²'})
      const assignment=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const blocked=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(blockedType)}})
      const removable=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(removableType)}})
      const matrix=await fetch(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-elements`)},{cache:'no-store'}).then(r=>r.json())
      const sessionAfter=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const cell=await fetch(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-elements`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':sessionAfter.csrfToken},body:JSON.stringify({category:${JSON.stringify(category)},checkElementType:${JSON.stringify(checkType)},qualityElementType:${JSON.stringify(blockedType)}}),cache:'no-store'})
      const body=await cell.json().catch(()=>({}))
      return {profile,category,type,assignment,blocked,removable,cell:{status:cell.status,code:body.code},matrix}
    })()`)
    await require(result.profile.status === 201, `Prüfprofil für US-3.8 konnte nicht angelegt werden: ${result.profile.status} ${result.profile.code ?? ''}`)
    await require(result.category.status === 201 && result.type.status === 201 && result.assignment.status === 201 && result.blocked.status === 201 && result.removable.status === 201 && result.cell.status === 201,
      `Eigene Daten für US-3.8 konnten nicht vollständig angelegt werden: ${JSON.stringify(result)}`)
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(profile)}`
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`document.querySelectorAll('.quality-element-types__list li').length===2`, 'Beide eigenen Qualitätsmerkmaltypen nach Direktnavigation')
    const initialTypeCount = await evaluate(`Number(document.querySelector('[role=tab][aria-selected=true]')?.textContent.match(/[0-9]+/)?.[0])`)
    const blockedAction = `button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${blockedType}‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(blockedAction)})`, 'Konkrete Blockadeaktion nach Direktnavigation')
    await click(`document.querySelector(${JSON.stringify(blockedAction)})`, 'US-3.8 Blockadedialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement===document.querySelector('dialog[open] button:not(.button--danger)')`, 'Sicherer Dialogfokus auf Abbrechen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.8 blockiertes Löschen bestätigen')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.innerText.includes(${JSON.stringify(`${category} / ${checkType}`)}) && document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Blockade nennt Kategorie / Prüfmerkmaltyp und fokussiert die Aktion')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(blockedAction)})`), 'Blockiertes Löschen hat den Typ aus der Liste entfernt')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await require(await evaluate(`innerWidth===320 && document.documentElement.scrollWidth<=320 && !!document.querySelector('dialog[open] [role=alert]')`), 'US-3.8 Blockadedialog bei 320 px vollständig und ohne horizontales Scrollen')
    await restoreWindowViewport()
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.8 Blockadedialog schließen')
    const freeAction = `button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${removableType}‘ löschen`)}]`
    await click(`document.querySelector(${JSON.stringify(freeAction)})`, 'US-3.8 Dialog für unbenutzten Typ öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.8 unbenutzten Typ löschen')
    await waitExpression(`!document.querySelector(${JSON.stringify(freeAction)}) && Number(document.querySelector('[role=tab][aria-selected=true]')?.textContent.match(/[0-9]+/)?.[0])===${initialTypeCount - 1}`, 'Erfolgreiches Löschen aktualisiert den Zähler')
    await require(await evaluate(`document.activeElement===document.querySelector('.profile-detail h1')`), `Fokus nach erfolgreichem Löschen liegt auf ${await evaluate(`document.activeElement?.tagName+' '+document.activeElement?.className+' '+document.activeElement?.textContent`)}, erwartet wird die h1`)
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Blockade durch gesetztes Qualitätsmerkmal belegt; unbenutzter Typ gelöscht, Zähler und h1-Fokus geprüft; anna endet auf Sanitärdetail; Hilfsdaten bleiben im Hilfsmandanten'
  })

  // US-3.9 endet wie der Folgeschritt: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  // Alle US-3.9-Profile und die eigens angelegte Kategorie/Prüfmerkmaltyp-Zuordnung werden entfernt.
  await step('US-3.9 Prüfprofil löschen', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.9')
    S.profileHelperClientName  = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profileName = `Kaskade ${suffix}`
    const categoryName = `Löschprofil ${suffix}`
    const checkTypeName = `Oberfläche ${suffix}`
    const qualityTypeName = `Sauber ${suffix}`
    const api = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}`
    const profilePath = `${api}/profiles/${encodeURIComponent(profileName)}`
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(profileName)}`
    const created = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const b=await r.json().catch(()=>({}));return {status:r.status,code:b.code}}
      const profile=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profileName)}})
      const category=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(categoryName)}})
      const type=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkTypeName)},unit:'Stück'})
      const assignment=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(categoryName)}/check-element-types`)},{checkElementType:${JSON.stringify(checkTypeName)},importance:5})
      const qualityType=await post(${JSON.stringify(`${profilePath}/quality-element-types`)},{name:${JSON.stringify(qualityTypeName)}})
      const cell=await post(${JSON.stringify(`${profilePath}/quality-elements`)},{category:${JSON.stringify(categoryName)},checkElementType:${JSON.stringify(checkTypeName)},qualityElementType:${JSON.stringify(qualityTypeName)}})
      return {profile,category,type,assignment,qualityType,cell}
    })()`)
    await require(created.profile.status === 201 && created.category.status === 201 && created.type.status === 201
      && created.assignment.status === 201 && created.qualityType.status === 201 && created.cell.status === 201,
      `Eigene Löschdaten konnten nicht vollständig angelegt werden: ${JSON.stringify(created)}`)

    await navigateDirect(`${baseUrl}${detailPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (1)' && document.querySelector('#profile-tab-elements')?.textContent.trim()==='Qualitätsmerkmale (1)'`, 'Konkrete Detailaktion und geladene Anzahlen nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    try {
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'US-3.9 Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim()===${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen?`)} && document.activeElement?.textContent.trim()==='Abbrechen'`, 'Dialog benennt das eigene Profil und startet sicher bei Abbrechen')
      await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.includes('sein 1 Qualitätsmerkmal') && document.querySelector('dialog[open] p')?.textContent.includes('sein 1 Qualitätsmerkmaltyp')`), 'Dialog benennt die geladenen Anzahlen nicht singular')
      await require(await evaluate(`innerWidth===320 && document.documentElement.scrollWidth<=320 && [...document.querySelectorAll('dialog[open] button')].filter(b=>!b.disabled).length===2`), 'Dialog oder Aktionen bei 320 px nicht erreichbar')
      const beforeCancel = profileDeleteRequests.length
      await pressEscape()
      await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement===document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt und gibt Fokus an Auslöser zurück')
      await require(profileDeleteRequests.length === beforeCancel, 'Abbrechen oder Escape hat DELETE gesendet')
    } finally { await restoreWindowViewport() }

    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'US-3.9 Bestätigungsdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim()==='Abbrechen'`, 'Dialog sicher erneut geöffnet')
    const beforeDelete = profileDeleteRequests.length
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.9 Prüfprofil löschen (Doppelklick)')
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    await waitExpression(`location.pathname===${JSON.stringify(listPath)} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Prüfprofilliste nach ersetzendem Löschen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Profillöschung auf Listen-h1')
    await waitExpression(`![...document.querySelectorAll('tbody a')].some(a=>a.textContent.trim()===${JSON.stringify(profileName)})`, 'Gelöschtes Profil fehlt in aktualisierter Liste')
    await require(profileDeleteRequests.length === beforeDelete + 1 && profileDeleteRequests.at(-1)?.status === 204,
      `Erwartet genau ein Profil-DELETE mit 204, erhielt ${profileDeleteRequests.length - beforeDelete} / ${profileDeleteRequests.at(-1)?.status}`)
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')

    const recreated = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};const response=await fetch(${JSON.stringify(`${api}/profiles`)},{method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(profileName)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));const types=await fetch(${JSON.stringify(`${profilePath}/quality-element-types`)},{cache:'no-store'});const typeBody=await types.json().catch(()=>({}));return {status:response.status,code:body.code,typeCount:typeBody.qualityElementTypes?.length}})()`)
    await require(recreated.status === 201 && recreated.typeCount === 0,
      `Gleichnamiges neues Profil nicht ohne Qualitätsmerkmaltypen angelegt: ${JSON.stringify(recreated)}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`!![...document.querySelectorAll('tbody a')].find(a=>a.textContent.trim()===${JSON.stringify(profileName)})`, 'Neuer Profilname erscheint wieder in der Profilliste')
    const recreatedCleanup = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());return fetch(${JSON.stringify(profilePath)},{method:'DELETE',headers:{'X-CSRF-Token':session.csrfToken},cache:'no-store'}).then(r=>r.status)})()`)
    await require(recreatedCleanup === 204, `Gleichnamiges Profil zur Bereinigung konnte nicht gelöscht werden: ${recreatedCleanup}`)
    const cleanup = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'X-CSRF-Token':session.csrfToken};const category=await fetch(${JSON.stringify(`${api}/categories/${encodeURIComponent(categoryName)}`)},{method:'DELETE',headers,cache:'no-store'});const type=await fetch(${JSON.stringify(`${api}/check-element-types/${encodeURIComponent(checkTypeName)}`)},{method:'DELETE',headers,cache:'no-store'});return {category:category.status,type:type.status}})()`)
    await require(cleanup.category === 204 && cleanup.type === 204, `Eigene Hilfsdaten nicht vollständig bereinigt: ${JSON.stringify(cleanup)}`)

    const staleProfile = `Nichtmehr ${suffix}`
    const stalePath = `${api}/profiles/${encodeURIComponent(staleProfile)}`
    const staleCreated = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${api}/profiles`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(staleProfile)}}),cache:'no-store'});return response.status})()`)
    await require(staleCreated === 201, `Profil für 404-Gegenprobe konnte nicht angelegt werden: ${staleCreated}`)
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(staleProfile)}`)
    const staleTrigger = `button[aria-label=${JSON.stringify(`Prüfprofil ‚${staleProfile}‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(staleTrigger)})`, 'Konkrete Profilaktion für zwischenzeitliches Löschen')
    const removedElsewhere = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());return fetch(${JSON.stringify(stalePath)},{method:'DELETE',headers:{'X-CSRF-Token':session.csrfToken},cache:'no-store'}).then(r=>r.status)})()`)
    await require(removedElsewhere === 204, `Profil für 404-Fall wurde nicht vorab gelöscht: ${removedElsewhere}`)
    await click(`document.querySelector(${JSON.stringify(staleTrigger)})`, 'US-3.9 zwischenzeitlich gelöschtes Profil öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.9 404 im Löschdialog auslösen')
    await waitExpression(`!!document.querySelector('dialog[open] [role=alert]') && document.querySelector('dialog[open] [role=alert]').textContent.trim()==='Dieses Prüfprofil existiert nicht mehr.' && !!document.querySelector('dialog[open]')`, '404 hält den Dialog mit verständlicher Meldung offen')
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.9 404-Dialog schließen')
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Dieses Prüfprofil existiert nicht mehr.' && !![...document.querySelectorAll('a.manager-back-link--top')].find(a=>a.textContent.trim()==='Zurück zu den Prüfprofilen')`, 'Schließen des 404-Dialogs lädt den Zustand mit Listenrückweg oben im Inhalt')
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Ein DELETE 204 bei Doppelklick; Zahlen, Abbruch/Escape, h1-Fokus und 404-Neuladen geprüft; Name wiederverwendbar, Hilfsdaten bereinigt; anna zurück auf Sanitärdetail'
  })

  // US-3.10 ist eine zusammenhängende Reise in Klinik Nord. Die E2-Daten Sanitär,
  // Sauberkeit, WC und anna werden erweitert statt dupliziert. Seed-Teilläufe laufen
  // ab dem Abzug mit --only "US-3.10" und --login anna; sie brauchen keine E2-Schritte.
  await step('US-3.10 Prüfprofil und Qualitätsmerkmaltypen anlegen', async () => {
    const reset = await evaluate(`(async()=>{
      const base='/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)});const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'X-CSRF-Token':s.csrfToken}
      const get=async(path)=>fetch(path,{cache:'no-store'}).then(async r=>({ok:r.ok,body:await r.json().catch(()=>({}))}))
      const del=async(path)=>fetch(path,{method:'DELETE',headers,cache:'no-store'}).then(r=>r.status)
      const profiles=await get(base+'/profiles');for(const p of profiles.body.profiles??[])await del(base+'/profiles/'+encodeURIComponent(p.name))
      const units=await get(base+'/units-under-test');for(const u of units.body.unitsUnderTest??[]){const d=await get(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements');for(const e of d.body.checkElements??[])await del(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements/'+encodeURIComponent(e.checkElementType));await del(base+'/units-under-test/'+encodeURIComponent(u.name))}
      const categories=await get(base+'/categories');for(const c of categories.body.categories??[]){const d=await get(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types');for(const t of d.body.checkElementTypes??[])await del(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types/'+encodeURIComponent(t.name));if(c.name!=='Sanitär')await del(base+'/categories/'+encodeURIComponent(c.name))}
      const types=await get(base+'/check-element-types');for(const t of types.body.checkElementTypes??[])if(t.name!=='Sauberkeit')await del(base+'/check-element-types/'+encodeURIComponent(t.name))
      return true
    })()`)
    await require(reset, 'Vorherige US-3.10-Demodaten konnten nicht zurückgesetzt werden')
    await navigateDirect(`${baseUrl}${K.demoProfileListPath }/new`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name-hint')?.textContent.includes('Prüfschema von ‚Klinik Nord‘')`, 'Profilformular zeigt den Prüfschemahinweis')
    await require(await evaluate(`!document.querySelector('select') && ![...document.querySelectorAll('input')].some((input)=>input.name.toLowerCase().includes('schema'))`), 'Prüfprofilformular darf kein Schemafeld enthalten')
    await fill('#profile-name', K.demoProfileName )
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil Standard anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(K.demoProfileListPath )} && [...document.querySelectorAll('tbody a')].some((link)=>link.textContent.trim()===${JSON.stringify(K.demoProfileName )})`, 'Standard erscheint in der Prüfprofilliste')
    await click(` [...document.querySelectorAll('tbody a')].find((link)=>link.textContent.trim()===${JSON.stringify(K.demoProfileName )})`, 'Prüfprofil Standard öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(K.demoProfilePath )} && !!document.querySelector('#quality-element-type-name')`, 'Qualitätsmerkmaltypenformular von Standard')
    for (const name of [K.demoVisibleQualityName , K.demoSmellQualityName ]) {
      const exists = await evaluate(`[...document.querySelectorAll('.quality-element-types__list li')].some((item)=>item.textContent.includes(${JSON.stringify(name)}))`)
      if (!exists) {
        await fill('#quality-element-type-name', name)
        await click(`document.querySelector('#profile-panel-types button[type=submit]')`, `${name} anlegen`)
        await waitExpression(`[...document.querySelectorAll('.quality-element-types__list li')].some((item)=>item.textContent.includes(${JSON.stringify(name)}))`, `${name} ist im Profil sichtbar`)
      }
    }
    return 'Standard und beide Qualitätsmerkmaltypen in Klinik Nord angelegt; E2-Schema wird wiederverwendet'
  })

  await step('US-3.10 Qualitätsmerkmaltypen im Standardprofil', async () => {
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (2)' && document.querySelectorAll('.quality-element-types__list li').length===2`, 'Standard zeigt beide Qualitätsmerkmaltypen')
    await require(await evaluate(`['sichtbar sauber','geruchsfrei'].every(name=>[...document.querySelectorAll('.quality-element-types__list li')].some(item=>item.textContent.includes(name)))`), 'Im Standardprofil fehlt ein erwarteter Qualitätsmerkmaltyp')
    return 'Standarddetail zeigt sichtbar sauber und geruchsfrei; Zähler 2'
  })

  await step('US-3.10 Kategorien, Zuordnungen und Prüfobjekte anlegen', async () => {
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const b=await r.json().catch(()=>({}));return {status:r.status,code:b.code}}
      const base='/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})
      const ensure=async(path,body,code)=>{const r=await post(path,body);return r.status===201||(r.status===409&&r.code===code)}
      const flur=await ensure(base+'/categories',{name:${JSON.stringify(K.demoFlurCategoryName )}},'CATEGORY_ALREADY_EXISTS')
      const geruch=await ensure(base+'/check-element-types',{name:${JSON.stringify(K.demoGeruchTypeName )},unit:'Stück'},'CHECK_ELEMENT_TYPE_ALREADY_EXISTS')
      const fenster=await ensure(base+'/check-element-types',{name:${JSON.stringify(K.demoFensterTypeName )},unit:'m²'},'CHECK_ELEMENT_TYPE_ALREADY_EXISTS')
      const sanitaryGeruch=await ensure(base+'/categories/${encodeURIComponent(demoCategoryName)}/check-element-types',{checkElementType:${JSON.stringify(K.demoGeruchTypeName )},importance:3},'CATEGORY_TYPE_ALREADY_EXISTS')
      const sanitaryClean=await ensure(base+'/categories/${encodeURIComponent(demoCategoryName)}/check-element-types',{checkElementType:${JSON.stringify(demoTypeName)},importance:5},'CATEGORY_TYPE_ALREADY_EXISTS')
      const flurClean=await ensure(base+'/categories/${encodeURIComponent(K.demoFlurCategoryName )}/check-element-types',{checkElementType:${JSON.stringify(demoTypeName)},importance:5},'CATEGORY_TYPE_ALREADY_EXISTS')
      const units=[]
      for(const [name,category] of [['WC 1','Sanitär'],['WC 2','Sanitär'],['Flur EG','Flur']]) {
        units.push(await ensure(base+'/units-under-test',{name,category},'UNIT_UNDER_TEST_ALREADY_EXISTS'))
      }
      const checkElement=await ensure(base+'/units-under-test/'+encodeURIComponent('WC 1')+'/check-elements',{checkElementType:'Sauberkeit',defaultQuantity:5},'CHECK_ELEMENT_ALREADY_EXISTS')
      const qualityA=await ensure(${JSON.stringify(K.demoProfileApiPath )}+'/quality-element-types',{name:${JSON.stringify(K.demoVisibleQualityName )}},'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS')
      const qualityB=await ensure(${JSON.stringify(K.demoProfileApiPath )}+'/quality-element-types',{name:${JSON.stringify(K.demoSmellQualityName )}},'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS')
      return {flur,geruch,fenster,sanitaryGeruch,sanitaryClean,flurClean,units,checkElement,qualityA,qualityB}
    })()`)
    await require(result.flur&&result.geruch&&result.fenster&&result.sanitaryGeruch&&result.sanitaryClean&&result.flurClean&&result.units.every(Boolean)&&result.checkElement&&result.qualityA&&result.qualityB, `Schemaerweiterung fehlgeschlagen: ${JSON.stringify(result)}`)
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand: Prüfprofildetail')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=quality-elements`)
    const firstCell = `${demoCategoryName}, ${demoTypeName}, ${K.demoVisibleQualityName }`
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find((input)=>input.getAttribute('aria-label')===${JSON.stringify(firstCell)})`, 'Konkrete Zelle der Profilmatrix sichtbar')
    await require(await evaluate(`!!document.querySelector('#profile-tab-required-ratings') && document.querySelectorAll('.quality-matrix__category').length>=2`), 'Matrix muss die Kategorien als Gruppen zeigen')
    return 'Sanitär, Flur, Prüfobjekte, Zuordnungen und Prüfmerkmal Standardmenge 5 angelegt'
  })

  await step('US-3.10 Haken setzen und Vorschau: 5', async () => {
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=quality-elements`)
    const cells = [
      `${demoCategoryName}, ${demoTypeName}, ${K.demoVisibleQualityName }`,
      `${demoCategoryName}, ${K.demoGeruchTypeName }, ${K.demoSmellQualityName }`,
      `${K.demoFlurCategoryName }, ${demoTypeName}, ${K.demoVisibleQualityName }`,
    ]
    for (const label of cells) {
      const selector = `input[type=checkbox][aria-label=${JSON.stringify(label)}]`
      await waitExpression(`!!document.querySelector(${JSON.stringify(selector)})`, `Matrixzelle ${label}`)
      if (!await evaluate(`document.querySelector(${JSON.stringify(selector)}).checked`)) await click(`document.querySelector(${JSON.stringify(selector)})`, `Matrixhaken ${label} setzen`)
      await waitExpression(`document.querySelector(${JSON.stringify(selector)}).checked`, `Matrixhaken ${label} gespeichert`)
    }
    await click(`document.querySelector('#profile-tab-required-ratings')`, 'Notwendige Bewertungen anzeigen')
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='5 notwendige Bewertungen für 3 Prüfobjekte'`, 'Vorschau enthält fünf notwendige Bewertungen')
    await require(await evaluate(`JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map(e=>e.textContent.trim()))===JSON.stringify(['Flur EG','WC 1','WC 2'])`), 'Prüfobjektgruppen sind nicht alphabetisch sortiert')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelector('.required-ratings__summary')?.textContent.includes('5 notwendige Bewertungen')`, 'Vorschau bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    return 'Drei Matrixhaken persistent; Vorschau 5, alphabetische Gruppen und 320-px-Layout geprüft'
  })

  await step('US-3.10 Matrixhaken bleiben nach Neuladen erhalten', async () => {
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=quality-elements`)
    const labels = [
      `${demoCategoryName}, ${demoTypeName}, ${K.demoVisibleQualityName }`,
      `${demoCategoryName}, ${K.demoGeruchTypeName }, ${K.demoSmellQualityName }`,
      `${K.demoFlurCategoryName }, ${demoTypeName}, ${K.demoVisibleQualityName }`,
    ]
    await waitExpression(`(${JSON.stringify(labels)}).every(label=>[...document.querySelectorAll('input[type=checkbox]')].some(input=>input.getAttribute('aria-label')===label&&input.checked))`, 'Alle drei Matrixhaken nach erneutem Laden sind gesetzt')
    return 'Alle drei Zuordnungen bleiben nach erneuter Navigation ausgewählt'
  })

  await step('US-3.10 Abnahmefall 5, 7, 10', async () => {
    const created = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/units-under-test',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:'WC 3',category:'Sanitär'}),cache:'no-store'});return r.status})()`)
    await require(created===201, `WC 3 konnte nicht angelegt werden: ${created}`)
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=required-ratings`)
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='7 notwendige Bewertungen für 4 Prüfobjekte'`, 'WC 3 erhöht die Vorschau auf sieben Bewertungen')
    const assigned = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/categories/${encodeURIComponent(demoCategoryName)}/check-element-types',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({checkElementType:${JSON.stringify(K.demoFensterTypeName )},importance:2}),cache:'no-store'});return r.status})()`)
    await require(assigned===201, `Zuordnung Fenster konnte nicht angelegt werden: ${assigned}`)
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=required-ratings`)
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='7 notwendige Bewertungen für 4 Prüfobjekte'`, 'Unmarkierte Fensterzuordnung lässt die Vorschau bei sieben')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=quality-elements`)
    const fensterCell = `${demoCategoryName}, ${K.demoFensterTypeName }, ${K.demoSmellQualityName }`
    const fensterSelector = `input[type=checkbox][aria-label=${JSON.stringify(fensterCell)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(fensterSelector)})`, 'Fenster-Matrixzelle sichtbar')
    await click(`document.querySelector(${JSON.stringify(fensterSelector)})`, 'Fenster / geruchsfrei auswählen')
    await waitExpression(`document.querySelector(${JSON.stringify(fensterSelector)}).checked`, 'Fenster-Qualitätsmerkmal gespeichert')
    await click(`document.querySelector('#profile-tab-required-ratings')`, 'Vorschau nach Fensterzuordnung öffnen')
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='10 notwendige Bewertungen für 4 Prüfobjekte'`, 'Fenster erhöht die Vorschau auf zehn Bewertungen')
    await require(await evaluate(`JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map(e=>e.textContent.trim()))===JSON.stringify(['Flur EG','WC 1','WC 2','WC 3'])`), 'Abnahmefallgruppen sind nicht alphabetisch sortiert')
    return 'WC 3: 7; Fensterzuordnung ohne Haken: 7; nach Haken: 10'
  })

  await step('US-3.10 Nicht abgedeckte Prüfobjekte', async () => {
    const created = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const category=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/categories',{method:'POST',headers,body:JSON.stringify({name:'Büro'}),cache:'no-store'});const c=category.status===201||(category.status===409);if(!c)return false;const unit=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/units-under-test',{method:'POST',headers,body:JSON.stringify({name:'Büro 1',category:'Büro'}),cache:'no-store'});return unit.status===201||(unit.status===409)})()`)
    await require(created, 'Kategorie Büro oder Prüfobjekt Büro 1 konnte nicht angelegt werden')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }?tab=required-ratings`)
    await waitExpression(`document.querySelector('.required-ratings__uncovered')?.innerText.includes('Büro 1') && document.querySelector('.required-ratings__uncovered')?.innerText.includes('Kategorie: Büro')`, 'Büro 1 ohne Qualitätsmerkmal bleibt als nicht abgedeckt sichtbar')
    await navigateDirect(`${baseUrl}${K.demoManagerClientPath }/units-under-test/${encodeURIComponent('WC 1')}`)
    await waitExpression(`location.pathname===${JSON.stringify(`${K.demoUnitsPath }/${encodeURIComponent('WC 1')}`)}&&!![...document.querySelectorAll('.check-elements__list li')].find(item=>item.textContent.includes('Standardmenge 5')&&item.textContent.includes('Stück'))`, 'Standardmenge und Einheit erscheinen am Prüfmerkmal')
    return 'Büro 1 nicht abgedeckt; Prüfmerkmal zeigt Standardmenge 5 und Einheit Stück'
  })

  await step('US-3.10 Doppelter Name', async () => {
    await navigateDirect(`${baseUrl}${K.demoProfileListPath }/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Prüfprofilformular für Duplikat')
    await fill('#profile-name','standard')
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Prüfprofilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim()==='Dieser Name ist bereits vergeben.'&&document.activeElement===document.querySelector('#profile-name')`, 'Prüfprofil NAME_TAKEN am Feld mit Fokus')
    await require(await evaluate(`document.querySelector('#profile-name').value==='standard'`), 'Doppelter Profilname blieb nicht im Eingabefeld')
    return 'Feldfehler, Feldfokus und Eingabe „standard“ bleiben erhalten'
  })

  await step('US-3.10 Zuordnung entfernen: blockiert', async () => {
    await clickText('a','Abbrechen','Duplikatformular verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')`,'Verwerfungsdialog für doppeltes Profil')
    await clickText('dialog[open] button','Eingaben verwerfen','Doppelten Profilnamen verwerfen')
    await waitExpression(`location.pathname===${JSON.stringify(K.demoProfileListPath )}&&!!document.querySelector('table')`,'Prüfprofilliste nach Duplikat')
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    const trigger=`button[aria-label=${JSON.stringify(`Zuordnung von ‚${demoTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`,'Sauberkeit-Zuordnung für Profilblockade')
    const before=categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'Sauberkeit-Zuordnung entfernen öffnen')
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`,'Zuordnung trotz Standard-Profil entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('.reference-conflict[role=alert]')?.innerText.includes('Standard')`,'Blockadedialog bleibt offen und nennt Standard')
    await waitExpression(`document.activeElement===document.querySelector('dialog[open] button.button--danger')`,'Fokus bleibt im Blockadedialog')
    await require(categoryTypeDeleteRequests.length===before+1,`Doppelklick muss ein DELETE ergeben, erhielt ${categoryTypeDeleteRequests.length-before}`)
    await clickText('dialog[open] button','Abbrechen','Blockierte Zuordnung schließen')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand nach Zuordnungsblockade')
    return 'Standard genannt, Dialog/Fokus erhalten; Doppelklick ergab genau ein DELETE'
  })

  await step('US-3.10 Kategorie löschen: blockiert', async () => {
    const trigger=`button[aria-label=${JSON.stringify(`Kategorie ‚${demoCategoryName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`,'Sanitär-Löschaktion auf der Detailseite')
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'Sanitär löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`,'Sanitär mit Standard-Profil löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('.reference-conflict[role=alert]')?.innerText.includes('Standard')`,'Kategoriedialog bleibt offen und nennt Standard')
    await clickText('dialog[open] button','Abbrechen','Blockiertes Sanitär-Löschen schließen')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand nach Kategorieblockade')
    return 'Sanitär kann wegen Standard nicht gelöscht werden; Meldung bleibt im Dialog'
  })

  await step('US-3.10 Sanitär bleibt nach Löschblockade bestehen', async () => {
    await navigateDirect(`${baseUrl}${K.demoCategoriesPath }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.demoCategoriesPath )} && [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes('Sanitär'))`, 'Sanitär steht nach abgebrochenem Löschversuch weiter in der Liste')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`, 'Folgezustand: anna auf Standarddetail')
    return 'Sanitär bleibt nach der gelöschten Blockademeldung erhalten'
  })

  await step('US-3.10 Qualitätsmerkmaltyp löschen: blockiert', async () => {
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    const trigger=`button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${K.demoVisibleQualityName }‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`,'Löschaktion für sichtbar sauber')
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'sichtbar sauber löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`,'Verwendeten Qualitätsmerkmaltyp löschen')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.innerText.includes('Sanitär / Sauberkeit')&&document.querySelector('dialog[open] [role=alert]')?.innerText.includes('Flur / Sauberkeit')`,'Typblockade nennt beide Kategorie-Prüfmerkmal-Beziehungen')
    await clickText('dialog[open] button','Abbrechen','Blockiertes Qualitätsmerkmaltyp-Löschen schließen')
    await navigateDirect(`${baseUrl}${K.demoProfilePath }`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand nach Typblockade')
    return 'Blockade nennt Sanitär / Sauberkeit und Flur / Sauberkeit'
  })
}

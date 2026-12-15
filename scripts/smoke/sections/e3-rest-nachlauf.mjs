export async function run(ctx) {
  const { step, evaluate, require, profileHelperClientName, navigateDirect, baseUrl, waitExpression, click, send, restoreWindowViewport, clickText, fill, demoCategoryPath, demoCategoryName, doubleClick, demoClientName, demoProfileListPath, demoProfileName, demoProfilePath, demoVisibleQualityName, demoSmellQualityName, demoFlurCategoryName, demoGeruchTypeName, demoFensterTypeName, demoTypeName, demoProfileApiPath, demoManagerClientPath, demoUnitsPath, categoryTypeDeleteRequests, demoCategoriesPath, S, K } = ctx

  // US-3.6 bis US-3.9 (Löschblockaden, Notwendige Bewertungen, Qualitätsmerkmaltyp löschen, Prüfprofil löschen) laufen seit der
  // Umstellung als Datenabschnitte in Phase 3: sections/e3-profilsperre.mjs, e3-vorschau.mjs, e3-qualitaetstyp-loeschen.mjs und
  // e3-profil-loeschen.mjs (Präfixe "US-3.6 ", "US-3.7 ", "US-3.8 ", "US-3.9 "). Die früheren Altlauf-Schritte legten im Hilfsmandanten
  // Profile, Kategorien, Typen und Prüfobjekte mit Zufallssuffix an und hinterließen sie dort; die Bereinigung unten braucht nichts
  // davon (sie löscht per Auflistung).
  // US-3.5 (Matrix), US-3.4 und US-3.3 (Qualitätsmerkmaltypen) laufen seit der Umstellung ebenfalls als Datenabschnitte in Phase 3:
  // sections/e3-matrix.mjs, e3-typ-umbenennen.mjs, e3-typ-anlegen.mjs (Präfixe "US-3.5 ", "US-3.4 ", "US-3.3 ").
  // S.profileHelperClientName setzen vorher einleitung-e2-mandanten.mjs und die Altlauf-Schritte US-3.1/US-3.2 (e3-profile-1-5.mjs).
  // Der erste Schritt hier ("US-3.10 Prüfprofil und Qualitätsmerkmaltypen anlegen") folgt auf "US-3.1 Administrator ohne Prüfprofile"
  // (anna auf der Detailseite Sanitär in Klinik Nord, derselbe Zustand wie vorher nach den letzten US-3.3/3.4/3.5-Altlaufschritten),
  // liest per fetch nur die Sitzung und navigiert danach selbst (navigateDirect auf das Profilformular).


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

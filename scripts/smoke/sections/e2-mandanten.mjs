import { E2_MANDANTEN } from '../dataset.mjs'

const renamePath = (name) => `/clients/${encodeURIComponent(name)}/rename`
const rowFor = (name) => `[...document.querySelectorAll('tbody td')].find((cell)=>cell.textContent.includes(${JSON.stringify(name)}))`

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, clickText, click, fill,
    doubleClick, send, restoreWindowViewport, hover, focusDescription, pressEscape } = ctx
  const { spelling, doubleClick: doubleClickName, conflict, doubleClickRenamed, createUmlaut,
    createDoubleClick, createLong, missing } = E2_MANDANTEN

  await step('E2 admin US-2.31 Startseite: Text und Grafik, 320 px', async () => {
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname==='/'&&document.querySelector('h1')?.textContent.trim()==='Willkommen bei CheckIt'&&!!document.querySelector('.start-illustration[aria-hidden="true"]')`, 'Startseite mit Begruessung und Grafik')
    await require(await evaluate(`document.body.innerText.includes('CheckIt macht die Qualität Ihrer Reinigung prüfbar: Prüfschemata festlegen, Prüfungen durchführen, Ergebnisse auswerten.')`), 'Erklaerender Startseitentext fehlt')
    await require(await evaluate(`document.title==='Start - CheckIt'&&document.activeElement===document.querySelector('h1')`), 'Seitentitel oder Startseitenfokus unerwartet')
    const desktop = await evaluate(`(()=>{const s=document.querySelector('.start-illustration').getBoundingClientRect();const p=[...document.querySelectorAll('p')].find(x=>x.textContent.includes('CheckIt macht die Qualität'));return {left:s.left,width:s.width,right:p?.getBoundingClientRect().right}})()`)
    await require(desktop.width>0&&desktop.left>=desktop.right-1, `Startseitenaufbau unerwartet: ${JSON.stringify(desktop)}`)
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try { const mobile=await evaluate(`({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,svg:document.querySelector('.start-illustration').getBoundingClientRect().bottom,text:[...document.querySelectorAll('p')].find(x=>x.textContent.includes('CheckIt macht die Qualität')).getBoundingClientRect().top})`); await require(mobile.scroll<=mobile.client&&mobile.svg<=mobile.text+1,`Startseite bei 320 px ungueltig: ${JSON.stringify(mobile)}`) }
    finally { await restoreWindowViewport() }
    return 'Startseite: Text, Grafik, Desktop und 320 px'
  })

  await step('E2 admin US-2.32 Startseite zeigt keine zuletzt bearbeiteten Objekte', async () => {
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname==='/'&&document.querySelector('h1')?.textContent.trim()==='Willkommen bei CheckIt'`, 'Administrator-Startseite')
    await require(await evaluate(`![...document.querySelectorAll('h2')].some(h=>h.textContent.trim()==='Zuletzt bearbeitet')`), 'Administrator sieht zuletzt bearbeitete Objekte')
    return 'Kein Abschnitt zuletzt bearbeitet'
  })

  await step('E2 admin US-2.34 Kopfzeile und Kontomenue', async () => {
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`!!document.querySelector('.account-menu__trigger')&&!!document.querySelector('h1')`, 'Kopfzeile auf Startseite')
    const navigation=await evaluate(`(()=>[...document.querySelectorAll('nav a')].map(a=>{const style=getComputedStyle(a),icon=a.querySelector('svg[aria-hidden="true"]');return {text:a.textContent.trim(),current:a.getAttribute('aria-current'),decoration:style.textDecorationLine,iconWidth:icon?.getBoundingClientRect().width??0,iconTitle:icon?.querySelector('title')?.textContent??null}}))()`)
    const links=navigation.map(link=>link.text)
    await require(links.join('|')==='Benutzer|Mandanten',`Administrator-Navigation unerwartet: ${links.join(', ')}`)
    await require(navigation.every(link=>link.iconWidth>0&&link.iconTitle===null&&link.decoration==='none'),`Navigationssymbole/Linkdarstellung unerwartet: ${JSON.stringify(navigation)}`)
    const brand=await evaluate(`(()=>{const a=document.querySelector('.app-brand'),img=a?.querySelector('img');return {current:a?.getAttribute('aria-current'),label:a?.getAttribute('aria-label'),alt:img?.getAttribute('alt'),width:img?.width,height:img?.height}})()`)
    await require(brand.current==='page'&&brand.label==='CheckIt – zur Startseite'&&brand.alt===''&&brand.width===160&&brand.height===40,`Startseitenmarke ungueltig: ${JSON.stringify(brand)}`)
    const userLink=`[...document.querySelectorAll('nav a')].find(a=>a.textContent.trim()==='Benutzer')`
    const resting=await evaluate(`(()=>{const s=getComputedStyle(${userLink});return {background:s.backgroundColor,color:s.color}})()`)
    await hover(userLink,'Navigationslink Benutzer')
    await waitExpression(`getComputedStyle(${userLink}).backgroundColor==='rgb(241, 244, 248)'&&getComputedStyle(${userLink}).color==='rgb(11, 92, 173)'`,'Benutzerlink-Hover')
    const hovered=await evaluate(`(()=>{const s=getComputedStyle(${userLink});return {background:s.backgroundColor,color:s.color}})()`)
    await require(hovered.background!==resting.background&&hovered.color!==resting.color,`Hover nicht vom Ruhezustand unterscheidbar: ${JSON.stringify({resting,hovered})}`)
    await hover(`document.querySelector('h1')`,'Hover vom Link entfernen')
    const trigger='document.querySelector(\'.account-menu__trigger\')', panel='document.querySelector(\'.account-menu__panel\')'
    await click(trigger,'Kontomenue oeffnen')
    await waitExpression(`${panel}?.getBoundingClientRect().height>0`, 'Kontomenue sichtbar')
    await require(await evaluate(`${panel}.innerText.includes('Mein Konto')&&${panel}.innerText.includes('Abmelden')&&document.activeElement===${trigger}`), 'Kontomenue-Inhalt oder Ausloeserfokus fehlt')
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='false'&&document.activeElement===${trigger}`, 'Escape und Ausloeserfokus')
    await ctx.pressEnter()
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='true'&&${panel}.getBoundingClientRect().height>0`,'Enter oeffnet Kontomenue')
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='false'&&document.activeElement===${trigger}`,'Escape nach Enter')
    await ctx.pressKey(' ','Space',32)
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='true'&&${panel}.getBoundingClientRect().height>0`,'Leertaste oeffnet Kontomenue')
    await ctx.pressKey('Tab','Tab',9)
    await waitExpression(`document.activeElement===${panel}.querySelector('.account-menu__link-control')`,'Tab fokussiert Mein Konto')
    await ctx.pressKey('Tab','Tab',9)
    await waitExpression(`document.activeElement===${panel}.querySelector('.account-menu__logout')`,'Tab fokussiert Abmelden')
    await ctx.pressKey('Tab','Tab',9)
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='false'&&!${panel}.getBoundingClientRect().height`,'Tab verlaesst Kontomenue')
    await click(trigger,'Kontomenue fuer Aussenklick oeffnen')
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='true'`,'Kontomenue vor Aussenklick')
    await click(`document.querySelector('h1')`,'Aussenklick')
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='false'`,'Aussenklick schliesst Menue')
    await click(trigger,'Kontomenue fuer Mein Konto oeffnen')
    await click(`${panel}.querySelector('.account-menu__link-control')`,'Mein Konto')
    await waitExpression(`location.pathname==='/account'&&!!document.querySelector('h1')&&${trigger}.getAttribute('aria-current')==='page'`,'Mein-Konto-Seite')
    await click(trigger,'Kontomenue auf Mein Konto oeffnen')
    await waitExpression(`${panel}.querySelector('.account-menu__link-control')?.getAttribute('aria-current')==='page'`,'Mein Konto als aktuelle Seite')
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='false'&&document.activeElement===${trigger}`,'Kontomenue auf Mein Konto schliessen')
    await click(`document.querySelector('.app-brand')`,'Logo zur Startseite')
    await waitExpression(`location.pathname==='/'&&document.querySelector('h1')?.textContent.trim()==='Willkommen bei CheckIt'`,'Startseite nach Kontomenue')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try { const size=await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`); await require(size.scroll<=size.client&&size.client<=320,`Kopfzeile scrollt bei 320 px: ${JSON.stringify(size)}`); await click(trigger,'Kontomenue bei 320 px oeffnen'); await waitExpression(`${panel}?.getBoundingClientRect().height>0`,'Kontomenue bei 320 px sichtbar'); const menu=await evaluate(`(()=>{const r=${panel}.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth,name:${trigger}.querySelector('strong')?.textContent.trim()??''}})()`); await require(menu.left>=0&&menu.right<=menu.width&&!!menu.name,`Kontomenue bei 320 px ungueltig: ${JSON.stringify(menu)}`); await pressEscape(); await waitExpression(`${trigger}.getAttribute('aria-expanded')==='false'&&document.activeElement===${trigger}`,'Kontomenue bei 320 px schliessen') }
    finally { await restoreWindowViewport() }
    return 'Navigation, Kontomenue/Escape/Fokus und 320 px'
  })

  await step('E2 admin US-2.33 Hover sekundärer Knopf bleibt lesbar', async () => {
    await navigateDirect(`${baseUrl}/clients`)
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('h1')`, 'Mandantenliste')
    await clickText('a,button','Mandant anlegen')
    await waitExpression(`!!document.querySelector('#client-name')&&!!document.querySelector('a.button--secondary')`, 'Mandantenformular')
    const expression=`[...document.querySelectorAll('a.button--secondary')].find(a=>a.textContent.trim()==='Abbrechen')`
    await hover(expression,'Abbrechen-Link als sekundaerer Knopf')
    const contrast=await evaluate(`(()=>{const e=${expression};const s=getComputedStyle(e);const rgb=v=>v.match(/[\\d.]+/g).slice(0,3).map(Number).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});const [a,b]=[rgb(s.color),rgb(s.backgroundColor)].map(c=>.2126*c[0]+.7152*c[1]+.0722*c[2]).sort((x,y)=>y-x);return (a+.05)/(b+.05)})()`)
    await require(contrast>=4.5,`Hoverkontrast zu gering: ${contrast}`)
    return `Abbrechen-Hover-Kontrast ${contrast.toFixed(2)}:1`
  })

  await step('E2 admin US-2.33 Link-Hover Bearbeiten', async () => {
    await navigateDirect(`${baseUrl}/clients`)
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('tbody a')`, 'Mandantenliste mit Bearbeiten-Link')
    const link=`[...document.querySelectorAll('tbody a')].find(a=>a.textContent.trim()==='Bearbeiten')`
    const resting=await evaluate(`(()=>{const s=getComputedStyle(${link});return {color:s.color,skipInk:s.textDecorationSkipInk,thickness:s.textDecorationThickness}})()`)
    await require(resting.skipInk==='none','Link-Unterstreichung spart Unterlaengen aus')
    await hover(link,'Bearbeiten-Link')
    await waitExpression(`getComputedStyle(${link}).textDecorationThickness==='2px'`,'Hover-Unterstreichung wird dicker')
    const hovered=await evaluate(`(()=>{const s=getComputedStyle(${link});return {color:s.color,skipInk:s.textDecorationSkipInk,thickness:s.textDecorationThickness}})()`)
    await require(resting.color!==hovered.color&&hovered.skipInk==='none'&&hovered.thickness==='2px',`Link-Hover nicht deutlich: ${JSON.stringify({resting,hovered})}`)
    return `Farbe ${resting.color} -> ${hovered.color}; skip-ink=${hovered.skipInk}`
  })

  await step('E2 admin US-2.9 Umlaut und & anlegen', async () => {
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Mandantenformular')
    await fill('#client-name',createUmlaut)
    await click(`document.querySelector('button[type=submit]')`,'Mandant anlegen')
    await waitExpression(`location.pathname==='/clients'&&!!${rowFor(createUmlaut)}`, 'Neuer Mandant in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td')&&document.activeElement.textContent.includes(${JSON.stringify(createUmlaut)})`, 'Fokus auf neuem Eintrag')
    const row=await evaluate(`${rowFor(createUmlaut)}.textContent.trim()`)
    await require(row===`${createUmlaut} Neu angelegt`,`Name/Markierung unerwartet: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung')
    return row
  })

  await step('E2 admin US-2.9 Leerer Name -> Feldfehler und Fokus', async () => {
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Leeres Mandantenformular')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Mandantennamen absenden')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Pflichtfeldfehler fuer Mandantenname')
    const focus=await focusDescription()
    await require(focus.startsWith('input#client-name'),`Fokus nicht auf leerem Namensfeld: ${focus}`)
    await require(await evaluate(`document.querySelector('#client-name-error').textContent.trim()==='Namen eingeben.'&&document.querySelector('#client-name').value===''&&document.querySelector('#client-name').getAttribute('aria-invalid')==='true'`),'Pflichtfeldfehler oder leerer Feldzustand ungueltig')
    return `Fokus=${focus}; Namen eingeben.`
  })

  await step('E2 admin US-2.9 Duplikat gegen Klinik Nord -> Feldfehler und Eingabe bleibt', async () => {
    await navigateDirect(`${baseUrl}/clients`)
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('table')`, 'Mandantenliste fuer Positivkontrolle')
    await require(await evaluate(`!!${rowFor('Klinik Nord')}`), 'Positivkontrolle: Klinik Nord fehlt in der Mandantenliste')
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Duplikatformular')
    await fill('#client-name','KLINIK NORD')
    await click(`document.querySelector('button[type=submit]')`,'Duplikat absenden')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Duplikatfehler')
    const text=await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text==='Dieser Mandantenname ist bereits vergeben.',`Unerwartete Duplikatmeldung: ${text}`)
    await require(await evaluate(`document.activeElement===document.querySelector('#client-name')&&document.querySelector('#client-name').value==='KLINIK NORD'`),'Eingabe oder Fokus verloren')
    return text
  })

  await step('E2 admin US-2.9 Schraegstrich -> Feldfehler', async () => {
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Formular fuer ungueltigen Namen')
    await fill('#client-name','Ungueltig/E2')
    await click(`document.querySelector('button[type=submit]')`,'Ungueltigen Namen absenden')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Fehler fuer Schraegstrich')
    const text=await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text==='Der Name darf weder „/“ noch „\\“ noch Steuerzeichen enthalten.',`Unerwarteter Fehlertext: ${text}`)
    await require(await evaluate(`document.activeElement===document.querySelector('#client-name')&&document.querySelector('#client-name').value.includes('/')`),'Eingabe/Fokus beim Feldfehler verloren')
    return text
  })

  await step('E2 admin US-2.9 Doppelklick legt genau einen Mandanten an', async () => {
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Doppelklickformular')
    await fill('#client-name',createDoubleClick)
    await send('Network.enable'); await send('Network.emulateNetworkConditions',{offline:false,latency:600,downloadThroughput:500000,uploadThroughput:500000,connectionType:'wifi'})
    try { await doubleClick(`document.querySelector('button[type=submit]')`,'Mandant anlegen (Doppelklick)') }
    finally { await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,connectionType:'wifi'}).catch(()=>undefined) }
    await waitExpression(`location.pathname==='/clients'&&[...document.querySelectorAll('tbody td')].filter(c=>c.textContent.includes(${JSON.stringify(createDoubleClick)})).length===1`, 'Genau ein neuer Eintrag nach Doppelklick')
    return 'Genau ein Mandant angelegt'
  })

  await step('E2 admin US-2.9 Abbrechen: Dialogfokus und Escape', async () => {
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Formular fuer Abbruch')
    await fill('#client-name','Verwerfen E2')
    await clickText('a','Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog')
    await require(await evaluate(`document.activeElement?.textContent.trim()==='Weiter bearbeiten'`), 'Dialog startet nicht mit sicherer Aktion')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&location.pathname==='/clients/new'`, 'Escape schliesst Dialog im Formular')
    await require(await evaluate(`document.querySelector('#client-name').value==='Verwerfen E2'&&document.querySelector('form').contains(document.activeElement)`),'Formular/Eingabe/Fokus nach Escape verloren')
    await clickText('nav a','Mandanten')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut')
    await clickText('dialog[open] button','Eingaben verwerfen')
    await waitExpression(`location.pathname==='/clients'&&!document.querySelector('dialog[open]')`, 'Mandantenliste nach Verwerfen')
    return 'Escape behaelt Eingabe; Verwerfen kehrt zur Liste zurueck'
  })

  await step('E2 admin US-2.9 320 px mit 100-Zeichen-Name', async () => {
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try {
      await navigateDirect(`${baseUrl}/clients/new`)
      await waitExpression(`!!document.querySelector('#client-name')&&document.documentElement.clientWidth<=320`, 'Formular bei 320 px')
      await fill('#client-name',createLong)
      const form=await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(form.scroll<=form.client,`Formular scrollt bei 320 px: ${JSON.stringify(form)}`)
      await click(`document.querySelector('button[type=submit]')`,'100-Zeichen-Mandant anlegen')
      await waitExpression(`location.pathname==='/clients'&&!!${rowFor(createLong)}`, '100-Zeichen-Mandant in Liste')
      const list=await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(list.scroll<=list.client,`Liste scrollt bei 320 px: ${JSON.stringify(list)}`)
    } finally { await restoreWindowViewport() }
    return 'Formular und Liste bei 320 px ohne horizontalen Seitenscroll'
  })

  await step('E2 admin US-2.11 Umbenennen: Vorbelegung und Fokus', async () => {
    const path=renamePath(E2_MANDANTEN.spelling)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#client-name')?.value===${JSON.stringify(spelling)}`, 'Seed-Mandant Umbenennen mit Vorbelegung')
    const focus=await focusDescription()
    await require(focus.startsWith('h1')||focus.startsWith('input#client-name'),`Fokus nach Navigation unerwartet: ${focus}`)
    return `Vorbelegung ${spelling}; Fokus=${focus}`
  })

  await step('E2 admin US-2.11 Schreibweise aendern -> Marker, Fokus und keine Erfolgsmeldung', async () => {
    const path=renamePath(spelling)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Schreibweise-Formular')
    await fill('#client-name',spelling.toLocaleUpperCase('de'))
    await click(`document.querySelector('button[type=submit]')`,'Mandant umbenennen')
    const renamed=spelling.toLocaleUpperCase('de')
    await waitExpression(`location.pathname==='/clients'&&!!${rowFor(renamed)}&&document.activeElement?.textContent.includes(${JSON.stringify(renamed)})`, 'Geaenderte Schreibweise mit Fokus')
    const row=await evaluate(`${rowFor(renamed)}.textContent.trim()`)
    await require(row===`${renamed} Umbenannt`,`Umbenannt-Markierung fehlt: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`),'Unnoetige Erfolgsmeldung')
    return row
  })

  await step('E2 admin US-2.11 vorhandenen Namen Klinik Nord verwenden -> Feldfehler', async () => {
    const name=spelling.toLocaleUpperCase('de'), path=renamePath(name)
    await navigateDirect(`${baseUrl}/clients`)
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('table')`, 'Mandantenliste fuer Positivkontrolle')
    await require(await evaluate(`!!${rowFor('Klinik Nord')}`), 'Positivkontrolle Klinik Nord fehlt')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#client-name')`, 'Vorhandener Mandant zum Umbenennen')
    await fill('#client-name','klinik nord')
    await click(`document.querySelector('button[type=submit]')`,'Vorhandenen Namen speichern')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Namenskonflikt im Feld')
    const text=await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text==='Dieser Mandantenname ist bereits vergeben.',`Unerwarteter Konflikttext: ${text}`)
    await require(await evaluate(`document.activeElement===document.querySelector('#client-name')&&document.querySelector('#client-name').value==='klinik nord'`),'Eingabe oder Fokus nach Konflikt verloren')
    return text
  })

  await step('E2 admin US-2.11 Doppelklick auf Umbenennen -> genau ein Eintrag', async () => {
    const path=renamePath(doubleClickName)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`!!document.querySelector('#client-name')`, 'Doppelklick-Umbenennenformular')
    await fill('#client-name',doubleClickRenamed)
    await send('Network.enable'); await send('Network.emulateNetworkConditions',{offline:false,latency:600,downloadThroughput:500000,uploadThroughput:500000,connectionType:'wifi'})
    try { await doubleClick(`document.querySelector('button[type=submit]')`,'Mandant umbenennen (Doppelklick)') }
    finally { await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,connectionType:'wifi'}).catch(()=>undefined) }
    await waitExpression(`location.pathname==='/clients'&&[...document.querySelectorAll('tbody td')].filter(c=>c.textContent.includes(${JSON.stringify(doubleClickRenamed)})).length===1`, 'Ein Eintrag nach Doppelklick')
    return 'Mandant genau einmal umbenannt'
  })

  await step('E2 admin US-2.11 veralteter Stand -> VERSION_CONFLICT, Eingabe bleibt und Neu laden', async () => {
    const path=renamePath(conflict)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#client-name')`, 'Seed-Mandant fuer Versionskonflikt')
    const submitted=`${conflict} Eingabe`
    await fill('#client-name',submitted)
    const result=await evaluate(`(async()=>{const p='/api/clients/'+encodeURIComponent(${JSON.stringify(conflict)});const r=await fetch(p,{credentials:'same-origin',cache:'no-store'});const c=await r.json();const s=await(await fetch('/api/auth/session',{credentials:'same-origin',cache:'no-store'})).json();if(!r.ok||!Number.isInteger(c.version)||typeof s.csrfToken!=='string')return {setup:false};const temp=${JSON.stringify(`${conflict} Temp`)};const first=await fetch(p,{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:temp,version:c.version})});const a=await first.json();if(!first.ok)return {setup:false,first:a};const second=await fetch('/api/clients/'+encodeURIComponent(temp),{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:${JSON.stringify(conflict)},version:a.version})});const b=await second.json();return {setup:second.ok&&b.name===${JSON.stringify(conflict)}&&b.version>c.version,second:b}})()`)
    await require(result?.setup===true,`Konflikt per Browser-API nicht aufbaubar: ${JSON.stringify(result)}`)
    await click(`document.querySelector('button[type=submit]')`,'Veralteten Stand speichern')
    await waitExpression(`!!document.querySelector('.clients-version-conflict [role=alert]')`, 'VERSION_CONFLICT-Meldung sichtbar')
    const conflictMessage=await evaluate(`document.querySelector('.clients-version-conflict [role=alert]').textContent.trim()`)
    await require(conflictMessage==='Zwischenzeitlich ge\u00e4ndert, bitte neu laden.',`Unerwartete VERSION_CONFLICT-Meldung: ${conflictMessage}`)
    await require(await evaluate(`!![...document.querySelectorAll('.clients-version-conflict button')].find(b=>b.textContent.trim()==='Neu laden')`),'Neu-laden-Aktion fehlt')
    await require(await evaluate(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#client-name').value===${JSON.stringify(submitted)}`),'Eingabe beim Konflikt verloren')
    return conflictMessage
  })

  await step('E2 admin US-2.11 alte Adresse -> nicht mehr vorhanden', async () => {
    const path=renamePath(missing)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`, 'Nie vorhandene Adresse abgelehnt')
    await require(await evaluate(`[...document.querySelectorAll('a')].some(a=>a.getAttribute('href')==='/clients'&&a.textContent.trim()==='Zur Mandantenliste')`),'Link zur Mandantenliste fehlt')
    return 'Nicht-mehr-vorhanden-Meldung und Listenlink'
  })

  await step('E2 admin US-2.11 Umbenennen-Seite bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try { const path=renamePath(doubleClickRenamed); await navigateDirect(`${baseUrl}${path}`); await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#client-name')`, 'Umbenennenformular bei 320 px'); const size=await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`); await require(size.scroll<=size.client&&size.client<=320,`Umbenennen scrollt horizontal: ${JSON.stringify(size)}`) }
    finally { await restoreWindowViewport() }
    return 'Umbenennen bei 320 px ohne Seitenscroll'
  })
}

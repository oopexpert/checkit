export async function run(ctx) {
  const { userName, randomBytes, secondManagerName, deletionManagerName, deletionOtherManagerName, startBrowser, onlyPrefix, partialLoginAccount, loginForPartialRun, inLoginPretest, dataOnly, step, navigateDirect, baseUrl, waitExpression, pageState, fill, send, click, evaluate, require, focusDescription, startPassword, loggedIn, pressEscape, newPassword, restoreWindowViewport, hover, pressEnter, pressKey, clickText, doubleClick, S, K } = ctx

  S.userName  = `rauchtest-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`

  const clientSuffix = K.clientSuffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`

  const validClientName = `Ähre & Co ${K.clientSuffix }`

  const doubleClickClientName = `Doppelklick ${K.clientSuffix }`

  const longClientName = 'L'.repeat(100)

  const managerClientName = K.managerClientName = `Manager ${K.clientSuffix }`

  const foreignClientName = K.foreignClientName = `Fremd ${K.clientSuffix }`

  let profileHelperClientName = S.profileHelperClientName = `Prüfprofile ${K.clientSuffix }`

  const profileSuffix = K.profileSuffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`

  const profileName = K.profileName = `Öl & Wasser ${K.profileSuffix }`

  S.secondManagerName  = `rauchtest-z-${randomBytes(4).toString('hex')}`

  S.deletionManagerName  = 'anna'

  S.deletionOtherManagerName  = `rauchtest-inhalt-${randomBytes(4).toString('hex')}`

  await startBrowser()

  if (onlyPrefix && partialLoginAccount) await loginForPartialRun(partialLoginAccount)

  S.inLoginPretest  = !onlyPrefix && !dataOnly
 // Vortest Erstanmeldung: Fail-fast in jedem Lauf mit Altlauf

  await step('Geschuetzte Seite ohne Anmeldung -> Login', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('input[type=password]')`, 'Login-Umleitung')
    return await pageState()
  })

  await step('Anmeldefehler: Eingabefelder bleiben bedienbar und Fokus bleibt im Formular', async () => {
    await fill('#username', 'unbekannt-smoke')
    await fill('#password', 'falsches-smoke-passwort')
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 800,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    let disabledInputs = []
    try {
      await click(`document.querySelector('button[type=submit]')`, 'Anmelden')
      await waitExpression(`document.querySelector('button[type=submit]')?.disabled`, 'laufende Anmeldung')
      disabledInputs = await evaluate(`[...document.querySelectorAll('form input')].filter((input) => input.disabled).map((input) => input.id)`)
      await waitExpression(`!!document.querySelector('[role=alert]')`, 'Fehlermeldung bei falscher Anmeldung')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    if (disabledInputs.length > 0) {
      await navigateDirect(`${baseUrl}/login`)
      await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Folgeschritte wiederherstellen')
    }
    await require(disabledInputs.length === 0, `Eingabefelder waehrend pending deaktiviert: ${disabledInputs.join(', ')}`)
    const focus = await focusDescription()
    await require(focus !== 'body' && focus.startsWith('input'), `Fokus nicht in Eingabefeld: ${focus}`)
    await require(await evaluate(`document.querySelector('[role=alert]').textContent.trim().length > 0`), 'Fehlermeldung ist leer')
    await require(await evaluate(`document.querySelector('#password').value === ''`), 'Passwort nach fachlichem Anmeldefehler nicht geleert')
    return `Fokus=${focus}`
  })

  await step('Administrator anmelden -> Passwortwechsel mit Titel, h1 und Fokus', async () => {
    await fill('#username', 'security_admin')
    await fill('#password', startPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('h1')`, 'Passwortwechsel-Seite')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf h1')
    const heading = await evaluate(`document.querySelector('h1').textContent.trim()`)
    const title = await evaluate('document.title')
    await require(heading === 'Neues Passwort festlegen', `Unerwartete h1: ${heading}`)
    await require(title.includes(heading), `Seitentitel nennt die Ansicht nicht: ${title}`)
    S.loggedIn  = true
    return await pageState()
  })

  await step('US-2.34 Passwortwechsel: Kontomenue nur mit Abmelden', async () => {
    await click('document.querySelector(\'.account-menu__trigger\')', 'Kontomenue beim Pflichtwechsel oeffnen')
    await waitExpression(`(() => { const trigger=document.querySelector('.account-menu__trigger'); const panel=document.querySelector('.account-menu__panel'); return trigger?.getAttribute('aria-expanded') === 'true' && !!panel && panel.getBoundingClientRect().height > 0 })()`, 'Kontomenue beim Pflichtwechsel sichtbar')
    const menu = await evaluate(`(() => { const panel=document.querySelector('.account-menu__panel'); return {text:panel?.innerText ?? '', accountLink:!!panel?.querySelector('.account-menu__link-control'), logout:!!panel?.querySelector('.account-menu__logout'), navigation:[...document.querySelectorAll('nav a')].map((link)=>link.textContent.trim())} })()`)
    await require(menu.logout && !menu.accountLink && menu.text.includes('Abmelden') && menu.text.includes('Angemeldet als'), `Kontomenue beim Pflichtwechsel ist unerwartet: ${JSON.stringify(menu)}`)
    await require(menu.navigation.length === 0, `Navigation ist beim Pflichtwechsel nicht gesperrt: ${menu.navigation.join(', ')}`)
    await pressEscape()
    await waitExpression(`document.querySelector('.account-menu__trigger')?.getAttribute('aria-expanded') === 'false' && document.activeElement === document.querySelector('.account-menu__trigger')`, 'Escape schliesst Kontomenue und stellt Fokus auf Ausloeser wieder her')
    return 'Abmelden und Identitaet sichtbar; kein Mein Konto/Navigation; Escape schliesst mit Ausloeserfokus'
  })

  await step('/users waehrend Pflichtwechsel gesperrt', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('h1')`, 'Sperre des Benutzerbereichs')
    return await pageState()
  })

  await step('Zu kurzes Passwort -> Feldfehler und Fokus auf erstes ungueltiges Feld', async () => {
    await fill('#current-password', startPassword)
    await fill('#new-password', 'kurz')
    await fill('#repeat-password', 'kurz')
    await click(`document.querySelector('button[type=submit]')`, 'Passwort ändern')
    await waitExpression(`!!document.querySelector('[aria-invalid=true]') && !!document.querySelector('.field-error')`, 'Feldfehler zum kurzen Passwort')
    const focus = await focusDescription()
    await require(focus.startsWith('input#new-password') || focus.startsWith('input#current-password'), `Fokus nicht auf ungueltigem Passwortfeld: ${focus}`)
    await require(await evaluate(`!!document.querySelector('[aria-invalid=true]')?.getAttribute('aria-describedby')`), 'Feldfehler nicht mit Feld verknuepft')
    return `Fokus=${focus}; ${await evaluate(`document.querySelector('.field-error').textContent.trim()`)}`
  })

  await step('Passwort aendern -> Startseite', async () => {
    await fill('#current-password', startPassword)
    await fill('#new-password', newPassword)
    await fill('#repeat-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Passwort ändern')
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Willkommens-h1 nach Passwortwechsel')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Willkommens-h1')
    return await pageState()
  })

  // US-2.31 endet im selben Zustand: Administrator angemeldet auf '/'.
  await step('US-2.31 Startseite: Text und Grafik, 320 px', async () => {
    const expectedIntro = 'CheckIt macht die Qualität Ihrer Reinigung prüfbar: Prüfschemata festlegen, Prüfungen durchführen, Ergebnisse auswerten.'
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt' && !!document.querySelector('.start-illustration[aria-hidden="true"]')`, 'Willkommensseite mit konkreter h1 und Grafik')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus liegt nicht auf der Willkommens-h1')
    await require(await evaluate(`document.body.innerText.includes(${JSON.stringify(expectedIntro)})`), 'Erklärender Satz fehlt')
    await require(await evaluate(`document.title === 'Start - CheckIt'`), 'Dokumenttitel ist nicht Start - CheckIt')
    const desktop = await evaluate(`(() => { const svg=document.querySelector('.start-illustration[aria-hidden="true"]'); const paragraph=[...document.querySelectorAll('p')].find((item)=>item.textContent.trim()===${JSON.stringify(expectedIntro)}); if(!svg||!paragraph) return null; const graphic=svg.getBoundingClientRect(); const text=paragraph.getBoundingClientRect(); return {svg:{left:graphic.left,right:graphic.right,width:graphic.width},paragraph:{left:text.left,right:text.right}} })()`)
    await require(desktop && desktop.svg.width > 0 && desktop.svg.left >= desktop.paragraph.right - 1, `Grafik und Text stehen am Desktop nicht nebeneinander: ${JSON.stringify(desktop)}`)

    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`(() => { const svg=document.querySelector('.start-illustration[aria-hidden="true"]'); return !!svg && svg.getBoundingClientRect().width > 0 && getComputedStyle(svg).visibility === 'visible' && getComputedStyle(svg).display !== 'none' && [...document.querySelectorAll('p')].some((item)=>item.textContent.trim()===${JSON.stringify(expectedIntro)}) })()`, 'Sichtbare Grafik und Beschreibung nach 320-px-Emulation')
      const mobile = await evaluate(`(() => { const svg=document.querySelector('.start-illustration[aria-hidden="true"]'); const paragraph=[...document.querySelectorAll('p')].find((item)=>item.textContent.trim()===${JSON.stringify(expectedIntro)}); if(!svg||!paragraph) return null; const graphic=svg.getBoundingClientRect(); const text=paragraph.getBoundingClientRect(); return {scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,svgBottom:graphic.bottom,textTop:text.top,svgWidth:graphic.width,visible:getComputedStyle(svg).visibility==='visible'&&getComputedStyle(svg).display!=='none'&&graphic.width>0} })()`)
      await require(mobile && mobile.scrollWidth <= mobile.clientWidth, `Seitlicher Scroll bei 320 px: ${JSON.stringify(mobile)}`)
      await require(mobile && mobile.svgBottom <= mobile.textTop + 1, `Grafik steht bei 320 px nicht über dem Text: ${JSON.stringify(mobile)}`)
      return `Desktop SVG links=${desktop.svg.left.toFixed(1)}, Text rechts=${desktop.paragraph.right.toFixed(1)}; 320 px scroll=${mobile.scrollWidth}/${mobile.clientWidth}, SVG unten=${mobile.svgBottom.toFixed(1)}, Text oben=${mobile.textTop.toFixed(1)}`
    } finally {
      await restoreWindowViewport()
      await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Willkommensseite nach Viewport-Wiederherstellung')
    }
  })

  await step('US-2.32 Administrator sieht keine zuletzt bearbeiteten Objekte', async () => {
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Startseite des Administrators')
    await require(await evaluate(`!Array.from(document.querySelectorAll('h2')).some((heading) => heading.textContent.trim() === 'Zuletzt bearbeitet')`), 'Administrator sieht den Abschnitt Zuletzt bearbeitet')
    return 'Administrator angemeldet auf /; kein Abschnitt Zuletzt bearbeitet'
  })

  // US-2.34 Kopfzeile endet wie US-2.31: Administrator angemeldet auf '/'.
  await step('US-2.34 Kopfzeile: Navigation und Symbole', async () => {
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1') && !!document.querySelector('.account-menu__trigger')`, 'Startseite mit Kopfzeile')
    const navigation = await evaluate(`(() => [...document.querySelectorAll('nav a')].map((link) => { const style=getComputedStyle(link); const icon=link.querySelector('svg[aria-hidden="true"]'); const rect=icon?.getBoundingClientRect(); return {text:link.textContent.trim(),current:link.getAttribute('aria-current'),decoration:style.textDecorationLine,fontWeight:Number(style.fontWeight),boxShadow:style.boxShadow,borderBottom:style.borderBottomStyle,iconWidth:rect?.width ?? 0,iconTitle:icon?.querySelector('title')?.textContent ?? null} }))()`)
    const labels = navigation.map((link) => link.text)
    await require(labels.join('|') === 'Benutzer|Mandanten', `Administrator-Navigation falsch: ${labels.join(', ')}`)
    await require(navigation.every((link) => link.iconWidth > 0 && link.iconTitle === null && link.decoration === 'none'), `Navigationssymbol/Linkdarstellung falsch: ${JSON.stringify(navigation)}`)
    const active = await evaluate(`(() => { const link=document.querySelector('.app-brand'); const image=link?.querySelector('img'); return {current:link?.getAttribute('aria-current'),label:link?.getAttribute('aria-label'),alt:image?.getAttribute('alt'),width:image?.width,height:image?.height} })()`)
    await require(active.current === 'page' && active.label === 'CheckIt – zur Startseite' && active.alt === '' && active.width === 160 && active.height === 40, `Logo-Link oder aktueller Startpunkt falsch: ${JSON.stringify(active)}`)
    const userLink = ` [...document.querySelectorAll('nav a')].find((link)=>link.textContent.trim()==='Benutzer')`
    const resting = await evaluate(`(() => { const link=${userLink}; const style=getComputedStyle(link); return {background:style.backgroundColor,color:style.color} })()`)
    await hover(userLink, 'Navigationslink Benutzer')
    await waitExpression(`getComputedStyle(${userLink}).backgroundColor === 'rgb(241, 244, 248)' && getComputedStyle(${userLink}).color === 'rgb(11, 92, 173)'`, 'Benutzerlink-Hover mit Flaechen- und Aktionsfarbe')
    const hovered = await evaluate(`(() => { const style=getComputedStyle(${userLink}); return {background:style.backgroundColor,color:style.color} })()`)
    await require(hovered.background !== resting.background && hovered.color !== resting.color, `Hover unterscheidet sich nicht von Ruhe: ${JSON.stringify({resting,hovered})}`)
    await hover('document.querySelector(\'h1\')', 'Hover vom Navigationslink entfernen')
    await waitExpression(`(() => { const link=${userLink}; const style=getComputedStyle(link); return style.backgroundColor === ${JSON.stringify(resting.background)} && style.color === ${JSON.stringify(resting.color)} })()`, 'Benutzerlink nach Hover wieder im Ruhezustand')
    const username = await evaluate(`(() => { const trigger=document.querySelector('.account-menu__trigger'); const strong=trigger?.querySelector('strong'); return {name:strong?.textContent.trim() ?? '',weight:Number(strong ? getComputedStyle(strong).fontWeight : 0)} })()`)
    await require(Boolean(username.name) && username.weight >= 600, `Anmeldename im Kontomenue-Ausloeser nicht fett: ${JSON.stringify(username)}`)
    return `Navigation=${labels.join(', ')}; Logo aktuell=${active.current}; Symbole > 0; Hover ${resting.background}/${resting.color} -> ${hovered.background}/${hovered.color} -> Ruhe; Anmeldename ${username.weight}`
  })

  // US-2.34 Kontomenue endet nach Rueckkehr ueber Start: Administrator angemeldet auf '/'.
  await step('US-2.34 Kontomenue: Öffnen, Escape, Klick außerhalb, Mein Konto', async () => {
    const trigger = `document.querySelector('.account-menu__trigger')`
    const panel = `document.querySelector('.account-menu__panel')`
    await waitExpression(`location.pathname === '/' && !!${trigger} && ${trigger}.getAttribute('aria-expanded') === 'false' && ${panel}?.hidden`, 'Geschlossenes Kontomenue auf Start')
    await click(trigger, 'Kontomenue-Ausloeser')
    await waitExpression(`(() => { const panel=${panel}; return ${trigger}?.getAttribute('aria-expanded') === 'true' && !!panel && panel.getBoundingClientRect().height > 0 })()`, 'Kontomenue nach Mausklick sichtbar')
    const menuState = await evaluate(`(() => { const trigger=${trigger}; const panel=${panel}; return {focus:document.activeElement===trigger,text:panel.innerText,account:!!panel.querySelector('.account-menu__link-control'),logout:!!panel.querySelector('.account-menu__logout')} })()`)
    await require(menuState.focus && menuState.account && menuState.logout && menuState.text.includes('Angemeldet als') && menuState.text.includes('Mein Konto') && menuState.text.includes('Abmelden'), `Kontomenue-Zustand/Fokus falsch: ${JSON.stringify(menuState)}`)
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && document.activeElement === ${trigger}`, 'Escape schliesst Kontomenue und fokussiert Ausloeser')
    await waitExpression(`document.activeElement === ${trigger}`, 'Fokus vor Enter auf Kontomenue-Ausloeser')
    await pressEnter()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && ${panel}.getBoundingClientRect().height > 0`, 'Enter oeffnet Kontomenue')
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && document.activeElement === ${trigger}`, 'Escape nach Enter')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && ${panel}.getBoundingClientRect().height > 0`, 'Leertaste oeffnet Kontomenue')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`document.activeElement === ${panel}.querySelector('.account-menu__link-control')`, 'Tab fokussiert Mein Konto')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`document.activeElement === ${panel}.querySelector('.account-menu__logout')`, 'Weiterer Tab fokussiert Abmelden')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && !${panel}.getBoundingClientRect().height`, 'Tab nach Abmelden verlaesst Bereich und schliesst Menue')
    await click(trigger, 'Kontomenue fuer Aussenklick oeffnen')
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && ${panel}.getBoundingClientRect().height > 0`, 'Kontomenue vor Aussenklick sichtbar')
    await click('document.querySelector(\'h1\')', 'Seitenueberschrift ausserhalb des Menues')
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && !${panel}.getBoundingClientRect().height`, 'Aussenklick schliesst Kontomenue')
    await click(trigger, 'Kontomenue fuer Mein Konto oeffnen')
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && !!${panel}.querySelector('.account-menu__link-control')`, 'Mein Konto Link im Kontomenue')
    await click(`${panel}.querySelector('.account-menu__link-control')`, 'Mein Konto')
    await waitExpression(`location.pathname === '/account' && !!document.querySelector('h1') && ${trigger}.getAttribute('aria-current') === 'page' && ${trigger}.getAttribute('aria-expanded') === 'false'`, 'Mein Konto-Seite und aktueller Ausloeser')
    await click(trigger, 'Kontomenue auf Mein Konto oeffnen')
    await waitExpression(`${panel}.querySelector('.account-menu__link-control')?.getAttribute('aria-current') === 'page' && ${panel}.getBoundingClientRect().height > 0`, 'Mein Konto-Eintrag als aktuelle Seite')
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && document.activeElement === ${trigger}`, 'Kontomenue auf Mein Konto per Escape schliessen')
    await click(`document.querySelector('.app-brand')`, 'Logo zur Startseite')
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Startseite nach Kontomenue-Abfolge')
    return 'Maus/Enter/Leertaste, Escape/Fokus, Tab-Reihenfolge, Aussenklick und Mein Konto /account; zurueck auf /'
  })

  // US-2.34 320-px-Abschnitt endet wie c): Administrator angemeldet auf '/'.
  await step('US-2.34 Kopfzeile bei 320 px', async () => {
    let widths
    let menu
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`location.pathname === '/' && !!document.querySelector('.account-menu__trigger') && document.documentElement.clientWidth <= 320`, 'Kopfzeile nach 320-px-Emulation')
      widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,viewport:innerWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kopfzeile hat bei 320 px Seitenscroll: ${JSON.stringify(widths)}`)
      const before = await evaluate(`(() => { const trigger=document.querySelector('.account-menu__trigger'); return {name:trigger?.querySelector('strong')?.textContent.trim() ?? '',links:[...document.querySelectorAll('nav a')].map((link)=>{const r=link.getBoundingClientRect();return {text:link.textContent.trim(),left:r.left,right:r.right}})} })()`)
      await require(Boolean(before.name) && before.links.length > 0 && before.links.every((link) => link.left >= 0 && link.right <= widths.client), `Name oder Navigationslinks ausserhalb des 320-px-Bereichs: ${JSON.stringify(before)}`)
      await click('document.querySelector(\'.account-menu__trigger\')', 'Kontomenue bei 320 px oeffnen')
      await waitExpression(`(() => { const trigger=document.querySelector('.account-menu__trigger'); const panel=document.querySelector('.account-menu__panel'); const rect=panel?.getBoundingClientRect(); return trigger?.getAttribute('aria-expanded') === 'true' && !!rect && rect.height > 0 })()`, 'Kontomenue bei 320 px sichtbar')
      menu = await evaluate(`(() => { const rect=document.querySelector('.account-menu__panel').getBoundingClientRect(); return {left:rect.left,right:rect.right,width:innerWidth,name:document.querySelector('.account-menu__trigger strong')?.textContent.trim() ?? ''} })()`)
      await require(menu.left >= 0 && menu.right <= menu.width, `Kontomenue liegt bei 320 px nicht vollstaendig im sichtbaren Bereich: ${JSON.stringify(menu)}`)
      await require(menu.name === before.name, 'Anmeldename fehlt im Kontomenue-Ausloeser bei 320 px')
      await pressEscape()
      await waitExpression(`document.querySelector('.account-menu__trigger')?.getAttribute('aria-expanded') === 'false' && document.activeElement === document.querySelector('.account-menu__trigger')`, 'Kontomenue bei 320 px per Escape schliessen')
    } finally {
      await restoreWindowViewport()
      await waitExpression(`location.pathname === '/' && !!document.querySelector('.account-menu__trigger') && innerWidth > 320`, 'Startseite und Kopfzeile nach Viewport-Wiederherstellung')
    }
    return `320 px; scroll=${widths.scroll}/${widths.client}; Navigation innerhalb; Menue ${menu.left.toFixed(1)}..${menu.right.toFixed(1)}/${menu.width}; Name=${menu.name}; Fensterbreite wiederhergestellt`
  })

  await step('US-2.9 Navigation, leerer Zustand und h1-Fokus', async () => {
    await clickText('nav a', 'Mandanten')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('h1')`, 'Mandantenliste')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandanten-h1')
    await waitExpression(`document.body.innerText.includes('Noch keine Mandanten.')`, 'Leerzustand der Mandantenliste')
    await require(await evaluate(`document.title === 'Mandanten – CheckIt'`), 'Dokumenttitel nennt Mandanten nicht')
    await require(await evaluate(`document.body.innerText.includes('Noch keine Mandanten. Legen Sie den ersten Mandanten an.')`), 'Leerzustand fehlt')
    await require(await evaluate(`[...document.querySelectorAll('a')].filter((link) => link.offsetParent !== null && link.textContent.trim() === 'Mandant anlegen' && link.getAttribute('href') === '/clients/new').length === 1`), 'Im Leerzustand muss genau eine feste Aktion Mandant anlegen sichtbar sein')
    return await pageState()
  })

  // US-2.33 endet als Administrator im Mandantenformular, bereit zum Abbruch.
  await step('US-2.33 Hover sekundärer Knopf bleibt lesbar', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name') && !![...document.querySelectorAll('a.button--secondary')].find((link) => link.textContent.trim() === 'Abbrechen')`, 'Mandantenformular mit Abbrechen-Link')
    await hover(` [...document.querySelectorAll('a.button--secondary')].find((link) => link.textContent.trim() === 'Abbrechen')`, 'Abbrechen-Link als sekundaerer Knopf')
    await waitExpression(`(() => { const e=[...document.querySelectorAll('a.button--secondary')].find((link)=>link.textContent.trim()==='Abbrechen'); if(!e) return false; const s=getComputedStyle(e); return s.backgroundColor==='rgb(241, 244, 248)' && s.color==='rgb(8, 70, 127)' })()`, 'Stabile Hoverfarben des sekundaeren Knopfs')
    const colors = await evaluate(`(() => { const e=[...document.querySelectorAll('a.button--secondary')].find((link)=>link.textContent.trim()==='Abbrechen'); const s=getComputedStyle(e); const rgb=(value)=>value.match(/[\\d.]+/g).slice(0,3).map(Number).map((v)=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4}); const [a,b]=[rgb(s.color),rgb(s.backgroundColor)].map((c)=>0.2126*c[0]+0.7152*c[1]+0.0722*c[2]).sort((x,y)=>y-x); return {color:s.color,background:s.backgroundColor,contrast:(a+0.05)/(b+0.05)} })()`)
    await require(colors.color !== colors.background && colors.contrast >= 4.5, `Sekundaerer Hover ist nicht lesbar: ${JSON.stringify(colors)}`)
    return `Abbrechen-Link; ${colors.contrast.toFixed(2)}:1; Text und Flaeche verschieden`
  })

  await step('US-2.9 Leerer Name -> Feldfehler und Fokus', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Mandantenformular')
    await click(`document.querySelector('button[type=submit]')`, 'Mandant anlegen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Pflichtfeldfehler fuer Mandantenname')
    const focus = await focusDescription()
    await require(focus.startsWith('input#client-name'), `Fokus nicht auf leerem Namensfeld: ${focus}`)
    await require(await evaluate(`document.querySelector('#client-name-error').textContent.trim() === 'Namen eingeben.'`), 'Unerwarteter Pflichtfeldfehler')
    await require(await evaluate(`document.querySelector('#client-name').value === '' && document.querySelector('#client-name').getAttribute('aria-invalid') === 'true'`), 'Pflichtfeldzustand nicht am Feld abgebildet')
    return `Fokus=${focus}`
  })

  await step('US-2.9 Umlaut und & anlegen -> markierter, fokussierter Eintrag ohne Erfolgsmeldung', async () => {
    await fill('#client-name', validClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(validClientName)}))`, 'Neuer Mandant in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(validClientName)})`, 'Fokus auf neuem Mandanteneintrag')
    const row = await evaluate(`[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(validClientName)}))?.textContent.trim()`)
    await require(row === `${validClientName} Neu angelegt`, `Name oder Markierung weicht ab: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung nach Rueckkehr zur Liste')
    return `Fokus=${await focusDescription()}; ${row}`
  })

  // US-2.33 endet als Administrator in der Mandantenliste mit einem Mandanten.
  await step('US-2.33 Link-Hover und geschlossene Unterstreichung', async () => {
    await waitExpression(`location.pathname === '/clients' && !![...document.querySelectorAll('tbody a')].find((link)=>link.textContent.trim()==='Umbenennen')`, 'Mandantentabelle mit Inhaltslink')
    const linkExpression = `[...document.querySelectorAll('tbody a')].find((link)=>link.textContent.trim()==='Umbenennen')`
    const resting = await evaluate(`(() => { const s=getComputedStyle(${linkExpression}); return {color:s.color,skipInk:s.textDecorationSkipInk,thickness:s.textDecorationThickness} })()`)
    await require(resting.skipInk === 'none', `Unterstreichung spart Unterlaengen aus: ${JSON.stringify(resting)}`)
    await hover(linkExpression, 'Umbenennen-Inhaltslink')
    await waitExpression(`getComputedStyle(${linkExpression}).color === 'rgb(8, 70, 127)' && getComputedStyle(${linkExpression}).textDecorationThickness === '2px'`, 'Hoverfarbe und dickere Link-Unterstreichung')
    const hovered = await evaluate(`(() => { const s=getComputedStyle(${linkExpression}); return {color:s.color,skipInk:s.textDecorationSkipInk,thickness:s.textDecorationThickness} })()`)
    await require(resting.color !== hovered.color && hovered.skipInk === 'none' && hovered.thickness === '2px', `Link-Hover weicht nicht von der Ruhefarbe ab: ${JSON.stringify({resting,hovered})}`)
    return `Inhaltslink; Farbe ${resting.color} -> ${hovered.color}; skip-ink=${hovered.skipInk}`
  })

  await step('US-2.9 Duplikat ACME gegen Acme -> exakter Feldfehler, Eingabe bleibt', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular fuer Acme')
    await fill('#client-name', 'Acme')
    await click(`document.querySelector('button[type=submit]')`, 'Acme anlegen')
    await waitExpression(`location.pathname === '/clients' && document.body.innerText.includes('Acme')`, 'Acme in Mandantenliste')
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular fuer Duplikat')
    await fill('#client-name', 'ACME')
    await click(`document.querySelector('button[type=submit]')`, 'ACME anlegen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Duplikatmeldung am Namensfeld')
    const text = await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text === 'Dieser Mandantenname ist bereits vergeben.', `Unerwartete Duplikatmeldung: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#client-name') && document.querySelector('#client-name').value === 'ACME'`), 'Fokus oder Eingabe nach Duplikatfehler verloren')
    return text
  })

  await step('US-2.9 Schraegstrich -> Feldfehler', async () => {
    await fill('#client-name', `Ungültig/${K.clientSuffix }`)
    await click(`document.querySelector('button[type=submit]')`, 'Ungueltigen Mandant anlegen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Fehler fuer unzulaessigen Schraegstrich')
    const text = await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text === 'Der Name darf weder „/“ noch „\\“ noch Steuerzeichen enthalten.', `Unerwarteter Fehler fuer Schraegstrich: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#client-name') && document.querySelector('#client-name').value.includes('/')`), 'Fokus oder ungueltige Eingabe verloren')
    return text
  })

  await step('US-2.9 Doppelklick legt genau einen Mandanten an', async () => {
    await fill('#client-name', doubleClickClientName)
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 600,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Mandant anlegen (Doppelklick)')
      await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(doubleClickClientName)})).length === 1`, 'Genau ein neuer Mandant nach Doppelklick')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    const count = await evaluate(`[...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(doubleClickClientName)})).length`)
    await require(count === 1, `Mandant nach Doppelklick ${count}-mal gelistet`)
    return 'Ein Listeneintrag'
  })

  await step('US-2.9 Abbrechen: sicherer Dialogfokus, Escape bleibt im Formular', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Mandantenformular fuer Abbruch')
    await fill('#client-name', `Verwerfen ${K.clientSuffix }`)
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog')
    await require(await evaluate(`document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`), 'Dialogfokus liegt nicht auf Weiter bearbeiten')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog schliesst mit Escape')
    await require(await evaluate(`location.pathname === '/clients/new' && document.querySelector('#client-name').value === ${JSON.stringify(`Verwerfen ${K.clientSuffix }`)}`), 'Escape hat Formular oder Eingabe verlassen')
    await require(await evaluate(`document.querySelector('form')?.contains(document.activeElement)`), `Fokus bleibt nach Escape nicht im Formular: ${await focusDescription()}`)
    await clickText('nav a', 'Mandanten', 'Erneuter Verwerfungsversuch')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === '/clients' && !document.querySelector('dialog[open]')`, 'Mandantenliste nach Verwerfen')
    return 'Escape bearbeitet weiter; Verwerfen kehrt zur Liste zurueck'
  })

  await step('US-2.9 320 px ohne Seitenscroll, auch mit 100-Zeichen-Name', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const checkWidth = async (label) => {
        const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, viewport: window.innerWidth})`)
        await require(widths.scroll <= widths.client && widths.client <= 320, `${label}: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
      }
      await clickText('a,button', 'Mandant anlegen')
      await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular bei 320 px')
      await fill('#client-name', longClientName)
      await checkWidth('Formular mit 100 Zeichen')
      await click(`document.querySelector('button[type=submit]')`, 'Mandant mit 100 Zeichen anlegen')
      await waitExpression(`location.pathname === '/clients' && !!document.querySelector('table')`, 'Rueckkehr zur Mandantenliste mit langem Namen')
      const visibleName = await evaluate(`[...document.querySelectorAll('tbody td')].map((cell) => cell.textContent.trim()).find((text) => text.includes(${JSON.stringify(longClientName)}))`)
      await require(Boolean(visibleName), `100-Zeichen-Name nicht in Liste: ${String(await evaluate('document.body.innerText')).slice(-300)}`)
      await checkWidth('Liste mit 100 Zeichen')
    } finally {
      await restoreWindowViewport()
    }
    return '320 px; Formular und Liste ohne horizontalen Seitenscroll'
  })

  const renameOriginalName = `acme-${K.clientSuffix }`

  const renameCaseName = `ACME-${K.clientSuffix }`

  const renameDoubleClickName = `Umbenannt-${K.clientSuffix }`

  const conflictTemporaryName = `Konflikt-temp-${K.clientSuffix }`

  const conflictSubmitName = `Konflikt-eingabe-${K.clientSuffix }`

  await step('US-2.11 Umbenennen öffnen -> vorbelegtes Feld und sinnvoller Fokus', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Ausgangsmandant-Formular')
    await fill('#client-name', renameOriginalName)
    await click(`document.querySelector('button[type=submit]')`, 'Ausgangsmandant anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(renameOriginalName)}))`, 'Ausgangsmandant in Liste')
    const accessibleName = `Mandant ‚${renameOriginalName}‘ umbenennen`
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(accessibleName)})`, accessibleName)
    const renamePath = `/clients/${encodeURIComponent(renameOriginalName)}/rename`
    await waitExpression(`location.pathname === ${JSON.stringify(renamePath)} && document.querySelector('#client-name')?.value === ${JSON.stringify(renameOriginalName)}`, 'Umbenennen-Seite mit vorbelegtem Namen')
    await waitExpression(`document.activeElement === document.querySelector('h1') || document.activeElement === document.querySelector('#client-name')`, 'Sinnvoller Fokus auf Umbenennen-Seite')
    const focus = await focusDescription()
    await require(focus.startsWith('h1') || focus.startsWith('input#client-name'), `Fokus nach Seitenwechsel nicht auf h1 oder Namensfeld: ${focus}`)
    return `Vorbelegt; Fokus=${focus}`
  })

  await step('US-2.11 Schreibweise ändern -> Liste, Marker und Fokus ohne Erfolgsmeldung', async () => {
    await fill('#client-name', renameCaseName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant umbenennen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(renameCaseName)}))`, 'Umbenannter Mandant in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(renameCaseName)})`, 'Fokus auf umbenanntem Mandanteneintrag')
    const row = await evaluate(`[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(renameCaseName)}))?.textContent.trim()`)
    await require(row === `${renameCaseName} Umbenannt`, `Name oder Umbenannt-Markierung weicht ab: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung nach Rueckkehr zur Liste')
    return `Fokus=${await focusDescription()}; ${row}`
  })

  await step('US-2.11 vorhandenen Namen verwenden -> exakter Feldfehler, Eingabe bleibt', async () => {
    const accessibleName = `Mandant ‚${renameCaseName}‘ umbenennen`
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(accessibleName)})`, accessibleName)
    await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameCaseName)}/rename`)} && !!document.querySelector('#client-name')`, 'Formular fuer Namenskonflikt')
    await fill('#client-name', 'Acme')
    await click(`document.querySelector('button[type=submit]')`, 'Mandant umbenennen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Duplikatmeldung am Namensfeld')
    const text = await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text === 'Dieser Mandantenname ist bereits vergeben.', `Unerwartete Duplikatmeldung: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#client-name') && document.querySelector('#client-name').value === 'Acme'`), 'Fokus oder Eingabe nach Duplikatfehler verloren')
    return `Fokus=${await focusDescription()}; ${text}`
  })

  await step('US-2.11 Doppelklick auf Umbenennen -> genau ein Eintrag, kein Fehler', async () => {
    await fill('#client-name', renameDoubleClickName)
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 600,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Mandant umbenennen (Doppelklick)')
      await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(renameDoubleClickName)})).length === 1`, 'Genau ein umbenannter Mandant nach Doppelklick')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    const count = await evaluate(`[...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(renameDoubleClickName)})).length`)
    await require(count === 1, `Mandant nach Doppelklick ${count}-mal gelistet`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Fehlermeldung nach erfolgreichem Doppelklick')
    return 'Ein Listeneintrag; keine Fehlermeldung'
  })

  await step('US-2.11 veralteter Stand -> VERSION_CONFLICT, Eingabe bleibt und Neu laden', async () => {
    const accessibleName = `Mandant ‚${renameDoubleClickName}‘ umbenennen`
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(accessibleName)})`, accessibleName)
    await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)} && !!document.querySelector('#client-name')`, 'Formular fuer Versionskonflikt')
    await fill('#client-name', conflictSubmitName)
    const result = await evaluate(`(async () => {
      const path = '/api/clients/' + encodeURIComponent(${JSON.stringify(renameDoubleClickName)});
      const currentResponse = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
      const current = await currentResponse.json();
      const sessionResponse = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
      const session = await sessionResponse.json();
      if (!currentResponse.ok || !sessionResponse.ok || !Number.isInteger(current.version) || typeof session.csrfToken !== 'string') {
        return { setup: false };
      }
      const rename = async (name, version) => {
        const response = await fetch(path, {
          method: 'PUT', credentials: 'same-origin', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({ name, version }),
        });
        const body = await response.json();
        return { ok: response.ok, code: body.code, name: body.name, version: body.version };
      };
      const first = await rename(${JSON.stringify(conflictTemporaryName)}, current.version);
      if (!first.ok) return { setup: false, firstCode: first.code };
      const secondPath = '/api/clients/' + encodeURIComponent(${JSON.stringify(conflictTemporaryName)});
      const secondResponse = await fetch(secondPath, {
        method: 'PUT', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ name: ${JSON.stringify(renameDoubleClickName)}, version: first.version }),
      });
      const second = await secondResponse.json();
      const thirdResponse = await fetch('/api/clients/' + encodeURIComponent(${JSON.stringify(renameDoubleClickName)}), {
        method: 'PUT', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ name: ${JSON.stringify(renameDoubleClickName)}, version: second.version }),
      });
      const third = await thirdResponse.json();
      return { setup: secondResponse.ok && thirdResponse.ok && third.name === ${JSON.stringify(renameDoubleClickName)} && third.version > current.version,
        firstVersion: first.version, secondVersion: third.version, secondCode: second.code };
    })()`)
    await require(result?.setup === true, `Konflikt-Setup per Browser-API fehlgeschlagen: ${JSON.stringify(result)}`)
    await click(`document.querySelector('button[type=submit]')`, 'Veralteten Mandant umbenennen')
    await waitExpression(`document.querySelector('.clients-version-conflict [role=alert]')?.textContent.trim() === 'Zwischenzeitlich geändert, bitte neu laden.'`, 'VERSION_CONFLICT-Meldung')
    await require(await evaluate(`!![...document.querySelectorAll('.clients-version-conflict button')].find((button) => button.textContent.trim() === 'Neu laden')`), 'Aktion Neu laden fehlt beim Versionskonflikt')
    await require(await evaluate(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)} && document.querySelector('#client-name').value === ${JSON.stringify(conflictSubmitName)}`), 'Eingabe beim Versionskonflikt verloren oder Seite verlassen')
    await clickText('.clients-version-conflict button', 'Neu laden')
    await waitExpression(`document.querySelector('#client-name')?.value === ${JSON.stringify(renameDoubleClickName)} && !document.querySelector('.clients-version-conflict')`, 'Aktuellen Namen nach Neu laden')
    return `Browser-Kontext mit echtem Sitzungs-Cookie/CSRF; Version ${result.firstVersion} -> ${result.secondVersion}`
  })

  await step('US-2.11 alte Adresse -> nicht mehr vorhanden und Link zur Liste', async () => {
    await navigateDirect(`${baseUrl}/clients/${encodeURIComponent(renameCaseName)}/rename`)
    await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameCaseName)}/rename`)} && document.body.innerText.includes('Dieser Mandant existiert nicht mehr.')`, 'Meldung fuer alte Mandantenadresse')
    await require(await evaluate(`document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`), 'Alte Adresse zeigt nicht die erwartete Hauptueberschrift')
    await require(await evaluate(`[...document.querySelectorAll('a')].some((link) => link.getAttribute('href') === '/clients' && link.textContent.trim() === 'Zur Mandantenliste')`), 'Link zur Mandantenliste fehlt auf alter Adresse')
    return 'Nicht-mehr-vorhanden-Meldung und Listenlink'
  })

  await step('US-2.11 Umbenennen-Seite bei 320 px ohne horizontalen Seitenscroll', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)
      await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)} && !!document.querySelector('#client-name')`, 'Umbenennen-Seite bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, viewport: window.innerWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Umbenennen-Seite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally {
      await restoreWindowViewport()
    }
    return '320 px; Umbenennen-Seite ohne horizontalen Seitenscroll'
  })
}

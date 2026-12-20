// US-K1.1 Von "Mein Konto" zur vorigen Seite zurueck. Konto: ben (Datenbasis); es werden KEINE Daten am Server angelegt oder veraendert,
// die Sprachwahl in Schritt AC4 liegt nur im localStorage des Browsers (Schluessel checkit.language) und wird wieder entfernt.
// Position: in smoke.mjs direkt nach dem I1-Abschnitt (runI1Sprache), Gruppe checks-ben (Anmeldung wird wiederverwendet).
// Startzustand: ben angemeldet auf /account (Endzustand des I1-Abschnitts), Deutsch, Standard-Viewport; jeder Schritt oeffnet seine Seite selbst
// und meldet bei Bedarf erneut an. "Von der Seite davor" ist die Seite Meine Mandanten (Direktaufruf, dann Kontomenue, damit der
// Eintrag in der Anwendung entstanden ist); der Direktaufruf von /account (AC2) ist der Gegenfall dazu; der Schritt "AC2 Direktaufruf:
// erneuter Klick ..." prueft, dass der Menueeintrag Mein Konto auf /account den Verlaufseintrag nicht ersetzt (Link bleibt "Zur Startseite").
// Endzustand (letzter Schritt "Aufraeumen"): ben angemeldet auf /account, Oberflaeche Deutsch, localStorage-Eintrag entfernt, Standard-Viewport.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, pressKey, pressEnter, loginAs,
    restoreWindowViewport, send, S } = ctx

  const KEY = 'checkit.language'
  const P = 'K1 ben US-K1.1 '
  const backLink = `document.querySelector('main a.manager-back-link')`
  const heading = `document.querySelector('h1')?.textContent.trim()`
  const trigger = `document.querySelector('.account-menu__trigger')`

  // Seite oeffnen; ist ben abgemeldet, anmelden und erneut oeffnen. Nicht deutsche Oberflaeche (Rest eines roten Schritts): Eintrag entfernen, neu laden.
  async function open(label, path, h1) {
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`!!document.querySelector('.app-account')||!!document.querySelector('#username')`, `${label}: Seite oder Anmeldung`)
    if (await evaluate(`!!document.querySelector('#username')`)) {
      S.loggedIn = false
      await loginAs('ben', label)
      await navigateDirect(`${baseUrl}${path}`)
    }
    S.loggedIn = true
    if (await evaluate(`document.documentElement.lang!=='de'`)) {
      await evaluate(`localStorage.removeItem(${JSON.stringify(KEY)})`)
      await navigateDirect(`${baseUrl}${path}`)
    }
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&${heading}===${JSON.stringify(h1)}&&!!${trigger}`, `${label}: ${path} mit Ueberschrift ${h1}`)
  }

  // Von Meine Mandanten ueber das Kontomenue zu Mein Konto (der Verlaufseintrag entsteht in der Anwendung).
  async function openAccountFromMyClients(label) {
    await open(label, '/my-clients', 'Meine Mandanten')
    await click(trigger, `${label}: Kontomenue oeffnen`)
    await waitExpression(`document.querySelector('.account-menu__panel')?.getBoundingClientRect().height>0&&!!document.querySelector('.account-menu__link-control')`, `${label}: Kontomenue sichtbar`)
    await click(`document.querySelector('.account-menu__link-control')`, `${label}: Mein Konto`)
    await waitExpression(`location.pathname==='/account'&&${heading}==='Mein Konto'&&!!${backLink}`, `${label}: Kontoseite mit Rueck-Link`)
  }

  const linkState = `(()=>{const a=${backLink};const h=document.querySelector('h1');return {text:a?.textContent.trim(),href:a?.getAttribute('href'),
    beforeHeading:!!a&&!!(a.compareDocumentPosition(h)&Node.DOCUMENT_POSITION_FOLLOWING),firstLink:a===document.querySelector('main a'),links:document.querySelectorAll('main a.manager-back-link').length,
    focusOnH1:document.activeElement===h,title:document.title}})()`

  await step(`${P}AC1 Zurueck fuehrt vom Kontomenue-Besuch genau auf Meine Mandanten`, async () => {
    await openAccountFromMyClients(P.trim())
    const state = await evaluate(linkState)
    await require(state.text === 'Zurück' && state.href === '/' && state.beforeHeading && state.firstLink && state.links === 1 && state.focusOnH1 && state.title === 'Mein Konto – CheckIt',
      `Zurueck-Link auf Mein Konto nach Navigation aus der Anwendung ungueltig: ${JSON.stringify(state)}`)
    await click(backLink, 'Link Zurueck auf Mein Konto')
    await waitExpression(`location.pathname==='/my-clients'&&${heading}==='Meine Mandanten'`, 'Zurueck auf Meine Mandanten (nicht Startseite)')
    return 'Zurueck steht vor der h1 (Fokus auf der h1) und fuehrt genau auf Meine Mandanten'
  })

  await step(`${P}AC2 Direktaufruf von /account bietet Zur Startseite an und fuehrt zu /`, async () => {
    await open(P.trim(), '/account', 'Mein Konto')
    await waitExpression(`!!${backLink}`, 'Rueck-Link nach Direktaufruf')
    const state = await evaluate(linkState)
    await require(state.text === 'Zur Startseite' && state.href === '/' && state.beforeHeading && state.firstLink && state.links === 1, `Direktaufruf zeigt nicht "Zur Startseite": ${JSON.stringify(state)}`)
    await click(backLink, 'Link Zur Startseite')
    await waitExpression(`location.pathname==='/'&&${heading}==='Willkommen bei CheckIt'`, 'Startseite nach Zur Startseite')
    return 'Direktaufruf: "Zur Startseite" fuehrt zu /'
  })

  // Menueeintrag Mein Konto zeigt auf dieselbe Adresse: der Klick darf den Verlaufseintrag nicht ersetzen. Sonst traegt der Browser den neuen
  // Eintragsschluessel in history.state ein; die Anzeige bleibt zwar "Zur Startseite", aber nach dem Neuladen kaeme der Link als "Zurueck"
  // und navigate(-1) verliesse die Anwendung (Beleg 2026-12-20: Schluessel vorher fehlend, nachher gesetzt, Link nach Neuladen "Zurueck").
  await step(`${P}AC2 Direktaufruf: erneuter Klick auf Mein Konto im Menue laesst den Link bei Zur Startseite`, async () => {
    await open(P.trim(), '/account', 'Mein Konto')
    await waitExpression(`!!${backLink}`, 'Rueck-Link nach Direktaufruf')
    await require((await evaluate(linkState)).text === 'Zur Startseite', 'Ausgangszustand nach Direktaufruf nicht "Zur Startseite"')
    await click(trigger, 'Kontomenue oeffnen')
    await waitExpression(`document.querySelector('.account-menu__panel')?.getBoundingClientRect().height>0&&!!document.querySelector('.account-menu__link-control')`, 'Kontomenue sichtbar')
    await click(`document.querySelector('.account-menu__link-control')`, 'Mein Konto im Menue (bereits auf Mein Konto)')
    await waitExpression(`${trigger}.getAttribute('aria-expanded')==='false'&&location.pathname==='/account'&&!!${backLink}`, 'Menue geschlossen, weiter auf Mein Konto')
    const state = await evaluate(linkState)
    await require(state.text === 'Zur Startseite' && state.href === '/' && state.links === 1, `Link nach erneutem Klick auf Mein Konto ungueltig: ${JSON.stringify(state)}`)
    await evaluate(`window.__k1Marker=1; setTimeout(() => location.reload(), 0); true`)
    await waitExpression(`window.__k1Marker===undefined&&location.pathname==='/account'&&${heading}==='Mein Konto'&&!!${backLink}`, 'Mein Konto nach Neuladen')
    const reloaded = await evaluate(linkState)
    await require(reloaded.text === 'Zur Startseite' && reloaded.href === '/', `Link nach Neuladen ungueltig (Verlaufseintrag wurde ersetzt): ${JSON.stringify(reloaded)}`)
    await click(backLink, 'Link Zur Startseite')
    await waitExpression(`location.pathname==='/'&&${heading}==='Willkommen bei CheckIt'`, 'Startseite nach Zur Startseite')
    return 'Erneuter Klick auf Mein Konto auf /account: Menue schliesst, Link heisst auch nach Neuladen "Zur Startseite" und fuehrt zu /'
  })

  await step(`${P}AC4 English: Link heisst Back und fuehrt weiter auf die Seite vor Mein Konto`, async () => {
    try {
      await openAccountFromMyClients(P.trim())
      await click(`document.querySelector('.account-language input[type=radio][value="en"]')`, 'Radioknopf English')
      await waitExpression(`location.pathname==='/account'&&${heading}==='My account'&&!!${backLink}`, 'Kontoseite auf Englisch ohne Neuladen')
      const state = await evaluate(linkState)
      await require(state.text === 'Back' && state.href === '/' && state.beforeHeading && state.firstLink && state.links === 1, `Link nach Sprachwechsel ungueltig: ${JSON.stringify(state)}`)
      await click(backLink, 'Link Back auf My account')
      await waitExpression(`location.pathname==='/my-clients'&&${heading}==='My clients'`, 'Back fuehrt auf Meine Mandanten (englisch)')
    } finally {
      await evaluate(`localStorage.removeItem(${JSON.stringify(KEY)})`).catch(() => undefined)
    }
    return 'Nach English heisst der Link "Back" und fuehrt auf die Seite vor Mein Konto (der Sprachwechsel erzeugt keinen Verlaufseintrag)'
  })

  await step(`${P}AC5 320 px: Rueck-Link ueber der Ueberschrift, mindestens 44 px, ohne Seitenscroll`, async () => {
    await open(P.trim(), '/account', 'Mein Konto')
    await waitExpression(`!!${backLink}`, 'Rueck-Link vor 320-px-Pruefung')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!!${backLink}`, '320-px-Ansicht mit Rueck-Link')
      const layout = await evaluate(`(()=>{const a=${backLink}.getBoundingClientRect();const h=document.querySelector('h1').getBoundingClientRect();return {client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,left:a.left,right:a.right,width:a.width,height:a.height,aboveHeading:a.bottom<=h.top}})()`)
      await require(layout.client <= 320 && layout.scroll <= layout.client && layout.left >= 0 && layout.right <= layout.client && layout.width > 0 && layout.height >= 44 && layout.aboveHeading,
        `Rueck-Link auf Mein Konto bei 320 px ungueltig: ${JSON.stringify(layout)}`)
    } finally { await restoreWindowViewport() }
    return 'Bei 320 px steht der Rueck-Link im Fenster, mindestens 44 px hoch, ueber der Ueberschrift, ohne waagerechten Seitenscroll'
  })

  await step(`${P}AC5 Tastatur: Tab erreicht den Rueck-Link als erstes im Seiteninhalt, Enter fuehrt zurueck`, async () => {
    await openAccountFromMyClients(P.trim())
    // Nach der Kopfzeile (letztes Element: Kontomenue-Ausloeser) ist der Rueck-Link das naechste Tab-Ziel.
    await evaluate(`${trigger}.focus()`)
    await waitExpression(`document.activeElement===${trigger}`, 'Fokus auf dem Kontomenue-Ausloeser')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`document.activeElement===${backLink}`, 'Tab fokussiert den Rueck-Link als erstes Element des Seiteninhalts')
    await pressEnter()
    await waitExpression(`location.pathname==='/my-clients'&&${heading}==='Meine Mandanten'`, 'Enter auf dem Rueck-Link fuehrt auf Meine Mandanten')
    return 'Tab vom Kontomenue-Ausloeser erreicht den Rueck-Link zuerst; Enter fuehrt auf Meine Mandanten'
  })

  await step(`${P}Aufraeumen: Deutsch, Speichereintrag entfernt, ben angemeldet auf /account`, async () => {
    await evaluate(`localStorage.removeItem(${JSON.stringify(KEY)})`)
    await open(P.trim(), '/account', 'Mein Konto')
    const state = await evaluate(`({stored:localStorage.getItem(${JSON.stringify(KEY)}),lang:document.documentElement.lang,user:document.querySelector('.account-menu__trigger strong')?.textContent.trim(),width:innerWidth})`)
    await require(state.stored === null && state.lang === 'de' && state.user === ctx.seed.ben.username && state.width > 320, `Endzustand ungueltig: ${JSON.stringify(state)}`)
    return 'Endzustand: ben auf /account, Deutsch, Speichereintrag entfernt, Standard-Viewport'
  })
}

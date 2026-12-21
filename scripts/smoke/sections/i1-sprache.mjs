// US-I1.1 Sprachwahl auf "Mein Konto". Konto: ben (Datenbasis); es werden KEINE Daten am Server angelegt oder veraendert,
// die Sprachwahl liegt nur im localStorage des Browsers (Schluessel checkit.language).
// Position: in smoke.mjs direkt nach dem C1-Abschnitt (runQ), Gruppe checks-ben (Anmeldung wird wiederverwendet).
// Startzustand: ben angemeldet (jeder Schritt oeffnet die Seite selbst und meldet bei Bedarf erneut an), Browsersprache de-DE.
// Endzustand (letzter Schritt "Aufraeumen"): ben angemeldet auf /account, Oberflaeche Deutsch, localStorage-Eintrag entfernt,
// Standard-Viewport; die folgenden Abschnitte der Gruppe checks-ben finden deutsche Texte und die Kopfzeile von ben vor.
// Jeder Schritt setzt seinen Ausgangszustand selbst (Eintrag entfernen oder setzen, neu laden), damit ein roter Schritt
// die folgenden nicht in Englisch zurueckliess; der Aufraeumschritt stellt in jedem Fall Deutsch her.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, pressKey, logout, loginAs,
    restoreWindowViewport, send, S } = ctx

  const KEY = 'checkit.language'
  const P = 'I1 ben US-I1.1 '
  const radio = (code) => `document.querySelector('.account-language input[type=radio][value="${code}"]')`
  const status = `document.querySelector('.account-language [role=status]')`
  const germanAccount = `location.pathname==='/account'&&document.querySelector('h1')?.textContent.trim()==='Mein Konto'&&${radio('de')}?.checked===true`
  const englishAccount = `location.pathname==='/account'&&document.querySelector('h1')?.textContent.trim()==='My account'&&${radio('en')}?.checked===true`

  // Speichereintrag setzen/entfernen (kein Wert = entfernen), Seite neu laden, bei Bedarf als ben anmelden und
  // auf das konkrete Element (Radiogruppe) warten.
  async function openAccount(label, stored) {
    await evaluate(stored === undefined ? `localStorage.removeItem(${JSON.stringify(KEY)})` : `localStorage.setItem(${JSON.stringify(KEY)},${JSON.stringify(stored)})`)
    await navigateDirect(`${baseUrl}/account`)
    await waitExpression(`!!document.querySelector('.account-language input[type=radio]')||!!document.querySelector('#username')`, `${label}: Kontoseite oder Anmeldung`)
    if (await evaluate(`!!document.querySelector('#username')`)) {
      S.loggedIn = false
      await loginAs('ben', label)
      await navigateDirect(`${baseUrl}/account`)
      await waitExpression(`!!document.querySelector('.account-language input[type=radio]')`, `${label}: Kontoseite nach Anmeldung`)
    }
    S.loggedIn = true
  }

  await step(`${P}Mein Konto ueber das Kontomenue: Abschnitt Sprache zwischen Anmeldename und Passwort`, async () => {
    await evaluate(`localStorage.removeItem(${JSON.stringify(KEY)})`)
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`!!document.querySelector('.app-account')||!!document.querySelector('#username')`, 'Startseite oder Anmeldung')
    if (await evaluate(`!!document.querySelector('#username')`)) { S.loggedIn = false; await loginAs('ben', P.trim()) }
    S.loggedIn = true
    await waitExpression(`location.pathname==='/'&&!!document.querySelector('.account-menu__trigger')`, 'Startseite mit Kontomenue')
    await click(`document.querySelector('.account-menu__trigger')`, 'Kontomenue oeffnen')
    await waitExpression(`document.querySelector('.account-menu__panel')?.getBoundingClientRect().height>0&&!!document.querySelector('.account-menu__link-control')`, 'Kontomenue sichtbar')
    await click(`document.querySelector('.account-menu__link-control')`, 'Mein Konto')
    await waitExpression(`!!document.querySelector('.account-language input[type=radio]')&&location.pathname==='/account'`, 'Kontoseite mit Radiogruppe Sprache')
    const state = await evaluate(`(()=>{
      const section=document.querySelector('.account-language'); const username=document.querySelector('.account-username'); const password=document.querySelector('.account-password')
      const group=section.querySelector('[role=radiogroup]'); const heading=section.querySelector('h2'); const follows=Node.DOCUMENT_POSITION_FOLLOWING
      const labels=[...group.querySelectorAll('label')].map((l)=>l.textContent.trim())
      return {h2:heading?.textContent.trim(),h2Level:heading?.tagName,after:!!(username.compareDocumentPosition(section)&follows),before:!!(section.compareDocumentPosition(password)&follows),
        groupName:document.getElementById(group.getAttribute('aria-labelledby'))?.textContent.trim(),described:!!document.getElementById(group.getAttribute('aria-describedby'))?.textContent.trim(),
        labels,de:section.querySelector('input[value="de"]').checked,en:section.querySelector('input[value="en"]').checked,
        statusExists:!!section.querySelector('[role=status]'),statusText:section.querySelector('[role=status]')?.textContent.trim(),title:document.title,lang:document.documentElement.lang}
    })()`)
    await require(state.h2 === 'Sprache' && state.h2Level === 'H2' && state.after && state.before && state.groupName === 'Sprache' && state.described
      && JSON.stringify(state.labels) === JSON.stringify(['Deutsch', 'English']) && state.de === true && state.en === false
      && state.statusExists && state.statusText === '' && state.title === 'Mein Konto – CheckIt' && state.lang === 'de',
    `Abschnitt Sprache auf Mein Konto ungueltig: ${JSON.stringify(state)}`)
    return 'Abschnitt Sprache (h2) liegt zwischen Anmeldename und Passwort, Deutsch gewaehlt, Statusbereich leer'
  })

  await step(`${P}Klick auf English wechselt ohne Neuladen: Titel, lang, Menue, Fokus und Ansage`, async () => {
    await openAccount(P.trim(), undefined)
    await require(await evaluate(germanAccount), 'Ausgangszustand nicht Deutsch')
    await evaluate(`window.__i1Marker='vor-dem-klick'`)
    await click(radio('en'), 'Radioknopf English')
    await waitExpression(englishAccount, 'Kontoseite auf Englisch ohne Neuladen')
    const state = await evaluate(`(()=>({marker:window.__i1Marker,title:document.title,lang:document.documentElement.lang,h1:document.querySelector('h1')?.textContent.trim(),
      heading:document.querySelector('.account-language h2')?.textContent.trim(),
      menuAccount:document.querySelector('.account-menu__link-control')?.textContent.trim(),menuLogout:document.querySelector('.account-menu__logout')?.textContent.trim(),
      focusOnEnglish:document.activeElement===${radio('en')},status:${status}?.textContent.trim(),
      footerHref:document.querySelector('footer a[target="_blank"]')?.getAttribute('href'),footerName:document.querySelector('footer a[target="_blank"]')?.textContent.replace(/\\s+/g,' ').trim(),
      names:[...document.querySelectorAll('.account-language label')].map((l)=>l.textContent.trim()),stored:localStorage.getItem(${JSON.stringify(KEY)})}))()`)
    await require(state.marker === 'vor-dem-klick', `Seite wurde neu geladen (Fenstermarke fehlt): ${JSON.stringify(state)}`)
    await require(state.h1 === 'My account' && state.heading === 'Language' && state.title === 'My account – CheckIt' && state.lang === 'en'
      && state.menuAccount === 'My account' && state.menuLogout === 'Sign out', `Oberflaeche nicht englisch: ${JSON.stringify(state)}`)
    await require(state.focusOnEnglish, `Fokus liegt nicht auf dem Radioknopf English: ${JSON.stringify(state)}`)
    await require(state.status === 'Language changed to English', `Statusansage ungueltig: ${JSON.stringify(state)}`)
    await require(JSON.stringify(state.names) === JSON.stringify(['Deutsch', 'English']) && state.stored === 'en', `Eigennamen oder Speicher ungueltig: ${JSON.stringify(state)}`)
    await require(state.footerHref === '/hilfe/en/index.html' && state.footerName === 'Online documentation (opens in a new tab)', `Footer-Link zeigt nicht auf die englische Online-Doku: ${JSON.stringify(state)}`)
    return 'English ohne Neuladen: Titel, lang=en, Menue, Fokus auf dem Radioknopf, Status "Language changed to English", Eigennamen unveraendert, Footer-Link auf /hilfe/en/index.html'
  })

  await step(`${P}Pfeiltaste links wechselt zurueck auf Deutsch, Fokus bleibt auf dem Radioknopf`, async () => {
    await openAccount(P.trim(), undefined)
    await click(radio('en'), 'Radioknopf English (Ausgangszustand)')
    await waitExpression(`${englishAccount}&&document.activeElement===${radio('en')}`, 'English gewaehlt und Radioknopf fokussiert')
    await pressKey('ArrowLeft', 'ArrowLeft', 37)
    await waitExpression(germanAccount, 'Kontoseite nach Pfeiltaste wieder Deutsch')
    const state = await evaluate(`(()=>({title:document.title,lang:document.documentElement.lang,focusOnGerman:document.activeElement===${radio('de')},
      status:${status}?.textContent.trim(),stored:localStorage.getItem(${JSON.stringify(KEY)}),menuLogout:document.querySelector('.account-menu__logout')?.textContent.trim()}))()`)
    await require(state.title === 'Mein Konto – CheckIt' && state.lang === 'de' && state.menuLogout === 'Abmelden', `Oberflaeche nach Pfeiltaste nicht deutsch: ${JSON.stringify(state)}`)
    await require(state.focusOnGerman, `Fokus liegt nach der Pfeiltaste nicht auf dem Radioknopf Deutsch: ${JSON.stringify(state)}`)
    await require(state.status === 'Sprache gewechselt zu Deutsch' && state.stored === 'de', `Statusansage oder Speicher ungueltig: ${JSON.stringify(state)}`)
    return 'ArrowLeft: Deutsch, Status "Sprache gewechselt zu Deutsch", Fokus auf dem Radioknopf Deutsch'
  })

  await step(`${P}Wahl bleibt nach Neuladen, Abmelden, Anmeldeseite, Impressum und erneuter Anmeldung`, async () => {
    await openAccount(P.trim(), undefined)
    await click(radio('en'), 'Radioknopf English')
    await waitExpression(englishAccount, 'English gewaehlt')
    await evaluate(`window.__i1Marker='vor-neuladen'`)
    await navigateDirect(`${baseUrl}/account`)
    await waitExpression(englishAccount, 'Neuladen: weiter English')
    await require(await evaluate(`window.__i1Marker===undefined`), 'Die Seite wurde nicht neu geladen (Fenstermarke noch da)')
    await require(await evaluate(`document.querySelector('.account-menu__logout')?.textContent.trim()==='Sign out'`), 'Menue nach Neuladen nicht englisch')
    await logout(`${P.trim()}: im englischen Menue abmelden`)
    S.loggedIn = false
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')&&document.querySelector('h1')?.textContent.trim()==='Sign in'`, 'Anmeldeseite auf Englisch')
    const login = await evaluate(`({title:document.title,lang:document.documentElement.lang})`)
    await require(login.title === 'Sign in – CheckIt' && login.lang === 'en', `Anmeldeseite nicht englisch: ${JSON.stringify(login)}`)
    await click(`document.querySelector('footer a[href="/impressum"]')`, 'Impressumslink im Fussbereich')
    await waitExpression(`location.pathname==='/impressum'&&document.querySelector('h1')?.textContent.trim()==='Legal notice'&&!!document.querySelector('a[href^="mailto:"]')`, 'Impressum auf Englisch')
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Anmeldeseite vor erneuter Anmeldung')
    await loginAs('ben', `${P.trim()}: erneut anmelden`)
    await navigateDirect(`${baseUrl}/account`)
    await waitExpression(englishAccount, 'Nach erneuter Anmeldung weiter English')
    await click(radio('de'), 'Radioknopf Deutsch')
    await waitExpression(germanAccount, 'Zurueck auf Deutsch')
    return 'English bleibt nach Neuladen, Abmelden (Anmeldeseite "Sign in", Impressum "Legal notice") und erneuter Anmeldung; danach wieder Deutsch'
  })

  await step(`${P}ungueltiger Speichereintrag fr: Rueckfall Deutsch ohne Fehlermeldung`, async () => {
    await openAccount(P.trim(), 'fr')
    await waitExpression(germanAccount, 'Rueckfall auf Deutsch trotz Eintrag fr')
    const state = await evaluate(`(()=>({lang:document.documentElement.lang,title:document.title,alerts:document.querySelectorAll('[role=alert],.form-error,.field-error').length,
      status:${status}?.textContent.trim(),browser:navigator.language}))()`)
    await require(state.lang === 'de' && state.title === 'Mein Konto – CheckIt' && state.alerts === 0 && state.status === '' && state.browser === 'de-DE', `Rueckfall bei ungueltigem Eintrag fehlerhaft: ${JSON.stringify(state)}`)
    await evaluate(`localStorage.removeItem(${JSON.stringify(KEY)})`)
    return 'Eintrag fr wird ignoriert: Deutsch (Browsersprache de-DE), keine Fehlermeldung'
  })

  await step(`${P}gespeicherte Wahl en hat Vorrang vor der Browsersprache de-DE`, async () => {
    await openAccount(P.trim(), 'en')
    await waitExpression(englishAccount, 'English trotz Browsersprache de-DE')
    const state = await evaluate(`({lang:document.documentElement.lang,title:document.title,browser:navigator.language})`)
    await require(state.browser === 'de-DE' && state.lang === 'en' && state.title === 'My account – CheckIt', `Vorrang der gespeicherten Wahl fehlerhaft: ${JSON.stringify(state)}`)
    await evaluate(`localStorage.removeItem(${JSON.stringify(KEY)})`)
    return 'Eintrag en gewinnt gegen Browsersprache de-DE'
  })

  await step(`${P}320 px: kein Seitenscroll, Radioknoepfe mindestens 24 px, Texte vollstaendig`, async () => {
    await openAccount(P.trim(), undefined)
    const measure = `(()=>{const root=document.documentElement;const g=document.querySelector('.account-language');const r=(e)=>e.getBoundingClientRect()
      const inputs=[...g.querySelectorAll('input[type=radio]')];const texts=[...g.querySelectorAll('h2,p,label')]
      return {client:root.clientWidth,scroll:root.scrollWidth,
        inputs:inputs.map((i)=>({w:r(i).width,h:r(i).height,left:r(i).left,right:r(i).right,labelH:r(i.closest('label')).height,labelW:r(i.closest('label')).width})),
        texts:texts.map((e)=>({t:e.textContent.trim().slice(0,24),over:e.scrollWidth>e.clientWidth,left:r(e).left,right:r(e).right,h:r(e).height}))}})()`
    const valid = (m) => m.scroll <= m.client && m.client <= 320 && m.inputs.length === 2
      && m.inputs.every((i) => i.w >= 24 && i.h >= 24 && i.labelH >= 24 && i.left >= 0 && i.right <= m.client)
      && m.texts.every((t) => !t.over && t.left >= 0 && t.right <= m.client && t.h > 0)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!!document.querySelector('.account-language input[type=radio]')`, '320-px-Ansicht der Kontoseite')
      const german = await evaluate(measure)
      await require(valid(german), `Abschnitt Sprache bei 320 px (Deutsch) ungueltig: ${JSON.stringify(german)}`)
      await click(radio('en'), 'Radioknopf English bei 320 px')
      await waitExpression(englishAccount, 'English bei 320 px')
      const english = await evaluate(measure)
      await require(valid(english), `Abschnitt Sprache bei 320 px (English) ungueltig: ${JSON.stringify(english)}`)
      await click(radio('de'), 'Radioknopf Deutsch bei 320 px')
      await waitExpression(germanAccount, 'Deutsch bei 320 px')
    } finally { await restoreWindowViewport() }
    return '320 px: kein horizontaler Seitenscroll, beide Radioknoepfe sichtbar und mindestens 24 px, Texte nicht abgeschnitten (Deutsch und English)'
  })

  await step(`${P}Aufraeumen: Deutsch, Speichereintrag entfernt, ben angemeldet auf /account`, async () => {
    await openAccount(P.trim(), undefined)
    await waitExpression(germanAccount, 'Kontoseite Deutsch')
    const state = await evaluate(`({stored:localStorage.getItem(${JSON.stringify(KEY)}),lang:document.documentElement.lang,user:document.querySelector('.account-menu__trigger strong')?.textContent.trim()})`)
    await require(state.stored === null && state.lang === 'de' && state.user === ctx.seed.ben.username, `Endzustand ungueltig: ${JSON.stringify(state)}`)
    return 'Endzustand: ben auf /account, Deutsch, Speichereintrag entfernt'
  })
}

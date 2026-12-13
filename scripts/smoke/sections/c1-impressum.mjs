export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, pressKey, loginAs, logout, ensureAdministrator, onlyPrefix, restoreWindowViewport, S } = ctx

  // Laeuft im Volllauf als letzter Abschnitt (nach dem Aufraeumen) und im Teillauf mit --only "C1-US-C1.1"; keine Daten
  // werden angelegt oder veraendert. Der erste Schritt meldet ab (Vorbereitung steht bewusst IM Schritt, damit andere
  // Teillaeufe mit --only <Praefix> nichts davon ausfuehren). Folgezustand: Volllauf Administrator, Teillauf ben, jeweils auf /account.
  await step('C1-US-C1.1 anonym: Footer-Link, Inhalt und Fokus', async () => {
    if (await evaluate(`!!document.querySelector('.app-header')`)) {
      await logout('C1-US-C1.1 anonym testen')
    }
    S.loggedIn = false
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Loginformular fuer anonymen Pfad')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('footer a[href="/impressum"]')`, 'Loginseite mit Impressumslink im Fussbereich')
    await click(`document.querySelector('footer a[href="/impressum"]')`, 'Impressumslink im Fussbereich')
    await waitExpression(`location.pathname==='/impressum'&&document.querySelector('h1')?.textContent.trim()==='Impressum'&&document.activeElement===document.querySelector('h1')&&!!document.querySelector('a[href^="mailto:"]')`, 'Impressumsseite, E-Mail-Link und h1-Fokus nach Navigation')
    const state = await evaluate(`(()=>{const details=[...document.querySelectorAll('.legal-details dd')];const email=document.querySelector('a[href^="mailto:"]');return {title:document.title,heading:document.querySelector('h1')?.textContent.trim(),name:details[0]?.textContent.trim(),address:details[1]?.textContent.trim(),emailText:email?.textContent.trim(),emailHref:email?.getAttribute('href'),focus:document.activeElement===document.querySelector('h1')}})()`)
    await require(state.title==='Impressum – CheckIt'&&state.heading==='Impressum'&&Boolean(state.name)&&Boolean(state.address)&&Boolean(state.emailText)&&state.emailHref===`mailto:${state.emailText}`&&state.focus, `Impressumsangaben, Titel oder h1-Fokus ungueltig: ${JSON.stringify(state)}`)
    return 'Anonymes Impressum mit Anbieterangaben, mailto und h1-Fokus'
  })

  await step('C1-US-C1.1 Direktaufruf: Impressum ohne Anmeldung', async () => {
    await navigateDirect(`${baseUrl}/impressum`)
    await waitExpression(`!!document.querySelector('a[href^="mailto:"]')&&document.querySelector('h1')?.textContent.trim()==='Impressum'`, 'Konkreter Inhalt nach direktem Aufruf')
    await require(await evaluate(`location.pathname==='/impressum'&&!!document.querySelector('footer a[href="/impressum"][aria-current="page"]')`), 'Direktaufruf zeigt keine aktuelle Impressumsroute mit Footer-Link')
    return 'Direktnavigation zeigt die oeffentliche Impressumsseite'
  })

  await step('C1-US-C1.1 Tastatur: Footer-Link erreichbar', async () => {
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('footer a[href="/impressum"]')`, 'Loginseite vor Tastaturpruefung')
    let reached = false
    for (let index = 0; index < 8 && !reached; index++) {
      await pressKey('Tab', 'Tab', 9)
      reached = await evaluate(`document.activeElement?.matches('footer a[href="/impressum"]')===true`)
    }
    await require(reached, 'Tab-Reihenfolge erreicht den Footer-Link nicht nach den Loginfeldern')
    return 'Tab erreicht den Impressumslink nach den Loginfeldern'
  })

  await step('C1-US-C1.1 320 px: Footer ohne Ueberlauf oder Ueberdeckung', async () => {
    await navigateDirect(`${baseUrl}/impressum`)
    await waitExpression(`!!document.querySelector('a[href^="mailto:"]')`, 'Impressumsinhalt vor 320-px-Pruefung')
    await ctx.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&!!document.querySelector('footer a[href="/impressum"]')`, '320-px-Ansicht und Footer')
      const layout = await evaluate(`(()=>{const main=document.querySelector('main');const footer=document.querySelector('footer');const m=main.getBoundingClientRect();const f=footer.getBoundingClientRect();return {width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,mainBottom:m.bottom,footerTop:f.top,footerHeight:f.height}})()`)
      await require(layout.width===320&&layout.scrollWidth===320&&layout.footerHeight>0&&layout.footerTop>=layout.mainBottom, `Ueberlauf oder Ueberdeckung bei 320 px: ${JSON.stringify(layout)}`)
    } finally { await restoreWindowViewport() }
    return '320 px ohne horizontalen Ueberlauf; Footer liegt im Dokumentfluss unter dem Inhalt'
  })

  await step('C1-US-C1.1 angemeldet: Rahmen bleibt und Zurueck fuehrt zur vorigen Seite', async () => {
    if (onlyPrefix) {
      await navigateDirect(`${baseUrl}/login`)
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Loginformular fuer Seed-Konto ben')
      await loginAs('ben', 'C1-US-C1.1 Anmeldung ben')
    } else {
      await ensureAdministrator('C1-US-C1.1 Anmeldung Administrator')
    }
    await navigateDirect(`${baseUrl}/account`)
    await waitExpression(`!!document.querySelector('.app-header')&&!!document.querySelector('footer a[href="/impressum"]')`, 'Angemeldete Seite mit Kopfzeile und Footer')
    await click(`document.querySelector('footer a[href="/impressum"]')`, 'Angemeldeter Impressumslink')
    await waitExpression(`location.pathname==='/impressum'&&!!document.querySelector('.app-header')&&!!document.querySelector('a[href^="mailto:"]')`, 'Angemeldetes Impressum mit Kopfzeile und konkretem Inhalt')
    await require(await evaluate(`document.querySelectorAll('footer').length===1&&document.querySelectorAll('footer a[href="/impressum"]').length===1`), 'Angemeldetes Impressum enthaelt nicht genau einen Footer-Link')
    await evaluate('history.back()')
    await waitExpression(`location.pathname==='/account'&&document.querySelector('h1')?.textContent.trim()==='Mein Konto'&&!!document.querySelector('.app-header')&&!!document.querySelector('footer a[href="/impressum"]')`, 'Zuruecknavigation zur vorigen angemeldeten Seite')
    return 'Ben bleibt angemeldet; Kopfzeile sichtbar und Zurueck fuehrt zu /account'
  })
}

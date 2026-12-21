export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, pressKey, logout, restoreWindowViewport, S } = ctx

  // Keine Daten werden angelegt oder veraendert. Die ersten vier Schritte laufen abgemeldet;
  // der letzte startet als ben. Folgezustand: ben auf /account.
  await step('C1-US-C1.1 anonym Footer-Link, Inhalt und Fokus', async () => {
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

  await step('C1-US-C1.1 anonym Direktaufruf: Impressum ohne Anmeldung', async () => {
    await navigateDirect(`${baseUrl}/impressum`)
    await waitExpression(`!!document.querySelector('a[href^="mailto:"]')&&document.querySelector('h1')?.textContent.trim()==='Impressum'`, 'Konkreter Inhalt nach direktem Aufruf')
    await require(await evaluate(`location.pathname==='/impressum'&&!!document.querySelector('footer a[href="/impressum"][aria-current="page"]')`), 'Direktaufruf zeigt keine aktuelle Impressumsroute mit Footer-Link')
    return 'Direktnavigation zeigt die oeffentliche Impressumsseite'
  })

  await step('C1-US-C1.1 anonym Tastatur: Footer-Link erreichbar', async () => {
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

  await step('C1-US-C1.1 anonym 320 px: Footer ohne Ueberlauf oder Ueberdeckung', async () => {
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

  // Online-Doku (frontend/public/hilfe): abgemeldet, ohne Datenaenderung. Kein Mausklick, weil der Link einen neuen Tab oeffnet;
  // geprueft werden Link-Attribute und dass die statischen Dateien wirklich ausgeliefert werden (nicht der SPA-Fallback).
  // Ende: /login, abgemeldet (wie vorher; der folgende angemeldete Schritt meldet ben selbst an).
  await step('C1-US-C1.1 anonym Online-Doku im Fussbereich erreichbar', async () => {
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('footer a[href="/hilfe/index.html"]')`, 'Loginseite mit Online-Doku-Link im Fussbereich')
    const link = await evaluate(`(()=>{const a=document.querySelector('footer a[href="/hilfe/index.html"]');return {target:a.target,rel:a.rel,name:a.textContent.replace(/\\s+/g,' ').trim(),links:document.querySelectorAll('footer a').length}})()`)
    await require(link.target==='_blank'&&link.rel==='noopener'&&link.name==='Online-Doku (öffnet in neuem Tab)'&&link.links===2, `Online-Doku-Link im Fussbereich ungueltig: ${JSON.stringify(link)}`)
    const served = await evaluate(`(async()=>{const get=async(path)=>{const r=await fetch(path);const text=await r.text();return {status:r.status,type:r.headers.get('content-type')||'',isApp:text.includes('id="root"'),text}};const index=await get('/hilfe/index.html');const page=await get('/hilfe/pruefprofil.html');const enIndex=await get('/hilfe/en/index.html');const enPage=await get('/hilfe/en/check-profile.html');const css=await get('/hilfe/assets/doku.css');const logo=await fetch('/hilfe/assets/logo-160.webp');return {index:{status:index.status,type:index.type,isApp:index.isApp,title:index.text.includes('<title>CheckIt Online-Doku</title>')},page:{status:page.status,isApp:page.isApp,h1:page.text.includes('<h1>Prüfprofil</h1>')},enIndex:{status:enIndex.status,isApp:enIndex.isApp,lang:enIndex.text.includes('<html lang="en">'),title:enIndex.text.includes('<title>CheckIt Online Documentation</title>')},enPage:{status:enPage.status,isApp:enPage.isApp,h1:enPage.text.includes('<h1>Check profile</h1>'),assets:enPage.text.includes('href="../assets/doku.css"')},css:{status:css.status,type:css.type},logo:{status:logo.status,type:logo.headers.get('content-type')||''}}})()`)
    await require(served.index.status===200&&served.index.type.startsWith('text/html')&&!served.index.isApp&&served.index.title&&served.page.status===200&&!served.page.isApp&&served.page.h1&&served.enIndex.status===200&&!served.enIndex.isApp&&served.enIndex.lang&&served.enIndex.title&&served.enPage.status===200&&!served.enPage.isApp&&served.enPage.h1&&served.enPage.assets&&served.css.status===200&&served.css.type.startsWith('text/css')&&served.logo.status===200&&served.logo.type.startsWith('image/'), `Online-Doku wird nicht als statische Dateien ausgeliefert: ${JSON.stringify(served)}`)
    return 'Footer-Link oeffnet neuen Tab; deutsche und englische Doku, CSS und Logo kommen als statische Dateien (nicht als App-Startseite)'
  })

  // US-C1.2 Zurueck vom Impressum (abgemeldet, ohne Datenaenderung). Position: nach den C1.1-Schritten, davor der
  // angemeldete Schritt. Ende: /login, abgemeldet (Folgezustand wie vorher).
  await step('C1-US-C1.2 anonym Zurueck vom Impressum fuehrt zur Anmeldung', async () => {
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')&&!!document.querySelector('footer a[href="/impressum"]')`, 'Loginformular und Impressumslink')
    await click(`document.querySelector('footer a[href="/impressum"]')`, 'Impressumslink im Fussbereich')
    await waitExpression(`location.pathname==='/impressum'&&document.querySelector('h1')?.textContent.trim()==='Impressum'`, 'Impressumsseite nach Klick aus der Anmeldung')
    const back = await evaluate(`(()=>{const a=document.querySelector('main a.manager-back-link');return {text:a?.textContent.trim(),href:a?.getAttribute('href'),first:a===document.querySelector('main a'),focusOnH1:document.activeElement===document.querySelector('h1')}})()`)
    await require(back.text==='Zurück'&&back.href==='/'&&back.first&&back.focusOnH1, `Zurueck-Link nach Navigation aus der Anwendung ungueltig: ${JSON.stringify(back)}`)
    await click(`document.querySelector('main a.manager-back-link')`, 'Zurueck-Link auf der Impressumsseite')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Zurueck auf der Anmeldeseite')
    return 'Zurueck vom Impressum landet wieder auf der Anmeldeseite (Formular sichtbar)'
  })

  await step('C1-US-C1.2 anonym Direktaufruf bietet Zur Startseite an', async () => {
    await navigateDirect(`${baseUrl}/impressum`)
    await waitExpression(`location.pathname==='/impressum'&&!!document.querySelector('main a.manager-back-link')&&!!document.querySelector('a[href^="mailto:"]')`, 'Impressum nach Direktaufruf mit Rueck-Link')
    const back = await evaluate(`(()=>{const a=document.querySelector('main a.manager-back-link');return {text:a.textContent.trim(),href:a.getAttribute('href')}})()`)
    await require(back.text==='Zur Startseite'&&back.href==='/', `Direktaufruf zeigt nicht "Zur Startseite": ${JSON.stringify(back)}`)
    await click(`document.querySelector('main a.manager-back-link')`, 'Link Zur Startseite')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Anmeldeseite nach Zur Startseite')
    return 'Direktaufruf: Zur Startseite fuehrt abgemeldet zur Anmeldung'
  })

  await step('C1-US-C1.2 anonym 320 px: Rueck-Link sichtbar ohne Ueberlauf', async () => {
    await navigateDirect(`${baseUrl}/impressum`)
    await waitExpression(`!!document.querySelector('main a.manager-back-link')`, 'Impressum vor 320-px-Pruefung')
    await ctx.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&!!document.querySelector('main a.manager-back-link')`, '320-px-Ansicht mit Rueck-Link')
      const layout = await evaluate(`(()=>{const a=document.querySelector('main a.manager-back-link').getBoundingClientRect();const h=document.querySelector('h1').getBoundingClientRect();return {scrollWidth:document.documentElement.scrollWidth,left:a.left,right:a.right,height:a.height,aboveHeading:a.bottom<=h.top}})()`)
      await require(layout.scrollWidth===320&&layout.left>=0&&layout.right<=320&&layout.height>=44&&layout.aboveHeading, `Rueck-Link bei 320 px ungueltig: ${JSON.stringify(layout)}`)
    } finally { await restoreWindowViewport() }
    // Folgezustand herstellen: der naechste Abschnitt (angemeldet) erwartet die Anmeldeseite.
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Anmeldeseite als Folgezustand')
    return 'Rueck-Link steht bei 320 px innerhalb des Fensters, mindestens 44 px hoch, ueber der Ueberschrift'
  })

  await step('C1-US-C1.1 angemeldet Rahmen bleibt und Zurueck fuehrt zur vorigen Seite', async () => {
    await waitExpression(`!!document.querySelector('.app-account')&&!!document.querySelector('footer a[href="/impressum"]')`, 'Angemeldeter Seed-Benutzer ben')
    await require(await evaluate(`document.querySelector('.account-menu__trigger strong')?.textContent.trim()===${JSON.stringify(ctx.seed.ben.username)}`), 'Der angemeldete Seed-Benutzer ist nicht ben')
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

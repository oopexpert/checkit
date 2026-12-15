export async function run(ctx) {
  const { startBrowser, onlyPrefix, partialLoginAccount, loginForPartialRun, dataOnly, step,
    navigateDirect, baseUrl, waitExpression, pageState, fill, click, evaluate, require, focusDescription,
    startPassword, newPassword, pressEscape, clickText } = ctx

  await startBrowser()
  if (onlyPrefix && partialLoginAccount) await loginForPartialRun(partialLoginAccount)
  ctx.S.inLoginPretest = !onlyPrefix && !dataOnly

  await step('Geschuetzte Seite ohne Anmeldung -> Login', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('input[type=password]')`, 'Login-Umleitung')
    return await pageState()
  })

  await step('Anmeldefehler: Eingabefelder bleiben bedienbar und Fokus bleibt im Formular', async () => {
    await fill('#username','unbekannt-smoke'); await fill('#password','falsches-smoke-passwort')
    await ctx.send('Network.enable')
    await ctx.send('Network.emulateNetworkConditions',{offline:false,latency:800,downloadThroughput:500000,uploadThroughput:500000,connectionType:'wifi'})
    let disabledInputs=[]
    try {
      await click(`document.querySelector('button[type=submit]')`,'Anmelden')
      await waitExpression(`document.querySelector('button[type=submit]')?.disabled`,'laufende Anmeldung')
      disabledInputs=await evaluate(`[...document.querySelectorAll('form input')].filter(input=>input.disabled).map(input=>input.id)`)
      await waitExpression(`!!document.querySelector('[role=alert]')`,'Anmeldefehler')
    } finally { await ctx.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,connectionType:'wifi'}).catch(()=>undefined) }
    if(disabledInputs.length){await navigateDirect(`${baseUrl}/login`);await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Login fuer weitere Vortestschritte')}
    await require(disabledInputs.length===0,`Eingabefelder waehrend pending deaktiviert: ${disabledInputs.join(', ')}`)
    const focus=await focusDescription()
    await require(focus!=='body'&&focus.startsWith('input'),`Fokus nicht im Formular: ${focus}`)
    await require(await evaluate(`document.querySelector('[role=alert]').textContent.trim().length>0&&document.querySelector('#password').value===''`),'Fehlermeldung fehlt oder Passwort wurde nicht geleert')
    return `Fokus=${focus}`
  })

  await step('Administrator anmelden -> Passwortwechsel mit Titel, h1 und Fokus', async () => {
    await fill('#username','security_admin'); await fill('#password',startPassword)
    await click(`document.querySelector('button[type=submit]')`,'Anmelden')
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('h1')`,'Passwortwechsel-Seite')
    await waitExpression(`document.activeElement===document.querySelector('h1')`,'Fokus auf h1')
    const heading=await evaluate(`document.querySelector('h1').textContent.trim()`)
    await require(heading==='Neues Passwort festlegen',`Unerwartete h1: ${heading}`)
    await require(await evaluate(`document.title.includes(${JSON.stringify(heading)})`),'Seitentitel nennt Ansicht nicht')
    ctx.S.loggedIn=true
    return await pageState()
  })

  await step('US-2.34 Passwortwechsel: Kontomenue nur mit Abmelden', async () => {
    await click(`document.querySelector('.account-menu__trigger')`,'Kontomenue beim Pflichtwechsel oeffnen')
    await waitExpression(`(()=>{const t=document.querySelector('.account-menu__trigger'),p=document.querySelector('.account-menu__panel');return t?.getAttribute('aria-expanded')==='true'&&!!p&&p.getBoundingClientRect().height>0})()`,'Kontomenue sichtbar')
    const menu=await evaluate(`(()=>{const p=document.querySelector('.account-menu__panel');return {text:p?.innerText??'',account:!!p?.querySelector('.account-menu__link-control'),logout:!!p?.querySelector('.account-menu__logout'),navigation:[...document.querySelectorAll('nav a')].map(a=>a.textContent.trim())}})()`)
    await require(menu.logout&&!menu.account&&!menu.text.includes('Mein Konto')&&menu.text.includes('Abmelden')&&menu.text.includes('Angemeldet als'),`Kontomenue unerwartet: ${JSON.stringify(menu)}`)
    await require(menu.navigation.length===0,`Navigation beim Pflichtwechsel nicht gesperrt: ${menu.navigation.join(', ')}`)
    await pressEscape()
    await waitExpression(`document.querySelector('.account-menu__trigger')?.getAttribute('aria-expanded')==='false'&&document.activeElement===document.querySelector('.account-menu__trigger')`,'Escape schliesst mit Ausloeserfokus')
    return 'Nur Abmelden sichtbar; Navigation gesperrt; Escape stellt Fokus wieder her'
  })

  await step('/users waehrend Pflichtwechsel gesperrt', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('h1')`,'Benutzerbereich waehrend Pflichtwechsel')
    return await pageState()
  })

  await step('Zu kurzes Passwort -> Feldfehler und Fokus auf erstes ungueltiges Feld', async () => {
    await fill('#current-password',startPassword); await fill('#new-password','kurz'); await fill('#repeat-password','kurz')
    await click(`document.querySelector('button[type=submit]')`,'Passwort aendern')
    await waitExpression(`!!document.querySelector('[aria-invalid=true]')&&!!document.querySelector('.field-error')`,'Feldfehler zum kurzen Passwort')
    const focus=await focusDescription()
    await require(focus.startsWith('input#new-password')||focus.startsWith('input#current-password'),`Fokus nicht auf ungueltigem Feld: ${focus}`)
    await require(await evaluate(`!!document.querySelector('[aria-invalid=true]').getAttribute('aria-describedby')`),'Feldfehler nicht mit Eingabe verknuepft')
    return `Fokus=${focus}; ${await evaluate(`document.querySelector('.field-error').textContent.trim()`)}`
  })

  await step('Passwort aendern -> Startseite', async () => {
    await fill('#current-password',startPassword); await fill('#new-password',newPassword); await fill('#repeat-password',newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Passwort aendern')
    await waitExpression(`location.pathname==='/'&&document.querySelector('h1')?.textContent.trim()==='Willkommen bei CheckIt'`,'Startseite nach Passwortwechsel')
    await waitExpression(`document.activeElement===document.querySelector('h1')`,'Fokus auf Startseiten-h1')
    return await pageState()
  })

  await step('US-2.9 Leerzustand Mandantenliste', async () => {
    await clickText('nav a','Mandanten')
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('h1')`,'Mandantenliste')
    await waitExpression(`document.activeElement===document.querySelector('h1')`,'Fokus auf Mandanten-h1')
    await waitExpression(`document.body.innerText.includes('Noch keine Mandanten.')`,'Leerzustand der Mandantenliste')
    await require(await evaluate(`document.title==='Mandanten – CheckIt'`),'Dokumenttitel nennt Mandanten nicht')
    await require(await evaluate(`document.body.innerText.includes('Noch keine Mandanten. Legen Sie den ersten Mandanten an.')`),'Leerzustand fehlt')
    await require(await evaluate(`[...document.querySelectorAll('a')].filter(a=>a.offsetParent!==null&&a.textContent.trim()==='Mandant anlegen'&&a.getAttribute('href')==='/clients/new').length===1`),'Feste Aktion Mandant anlegen fehlt oder ist mehrfach sichtbar')
    return await pageState()
  })
}

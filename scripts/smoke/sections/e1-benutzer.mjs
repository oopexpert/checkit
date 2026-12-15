export async function run(ctx) {
  const { step, clickText, waitExpression, fill, click, evaluate, require, focusDescription, send, pageState,
    navigateDirect, baseUrl, newPassword, userDeleteRequests, S, logout } = ctx
  const duplicateName = ctx.accounts.anna.username
  const resetName = ctx.accounts.emil.username

  // Wird nach E2 admin E2-Demo und Mandant mit Inhalt aufgerufen, damit die drei
  // Adminabschnitte direkt aufeinanderfolgen. Der Abschnitt endet als admin auf /users?x=1#y.

  await step('E2 admin E1 Doppelter Name -> verstaendliche Meldung', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste für Duplikatprüfung')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(duplicateName)}))`),
      `Positivkontrolle: Benutzer ${duplicateName} fehlt vor der Duplikatprüfung`)
    await clickText('a,button', 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular für doppelten Namen')
    await fill('#new-username', duplicateName)
    await fill('#initial-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Benutzernamen absenden')
    await waitExpression(`!!document.querySelector('#username-error')`, 'Meldung für doppelten Namen')
    const text = await evaluate(`document.querySelector('#username-error').textContent.trim()`)
    await require(/bereits vergeben/i.test(text), `Meldung erklaert den doppelten Namen nicht: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#new-username')`), 'Fokus nicht auf fehlerhaftem Anmeldenamen')
    await require(await evaluate(`document.querySelector('#new-username').value === ${JSON.stringify(duplicateName)}`), 'Anmeldename bleibt nach Feldfehler nicht erhalten')
    return text
  })

  await step('E2 admin E1 Detail und Passwort-Reset -> Statusmeldung, Fokus bleibt ausserhalb body', async () => {
    await clickText('a,button', 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Leeres Benutzerformular als Positivkontrolle')
    await clickText('nav a', 'Benutzer', 'Benutzerliste nach leerem Formular')
    await waitExpression(`!!document.querySelector('[role=dialog]')`, 'Bestaetigung fuer leeres Formular')
    await clickText('[role=dialog] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste nach Verwerfen')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(resetName)}))`),
      `Positivkontrolle: Benutzer ${resetName} fehlt vor Passwort-Reset`)
    await clickText('table a', resetName, `${resetName}-Detail für Passwort-Reset`)
    await waitExpression(`location.pathname === ${JSON.stringify(`/users/${resetName}`)} && !!document.querySelector('h1')`, 'Benutzerdetail für Passwort-Reset')
    await waitExpression(`!!document.querySelector('#reset-initial-password')`, 'Passwort-Reset-Formular')
    await fill('#reset-initial-password', newPassword)
    await click(`document.querySelector('form button[type=submit]')`, 'Passwort zurücksetzen')
    await waitExpression(`!!document.querySelector('.password-success')?.textContent.trim()`, 'Statusmeldung nach Passwort-Reset')
    const focus = await focusDescription()
    await require(focus !== 'body', 'Fokus nach Reset auf body verloren')
    return `Status=${await evaluate(`document.querySelector('.password-success').textContent.trim()`)}; Fokus=${focus}`
  })

  await step('E2 admin E1 Loeschdialog: sicherer Anfangsfokus, Escape schliesst, Bestaetigung loescht', async () => {
    await waitExpression(`!![...document.querySelectorAll('button')].find((button) => button.textContent.trim() === 'Benutzer löschen')`, 'Löschaktion für emil sichtbar')
    const before = userDeleteRequests.length
    await clickText('button', 'Benutzer löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Benutzerlöschdialog geöffnet')
    const focus = await focusDescription()
    await require(focus.startsWith('button'), `Kein Button-Fokus im Dialog: ${focus}`)
    await require(await evaluate(`document.activeElement.textContent.trim() === 'Abbrechen'`), `Anfangsfokus nicht auf Abbrechen: ${focus}`)
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog schließt mit Escape')
    await require(await evaluate(`location.pathname === ${JSON.stringify(`/users/${resetName}`)} && !!document.querySelector('h1')`), 'Escape veraendert die Benutzerdetailseite')
    await require(userDeleteRequests.length === before, `Escape darf kein Benutzer-DELETE auslösen, erhalten ${userDeleteRequests.length - before}`)
    await clickText('button', 'Benutzer löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Benutzerlöschdialog erneut geöffnet')
    await clickText('dialog[open] button', 'Benutzer löschen', 'Benutzerlöschung bestätigen')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table') && ![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(resetName)}))`, 'emil aus der Benutzerliste entfernt')
    await require(userDeleteRequests.length === before + 1 && userDeleteRequests.at(-1)?.status === 204,
      `Erwartet genau ein Benutzer-DELETE mit 204, erhalten ${userDeleteRequests.length - before}/${userDeleteRequests.at(-1)?.status}`)
    return `Fokus vor Escape=${focus}; Escape ohne DELETE; Bestaetigung mit genau einem DELETE; ${resetName} entfernt`
  })

  await step('E2 admin E1 Eigenes Konto kann nicht geloescht werden', async () => {
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste zum eigenen Konto')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes('security_admin'))`), 'Positivkontrolle: Administrator fehlt in der Benutzerliste')
    await clickText('table a', 'security_admin', 'Eigenes Benutzerdetail öffnen')
    await waitExpression(`location.pathname === '/users/security_admin' && !!document.querySelector('h1')`, 'Eigenes Benutzerdetail')
    const hasDelete = await evaluate(`[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Benutzer löschen'))`)
    await require(!hasDelete, 'Loeschaktion fuer eigenes Konto wird angeboten')
    return 'Loeschaktion nicht angeboten'
  })

  await step('E2 admin E1 Abmelden -> Login; direkter Aufruf /users bleibt geschuetzt', async () => {
    await logout('Abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('input[type=password]')`, 'Login nach Abmelden')
    S.loggedIn = false
    await send('Page.navigate', { url: `${baseUrl}/users` })
    await waitExpression(`location.pathname === '/login'`, 'geschützte Benutzerliste nach Abmelden')
    return await pageState()
  })

  await step('E2 admin E1 Anmeldung bewahrt geschuetzten Rueckkehrpfad mit Query und Fragment', async () => {
    const returnAddress = `${baseUrl}/users?x=1#y`
    await navigateDirect(returnAddress)
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für geschütztes Rückkehrziel')
    await fill('#username', ctx.seed.admin.username)
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Administrator erneut anmelden')
    await waitExpression(`location.pathname === '/users' && location.search === '?x=1' && location.hash === '#y' && !!document.querySelector('h1')`, 'Rückkehr zu Pfad, Query und Fragment')
    const actualAddress = await evaluate(`location.pathname + location.search + location.hash`)
    await require(actualAddress === '/users?x=1#y', `Rueckkehradresse weicht ab: ${actualAddress}`)
    S.loggedIn = true
    return actualAddress
  })
}

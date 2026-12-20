import { E2_MANAGER } from '../dataset.mjs'

const managerPath = (client) => `/clients/${encodeURIComponent(client)}/managers`

export async function runUserCreation(ctx) {
  const { step, navigateDirect, baseUrl, waitExpression, evaluate, require, fill, click, newPassword, randomBytes } = ctx
  const userName = `rauchtest-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`

  await step('E2 admin E1 Navigation zu Benutzer', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('h1')`, 'Benutzerliste')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf h1 nach Navigation')
    return 'Benutzerliste geöffnet; h1 fokussiert'
  })

  await step('E2 admin E1 Zu kurzer Anmeldename -> Feldfehler und Fokus', async () => {
    await navigateDirect(`${baseUrl}/users/new`)
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular zum Anlegen')
    await fill('#new-username', 'ab')
    await fill('#initial-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`!!document.querySelector('#username-error')`, 'Feldfehler fuer kurzen Namen')
    await require(await evaluate(`document.activeElement === document.querySelector('#new-username')`), 'Fokus nicht auf erstem ungueltigen Feld')
    await require(await evaluate(`document.querySelector('#new-username').value === 'ab'`), 'Ungueltige Eingabe blieb nicht erhalten')
    return `Fokus auf Anmeldename; ${await evaluate(`document.querySelector('#username-error').textContent.trim()`)}`
  })

  await step('E2 admin E1 Gueltigen Testbenutzer anlegen -> Liste', async () => {
    await navigateDirect(`${baseUrl}/users/new`)
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular zum Anlegen')
    await fill('#new-username', userName)
    await fill('#initial-password', `Mg-${randomBytes(24).toString('base64url')}!`)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users' && document.body.innerText.includes(${JSON.stringify(userName)})`, 'Testbenutzer in Liste')
    return `Testbenutzer ${userName} angelegt und bleibt bestehen`
  })
}

export async function run(ctx) {
  const { step, navigateDirect, baseUrl, waitExpression, evaluate, require, fill, click, pressKey, settle, send, doubleClick, clickText, focusDescription, restoreWindowViewport } = ctx
  const emptyPath = managerPath(E2_MANAGER.empty)
  const keyboardPath = managerPath(E2_MANAGER.keyboard)
  const doubleClickPath = managerPath(E2_MANAGER.doubleClick)
  const revokePath = managerPath(E2_MANAGER.revoke)
  const dora = ctx.accounts.dora.username

  await step('E2 admin US-2.12 Manager Leer: Leerzustand, h1-Fokus und Benutzerauswahl', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Manager von ${E2_MANAGER.empty}`)}`, 'Managerseite und Mandantenueberschrift')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Manager-h1')
    await waitExpression(`document.body.innerText.includes('Dieser Mandant hat noch keinen Manager.')`, 'Manager-Leerzustand')
    const combo = `document.querySelector('[role=combobox]')`
    await require(await evaluate(`Boolean(${combo}) && ${combo}.labels?.[0]?.textContent.trim() === 'Benutzer' && ${combo}.value === ''`), 'Sichtbar beschriftete, leere Benutzerauswahl fehlt')
    await click(`document.querySelector('[role=combobox]')`, 'Managerkandidaten laden')
    await waitExpression(`document.querySelectorAll('[role=option]').length > 0`, 'Managerkandidaten geladen')
    const options = await evaluate(`[...document.querySelectorAll('[role=option]')].map((option) => option.textContent.trim())`)
    await require(!options.includes('security_admin'), 'security_admin wird als Manager angeboten')
    return 'h1-Fokus; Leerzustand; sichtbares Label Benutzer; security_admin nicht angeboten'
  })

  await step('E2 admin US-2.35 Manager Leer: Fokusrahmen der Überschrift', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && document.activeElement === document.querySelector('h1.page-heading')`, 'Tatsaechlicher Fokus auf Seiten-h1')
    const sizes = await evaluate(`(() => { const heading=document.querySelector('h1.page-heading'); const content=document.querySelector('.page') || document.querySelector('main'); const range=document.createRange(); range.selectNodeContents(heading); const style=getComputedStyle(content); const contentBox=content.getBoundingClientRect().width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight); return {active:document.activeElement===heading,heading:heading.getBoundingClientRect().width,text:range.getBoundingClientRect().width,contentBox} })()`)
    await require(sizes.active && sizes.heading <= sizes.text + 4, `Fokussierte Ueberschrift umschliesst nicht nur den Text: ${JSON.stringify(sizes)}`)
    return `h1-Fokus; Rahmenbreite ${sizes.heading.toFixed(1)} px, Textbreite ${sizes.text.toFixed(1)} px`
  })

  await step('E2 admin US-2.12 Manager Leer: Leere Auswahl -> Feldfehler und Fokus', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && !!document.querySelector('[role=combobox]') && document.querySelectorAll('.assignment-list li').length === 0`, 'Unveraenderter Manager-Leerzustand')
    const comboSelector = '[role=combobox]'
    await require(await evaluate(`document.querySelector(${JSON.stringify(comboSelector)}).value === ''`), 'Benutzerfeld ist vor dem Pflichtauswahltest nicht leer')
    await click(`document.querySelector('button[type=submit]')`, 'Manager zuordnen ohne Auswahl')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler an der Benutzerauswahl')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(comboSelector)})`), 'Fokus liegt nicht auf der Benutzer-Combobox')
    return 'Positivkontrolle: leerer Managerzustand; Feldfehler und Feldfokus'
  })

  await step('E2 admin US-2.12 Manager Leer: 320 px ohne horizontalen Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && !!document.querySelector('h1')`, 'Managerseite bei 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Managerseite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return '320 px; Manager-Leerzustand ohne horizontalen Seitenscroll'
  })

  await step('E2 admin US-2.12 Manager Tastatur: dora zuordnen, Marke und Abstand', async () => {
    await navigateDirect(`${baseUrl}${keyboardPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(keyboardPath)} && !!document.querySelector('[role=combobox]')`, 'Managerseite fuer Tastaturzuordnung')
    await click(`document.querySelector('[role=combobox]')`, 'Managerkandidaten laden')
    await waitExpression(`document.querySelectorAll('[role=option]').length > 0`, 'Managerkandidaten geladen')
    await settle(400, 4000)
    await fill('[role=combobox]', dora)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(dora)})`, 'dora als exakte Manageroption')
    const options = await evaluate(`[...document.querySelectorAll('[role=option]')].map((option) => option.textContent.trim())`)
    await require(!options.includes('security_admin') && options.includes(dora), 'Managerauswahl enthaelt unzulaessige oder fehlende Optionen')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await require(await evaluate(`document.querySelector('[role=combobox]').value === ${JSON.stringify(dora)}`), 'Tastaturauswahl hat dora nicht gesetzt')
    await click(`document.querySelector('button[type=submit]')`, 'dora als Manager zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(dora)}) && document.querySelector('.assignment-list')?.innerText.includes('Neu zugeordnet')`, 'dora und Markierung Neu zugeordnet')
    await waitExpression(`document.querySelector('[role=combobox]')?.value === '' && document.activeElement === document.querySelector('[role=combobox]')`, 'Geleertes Feld behaelt den Fokus')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`), 'Zaehler nennt nicht exakt 1 Manager')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung nach angezeigter Zuordnung')
    const markerSelector = '.assignment-list .users-new'
    const actionSelector = `button[aria-label=${JSON.stringify(`Manager entziehen: ${dora}`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Marke und Managerentzug in Zuordnungsliste')
    const gap = await evaluate(`(() => { const marker=document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect(); const action=document.querySelector(${JSON.stringify(actionSelector)}).getBoundingClientRect(); return action.left >= marker.right ? action.left-marker.right : marker.left-action.right })()`)
    await require(gap >= 8, `Abstand zwischen Marke und Aktion kleiner als 8 px: ${gap}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Marke und Aktion bei 320 px')
      const mobileGap = await evaluate(`(() => { const marker=document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect(); const action=document.querySelector(${JSON.stringify(actionSelector)}).getBoundingClientRect(); const overlap=marker.top < action.bottom && action.top < marker.bottom; return overlap ? Math.max(0,action.left-marker.right,marker.left-action.right) : Math.max(0,action.top-marker.bottom,marker.top-action.bottom) })()`)
      await require(mobileGap >= 8, `Abstand zwischen Marke und Aktion bei 320 px kleiner als 8 px: ${mobileGap}`)
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Zuordnungsliste bei 320 px hat horizontalen Seitenscroll: ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    return `Neu zugeordnet; Feld geleert und fokussiert; 1 Manager; Abstand ${gap.toFixed(1)} px; 320 px ohne Seitenscroll`
  })

  await step('E2 admin US-2.12 Manager Doppelklick: dora genau einmal zuordnen', async () => {
    await navigateDirect(`${baseUrl}${doubleClickPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(doubleClickPath)} && !!document.querySelector('[role=combobox]')`, 'Managerseite fuer Doppelklick')
    await require(await evaluate(`document.querySelector('.assignment-list')?.innerText.includes('anna') && document.querySelectorAll('.assignment-list li').length === 1`), 'Positivkontrolle: anna fehlt als einziger bestehender Manager')
    await click(`document.querySelector('[role=combobox]')`, 'Managerkandidaten laden')
    await waitExpression(`document.querySelectorAll('[role=option]').length > 0`, 'Managerkandidaten geladen')
    await settle(400, 4000)
    await fill('[role=combobox]', dora)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(dora)})`, 'dora als exakte Manageroption')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', { offline:false, latency:600, downloadThroughput:500000, uploadThroughput:500000, connectionType:'wifi' })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Manager zuordnen (Doppelklick)')
      await waitExpression(`document.querySelectorAll('.assignment-list li').length === 2`, 'Zwei Manager nach Doppelklick')
    } finally {
      await send('Network.emulateNetworkConditions', { offline:false, latency:0, downloadThroughput:-1, uploadThroughput:-1, connectionType:'wifi' }).catch(() => undefined)
    }
    const count = await evaluate(`[...document.querySelectorAll('.assignment-list li')].filter((item) => item.textContent.trim().startsWith(${JSON.stringify(dora)})).length`)
    await require(count === 1, `dora nach Doppelklick ${count}-mal zugeordnet`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Manager'`), 'Zaehler nach Doppelklick nicht 2 Manager')
    await require(await evaluate(`document.querySelector('.assignment-list')?.innerText.includes('anna')`), 'Positivkontrolle: anna bleibt als Manager')
    return 'dora genau einmal zugeordnet; anna bleibt; 2 Manager'
  })

  await step('E2 admin US-2.13 Manager Entziehen: Fehlerpfad abbrechen', async () => {
    await navigateDirect(`${baseUrl}${revokePath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Manager entziehen: ${dora}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(revokePath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'dora als Entzugsziel')
    await require(await evaluate(`document.querySelector('.assignment-list')?.innerText.includes('anna') && document.querySelectorAll('.assignment-list li').length === 2`), 'Positivkontrolle: anna und dora fehlen vor Abbruch')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Entzug fuer dora oeffnen')
    await waitExpression(`document.querySelector('dialog[open]')?.innerText.includes(${JSON.stringify(`${dora} verliert den Zugriff auf ${E2_MANAGER.revoke} vollständig, auch als Prüfer. Soll ${dora} weiter dazugehören, ordnen Sie sie danach als Zugehörige zu.`)})`, 'Bestaetigungsdialog fuer dora')
    await clickText('dialog[open] button', 'Abbrechen', 'Managerentzug abbrechen')
    await require(await evaluate(`document.querySelectorAll('.assignment-list li').length === 2 && document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(dora)}) && document.querySelector('.assignment-list')?.innerText.includes('anna')`), 'Abbrechen hat die Managerliste veraendert')
    return 'Entzug abgebrochen; anna und dora bleiben gelistet'
  })

  await step('E2 admin US-2.13 Manager Entziehen: bestätigen, dora entfernen und Fokus', async () => {
    await navigateDirect(`${baseUrl}${revokePath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Manager entziehen: ${dora}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(revokePath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'dora als Entzugsziel')
    await require(await evaluate(`document.querySelectorAll('.assignment-list li').length === 2 && document.querySelector('.assignment-list')?.innerText.includes('anna')`), 'Positivkontrolle: beide Manager vor Entzug')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Entzug fuer dora oeffnen')
    await waitExpression(`document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus im Dialog')
    await pressKey('Escape', 'Escape', 27)
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schliesst den Entzugsdialog')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Entzug fuer dora erneut oeffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Managerentzug bestaetigen')
    await waitExpression(`document.querySelectorAll('.assignment-list li').length === 1 && document.querySelector('.assignment-list')?.innerText.includes('anna') && !document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(dora)})`, 'anna bleibt, dora entfernt')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`), 'Entzugszaehler ist nicht 1 Manager')
    const focus = await focusDescription()
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]')`), `Fokus nach Entzug liegt nicht auf der Benutzerauswahl: ${focus}`)
    return 'Escape ohne Aenderung; dora bestaetigt entfernt; anna bleibt; 1 Manager; Fokus auf Benutzerauswahl'
  })
}

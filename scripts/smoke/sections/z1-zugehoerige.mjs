import { Z1_ZUGEHOERIGE, accounts } from '../dataset.mjs'

/** @param {string} name */
const associatePath = (name) => `/clients/${encodeURIComponent(name)}/associates`
/** @param {string} name */
const memberPath = (name) => `/my-clients/${encodeURIComponent(name)}`

// Teil 2 (US-Z1.1 bis Z1.4), vor allen separaten Z1.5-/Z1.6-Reisen.
// Folgezustand: der Zugehörigenmandant bleibt mira zugeordnet; emil wird aus dem Entzugsmandanten entfernt.
/** @param {any} ctx */
export async function runAdmin(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    fill, pressKey, settle, send, restoreWindowViewport, pressEscape, apiSession } = ctx
  const viewPath = associatePath(Z1_ZUGEHOERIGE.view)
  const assignPath = associatePath(Z1_ZUGEHOERIGE.assign)
  const revokePath = associatePath(Z1_ZUGEHOERIGE.revoke)
  const emptyPath = associatePath(Z1_ZUGEHOERIGE.empty)

  await step('Z1 admin US-Z1.3 Mandantenliste verlinkt Zugehörige', async () => {
    await navigateDirect(`${baseUrl}/clients`)
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('table')`, 'Mandantenliste mit Zugehoerigen-Link')
    const link = `a[aria-label=${JSON.stringify(`Zugehörige von ‚${Z1_ZUGEHOERIGE.view}‘`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(link)})`, 'Link nennt den Mandanten')
    await click(`document.querySelector(${JSON.stringify(link)})`, 'Zugehoerige des Mandanten oeffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(viewPath)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Zugehörige von ${Z1_ZUGEHOERIGE.view}`)}`, 'Zugehoerigenseite und Ueberschrift')
    await waitExpression(`document.querySelector('.clients-count')?.textContent.trim() === '2 Zugehörige' && document.querySelectorAll('.assignment-list li').length === 2`, 'Zugehoerigenliste geladen')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Seitenwechsel fehlt auf der Hauptueberschrift')
    const names = await evaluate(`[...document.querySelectorAll('.assignment-list .entity-row__name')].map((item) => item.textContent.trim())`)
    await require(names.join('|') === `${accounts.ben.username}|${accounts.cora.username}`, `Zugehoerigenliste weicht ab: ${names.join(', ')}`)
    await require(await evaluate(`document.body.innerText.includes('Manager gehören automatisch zum Mandanten.')`), 'Managerhinweis fehlt')
    return 'Mandantenlink, H1-Fokus, 2 Zugehörige und Managerhinweis geprüft'
  })

  await step('Z1 admin US-Z1.3 Leerzustand und Feldbeschriftung', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('.assignment-panel')`, 'Formular fuer leeren Mandanten')
    await require(await evaluate(`document.querySelector('.assignment-list') === null && document.querySelector('.clients-count')?.textContent.trim() === '0 Zugehörige'`), 'Leerzustand zeigt unerwartete Zugehoerige')
    await require(await evaluate(`document.querySelector('.assignment-panel')?.innerText.includes('Diesem Mandanten sind noch keine Zugehörigen zugeordnet.') && document.querySelector('[role=combobox]')?.labels?.[0]?.textContent.trim() === 'Benutzer'`), 'Leerhinweis oder Benutzerlabel fehlt')
    return 'Leerzustand und sichtbares Benutzerlabel vorhanden'
  })

  await step('Z1 admin US-Z1.3 Kandidaten sind lesbar und Manager/Technikkonto fehlen', async () => {
    await navigateDirect(`${baseUrl}${assignPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignPath)} && !!document.querySelector('[role=combobox]')`, 'Benutzerauswahl fuer Zugehoerigenzuordnung')
    await click(`document.querySelector('[role=combobox]')`, 'Kandidaten laden')
    await waitExpression(`document.querySelectorAll('[role=option]').length > 0`, 'Kandidaten geladen')
    for (const username of [accounts.anna.username, accounts.admin.username]) {
      await fill('[role=combobox]', username)
      await waitExpression(`![...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(username.toLowerCase())})`, `${username} ist kein Zugehoerigenkandidat`)
    }
    await fill('[role=combobox]', accounts.dora.username)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(accounts.dora.username)})`, 'dora ist als lesbarer Kandidat vorhanden')
    return 'Manager und technisches Konto ausgeschlossen; dora als Kandidatin'
  })

  await step('Z1 admin US-Z1.3 Pflichtauswahl zeigt Feldfehler und Fokus', async () => {
    await navigateDirect(`${baseUrl}${assignPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignPath)} && !!document.querySelector('[role=combobox]')`, 'Leeres Zugehoerigenformular')
    await click(`document.querySelector('button[type=submit]')`, 'Ohne Auswahl absenden')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler am Auswahlfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]') && document.querySelector('.clients-count')?.textContent.trim() === '0 Zugehörige'`), 'Fokus oder unveraenderter Zustand stimmt nicht')
    return 'Pflichtfehler am Feld, Fokus im Feld, keine Zuordnung'
  })

  await step('Z1 admin US-Z1.3 Zuordnen markiert Eintrag und hält Feldposition', async () => {
    await navigateDirect(`${baseUrl}${assignPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignPath)} && !!document.querySelector('[role=combobox]')`, 'Zugehoerigenformular')
    const before = await evaluate(`document.querySelector('[role=combobox]').getBoundingClientRect().top`)
    await fill('[role=combobox]', accounts.dora.username)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(accounts.dora.username)})`, 'dora als Auswahloption')
    await settle(400, 4000)
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Zugehoerigen zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.assignment-list li')].find((item) => item.textContent.includes(${JSON.stringify(accounts.dora.username)}) && item.textContent.includes('Neu zugeordnet'))`, 'Neu zugeordnet markiert')
    await waitExpression(`document.querySelector('[role=combobox]')?.value === '' && document.activeElement === document.querySelector('[role=combobox]')`, 'Feld geleert und fokussiert')
    const after = await evaluate(`document.querySelector('[role=combobox]').getBoundingClientRect().top`)
    await require(Math.abs(after - before) <= 1 && await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Zugehöriger'`), 'Feld verschoben oder Zaehler weicht ab')
    return 'dora zugeordnet, Feldfokus/Position stabil und Bezugszaehler korrekt'
  })

  await step('Z1 admin US-Z1.3 Formular bei 320 px erreichbar', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('button[type=submit]')`, 'Formularaktionen vor schmalem Layout')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320 && await evaluate(`!!document.querySelector('[role=combobox]') && !!document.querySelector('button[type=submit]')`), `Formular nicht erreichbar bei 320 px: ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    return '320 px ohne Seitenscroll; Auswahl und Aktion erreichbar'
  })

  await step('Z1 admin US-Z1.4 Entzug abbrechen mit sicherem Fokus', async () => {
    await navigateDirect(`${baseUrl}${revokePath}`)
    const username = accounts.emil.username
    const trigger = `button[aria-label=${JSON.stringify(`Zugehörigen entziehen: ${username}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(revokePath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'emil als Entzugsziel')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Entzugsdialog oeffnen')
    const description = `${username} verliert den Zugriff auf ${Z1_ZUGEHOERIGE.revoke}. Eine vorhandene Prüferrolle für diesen Mandanten entfällt ebenfalls.`
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify(description)}`, 'Dialog nennt Person, Mandant und Prueferfolge')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schliesst Dialog und stellt Fokus wieder her')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Zugehörige'`), 'Abbruch hat die Liste veraendert')
    return 'Dialogfolge, Abbrechen-Fokus, Escape und Rueckfokus geprüft'
  })

  await step('Z1 admin US-Z1.4 emil entziehen aktualisiert Liste und Auswahl', async () => {
    await navigateDirect(`${baseUrl}${revokePath}`)
    const username = accounts.emil.username
    const trigger = `button[aria-label=${JSON.stringify(`Zugehörigen entziehen: ${username}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(revokePath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'emil als Entzugsziel geladen')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Entzug fuer emil bestaetigen lassen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus')
    await clickText('dialog[open] button', 'Zugehörigen entziehen', 'Zugehoerigkeit entziehen bestaetigen')
    await waitExpression(`!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Zugehöriger'`, 'emil entfernt, ben bleibt')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus auf Benutzerauswahl')
    await fill('[role=combobox]', username)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(username)})`, 'emil wieder waehlbar')
    return 'emil entfernt, ben bleibt; Zaehler, Fokus und Auswahl aktualisiert'
  })

  await step('Z1 admin US-Z1.4 Kaskade entfernt emil aus Zugehörigen und Prüfern', async () => {
    const admin = await apiSession('admin')
    const manager = await apiSession('anna')
    const base = `/api/clients/${encodeURIComponent(Z1_ZUGEHOERIGE.revoke)}`
    /** @type {Array<{ username: string }>} */
    const associates = (await admin.get(`${base}/associates`)).associates ?? []
    /** @type {Array<{ username: string, manager?: boolean }>} */
    const inspectors = (await manager.get(`${base}/inspectors`)).inspectors ?? []
    const associateNames = associates.map((item) => item.username)
    const inspectorNames = inspectors.filter((item) => !item.manager).map((item) => item.username)
    await require(!associateNames.includes(accounts.emil.username) && associateNames.includes(accounts.ben.username)
      && !inspectorNames.includes(accounts.emil.username), `Kaskade: Zugehoerige=${associateNames.join(', ')}, Pruefer=${inspectorNames.join(', ')}`)
    return 'API bestätigt: emil weder Zugehöriger noch Prüfer; ben bleibt'
  })
}

/** @param {any} ctx */
export async function runMember(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, send, restoreWindowViewport } = ctx
  const name = Z1_ZUGEHOERIGE.associateOnly
  const path = memberPath(name)
  await step('Z1 mira US-Z1.1 Meine Mandanten zeigt Rolle und Bezugszähler', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Meine Mandantenliste geladen')
    const data = await evaluate(`(async()=>{const r=await fetch('/api/my/clients',{cache:'no-store'});const d=await r.json();return {status:r.status,clients:d.clients??[]}})()`)
    await require(data.status === 200 && data.clients.length === 1 && data.clients[0].name === name && data.clients[0].role === 'ASSOCIATE', `Mandanten/Rolle unerwartet: ${JSON.stringify(data.clients)}`)
    await require(await evaluate(`document.activeElement === document.querySelector('h1') && document.querySelector('.clients-count')?.textContent.trim() === '1 Mandant'`), 'H1-Fokus oder Bezugszaehler fehlt')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes('Zugehöriger'))`), 'Rolle Zugehöriger fehlt')
    return 'Meine Mandanten zeigt genau einen Mandanten mit Rolle Zugehöriger'
  })
  await step('Z1 mira US-Z1.1 Übersicht zeigt keine Bereiche für Zugehörige', async () => {
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(name)}`, 'Ueberschrift der Zugehoerigenuebersicht')
    await require(await evaluate(`document.body.innerText.includes('Für Zugehörige gibt es hier keine Bereiche.') && !document.querySelector('.client-areas a') && !!document.querySelector('a[href="/my-clients"]')`), 'Hinweis, leere Bereiche oder Rueckweg weicht ab')
    return 'Hinweis ohne Bereiche und Ruecklink sichtbar'
  })
  await step('Z1 mira US-Z1.1 Bereichsadresse bleibt verboten', async () => {
    await navigateDirect(`${baseUrl}${path}/checks`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${path}/checks`)} && document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Bereichsadresse bleibt verboten')
    await require(await evaluate(`document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`), 'Verstaendliche Forbidden-Erklaerung fehlt')
    return 'Pruefungsbereich bleibt fuer Zugehörige verboten'
  })
  await step('Z1 mira US-Z1.1 fremder Mandant wird nicht gefunden', async () => {
    const foreign = '/my-clients/Klinik%20Nord'
    await navigateDirect(`${baseUrl}${foreign}`)
    await waitExpression(`location.pathname === ${JSON.stringify(foreign)} && document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, 'Fremder Mandant nicht gefunden')
    return 'Fremder Mandant wird wie nicht vorhanden behandelt'
  })
  await step('Z1 mira US-Z1.1 Meine Mandanten und Übersicht bei 320 px', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Meine Mandanten vor 320-px-Pruefung')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      let widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Meine Mandanten scrollt bei 320 px: ${JSON.stringify(widths)}`)
      await navigateDirect(`${baseUrl}${path}`)
      await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(name)}`, 'Zugehoerigenuebersicht bei 320 px')
      widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320 && await evaluate(`document.body.innerText.includes('Für Zugehörige gibt es hier keine Bereiche.')`), `Uebersicht nicht vollstaendig bei 320 px: ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    return 'Meine Mandanten und Übersicht bei 320 px ohne Seitenscroll'
  })
}

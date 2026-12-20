import { accounts, Z1_PRUEFER } from '../dataset.mjs'

/** @param {string} name */
const inspectorPath = (name) => `/my-clients/${encodeURIComponent(name)}/inspectors`
/** @param {string} name */
const managerPath = (name) => `/clients/${encodeURIComponent(name)}/managers`
/** @param {string} name */
const associatePath = (name) => `/clients/${encodeURIComponent(name)}/associates`

/** @param {any} ctx */
export async function runInspectorManager(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    fill, pressKey, settle, send, restoreWindowViewport, pressEscape } = ctx
  const assignment = inspectorPath(Z1_PRUEFER.assign)
  const noAssociates = inspectorPath(Z1_PRUEFER.noAssociates)
  const allAssigned = inspectorPath(Z1_PRUEFER.allAssigned)
  const revoke = inspectorPath(Z1_PRUEFER.revoke)

  await step('Z1 anna US-Z1.5 Kandidaten nur Zugehörige, Manager und Fremde fehlen', async () => {
    await navigateDirect(`${baseUrl}${assignment}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignment)} && !!document.querySelector('[role=combobox]')`, 'Prueferformular geladen')
    await click(`document.querySelector('[role=combobox]')`, 'Prueferkandidaten laden')
    await waitExpression(`document.querySelectorAll('[role=option]').length === 2`, 'Zwei Zugehoerige als Kandidaten')
    const candidates = async () => evaluate(`[...document.querySelectorAll('[role=option]')].map((option) => option.textContent.trim()).sort()`)
    const initial = await candidates()
    await require(initial.join('|') === [accounts.dora.username, accounts.emil.username].sort().join('|'),
      `Es werden nicht ausschliesslich Zugehoerige angeboten: ${initial.join(', ')}`)
    for (const [username, description] of [
      [accounts.anna.username, 'Managerin'],
      [accounts.zoe.username, 'Fremder aus anderem Mandanten'],
      [accounts.admin.username, 'technisches Administratorkonto'],
    ]) {
      await fill('[role=combobox]', username)
      await waitExpression(`![...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(username.toLowerCase())})`, `${description} ist kein Kandidat`)
    }
    return 'dora und emil sind Kandidaten; anna, zoe und security_admin fehlen'
  })

  await step('Z1 anna US-Z1.5 Managerbezeichnung erscheint nicht als eigene Option', async () => {
    await navigateDirect(`${baseUrl}${inspectorPath(Z1_PRUEFER.assign)}`)
    const path = inspectorPath(Z1_PRUEFER.assign)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('[role=combobox]')`, 'Prueferformular')
    await fill('[role=combobox]', accounts.anna.username)
    await waitExpression(`![...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(accounts.anna.username)})`, 'Manager bleibt als Kandidatin ausgeschlossen')
    return 'Manager anna erscheint nicht in der Auswahl'
  })

  await step('Z1 anna US-Z1.5 Pflichtauswahl zeigt Feldfehler', async () => {
    await navigateDirect(`${baseUrl}${assignment}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignment)} && !!document.querySelector('[role=combobox]')`, 'Leeres Prueferformular')
    await click(`document.querySelector('button[type=submit]')`, 'Ohne Auswahl absenden')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler am Auswahlfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]') && document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht'`), 'Fokus oder Managerzaehler unerwartet')
    return 'Verstaendlicher Pflichtfehler, Feldfokus, Manager als einzige Person mit Prüfrecht'
  })

  await step('Z1 anna US-Z1.5 Zugehörige zuordnen und Rückmeldung prüfen', async () => {
    await navigateDirect(`${baseUrl}${assignment}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignment)} && !!document.querySelector('[role=combobox]')`, 'Prueferformular mit Zugehoerigen')
    const before = await evaluate(`document.querySelector('[role=combobox]').getBoundingClientRect().top`)
    await fill('[role=combobox]', accounts.dora.username)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(accounts.dora.username)})`, 'dora als Kandidatin')
    await settle(400, 4000)
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'dora als Pruefer zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.assignment-list li')].find((item) => item.textContent.includes(${JSON.stringify(accounts.dora.username)}) && item.textContent.includes('Neu zugeordnet'))`, 'dora als neu zugeordnet angezeigt')
    await waitExpression(`document.querySelector('[role=combobox]')?.value === '' && document.activeElement === document.querySelector('[role=combobox]')`, 'Auswahl geleert und Fokus beibehalten')
    const after = await evaluate(`document.querySelector('[role=combobox]').getBoundingClientRect().top`)
    await require(Math.abs(after - before) <= 1, `Auswahlfeld wurde verschoben: ${before} -> ${after}`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Personen mit Prüfrecht'`), 'Bezugswort im Zaehler fehlt')
    return `dora neu zugeordnet, Feld geleert und fokussiert, Position stabil (${before} px), 2 Personen mit Prüfrecht`
  })

  await step('Z1 anna US-Z1.5 Prüferentzug-Dialog und Escape erhalten Zugehörigkeit', async () => {
    await navigateDirect(`${baseUrl}${revoke}`)
    const username = accounts.toni.username
    const trigger = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${username}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(revoke)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'toni vor Prueferentzug')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prueferentzugdialog oeffnen')
    const description = `${username} kann ${Z1_PRUEFER.revoke} nicht mehr prüfen. Der Zugriff als Zugehöriger bleibt bestehen.`
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify(description)}`, 'Dialog nennt erhaltenen Zugehoerigenzugriff')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Abbrechen hat den Anfangsfokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schliesst Dialog und stellt Fokus wieder her')
    return 'Dialogtext, sicherer Anfangsfokus und Escape ohne Mutation'
  })

  await step('Z1 anna US-Z1.5 Hinweis ohne Zugehörige bleibt bedienbar', async () => {
    await navigateDirect(`${baseUrl}${noAssociates}`)
    await waitExpression(`location.pathname === ${JSON.stringify(noAssociates)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('button[type=submit]')`, 'Formular ohne Zugehoerige')
    const message = 'Diesem Mandanten sind noch keine Zugehörigen zugeordnet. Der Administrator ordnet Benutzer zu; danach können Sie sie hier als Prüfer eintragen.'
    await waitExpression(`document.querySelector('.assignment-panel')?.innerText.includes(${JSON.stringify(message)})`, 'Hinweis ohne Zugehoerige')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht' && document.querySelector('.assignment-list li')?.textContent.includes('Manager')`), 'Manager-Eintrag oder Bezugszaehler fehlt')
    return 'Hinweis ohne Zugehörige; Manager bleibt als eine Person mit Prüfrecht sichtbar'
  })

  await step('Z1 anna US-Z1.5 Hinweis wenn alle Zugehörigen bereits Prüfer sind', async () => {
    await navigateDirect(`${baseUrl}${allAssigned}`)
    await waitExpression(`location.pathname === ${JSON.stringify(allAssigned)} && !!document.querySelector('[role=combobox]')`, 'Formular mit bereits zugeordnetem Zugehoerigen')
    await waitExpression(`document.querySelector('.assignment-panel')?.innerText.includes('Alle Zugehörigen sind bereits Prüfer.')`, 'Hinweis fuer vollstaendig zugeordnete Zugehoerige')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Personen mit Prüfrecht' && document.querySelectorAll('.assignment-list li').length === 2`), 'Prueferliste oder Bezugszaehler stimmt nicht')
    return 'Alle Zugehörigen sind bereits Prüfer; Manager und dora mit Prüfrecht'
  })

  await step('Z1 anna US-Z1.5 Filter ohne Treffer lässt Liste sichtbar', async () => {
    await navigateDirect(`${baseUrl}${assignment}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignment)} && !!document.querySelector('[role=combobox]')`, 'Prueferformular fuer Filter')
    await fill('[role=combobox]', 'kein-treffer-z1')
    await waitExpression(`document.querySelector('.user-combobox__popup [role=status]')?.textContent.trim() === 'Kein passender Benutzer gefunden'`, 'Hinweis bei leerem Filter')
    await require(await evaluate(`!!document.querySelector('.assignment-list') && !!document.querySelector('button[type=submit]')`), 'Prueferliste oder Aktion wurde ausgeblendet')
    return 'Kein passender Benutzer gefunden; Liste und Aktion bleiben sichtbar'
  })

  await step('Z1 anna US-Z1.5 Bestätigter Prüferentzug, Rolle bleibt Zugehöriger', async () => {
    await navigateDirect(`${baseUrl}${revoke}`)
    const username = accounts.toni.username
    const trigger = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${username}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(revoke)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'toni vor bestaetigtem Prueferentzug')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prueferentzug fuer toni oeffnen')
    await clickText('dialog[open] button', 'Prüfer entziehen', 'Prueferentzug bestaetigen')
    await waitExpression(`!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht'`, 'Manager bleibt als einzig verbleibende Person mit Prüfrecht')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus nach Entzug auf der Auswahl')
    await click(`document.querySelector('[role=combobox]')`, 'Verbleibende Zugehoerige anzeigen')
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(username)})`, 'toni wieder als Kandidat')
    const session = await ctx.apiSession('toni')
    const memberships = await session.get('/api/my/clients')
    /** @type {Array<{ name: string, role: string }>} */
    const membershipEntries = memberships.clients ?? []
    const entry = membershipEntries.find((client) => client.name === Z1_PRUEFER.revoke)
    await require(entry?.role === 'ASSOCIATE', `Erwartete Zugehöriger nach Entzug, erhalten ${entry?.role ?? 'keinen Zugriff'}`)
    return 'Prueferrolle entzogen; toni sieht Mandant als Zugehöriger und steht wieder zur Auswahl'
  })

  await step('Z1 anna US-Z1.5 Nach Prüferentzug bleibt Anna als Managerin gelistet', async () => {
    await navigateDirect(`${baseUrl}${revoke}`)
    await waitExpression(`location.pathname === ${JSON.stringify(revoke)} && !!document.querySelector('[role=combobox]')`, 'Pruefermandant nach Entzug erneut laden')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht' && [...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.includes('Manager'))`), 'Anna bleibt als Managerin in der Prueferliste sichtbar')
    return 'Nach dem Prüferentzug bleibt Anna als Managerin mit Prüfrecht gelistet'
  })

  await step('Z1 anna US-Z1.5 nach Entzug Kandidaten sichtbar', async () => {
    await navigateDirect(`${baseUrl}${revoke}`)
    await waitExpression(`location.pathname === ${JSON.stringify(revoke)} && !!document.querySelector('[role=combobox]')`, 'Kandidaten nach Entzug laden')
    await click(`document.querySelector('[role=combobox]')`, 'Zugehoerige als Kandidaten anzeigen')
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(accounts.toni.username)})`, 'toni wieder als Zugehoerigen-Kandidat')
    return 'toni steht nach Entzug wieder in der Auswahl'
  })

  await step('Z1 anna US-Z1.5 Prüferformular bei 320 px erreichbar', async () => {
    await navigateDirect(`${baseUrl}${assignment}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignment)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('button[type=submit]')`, 'Prueferformular vor schmalem Layout')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prueferformular hat horizontalen Seitenscroll: ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('[role=combobox]') && !!document.querySelector('.assignment-list') && !!document.querySelector('button[type=submit]')`), 'Formular, Liste oder Aktion fehlt bei 320 px')
    } finally { await restoreWindowViewport() }
    return 'Formular und Liste bei 320 px ohne horizontalen Seitenscroll erreichbar'
  })
}

/** @param {any} ctx */
export async function runInspectorRevokeMember(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require } = ctx
  const name = Z1_PRUEFER.revoke
  await step('Z1 toni US-Z1.5 Prüferentzug zeigt Mandant als Zugehöriger', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Meine Mandantenliste fuer toni')
    const row = await evaluate(`(() => [...document.querySelectorAll('tbody tr')].find((item) => item.textContent.includes(${JSON.stringify(name)}))?.innerText ?? '')()`)
    await require(row.includes('Zugehöriger') && !row.includes('Prüfer'), `Rolle nach Prueferentzug unerwartet: ${row}`)
    const path = `/my-clients/${encodeURIComponent(name)}`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(name)}`, 'Mandant bleibt fuer toni erreichbar')
    return 'Meine Mandanten und Uebersicht zeigen toni als Zugehöriger'
  })
}

/** @param {any} ctx */
export async function runAdminManager(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, fill, pressEscape } = ctx
  const promotedName = Z1_PRUEFER.promotion
  const revokedName = Z1_PRUEFER.managerRevoke

  await step('Z1 admin US-Z1.6 Zugehörigen zum Manager befördern', async () => {
    const path = managerPath(promotedName)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector('[role=combobox]')`, 'Managerformular fuer Befoerderung')
    await fill('[role=combobox]', accounts.toni.username)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(accounts.toni.username)})`, 'toni als Managerkandidat')
    await ctx.settle(400, 4000)
    await ctx.pressKey('ArrowDown', 'ArrowDown', 40)
    await ctx.pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'toni als Manager zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.assignment-list li')].find((item) => item.textContent.includes(${JSON.stringify(accounts.toni.username)})) && document.querySelector('.clients-count')?.textContent.trim() === '2 Manager'`, 'toni in Managerliste')
    const associatePathname = associatePath(promotedName)
    await navigateDirect(`${baseUrl}${associatePathname}`)
    await waitExpression(`location.pathname === ${JSON.stringify(associatePathname)} && document.querySelector('.clients-count')?.textContent.trim() === '0 Zugehörige'`, 'Beförderter toni nicht in Zugehörigenliste')
    return 'toni steht in der Managerliste und nicht in der Zugehörigenliste'
  })

  await step('Z1 admin US-Z1.6 Beförderter Zugehöriger ist in der Managerliste', async () => {
    const username = accounts.toni.username
    const response = await ctx.apiSession('admin')
    /** @type {Array<{ username: string }>} */
    const associates = (await response.get(`/api/clients/${encodeURIComponent(promotedName)}/associates`)).associates ?? []
    /** @type {Array<{ username: string }>} */
    const managers = (await response.get(`/api/clients/${encodeURIComponent(promotedName)}/managers`)).managers ?? []
    await require(!associates.some((item) => item.username === username) && managers.some((item) => item.username === username),
      `Manager-/Zugehoerigenliste inkonsistent fuer ${username}`)
    return 'API zeigt toni als Manager und nicht als Zugehöriger'
  })

  await step('Z1 admin US-Z1.6 Beförderter Benutzer sieht Managerrolle', async () => {
    const session = await ctx.apiSession('toni')
    const memberships = await session.get('/api/my/clients')
    /** @type {Array<{ name: string, role: string }>} */
    const entries = memberships.clients ?? []
    const entry = entries.find((client) => client.name === promotedName)
    await require(entry?.role === 'MANAGER', `Erwartete Managerrolle nach Beförderung, erhalten ${entry?.role ?? 'keinen Zugriff'}`)
    return 'Meine Mandanten-API zeigt toni nach Beförderung als Manager'
  })

  await step('Z1 toni US-Z1.6 nach Beförderung zeigt Managerrolle', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Meine Mandanten fuer toni')
    const row = await evaluate(`(() => [...document.querySelectorAll('tbody tr')].find((item) => item.textContent.includes(${JSON.stringify(promotedName)}))?.innerText ?? '')()`)
    await require(row.includes('Manager') && !row.includes('Zugehöriger'), `Beförderungsrolle unerwartet: ${row}`)
    const path = `/my-clients/${encodeURIComponent(promotedName)}`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(promotedName)}`, 'Beförderter Mandant bleibt sichtbar')
    return 'Meine Mandanten zeigt toni als Manager; der Beförderungsmandant bleibt erreichbar'
  })

  await step('Z1 toni US-Z1.6 Beförderungsmandant bleibt beim getrennten Managerentzug erreichbar', async () => {
    const path = `/my-clients/${encodeURIComponent(promotedName)}`
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Meine Mandanten vor Entzug')
    const row = await evaluate(`(() => [...document.querySelectorAll('tbody tr')].find((item) => item.textContent.includes(${JSON.stringify(promotedName)}))?.innerText ?? '')()`)
    await require(row.includes('Manager'), `Toni fehlt mit Managerrolle auf ${promotedName}: ${row}`)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(promotedName)}`, 'Beförderungsmandant bleibt von Managerentzug unberührt')
    return 'Getrennte Beförderung bleibt für toni erreichbar'
  })

  await step('Z1 admin US-Z1.6 Managerentzug mit sicherem Fokus und Escape', async () => {
    const path = managerPath(revokedName)
    const trigger = `button[aria-label=${JSON.stringify(`Manager entziehen: ${accounts.toni.username}`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'toni als zweiter Manager')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Managerentzugdialog oeffnen')
    const description = `${accounts.toni.username} verliert den Zugriff auf ${revokedName} vollständig, auch als Prüfer. Soll ${accounts.toni.username} weiter dazugehören, ordnen Sie sie danach als Zugehörige zu.`
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify(description)}`, 'Dialogtext entspricht Managerentzug')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Abbrechen hat den Anfangsfokus')
    const text = await evaluate(`document.querySelector('dialog[open]')?.innerText ?? ''`)
    await require(!/leserolle|user directory|wurzelrolle/i.test(text), `Veraltete Leserollenerwaehnung im Dialog: ${text}`)
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schliesst Dialog und stellt Fokus wieder her')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Managerentzug erneut oeffnen')
    await clickText('dialog[open] button', 'Manager entziehen', 'Managerentzug bestaetigen')
    await waitExpression(`!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager' && document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(accounts.anna.username)})`, 'toni entfernt, anna bleibt')
    return 'AC2-Dialogtext, keine Leserollenerwaehnung, Abbrechen, Escape und bestaetigter Entzug; anna bleibt'
  })
}

/** @param {any} ctx */
export async function runRevokedManager(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require } = ctx
  const name = Z1_PRUEFER.managerRevoke
  const path = `/my-clients/${encodeURIComponent(name)}`
  await step('Z1 toni US-Z1.6 nach Managerentzug verliert Mandantenzugriff', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Meine Mandanten vor Managerentzug')
    await require(!await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(name)}))`), 'Toni sieht den Manager-Entzugsmandanten weiterhin')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname === ${JSON.stringify(path)} && document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, 'Mandant nach vollständigem Entzug nicht mehr sichtbar')
    return 'Meine Mandanten und Direktaufruf bestätigen den vollständigen Zugriffsentzug'
  })
}

import { E2_PRUEFER } from '../dataset.mjs'

const clientPath = (name) => `/my-clients/${encodeURIComponent(name)}`
const inspectorsPath = (name) => `${clientPath(name)}/inspectors`

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText,
    fill, pressKey, settle, send, restoreWindowViewport } = ctx
  const manager = ctx.accounts.anna.username
  const viewPath = inspectorsPath(E2_PRUEFER.view)

  await step('E2 anna US-2.15 Prüfer: h1-Fokus und Managerrolle', async () => {
    await navigateDirect(`${baseUrl}${inspectorsPath(E2_PRUEFER.view)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(viewPath)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfer von ${E2_PRUEFER.view}`)}`, 'Prüferseite und Überschrift')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfer-h1')
    await waitExpression(`!![...document.querySelectorAll('.assignment-list li')].find((item) => item.textContent.includes(${JSON.stringify(manager)}))`, 'Manager in der Prüferliste')
    const item = await evaluate(`[...document.querySelectorAll('.assignment-list li')].find((entry) => entry.textContent.includes(${JSON.stringify(manager)}))?.innerText ?? ''`)
    await require(item.includes('Manager') && item.includes('Prüfrecht über die Rolle Manager'), `Managerrolle oder Hinweis fehlt: ${item}`)
    await require(await evaluate(`![...document.querySelectorAll('.assignment-list li')].find((entry) => entry.textContent.includes(${JSON.stringify(manager)}))?.querySelector('button')`), 'Für Manager wird eine Entziehaktion angeboten')
    return 'Managerrolle, Hinweis und h1-Fokus sichtbar; keine Entziehaktion'
  })

  await step('E2 anna US-2.15 leere Auswahl -> Feldfehler und Fokus', async () => {
    await navigateDirect(`${baseUrl}${viewPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(viewPath)} && !!document.querySelector('[role=combobox]')`, 'Prüferauswahl geladen')
    await click(`document.querySelector('button[type=submit]')`, 'Ohne Prüferauswahl absenden')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler bei leerer Auswahl')
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]')`), 'Fokus nach Pflichtfehler nicht auf der Auswahl')
    await require(await evaluate(`[...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.includes(${JSON.stringify(manager)}))`), 'Positivkontrolle: Manager fehlt nach leerem Absenden')
    return 'Pflichtfehler und Auswahlfokus; Managerliste unverändert'
  })

  await step('E2 anna US-2.15 Manager ordnet sich selbst zu und entzieht nur das ausdrückliche Prüfrecht', async () => {
    await navigateDirect(`${baseUrl}${viewPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(viewPath)} && !!document.querySelector('[role=combobox]')`, 'Prüferauswahl vor Selbstzuordnung')
    await fill('[role=combobox]', manager)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(manager.toLowerCase())})`, 'Manager als Prüferkandidat')
    await settle(400, 4000)
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Manager als Prüfer zuordnen')
    await waitExpression(`[...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(manager.toLowerCase())}) && item.textContent.includes('Prüfer und Manager'))`, 'Manager wird mit beiden Rollen angezeigt')
    const trigger = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${manager}`)}]`
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)})`), 'Ausdrückliches Prüfrecht kann nicht gezielt entzogen werden')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Ausdrückliches Prüfrecht entziehen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] p')?.textContent.toLowerCase().includes(${JSON.stringify(manager.toLowerCase())})`, 'Dialog zur Selbstzuordnung')
    await clickText('dialog[open] button', 'Prüfer entziehen', 'Ausdrückliches Prüfrecht bestätigen')
    await waitExpression(`[...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(manager.toLowerCase())}) && item.textContent.includes('Manager') && !item.textContent.includes('Prüfer und Manager'))`, 'Managerrolle bleibt nach Prüferrechtsentzug bestehen')
    await require(await evaluate(`![...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(manager.toLowerCase())}) && item.querySelector('button'))`), 'Für Manager ohne ausdrückliches Prüfrecht bleibt eine Entziehaktion')
    return 'Selbstzuordnung und gezielter Entzug lassen die Managerrolle bestehen'
  })

  await step('E2 anna US-2.15 Prüferseite bei 320 px ohne horizontalen Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}${inspectorsPath(E2_PRUEFER.view)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(viewPath)} && !!document.querySelector('.assignment-list')`, 'Prüferliste geladen')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüferseite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
      await require(await evaluate(`[...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.includes(${JSON.stringify(manager)}))`), 'Managerinhalt fehlt bei 320 px')
    } finally { await restoreWindowViewport() }
    return 'Prüferliste bleibt bei 320 px ohne horizontalen Seitenscroll erreichbar'
  })

  await step('E2 anna US-2.15 Rücklink zur Mandantenübersicht', async () => {
    await navigateDirect(`${baseUrl}${viewPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(viewPath)} && !!document.querySelector('a.manager-back-link--top')`, 'Prüfer-Rücklink')
    await clickText('a', 'Zur Mandantenübersicht')
    const destination = clientPath(E2_PRUEFER.view)
    await waitExpression(`location.pathname === ${JSON.stringify(destination)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(E2_PRUEFER.view)}`, 'Mandantenübersicht nach Rückweg')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rückweg nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht geöffnet und fokussiert'
  })

  const assignPath = inspectorsPath(E2_PRUEFER.assign)
  await step('E2 anna US-2.15 Tastaturzuordnung -> Neu zugeordnet und 2 Personen mit Prüfrecht', async () => {
    await navigateDirect(`${baseUrl}${assignPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(assignPath)} && !!document.querySelector('[role=combobox]')`, 'Prüferauswahl in Pruefer Zuordnen')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht'`), 'Positivkontrolle: Ausgangszahl ist nicht 1 Person mit Prüfrecht')
    await fill('[role=combobox]', ctx.accounts.dora.username)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(ctx.accounts.dora.username)})`, 'dora als Prüferkandidatin')
    await settle(400, 4000)
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'dora als Prüfer zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes('Neu zugeordnet')`, 'Neu-zugeordnet-Markierung')
    await waitExpression(`document.querySelector('[role=combobox]')?.value === '' && document.activeElement === document.querySelector('[role=combobox]')`, 'Geleertes Feld behält den Fokus')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Personen mit Prüfrecht'`), 'Zähler nennt nicht 2 Personen mit Prüfrecht')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung neben sichtbarer Zuordnung')
    return 'dora per Tastatur zugeordnet; Neu zugeordnet; 2 Personen mit Prüfrecht'
  })

  const revokePath = inspectorsPath(E2_PRUEFER.revoke)
  await step('E2 anna US-2.16 Prüfer entziehen -> Escape, bestätigen, 1 Person und Kandidat', async () => {
    await navigateDirect(`${baseUrl}${revokePath}`)
    const name = ctx.accounts.dora.username
    const trigger = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${name}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(revokePath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Seed-Prüfer dora in der Liste')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Personen mit Prüfrecht'`), 'Positivkontrolle: dora und anna sind nicht beide Prüfer')
    await click(`document.querySelector('[role=combobox]')`, 'Prüferauswahl für Entzug fokussieren')
    await waitExpression(`document.querySelector('[role=combobox]')?.disabled === false`, 'Prüferkandidaten geladen')
    await settle(400, 4000)
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüferentzug öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement === document.querySelector('dialog[open] button')`, 'Dialog mit sicherem Anfangsfokus')
    await pressKey('Escape', 'Escape', 27)
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus wieder her')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Personen mit Prüfrecht' && !!document.querySelector(${JSON.stringify(trigger)})`), 'Escape hat die Prüferliste verändert')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüferentzug erneut öffnen')
    await clickText('dialog[open] button', 'Prüfer entziehen', 'Prüferentzug bestätigen')
    await waitExpression(`document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht' && !document.querySelector(${JSON.stringify(trigger)})`, 'Prüferzahl nach Entzug')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus nach Entzug auf Benutzerauswahl')
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(name.toLowerCase())})`, 'Kandidatenliste nach Entzug geladen')
    await settle(400, 4000)
    await fill('[role=combobox]', name)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(name.toLowerCase())})`, 'Entzogener Benutzer wieder Kandidat')
    await require(await evaluate(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(name.toLowerCase())})`), 'Entzogener Prüfer steht nicht wieder in der Auswahl')
    return 'Escape unverändert; bestätigt entzogen; 1 Person mit Prüfrecht und dora wieder Kandidat'
  })
}

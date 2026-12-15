import { FREIGABE } from '../dataset.mjs'

const managerClient = 'Manager Anmeldung'
const managerPath = `/my-clients/${encodeURIComponent(managerClient)}`
const managerAssignmentPath = `/clients/${encodeURIComponent(managerClient)}/managers`

export async function run(ctx) {
  const { step, seed, verifyManagerLoginOverApi, baseUrl, navigateDirect, waitExpression, evaluate,
    require, fill, click, send, restoreWindowViewport } = ctx
  const account = seed.neu1

  // Start abgemeldet, damit das offene Initialpasswort ausschließlich im Browserwechsel verbraucht wird.
  await step('E2 neu1 US-2.12 Manageranmeldung', async () => {
    const apiLogin = await verifyManagerLoginOverApi(account.username, account.initialPassword)
    await require(apiLogin.status === 200 && apiLogin.authenticatedUsername === account.username && apiLogin.passwordChangeRequired === true,
      `Manager-API-Positivkontrolle fehlgeschlagen: ${JSON.stringify(apiLogin)}`)

    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer neu1')
    await fill('#username', account.username)
    await fill('#password', account.initialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('#current-password')`, 'Pflichtwechsel nach neu1-Anmeldung')
    await fill('#current-password', account.initialPassword)
    await fill('#new-password', account.password)
    await fill('#repeat-password', account.password)
    await click(`document.querySelector('button[type=submit]')`, 'Managerpasswort aendern')
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite nach Managerpasswortwechsel')
    const navLabels = await evaluate(`[...document.querySelectorAll('nav a')].map((link) => link.textContent.trim())`)
    await require(navLabels.includes('Meine Mandanten') && !navLabels.includes('Mandanten') && !navLabels.includes('Benutzer'),
      `Arbeitsbereiche fuer Manager falsch: ${navLabels.join(', ')}`)
    return 'Initialpasswort durch API-Positivkontrolle bestaetigt; Browserwechsel und Manager-Navigation erfolgreich'
  })

  await step('E2 neu1 US-2.14 Managerliste -> genau eigener Mandant und Rolle', async () => {
    await click(`[...document.querySelectorAll('nav a')].find((link) => link.textContent.trim() === 'Meine Mandanten')`, 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && document.querySelector('table')`, 'Liste Meine Mandanten')
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Meine Mandanten' && document.activeElement === document.querySelector('h1')`, 'Liste und h1-Fokus')
    const managerRows = await evaluate(`[...document.querySelectorAll('tbody tr')].map((row) => row.textContent)`)
    const body = await evaluate(`document.body.innerText`)
    await require(managerRows.length === 1 && managerRows[0].includes(managerClient) && managerRows[0].includes('Manager') && !body.includes(FREIGABE.fremd.name),
      'Liste enthaelt nicht genau Manager Anmeldung als Manager oder zeigt Freigabe Fremd')
    return 'Manager Anmeldung mit Rolle Manager sichtbar; Freigabe Fremd fehlt'
  })

  await step('E2 neu1 US-2.14 Uebersicht -> kanonischer Name, Rolle und 320 px', async () => {
    await click(`[...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(managerClient)})`, 'Eigener Mandant oeffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(managerPath)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(managerClient)}`, 'Mandantenuebersicht')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandantenuebersicht')
    await require(await evaluate(`document.body.innerText.includes('Manager')`), 'Managerrolle fehlt in der Uebersicht')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Uebersicht: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return 'Kanonischer Mandantenname und Managerrolle; 320 px ohne Seitenscroll'
  })

  await step('E2 neu1 US-2.14 fremder Mandant -> existiert nicht mehr und Rueckweg', async () => {
    const foreignPath = `/my-clients/${encodeURIComponent(FREIGABE.fremd.name)}`
    await navigateDirect(`${baseUrl}${foreignPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, '404-Seite fuer fremden Mandanten')
    await require(await evaluate(`document.querySelector('a[href="/my-clients"]')?.textContent.trim() === 'Meine Mandanten'`), 'Rueckweg zur eigenen Mandantenliste fehlt')
    return 'Fremder Mandant existiert nicht mehr; Rueckweg Meine Mandanten'
  })

  await step('E2 neu1 US-2.14 Meine Mandanten bei 320 px ohne Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Mandantenliste bei 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Liste: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return '320 px; Meine Mandanten ohne horizontalen Seitenscroll'
  })

  await step('E2 neu1 US-2.12 Managerzugriff auf Zuordnungsseite -> Keine Berechtigung', async () => {
    await navigateDirect(`${baseUrl}${managerAssignmentPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Verweigerter Managerzugriff auf Zuordnungsseite')
    await require(await evaluate(`location.pathname === ${JSON.stringify(managerAssignmentPath)} && document.body.innerText.includes('Keine Berechtigung')`),
      'Managerroute zeigt nicht den erwarteten Berechtigungsfehler')
    return 'Managerzugriff verweigert; Keine Berechtigung'
  })
}

import { E2_LOESCHEN, E2_ZULETZT } from '../dataset.mjs'

const clientRenamePath = (name) => `/clients/${encodeURIComponent(name)}/rename`
const myClientPath = (name) => `/my-clients/${encodeURIComponent(name)}`
const deleteTrigger = (name) => `button[aria-label=${JSON.stringify(`Mandant ‚${name}‘ mit allen Daten löschen`)}]`

export async function runAdmin(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, click, pressEscape, require, clickText,
    clientDeleteRequests, fill, accounts, send, restoreWindowViewport, readDemoClientContentCountsAsAdministrator } = ctx
  const { noContent, content, contentCategory } = E2_LOESCHEN
  const emptyPath = clientRenamePath(noContent)
  const contentPath = clientRenamePath(content)
  const emptyTrigger = deleteTrigger(noContent)
  const contentTrigger = deleteTrigger(content)

  await step('E2 admin US-2.29 Abbrechen und Escape -> nichts gelöscht, Auslöser wieder fokussiert', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && !!document.querySelector(${JSON.stringify(emptyTrigger)})`, 'Pflegeansicht des leeren Mandanten')
    const before = clientDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(emptyTrigger)})`, 'Leeren Mandanten löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Mandant ‚${noContent}‘ mit allen Daten löschen?`)}`, 'Dialog nennt Mandant und alle Daten')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus beim Mandantenlöschen')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(emptyTrigger)})`, 'Escape schließt Dialog und stellt Fokus auf Auslöser wieder her')
    await click(`document.querySelector(${JSON.stringify(emptyTrigger)})`, 'Mandantenlöschdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('[role=alert]')`, 'Dialog ohne alte Meldung erneut geöffnet')
    await clickText('dialog[open] button', 'Abbrechen', 'Mandantenlöschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(emptyTrigger)})`, 'Abbrechen erhält den Mandanten')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(emptyTrigger)})`), 'Fokus nach Abbrechen nicht auf dem auslösenden Löschknopf')
    await require(clientDeleteRequests.length === before, `Abbrechen oder Escape hat DELETE gesendet (${clientDeleteRequests.length - before})`)
    return 'Escape und Abbrechen unverändert mit Rückfokus'
  })

  await step('E2 admin US-2.29 Mandant mit Inhalt -> Löschdialog nennt Folge, Abbruch erhält Daten', async () => {
    await navigateDirect(`${baseUrl}${contentPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(contentPath)} && !!document.querySelector(${JSON.stringify(contentTrigger)})`, 'Pflegeansicht vor Löschdialog mit Inhalt')
    const seededCounts = await readDemoClientContentCountsAsAdministrator(content)
    await require(seededCounts.status === 200 && seededCounts.counts?.categories === 1, `Positivkontrolle: genau eine Inhaltskategorie erwartet, erhalten ${JSON.stringify(seededCounts)}`)
    const before = clientDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(contentTrigger)})`, 'Löschdialog für Mandant mit Inhalt öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Mandantenlöschaktion bedienbar')
    const description = await evaluate(`document.querySelector('dialog[open] p')?.textContent ?? ''`)
    await require(description.includes('Seine zugeordneten Manager, Prüfer und Zugehörigen verlieren den Zugriff.'), `Dialog nennt nicht den Zugriff der Zugehörigen: ${description}`)
    await require(description.includes('Endgültig entfernt werden: 1 Kategorie'), `Dialog nennt den Mandanteninhalt nicht: ${description}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Mandantenlöschung sicher abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(contentTrigger)})`, 'Abbruch erhält inhaltsreichen Mandanten')
    await require(clientDeleteRequests.length === before, `Abbruch hat DELETE gesendet (${clientDeleteRequests.length - before})`)
    return description
  })

  await step('E2 admin US-2.29 leeren Mandanten löschen -> Liste, ein DELETE, Fokus und Name wiedervergebbar', async () => {
    await navigateDirect(`${baseUrl}${emptyPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyPath)} && !!document.querySelector(${JSON.stringify(emptyTrigger)})`, 'Eigener leerer Mandant zum Löschen geladen')
    const before = clientDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(emptyTrigger)})`, 'Leeren Mandanten-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Bestätigungsaktion vor dem Löschen bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Leeren Mandanten endgültig löschen')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Mandantenliste nach Löschen geladen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandantenlisten-h1 nach Löschen')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(noContent)}))`, 'Gelöschter Mandant fehlt in geladener Liste')
    await require(clientDeleteRequests.length === before + 1 && clientDeleteRequests.at(-1)?.status === 204,
      `Erwartet genau ein DELETE mit 204, erhalten ${clientDeleteRequests.length - before} / ${clientDeleteRequests.at(-1)?.status}`)
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')

    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular für wiedervergebbaren Mandantennamen')
    const recreatedName = noContent.toLocaleUpperCase('de')
    await fill('#client-name', recreatedName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant gleichen Namens in anderer Schreibweise anlegen')
    await waitExpression(`location.pathname === '/clients' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(noContent.toLocaleLowerCase('de'))}))`, 'Gleichnamiger Mandant nach Löschung neu angelegt')
    const recreatedPath = clientRenamePath(recreatedName)
    await navigateDirect(`${baseUrl}${recreatedPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedPath)} && !!document.querySelector(${JSON.stringify(deleteTrigger(recreatedName))})`, 'Neue Pflegeansicht für gleichnamigen Mandanten')
    return 'Ein DELETE 204; Liste und h1-Fokus; alte Adresse zeigt nicht vorhanden; Name wiedervergebbar, neuer Mandant ohne Manager'
  })

  await step('E2 admin US-2.29 Löschdialog und Zahlen bei 320 px', async () => {
    await navigateDirect(`${baseUrl}${contentPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(contentPath)} && !!document.querySelector(${JSON.stringify(contentTrigger)})`, 'Inhaltsmandant für 320-px-Dialog geladen')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(`document.querySelector(${JSON.stringify(contentTrigger)})`, 'Mandantenlöschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !!document.querySelector('dialog[open] button.button--secondary')`, 'Löschdialog und sichere Aktion bei 320 px')
      await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus bei 320 px')
      await waitExpression(`!!document.querySelector('dialog[open] p')?.textContent.includes('Endgültig entfernt werden: 1 Kategorie')`, 'Anzahl der Inhalte bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog oder Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Mandantenlöschdialog bei 320 px abbrechen')
      await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(contentTrigger)})`, 'Dialog bei 320 px ohne Löschen geschlossen')
    } finally { await restoreWindowViewport() }
    return '320 px; Zahlen und beide Aktionen bedienbar, kein horizontaler Seitenscroll'
  })
}

export async function runAnna(ctx) {
  const { step, navigateDirect, baseUrl, waitExpression, require, evaluate } = ctx
  const { noContent, content } = E2_LOESCHEN
  await step('E2 anna US-2.29 Mandantenliste nach Loeschung: Inhalt bleibt, leerer Mandant fehlt', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Meine Mandanten als anna')
    const rows = await evaluate(`[...document.querySelectorAll('tbody tr')].map((row) => row.textContent.trim())`)
    await require(rows.some((row) => row.includes(content)), `Positivkontrolle: ${content} ist für anna nicht mehr sichtbar`)
    await require(!rows.some((row) => row.includes(noContent)), `${noContent} ist für anna weiterhin sichtbar`)
    return `${content} bleibt sichtbar; ${noContent} ist nicht zugeordnet`
  })
}

export async function runLena(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, require, evaluate } = ctx
  const noContentPath = myClientPath(E2_LOESCHEN.noContent)
  await step('E2 lena US-2.29 Zugriff nach Loeschung verloren und alte Adresse gesperrt', async () => {
    // Anmeldung als lena stellt der Abschnittsstart her (Teillauf: --login lena; Volllauf: prepareDataSection).
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && (!!document.querySelector('table') || document.body.innerText.includes('Ihnen ist noch kein Mandant zugeordnet. Der Administrator ordnet Sie zu.'))`, 'Meine Mandanten nach Löschung von Loeschen Leer')
    await require(!await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(E2_LOESCHEN.noContent)}))`), 'Positivkontrolle fehlgeschlagen: geloeschter Mandant ist nicht aus lenas Liste entfernt')
    await navigateDirect(`${baseUrl}${noContentPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, 'Lena kann die alte Mandantenadresse nicht mehr oeffnen')
    return 'Mandant fehlt in Meine Mandanten; alte Mandantenadresse zeigt nicht mehr vorhanden'
  })
}

export async function runZoe(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, send, restoreWindowViewport, click } = ctx
  const { name, type, category, unit } = E2_ZULETZT
  const expectedPath = `/my-clients/${encodeURIComponent(name)}/units-under-test/${encodeURIComponent(unit)}`

  await step('E2 zoe US-2.32 Startseite listet zuletzt bearbeitete Objekte', async () => {
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && [...document.querySelectorAll('section')].some((section) => section.querySelector('h2')?.textContent.trim() === 'Zuletzt bearbeitet' && !!section.querySelector('li a'))`, 'Konkreter Zuletzt-bearbeitet-Abschnitt mit Eintrag auf Manager-Startseite')
    const details = await evaluate(`(() => { const section=[...document.querySelectorAll('section')].find((item)=>item.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet'); const rows=[...section.querySelectorAll('li')].map((row)=>({text:row.innerText,link:row.querySelector('a')?.getAttribute('href'),time:row.querySelector('time')?.textContent.trim(),dateTime:row.querySelector('time')?.getAttribute('datetime')})); return {rows,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth} })()`)
    await require(details.rows.length === 3, `Erwartet genau 3 Einträge: ${details.rows.length}`)
    await require(details.rows.every((row) => row.link?.startsWith(`/my-clients/${encodeURIComponent(name)}/`) && !row.link.split('/').some((segment) => /^\d+$/.test(segment))), `Link enthält keinen erwarteten Mandantenpfad oder eine ID: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => row.text.includes('Kategorie') || row.text.includes('Prüfmerkmaltyp') || row.text.includes('Prüfobjekt')), `Art fehlt: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => /^\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr$/.test(row.time ?? '') && !!row.dateTime), `Zeitformat oder dateTime ungültig: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => row.text.includes('von zoe')), `Bearbeiter ist nicht zoe: ${JSON.stringify(details.rows)}`)
    await require(details.rows[0].link === expectedPath && details.rows[0].text.includes(unit), `Zuletzt bearbeitetes Prüfobjekt steht nicht vorn: ${JSON.stringify(details.rows[0])}`)
    await require(details.rows.some((row) => row.text.includes(type)) && details.rows.some((row) => row.text.includes(category)), `Typ/Kategorie fehlen: ${JSON.stringify(details.rows)}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    let mobileWidths
    try {
      await waitExpression(`!![...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet')?.querySelector('li a')`, 'Eintragslink bei 320 px')
      mobileWidths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(mobileWidths.scroll <= mobileWidths.client && mobileWidths.client <= 320, `Startseite mit zuletzt bearbeitetem Abschnitt scrollt horizontal: ${JSON.stringify(mobileWidths)}`)
    } finally { await restoreWindowViewport() }
    await waitExpression(`location.pathname === '/' && !![...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet')?.querySelector('li a')`, 'Konkreter Eintrag nach Viewport-Wiederherstellung')
    await click(`[...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet').querySelector('li a')`, 'Zuletzt bearbeitetes Objekt öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(expectedPath)} && document.querySelector('h1')?.textContent.includes(${JSON.stringify(unit)})`, 'Prüfobjektseite des ersten Eintrags')
    const destination = await evaluate(`({path:location.pathname,heading:document.querySelector('h1')?.textContent.trim()})`)
    return `Manager=zoe; Anzahl=${details.rows.length}; zuerst=${details.rows[0].link}; Ziel=${destination.path}; 320 px=${mobileWidths.scroll}/${mobileWidths.client}`
  })
}

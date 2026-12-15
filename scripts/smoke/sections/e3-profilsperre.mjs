import { PROFILE_SPERRE } from '../dataset.mjs'

// US-3.6 Löschblockaden durch Prüfprofile (Datenabschnitt, Phase 3; Aufruf: --only "US-3.6 " --login anna).
// Ersetzt den Altlauf-Schritt "US-3.6 Löschblockaden durch Prüfprofile" (e3-rest-nachlauf.mjs). Nutzt nur die Datenbasis
// (Mandant "Profile Sperre", scripts/smoke/dataset/profilsperre.mjs: anna Managerin, Kategorie mit einem zugeordneten
// Prüfmerkmaltyp, EIN Prüfprofil mit gesetzter Zelle) und verändert nichts: Der Dialog wird geöffnet, die Blockade ausgelöst
// (das Backend lehnt das DELETE mit 409 ab, es ändert sich nichts), dann abgebrochen. Alle Schritte sind ohne frische Basis
// beliebig oft wiederholbar. Das Konto stellt prepareDataSection her (DATA_SECTIONS: anna, Gruppe rollen-anna); die Schritte
// melden NICHT selbst um und legen nichts per fetch an.
// Die frühere zweite Hälfte (Mandant mit einem Profil per Oberfläche löschen, "Endgültig entfernt werden: 1 Prüfprofil",
// ein DELETE, Mandant entfernt) entfällt hier: Sie ist durch "Aufräumen und Mandant löschen" (aufraeumen-datenbasis.mjs,
// assertClientDeleteCounts mit der echten Profilzahl 1) und "US-4.6 Mandant mit sämtlichen Daten in einem DELETE löschen"
// (e4-versionierung.mjs) belegt.
// Der Schrittname "US-3.6 Löschblockaden durch Prüfprofile" bleibt für die Gegenprobe 1 in README.md stabil.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, send, restoreWindowViewport, categoryTypeDeleteRequests, categoryDeleteRequests } = ctx

  const { name: clientName, category, checkType, profile, importance } = PROFILE_SPERRE
  const categoryPath = `/my-clients/${encodeURIComponent(clientName)}/categories/${encodeURIComponent(category)}`
  const assignmentButton = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${checkType}‘ entfernen`)}]`
  const categoryButton = `button[aria-label=${JSON.stringify(`Kategorie ‚${category}‘ löschen`)}]`
  const confirmButton = `document.querySelector('dialog[open] button.button--danger')`
  const dialogOpenOnCancel = `!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`
  const conflictNames = `[...document.querySelectorAll('dialog[open] .reference-conflict[role=alert] li')].map(item=>item.textContent.trim())`
  const hint = 'Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.'

  const openCategory = async (label) => {
    await navigateDirect(`${baseUrl}${categoryPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(categoryPath)}&&!!document.querySelector(${JSON.stringify(assignmentButton)})&&!!document.querySelector(${JSON.stringify(categoryButton)})&&document.querySelector('.category-types h2')?.textContent.trim()==='Prüfmerkmaltypen (1)'&&!document.querySelector('dialog[open]')`, label)
  }
  const dialogParts = () => evaluate(`({title:document.querySelector('dialog[open] h2')?.textContent.trim(),description:document.querySelector('dialog[open] p')?.textContent.trim(),conflict:!!document.querySelector('dialog[open] .reference-conflict')})`)

  // Positivkontrolle: Ohne sie wären die Blockade-Schritte auch grün, wenn der Dialog die Meldung schon vor der Bestätigung
  // zeigte oder die Aktion immer gesperrt wäre. Vor der Bestätigung erscheinen nur der Standardtext und Abbrechen im Fokus.
  await step('US-3.6 Zuordnungsdialog vor Bestätigung ohne Blockadehinweis', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await openCategory(`Konkrete Zuordnung und Kategorieaktion von ${clientName} nach Direktnavigation`)
    const before = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(assignmentButton)})`, 'US-3.6 Zuordnung entfernen öffnen')
    await waitExpression(dialogOpenOnCancel, 'Zuordnungsdialog mit sicherem Anfangsfokus auf Abbrechen')
    const dialog = await dialogParts()
    await require(dialog.title === `Zuordnung ‚${checkType}‘ aus Kategorie ‚${category}‘ entfernen?`, `Zuordnungsdialog hat falschen Titel: ${dialog.title}`)
    await require(dialog.description === `Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (${importance}) geht verloren. Das lässt sich nicht rückgängig machen.`, `Zuordnungsdialog hat falschen Standardtext: ${dialog.description}`)
    await require(!dialog.conflict, 'Zuordnungsdialog zeigt vor der Bestätigung bereits eine Blockademeldung')
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.6 Zuordnungsdialog ohne Bestätigung schließen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(assignmentButton)})`, 'Zuordnungsdialog ohne Bestätigung geschlossen, Zuordnung vorhanden')
    await require(categoryTypeDeleteRequests.length === before, `Abbrechen ohne Bestätigung hat ein DELETE gesendet (${categoryTypeDeleteRequests.length - before})`)
    return `Dialog „Zuordnung ‚${checkType}‘ entfernen“ zeigt nur den Standardtext (Gewichtung ${importance}), Abbrechen im Fokus, kein DELETE`
  })

  await step('US-3.6 Löschblockaden durch Prüfprofile', async () => {
    await openCategory(`Konkrete Zuordnung und Kategorieaktion von ${clientName} für die Zuordnungsblockade`)
    const before = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(assignmentButton)})`, 'US-3.6 Zuordnung entfernen öffnen')
    await waitExpression(dialogOpenOnCancel, 'Zuordnungsdialog vor der Blockade geöffnet')
    await click(confirmButton, 'US-3.6 Profilblockade auslösen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&${conflictNames}.includes(${JSON.stringify(profile)})`, 'Zuordnungsdialog nennt das Prüfprofil')
    await waitExpression(`document.activeElement===${confirmButton}`, 'Fokus bleibt auf der Zuordnungsaktion')
    const alertText = await evaluate(`document.querySelector('.reference-conflict[role=alert]')?.innerText ?? 'kein Alert'`)
    await require(alertText.includes('Betroffenes Prüfprofil (1):') && alertText.includes(hint), `Zuordnungsblockade hat keine lesbare Einleitung oder Handlung: ${alertText}`)
    await require(categoryTypeDeleteRequests.length === before + 1, `Zuordnungsblockade muss genau ein DELETE ergeben, erhielt ${categoryTypeDeleteRequests.length - before}`)
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(assignmentButton)})`), 'Zuordnung wurde trotz Prüfprofil gelöscht')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelector('dialog[open]')?.getBoundingClientRect().width<=320&&!!document.querySelector('dialog[open] .reference-conflict[role=alert]')&&!!document.querySelector('dialog[open] button')`, 'Zuordnungsblockade bei 320 px ohne Seitenscroll')
    } finally { await restoreWindowViewport() }
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.6 Zuordnungsdialog schließen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(assignmentButton)})&&document.querySelector('.category-types h2')?.textContent.trim()==='Prüfmerkmaltypen (1)'`, 'Zuordnung bleibt nach dem Abbrechen in der Liste')
    return `Zuordnung ‚${checkType}‘ blockiert (409), Dialog nennt „${profile}“, Fokus bleibt, ein DELETE, 320 px ohne Seitenscroll, Zuordnung bleibt`
  })

  await step('US-3.6 Kategorie löschen durch Prüfprofil blockiert', async () => {
    await openCategory(`Konkrete Kategorieaktion von ${clientName} für die Kategorieblockade`)
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(categoryButton)})`, 'US-3.6 Kategorie löschen öffnen')
    await waitExpression(dialogOpenOnCancel, 'Kategoriedialog mit sicherem Anfangsfokus auf Abbrechen')
    const dialog = await dialogParts()
    await require(dialog.title === `Kategorie ‚${category}‘ löschen?`, `Kategoriedialog hat falschen Titel: ${dialog.title}`)
    await require(dialog.description === 'Die Kategorie und die Zuordnung ihres 1 Prüfmerkmaltyps werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.', `Kategoriedialog hat falschen Standardtext: ${dialog.description}`)
    await require(!dialog.conflict, 'Kategoriedialog zeigt vor der Bestätigung bereits eine Blockademeldung')
    await click(confirmButton, 'US-3.6 Kategorieblockade auslösen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&${conflictNames}.includes(${JSON.stringify(profile)})`, 'Kategorie bleibt offen und nennt Prüfprofil')
    await waitExpression(`document.activeElement===${confirmButton}`, 'Fokus bleibt auf der Kategorieaktion')
    const alertText = await evaluate(`document.querySelector('.reference-conflict[role=alert]')?.innerText ?? 'kein Alert'`)
    await require(alertText.includes('Betroffenes Prüfprofil (1):') && alertText.includes(hint), `Kategorieblockade hat keine lesbare Einleitung oder Handlung: ${alertText}`)
    await require(categoryDeleteRequests.length === before + 1, `Kategorieblockade muss genau ein DELETE ergeben, erhielt ${categoryDeleteRequests.length - before}`)
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.6 Kategoriedialog schließen')
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Kategoriedialog geschlossen')
    await openCategory('Kategorie und Zuordnung bestehen nach der Blockade weiter')
    return `Kategorie „${category}“ blockiert (409), Dialog nennt „${profile}“, Fokus bleibt, ein DELETE; Kategorie und Zuordnung bestehen weiter`
  })

  // Position: Phase 3 nach dem Abschnitt Mandantengrenze (anna, Gruppe rollen-anna) und vor "Rollen anna": gleiche Gruppe,
  // keine Neuanmeldung. Folgezustand: anna angemeldet auf der Kategorie „Löschprobe“ von „Profile Sperre“; nichts geändert,
  // kein Neu-Seed nötig. Der nächste Abschnitt (Rollen anna) navigiert selbst.
}

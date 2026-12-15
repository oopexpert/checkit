export async function run(ctx) {
  const { step, onlyPrefix, logout, loggedIn, fill, click, seed, newPassword, require, demoClientName, snapshotDir, createSnapshot,
    demoClientPath, demoClientDeleteTrigger, assertClientDeleteCounts, pressEscape,
    CHECK_IDS, FREIGABE, S, K, accounts, readDemoClientContentCountsAsAdministrator } = ctx
  const { baseUrl, navigateDirect, waitExpression, evaluate } = ctx

  // Abzug vor dem Aufräumen: Er bleibt ein reproduzierbarer Stand für die E3-Storyschritte.
  if (snapshotDir) {
    await step('Abzug erzeugen: vor Aufräumen und Mandant löschen', async () => createSnapshot())
  }

  // Die US-3.x-Prüfprofilabschnitte lesen ihre Profile aus der Datenbasis.

  await step('Mandant mit Inhalt -> Löschfolgen sichtbar, Abbruch ohne Wirkung', async () => {
    // Paket 2a entfernt die alte Demo-Reise; Paket 2b stellt den vorausgesetzten Mandanten-/Aufräumzustand um.
    // der optionale Snapshot-Schritt direkt darüber verändert die Sitzung ebenfalls nicht.
    await logout('anna vor Mandantenlöschprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator vor Mandantenlöschprüfung anmelden')
    S.loggedIn =false
      await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Administrator vor Mandantenlöschprüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator für Mandantenlöschprüfung angemeldet')
    S.loggedIn =true
    const expectedCounts=await readDemoClientContentCountsAsAdministrator(demoClientName)
    await require(expectedCounts.status===200&&Object.values(expectedCounts.counts??{}).every(Number.isInteger),`Fachdaten des Mandanten konnten vor dem Öffnen des Dialogs nicht gelesen werden: ${JSON.stringify(expectedCounts)}`)
    await navigateDirect(`${baseUrl}${K.demoClientPath }`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(K.demoClientDeleteTrigger )})`,'Mandantenlöschaktion nach Direkturnavigation')
    await click(`document.querySelector(${JSON.stringify(K.demoClientDeleteTrigger )})`,'Klinik-Nord-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`,'Mandantenlöschdialog mit Inhalt geöffnet')
    const text=await evaluate(`document.querySelector('dialog[open]')?.innerText??''`)
    await require(text.includes(`Mandant ‚${demoClientName}‘ mit allen Daten löschen?`),`Mandantenlöschdialog nennt nicht den erwarteten Mandanten: ${text}`)
    assertClientDeleteCounts(text,expectedCounts.counts,'Mandantenlöschdialog')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`,'Escape schließt Mandantenlöschdialog')
    return `Fachdaten und Dialog stimmen überein (${JSON.stringify(expectedCounts.counts)}); Escape bricht ab`
  })

  // US-4.8 bis US-4.16 lesen ihre Prüfungsdaten aus der festen Datenbasis weiter unten.
  // US-4.17 benutzt ausschliesslich die feste Datenbasis basis (scripts/smoke/dataset.mjs), nicht Klinik Nord.
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf: --only "US-4.17" --login ben.
  // Pruefungen: luecken (320-px-Schritt liest sie vor dem Abschliessen, dann schliesst "Luecken abschliessen" sie ab),
  // komplett (nur lesen), leer (anna schliesst ab), abgeschlossen (nur lesen), doppelklick (schliesst ab),
  // parallel (hintergruendig anna-Abschluss). Folgezustand: luecken, leer, doppelklick und parallel abgeschlossen;
  // danach Datenbasis mit db-up.ps1 -Fresh -Name basis neu einspielen und Backend neu starten.
  // Ohne --only werden die Schritte in step() uebersprungen; der Volllauf hat diese Datenbasis nicht.
  const checkBase = K.checkBase = `/my-clients/Abschluss/checks`

  const checkUrl = K.checkUrl = (key, suffix = '/summary') => `${K.checkBase }/${CHECK_IDS[key]}${suffix}`

  const completionPath = K.completionPath = (key) => `/api/clients/Abschluss/checks/${CHECK_IDS[key]}/completion`

  const releaseClientPath = (clientName) => `/my-clients/${encodeURIComponent(clientName)}`

  const releaseProfileListPath = K.releaseProfileListPath = (clientName) => `${releaseClientPath(clientName)}/profiles`

  const releaseProfilePath = K.releaseProfilePath = (clientName, profileName) => `${K.releaseProfileListPath (clientName)}/${encodeURIComponent(profileName)}`

  const deleteClientPath = (clientName) => `/clients/${encodeURIComponent(clientName)}/rename`

  const clientDeleteTrigger = (clientName) => `button[aria-label=${JSON.stringify(`Mandant ‚${clientName}‘ mit allen Daten löschen`)}]`

  const profileDeleteTrigger = K.profileDeleteTrigger = (profileName) => `button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`

  const inspectLogin = K.inspectLogin = async (account, label) => {
    await logout(`${label}: abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
    S.loggedIn  = false
    await fill('#username', accounts[account].username)
    await fill('#password', accounts[account].password)
    await click(`document.querySelector('button[type=submit]')`, `${label}: anmelden`)
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(accounts[account].username)})`, `${label}: angemeldet`)
    S.loggedIn  = true
  }


  // US-4.6, US-4.5 und US-4.1 laufen nach der Datenbasis in dieser Reihenfolge.
  // Voraussetzung: Snapshot basis frisch eingespielt; Aufruf jeweils --only "US-4.n " mit dem unten genannten Konto.
  // Jeder Abschnitt navigiert selbst, veraendert oder loescht sein eigenes Seed-Objekt und verbraucht es.
  // Folgezustand: US-4.6 Mandant entfernt, US-4.5 Profil freigegeben, US-4.1 beide Profile freigegeben.
  const allDeleteName = K.allDeleteName = FREIGABE.allesLoeschen.name

  const allDeleteClientPath = K.allDeleteClientPath = deleteClientPath(K.allDeleteName )

  const allDeleteTrigger = K.allDeleteTrigger = clientDeleteTrigger(K.allDeleteName )
}

import { PROFILE_ANLEGEN } from '../dataset.mjs'

// US-3.1 Prüfprofile anlegen (Datenabschnitt, Phase 3; --only "US-3.1 " --login anna).
// Ersetzt die sieben US-3.1-Altlaufschritte aus e3-profile-1-5.mjs. Alle Schritte navigieren selbst;
// nur das Doppelklickprofil und das Profil mit Umlaut werden verbraucht.
// Datenbasis: Profile Leer (kein Profil), Profile Anlegen (Standard), Profile Formular (Standard).
// Der Administratorzugriff ist in „Rollen admin Prüfprofile gesperrt“ belegt.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, fill, send, doubleClick, pressEscape, restoreWindowViewport, profileCreateRequests } = ctx
  const { nameEmpty, nameCreate, nameForm, profileStandard, profileOilAndWater, profileDoubleClick, profileCancel } = PROFILE_ANLEGEN
  const overviewPath = (clientName) => `/my-clients/${encodeURIComponent(clientName)}`
  const listPath = (clientName) => `${overviewPath(clientName)}/profiles`
  const createPath = (clientName) => `${listPath(clientName)}/new`
  const entry = (profileName) => `[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(profileName)}))`
  const profileRows = `document.querySelectorAll('tbody tr').length`

  await step('US-3.1 Leerzustand und Anlegeaktion', async () => {
    await navigateDirect(`${baseUrl}${overviewPath(nameEmpty)}`)
    const profilesHref = `${overviewPath(nameEmpty)}/profiles`
    const profilesLink = `[...document.querySelectorAll('a')].find((link) => link.textContent.trim() === 'Prüfprofile' && link.getAttribute('href') === ${JSON.stringify(profilesHref)})`
    await waitExpression(`location.pathname===${JSON.stringify(overviewPath(nameEmpty))}&&!!${profilesLink}`, 'Prüfprofile-Link der Mandantenübersicht')
    await click(profilesLink, 'Prüfprofile öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(profilesHref)}&&document.querySelector('h1')?.textContent.trim()==='Prüfprofile'&&document.activeElement===document.querySelector('h1')&&document.querySelector('[role=status]')?.textContent.includes('Noch keine Prüfprofile.')`, 'Leerzustand mit h1-Fokus')
    await require(await evaluate(`document.querySelectorAll('a').length>0&&[...document.querySelectorAll('a')].filter((link)=>link.textContent.trim()==='Prüfprofil anlegen').length===1`), 'Leerzustand muss genau einen Link Prüfprofil anlegen enthalten')
    return `${nameEmpty}: Bereichslink, Leerzustand, genau eine Anlegeaktion und h1-Fokus`
  })

  await step('US-3.1 Profil mit Umlaut und & anlegen', async () => {
    const profilesHref = listPath(nameCreate)
    await navigateDirect(`${baseUrl}${profilesHref}`)
    await waitExpression(`location.pathname===${JSON.stringify(profilesHref)}&&[...document.querySelectorAll('tbody tr')].some((row)=>row.textContent.includes(${JSON.stringify(profileStandard)}))&&${profileRows}===1&&document.querySelector('.clients-count')?.textContent.trim()==='1 Prüfprofil'`, 'Standard und Ausgangszähler der Datenbasis')
    await navigateDirect(`${baseUrl}${createPath(nameCreate)}`)
    await waitExpression(`location.pathname===${JSON.stringify(createPath(nameCreate))}&&!!document.querySelector('#profile-name')`, 'Profilformular nach Direktnavigation')
    await require(await evaluate(`document.activeElement===document.querySelector('#profile-name')`), `Eingabefokus fehlt nach Direktnavigation (aktiv: ${await evaluate(`document.activeElement?.outerHTML??document.activeElement?.tagName`)})`)
    await require(await evaluate(`document.title===${JSON.stringify(`Prüfprofil anlegen – ${nameCreate} – CheckIt`)}`), 'Dokumenttitel nennt Aufgabe und Mandant nicht')
    await fill('#profile-name', profileOilAndWater)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil mit Umlaut und & anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(profilesHref)}&&!!(${entry(profileOilAndWater)}?.textContent.includes('Neu angelegt'))`, 'Neu angelegtes Profil in der Liste')
    await waitExpression(`document.activeElement===${entry(profileOilAndWater)}`, 'Fokus auf neu angelegtem Profileintrag')
    await waitExpression(`document.querySelector('.clients-count')?.textContent.trim()==='2 Prüfprofile'`, 'Zähler nennt zwei Prüfprofile')
    await require(!await evaluate(`document.querySelector('[role=alert]')`), 'Sichtbares Ergebnis darf keine Erfolgsmeldung erhalten')
    return `${nameCreate}: ${profileOilAndWater} gespeichert, Marker und Eintragsfokus; Zähler 1 -> 2, keine Erfolgsmeldung`
  })

  await step('US-3.1 Duplikat standard gegen Standard', async () => {
    await navigateDirect(`${baseUrl}${createPath(nameForm)}`)
    await waitExpression(`location.pathname===${JSON.stringify(createPath(nameForm))}&&!!document.querySelector('#profile-name')`, 'Profilformular nach Direktnavigation')
    const duplicateName = ` ${profileStandard.toLowerCase()} `
    await fill('#profile-name', duplicateName)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim()==='Dieser Name ist bereits vergeben.'&&document.activeElement===document.querySelector('#profile-name')&&document.querySelector('#profile-name').value===${JSON.stringify(duplicateName)}`, 'NAME_TAKEN am Feld, exakter Text, Eingabe und Fokus')
    return `${nameForm}: NAME_TAKEN für standard, Eingabe und Feldfokus bleiben erhalten`
  })

  await step('US-3.1 leerer Name und Doppelklick', async () => {
    const profilesHref = listPath(nameForm)
    await navigateDirect(`${baseUrl}${createPath(nameForm)}`)
    await waitExpression(`location.pathname===${JSON.stringify(createPath(nameForm))}&&!!document.querySelector('#profile-name')`, 'Profilformular für Pflichtfehler und Doppelklick')
    await fill('#profile-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim()==='Namen eingeben.'&&document.activeElement===document.querySelector('#profile-name')`, 'Pflichtfehler und Feldfokus')
  })

  await step('US-3.1 Doppelklick legt ein Profil an', async () => {
    const profilesHref = listPath(nameForm)
    await navigateDirect(`${baseUrl}${createPath(nameForm)}`)
    await waitExpression(`location.pathname===${JSON.stringify(createPath(nameForm))}&&!!document.querySelector('#profile-name')`, 'Profilformular für Doppelklick')
    await fill('#profile-name', profileDoubleClick)
    const before = profileCreateRequests.length
    await send('Network.emulateNetworkConditions', { offline: false, latency: 700, downloadThroughput: 500000, uploadThroughput: 500000, connectionType: 'wifi' })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Doppelklick auf Prüfprofil anlegen')
    } finally {
      await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1, connectionType: 'wifi' }).catch(() => undefined)
    }
    await waitExpression(`location.pathname===${JSON.stringify(profilesHref)}&&[...document.querySelectorAll('tbody tr')].filter((row)=>row.textContent.includes(${JSON.stringify(profileDoubleClick)})).length===1`, 'Genau eine Profilzeile nach Doppelklick')
    await require(profileCreateRequests.length===before+1, `Doppelklick muss genau einen POST ergeben, erhielt ${profileCreateRequests.length-before}`)
    return `${nameForm}: Doppelklick legt eine Zeile mit genau einem POST an`
  })

  await step('US-3.1 Verwerfen-Dialog und 320 px', async () => {
    const profilesHref = listPath(nameForm)
    await navigateDirect(`${baseUrl}${createPath(nameForm)}`)
    await waitExpression(`location.pathname===${JSON.stringify(createPath(nameForm))}&&!!document.querySelector('#profile-name')`, 'Profilformular nach Direktnavigation')
    await fill('#profile-name', profileCancel)
    await clickText('a', 'Abbrechen', 'Profilformular verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')&&document.activeElement?.textContent.trim()==='Weiter bearbeiten'`, 'Verwerfungsdialog mit sicherem Fokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===document.querySelector('a.button--secondary')&&document.querySelector('#profile-name')?.value===${JSON.stringify(profileCancel)}`, 'Escape schließt Dialog, Fokus und Eingabe bleiben erhalten')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('#profile-name')`, 'Profilformular bei 320 px ohne Seitenscroll')
    } finally {
      await restoreWindowViewport()
    }
    await clickText('a', 'Abbrechen', 'Profilformular erneut verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut geöffnet')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Eingaben verwerfen bestätigen')
    await waitExpression(`location.pathname===${JSON.stringify(profilesHref)}&&!!document.querySelector('table')`, 'Profilliste nach Verwerfen')
    await clickText('a', 'Zur Mandantenübersicht', 'Zur Mandantenübersicht zurückkehren')
    const clientOverview = overviewPath(nameForm)
    await waitExpression(`location.pathname===${JSON.stringify(clientOverview)}&&document.querySelector('h1')?.textContent.trim()===${JSON.stringify(nameForm)}`, 'Mandantenübersicht nach Verwerfen')
    return `${nameForm}: Verwerfen/Escape, Eingabe und Fokus sowie 320 px geprüft; keine Daten gespeichert`
  })

  // Phase 3 vor den übrigen US-3.x-Datenabschnitten, Gruppe rollen-anna; anna bleibt angemeldet.
  // Folgezustand: anna auf der Mandantenübersicht von Profile Formular. Verbraucht: Profile Anlegen und
  // Profile Formular/Doppelklick; vor Wiederholung frische Basis einspielen (db-up -Fresh -Name basis, backend-up).
}

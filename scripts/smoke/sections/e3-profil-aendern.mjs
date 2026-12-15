import { PROFILE_ANLEGEN } from '../dataset.mjs'

// US-3.2 Prüfprofile umbenennen (Datenabschnitt, Phase 3; --only "US-3.2 " --login anna).
// Ersetzt die drei US-3.2-Altlaufschritte aus e3-profile-1-5.mjs. Jede Prüfung navigiert selbst.
// Die Schreibweise-Prüfung verbraucht ihr Profil; Abbrechen und Duplikat bleiben lesend.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, fill, profileRenameRequests } = ctx
  const { nameChange: clientName, profileSpelling, profileSpellingTarget, profileCancel, profileDuplicateSource, profileDuplicateTarget } = PROFILE_ANLEGEN
  const listPath = `/my-clients/${encodeURIComponent(clientName)}/profiles`
  const renamePath = (profile) => `${listPath}/${encodeURIComponent(profile)}/rename`
  const renameLink = (profile) => `a[aria-label=${JSON.stringify(`Prüfprofil ‚${profile}‘ umbenennen`)}]`
  const profileRow = (profile) => `[...document.querySelectorAll('tbody tr')].find((row)=>row.textContent.includes(${JSON.stringify(profile)}))`
  const profileCell = (profile) => `[...document.querySelectorAll('tbody td')].find((cell)=>cell.textContent.includes(${JSON.stringify(profile)}))`
  const nameInput = `document.querySelector('#profile-name')`

  await step('US-3.2 Schreibweise ändern -> Marker und Fokus', async () => {
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&!!(${profileRow(profileSpelling)})&&!!document.querySelector(${JSON.stringify(renameLink(profileSpelling))})`, 'Alte Schreibweise und Umbenennen-Link als Positivkontrolle')
    await click(`document.querySelector(${JSON.stringify(renameLink(profileSpelling))})`, 'Prüfprofil umbenennen öffnen')
    const formPath = renamePath(profileSpelling)
    await waitExpression(`location.pathname===${JSON.stringify(formPath)}&&!!${nameInput}&&${nameInput}.value===${JSON.stringify(profileSpelling)}&&document.activeElement===document.querySelector('h1')`, 'Umbenennenformular vorbelegt und Seitenfokus')
    await fill('#profile-name', profileSpellingTarget)
    const before = profileRenameRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil umbenennen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&!!(${profileCell(profileSpellingTarget)}?.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker an neuer Sortierposition')
    await waitExpression(`document.activeElement===${profileCell(profileSpellingTarget)}`, 'Fokus auf umbenanntem Prüfprofileintrag')
    await require(profileRenameRequests.length===before+1, `Umbenennen muss genau ein PUT ergeben, erhielt ${profileRenameRequests.length-before}`)
    await require(!await evaluate(`document.querySelector('[role=alert]')`), 'Sichtbares Ergebnis darf keine zusaetzliche Erfolgsmeldung erhalten')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(renameLink(profileSpellingTarget))})`), 'Neue Schreibweise ist nicht in der Liste verfügbar')
    return `„${profileSpelling}“ -> „${profileSpellingTarget}“: Marker „Umbenannt“, Eintragsfokus und genau ein PUT`
  })

  await step('US-3.2 Abbrechen', async () => {
    await navigateDirect(`${baseUrl}${renamePath(profileCancel)}`)
    await waitExpression(`location.pathname===${JSON.stringify(renamePath(profileCancel))}&&!!${nameInput}&&${nameInput}.value===${JSON.stringify(profileCancel)}`, 'Umbenennenformular für Abbrechen')
    const changedName = `${profileCancel} verworfen`
    await fill('#profile-name', changedName)
    await clickText('a', 'Abbrechen', 'Prüfprofilumbenennung abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')`, 'Rückfrage für geänderte Prüfprofileingabe')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Änderungen verwerfen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&!!(${profileRow(profileCancel)})&&!(${profileRow(changedName)})`, 'Unverändertes Prüfprofil nach Abbruch in der Liste')
    return `„${profileCancel}“: Abbruch bestätigt; ursprünglicher Profilname bleibt bestehen`
  })

  await step('US-3.2 Duplikat', async () => {
    await navigateDirect(`${baseUrl}${renamePath(profileDuplicateSource)}`)
    const formPath = renamePath(profileDuplicateSource)
    await waitExpression(`location.pathname===${JSON.stringify(formPath)}&&!!${nameInput}&&${nameInput}.value===${JSON.stringify(profileDuplicateSource)}`, 'Umbenennenformular der Duplikatquelle')
    await fill('#profile-name', profileDuplicateTarget)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Prüfprofilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim()==='Dieser Name ist bereits vergeben.'&&document.activeElement===${nameInput}&&${nameInput}.value===${JSON.stringify(profileDuplicateTarget)}`, 'NAME_TAKEN am Profilnamen, Eingabe und Feldfokus')
    await require(await evaluate(`location.pathname===${JSON.stringify(formPath)}`), 'Konflikt darf Adresse nicht ändern')
    await clickText('a', 'Abbrechen', 'Fehlerformular nach Duplikat verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')`, 'Verwerfungsrückfrage nach Duplikatfehler')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Fehlgeschlagene Eingabe verwerfen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&!!document.querySelector('table')&&!!(${profileRow(profileDuplicateSource)})&&!!(${profileRow(profileDuplicateTarget)})`, 'Profilliste mit unveränderter Quelle und Ziel')
    return `„${profileDuplicateSource}“ -> „${profileDuplicateTarget}“: NAME_TAKEN, Eingabe/Fokus/Adresse erhalten; verworfen`
  })

  // Phase 3 direkt nach US-3.1, gleiche Gruppe rollen-anna; anna bleibt angemeldet.
  // Folgezustand: anna auf der Profilliste von Profile Aendern; nur Schreibweise ist verbraucht.
  // Abbrechen und Duplikat können beliebig oft wiederholt werden; Schreibweise braucht frische Basis.
}

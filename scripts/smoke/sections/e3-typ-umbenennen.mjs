import { PROFILE_TYP_UMBENENNEN } from '../dataset.mjs'

// US-3.4 Qualitätsmerkmaltyp umbenennen (Datenabschnitt, Phase 3; Aufruf: --only "US-3.4 " --login anna).
// Ersetzt die vier Altlauf-Schritte "US-3.4 ..." (e3-profile-1-5.mjs), die im Hilfsmandanten Profil und Typ per fetch anlegten und
// über den umbenannten Namen des Vorgängers verkettet waren. Nutzt nur die Datenbasis (Mandant "Profile Typ Umbenennen",
// scripts/smoke/dataset/profilmatrix.mjs: anna Managerin, Profil "Umbenennung" mit den Typen "Krümelfrei", "Abbruchtyp", "Doppelt")
// und legt nichts per fetch an. Das Konto stellt prepareDataSection her (DATA_SECTIONS: anna, Gruppe rollen-anna); die Schritte
// melden NICHT selbst um.
// Zwei Schritte, zwei Navigationen (der Altlauf hatte vier Schritte, vier Navigationen und drei fetch-Anlagen):
//   1 Schreibweise ändern   "Krümelfrei" -> "KRÜMELFREI": VERBRAUCHT den Typ "Krümelfrei" (danach heißt er "KRÜMELFREI")
//   2 Abbrechen und Duplikat  "Abbruchtyp": nichts verbraucht (Abbrechen verwirft, das Duplikat "Doppelt" scheitert mit 409)
// Die beiden Schritte benutzen verschiedene Typen und hängen nicht voneinander ab. Wiederholung von Schritt 1 nur nach frischer
// Basis (scripts\dev\db-up.ps1 -Fresh -Name basis, dann scripts\dev\backend-up.ps1), sonst fehlt die Umbenennen-Aktion von "Krümelfrei".
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, fill, click, clickText, qualityElementTypeRenameRequests } = ctx

  const { name: clientName, profile, renameType, renameTarget, cancelType, duplicateType } = PROFILE_TYP_UMBENENNEN
  const detailPath = `/my-clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profile)}`
  const renameFormPath = (typeName) => `${detailPath}/quality-element-types/${encodeURIComponent(typeName)}/rename`
  const renameLink = (typeName) => `a[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${typeName}‘ umbenennen`)}]`
  const typeItem = (typeName) => `[...document.querySelectorAll('.quality-element-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(typeName)}))`
  const renameInput = `document.querySelector('#quality-element-type-rename-name')`

  await step('US-3.4 Schreibweise ändern -> Marker und Fokus', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!document.querySelector(${JSON.stringify(renameLink(renameType))})`, `Konkrete Umbenennen-Aktion des Qualitätsmerkmaltyps ${renameType} nach Direktnavigation`)
    await click(`document.querySelector(${JSON.stringify(renameLink(renameType))})`, 'US-3.4 Qualitätsmerkmaltyp umbenennen öffnen')
    await waitExpression(`!!${renameInput}&&${renameInput}.value===${JSON.stringify(renameType)}&&document.querySelectorAll('h1').length===1`, 'Vorausgefülltes Typformular mit einzelner h1')
    await fill('#quality-element-type-rename-name', renameTarget)
    const before = qualityElementTypeRenameRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'US-3.4 Qualitätsmerkmaltyp umbenennen speichern')
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!(${typeItem(renameTarget)}&&${typeItem(renameTarget)}.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker an Typ in Detailseite')
    await waitExpression(`document.activeElement===[...document.querySelectorAll('.quality-element-types__name')].find((item)=>item.textContent.includes(${JSON.stringify(renameTarget)}))`, 'Fokus auf dem umbenannten Typ')
    await require(qualityElementTypeRenameRequests.length === before + 1, `Umbenennen muss genau ein PUT ergeben, erhielt ${qualityElementTypeRenameRequests.length - before}`)
    return `„${renameType}“ -> „${renameTarget}“ (verbraucht „${renameType}“): Marker „Umbenannt“, Elementfokus, genau ein PUT`
  })

  await step('US-3.4 Abbrechen und Duplikat', async () => {
    // Abbrechen: direkte Adresse des Umbenennenformulars, Änderung verwerfen
    await navigateDirect(`${baseUrl}${renameFormPath(cancelType)}`)
    await waitExpression(`!!${renameInput}&&${renameInput}.value===${JSON.stringify(cancelType)}`, 'Konkretes Typ-Umbenennenformular')
    await fill('#quality-element-type-rename-name', `${cancelType} verworfen`)
    await clickText('a', 'Abbrechen', 'US-3.4 Qualitätsmerkmaltypumbenennung abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')`, 'Verwerfungsrückfrage für geänderten Typnamen')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'US-3.4 Typänderung verwerfen')
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!${typeItem(cancelType)}`, 'Unveränderter Typ auf Detailseite')

    // Duplikat: Umbenennen auf den Namen eines vorhandenen Typs scheitert (Formular über die Aktion der Detailseite geöffnet)
    await click(`document.querySelector(${JSON.stringify(renameLink(cancelType))})`, 'US-3.4 Umbenennen für Duplikat öffnen')
    await waitExpression(`!!${renameInput}&&${renameInput}.value===${JSON.stringify(cancelType)}`, 'Konkretes Umbenennenformular für Duplikat')
    await fill('#quality-element-type-rename-name', duplicateType)
    await click(`document.querySelector('button[type=submit]')`, 'US-3.4 doppelten Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-rename-error')?.textContent.trim()==='Dieser Name ist bereits vergeben.'&&document.activeElement===${renameInput}`, 'NAME_TAKEN am Feld und Eingabefokus')
    await require(await evaluate(`${renameInput}.value===${JSON.stringify(duplicateType)}`), 'Name beim Duplikatfehler nicht erhalten')
    await clickText('a', 'Abbrechen', 'US-3.4 Fehlerformular schließen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsrückfrage nach Duplikat')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'US-3.4 fehlgeschlagene Eingabe verwerfen')
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!${typeItem(cancelType)}`, 'Rückweg zur Profildetailseite mit unverändertem Typ')
    return `„${cancelType}“: Abbruch bestätigt, Name bleibt; Umbenennen auf „${duplicateType}“ = NAME_TAKEN am Feld mit Eingabe und Fokus, danach verworfen (nichts verbraucht)`
  })

  // Position: Phase 3 nach "US-3.5 " (e3-matrix) und vor "US-3.3 " (e3-typ-anlegen): gleiche Gruppe rollen-anna, keine Neuanmeldung.
  // Folgezustand: anna angemeldet auf der Detailseite von "Umbenennung" in "Profile Typ Umbenennen"; der Typ "Krümelfrei" heißt
  // jetzt "KRÜMELFREI". Der nächste Abschnitt navigiert selbst.
}

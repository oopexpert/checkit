export async function run(ctx) {
  const { step, logout, waitExpression, loggedIn, fill, newPassword, click, evaluate, profileHelperClientName, require, profileHelperClientCreated, deletionManagerNewPassword, navigateDirect, baseUrl, profileName, profileSuffix, profileRenameRequests, clickText, profileCreateRequests, send, doubleClick, pressEscape, restoreWindowViewport, demoClientName, demoCategoryName, demoCategoryPath, demoCategoriesPath, demoUnitPath, demoTypeName, categoryTypeDeleteRequests, categoryDeleteRequests, demoUnitName, S, K } = ctx

  // US-3.5 (Matrix), US-3.4 (Qualitätsmerkmaltyp umbenennen) und US-3.3 (Detailseite, Qualitätsmerkmaltyp anlegen) laufen seit der
  // Umstellung als Datenabschnitte in Phase 3: sections/e3-matrix.mjs, e3-typ-umbenennen.mjs, e3-typ-anlegen.mjs (Präfixe "US-3.5 ",
  // "US-3.4 ", "US-3.3 "). Der letzte Schritt hier ("US-3.1 Administrator ohne Prüfprofile") endet als anna auf der Detailseite
  // Sanitär in Klinik Nord, wie vorher der letzte US-3.4-Schritt.

  async function runProfileSmokeSteps() {
  // US-3.1/3.2/3.3 enden als anna auf der Detailseite der Demo-Kategorie Sanitär in Klinik Nord.
  // Profile liegen in einem eigenen, absichtlich nicht bereinigten Hilfsmandanten, da V11
  // Profile das Löschen des Mandanten blockieren und US-3.9 Profile erst löschbar macht.
  await step('US-3.1 Hilfsmandant für Prüfprofile vorbereiten', async () => {
    await logout('anna vor Hilfsmandant abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für Prüfprofil-Hilfsmandant')
    S.loggedIn  = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Administrator für Prüfprofil-Hilfsmandant anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Hilfsmandant angemeldet')
    S.loggedIn  = true
    const result = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const headers = {'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const client = await fetch('/api/clients', {method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(S.profileHelperClientName )}}),cache:'no-store'})
      const clientBody = await client.json().catch(() => ({}))
      if (client.status !== 201) return {status:client.status,code:clientBody.code}
      const assignment = await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(S.profileHelperClientName )})+'/managers', {method:'POST',headers,body:JSON.stringify({username:'anna'}),cache:'no-store'})
      const assignmentBody = await assignment.json().catch(() => ({}))
      return {status:assignment.status,code:assignmentBody.code}
    })()`)
    await require(result.status === 201, `Hilfsmandant konnte nicht angelegt werden: ${result.status} ${result.code ?? ''}`)
    S.profileHelperClientCreated  = true
    await logout('Administrator vor Prüfprofilbereich abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'anna für Prüfprofile anmelden')
    S.loggedIn  = false
    await fill('#username', 'anna'); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna für Prüfprofile anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna für Prüfprofile angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(S.profileHelperClientName )}`)
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.textContent.trim() === 'Prüfprofile' && link.getAttribute('href') === ${JSON.stringify(`/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`)})`, 'Managerbereich Prüfprofile im Hilfsmandanten')
    await click(`document.querySelector('a[href=${JSON.stringify(`/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`)}]')`, 'Bereich Prüfprofile öffnen')
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Prüfprofile' && document.activeElement === document.querySelector('h1') && document.querySelector('[role=status]')?.textContent.includes('Noch keine Prüfprofile.')`, 'Prüfprofile-Leerzustand und h1-Fokus')
    await require(await evaluate(`document.querySelectorAll('a').length > 0 && [...document.querySelectorAll('a')].filter((link) => link.textContent.trim() === 'Prüfprofil anlegen').length === 1`), 'Leerzustand muss genau einen Link Prüfprofil anlegen enthalten')
    return 'Eigener Hilfsmandant angelegt und anna zugeordnet; Bereichslink, Leerzustand, genau eine Anlegeaktion und h1-Fokus geprüft'
  })
  await step('US-3.1 Prüfprofil mit Umlaut und & anlegen', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.activeElement === document.querySelector('#profile-name')`, 'Prüfprofilformular und Eingabefokus')
    await require(await evaluate(`document.title === ${JSON.stringify(`Prüfprofil anlegen – ${S.profileHelperClientName } – CheckIt`)}`), 'Dokumenttitel nennt nicht Aufgabe und Mandant')
    await fill('#profile-name', K.profileName )
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil mit Umlaut und & anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !![...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(K.profileName )}) && cell.textContent.includes('Neu angelegt'))`, 'Neu angelegtes Profil in der Liste')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(K.profileName )}))`, 'Fokus auf neu angelegtem Profileintrag')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Prüfprofil'`), 'Profilzähler weicht vom erwarteten Wert ab')
    await require(!await evaluate(`document.querySelector('[role=alert]')`), 'Ergebnis ist sichtbar; eine Erfolgsmeldung wird nicht erwartet')
    return 'Profil gespeichert, Textmarker, Fokus, Zählung und fehlende Erfolgsmeldung geprüft'
  })
  await step('US-3.1 Standard als Duplikatvergleich anlegen', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Formular für Standardprofil')
    await fill('#profile-name', 'Standard')
    await click(`document.querySelector('button[type=submit]')`, 'Standardprofil anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.trim().startsWith('Standard'))`, 'Standardprofil in der Liste')
    return 'Standardprofil als verlässlicher Duplikatvergleich angelegt'
  })
  await step('US-3.2 Hilfsmandant aus Abzug finden', async () => {
    const clients = await evaluate(`fetch('/api/my/clients', {cache:'no-store'}).then((response) => response.json())`)
    const helper = clients.clients?.find((client) => client.name.startsWith('Prüfprofile '))
    await require(Boolean(helper), 'Der Abzug enthaelt keinen dem Manager zugeordneten Prüfprofil-Hilfsmandanten')
    S.profileHelperClientName  = helper.name
    return 'Prüfprofil-Hilfsmandant aus dem Snapshot ermittelt'
  })
  await step('US-3.2 Schreibweise ändern -> Marker und Fokus', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const oldName = `Standard-${K.profileSuffix }`
    const newName = `STANDARD-${K.profileSuffix }`
    const renameLabel = `Prüfprofil ‚${oldName}‘ umbenennen`
    const createPath = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const created = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const headers = {'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      return fetch(${JSON.stringify(createPath)}, {method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(oldName)}}),cache:'no-store'}).then((response) => response.status)
    })()`)
    await require(created === 201, `Profil fuer Umbenennung konnte nicht angelegt werden: ${created}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(renameLabel)})`, 'Umbenennen-Link des eigenen Prüfprofils')
    await click(`document.querySelector('a[aria-label='+CSS.escape(${JSON.stringify(renameLabel)})+']')`, 'Eigenes Prüfprofil umbenennen öffnen')
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name').value === ${JSON.stringify(oldName)} && document.activeElement === document.querySelector('h1')`, 'Umbenennenformular vorbelegt und Seitenfokus')
    await fill('#profile-name', newName)
    const before = profileRenameRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil umbenennen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !![...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(newName)}) && cell.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker an neuer Sortierposition')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(newName)}))`, 'Fokus auf umbenanntem Prüfprofileintrag')
    await require(profileRenameRequests.length === before + 1, `Umbenennen muss genau ein PUT ergeben, erhielt ${profileRenameRequests.length - before}`)
    await require(!await evaluate(`document.querySelector('[role=alert]')`), 'Sichtbares Ergebnis darf keine zusaetzliche Erfolgsmeldung erhalten')
    await require(await evaluate(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(`Prüfprofil ‚${newName}‘ umbenennen`)})`), 'Neue Schreibweise ist nicht in der Liste verfuegbar')
    return 'Schreibweise geändert, Marker „Umbenannt“, Eintragsfokus und genau ein PUT geprüft'
  })
  await step('US-3.2 Abbrechen', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const currentName = `STANDARD-${K.profileSuffix }`
    await navigateDirect(`${baseUrl}${listPath}/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Prüfprofil-Umbenennenformular')
    await fill('#profile-name', `Abbruch ${K.profileSuffix }`)
    await clickText('a', 'Abbrechen', 'Prüfprofilumbenennung abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')`, 'Rückfrage für geänderte Prüfprofileingabe')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Änderungen verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(currentName)}))`, 'Unverändertes Prüfprofil in der Liste')
    return 'Abbruch-Rückfrage bestätigt; ursprünglicher Profilname bleibt bestehen'
  })
  await step('US-3.2 Duplikat', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const currentName = `STANDARD-${K.profileSuffix }`
    const duplicateName = `Duplikat-${K.profileSuffix }`
    const createPath = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const created = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const headers = {'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      return fetch(${JSON.stringify(createPath)}, {method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(duplicateName)}}),cache:'no-store'}).then((response) => response.status)
    })()`)
    await require(created === 201, `Vergleichsprofil fuer Duplikat konnte nicht angelegt werden: ${created}`)
    await navigateDirect(`${baseUrl}${listPath}/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Formular fuer doppelten Profilnamen')
    await fill('#profile-name', duplicateName)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Prüfprofilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#profile-name')`, 'NAME_TAKEN am Profilnamen und Feldfokus')
    await require(await evaluate(`document.querySelector('#profile-name').value === ${JSON.stringify(duplicateName)}`), 'Eingabe beim Feldfehler nicht erhalten')
    await require(await evaluate(`location.pathname === ${JSON.stringify(`${listPath}/${encodeURIComponent(currentName)}/rename`)}`), 'Konflikt darf Adresse nicht ändern')
    await clickText('a', 'Abbrechen', 'Fehlerformular nach Duplikat verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsrückfrage nach Duplikat')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Fehlgeschlagene Eingabe verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !!document.querySelector('table')`, 'Prüfprofilliste nach Fehlerpfad')
    return 'NAME_TAKEN, Eingabe, Feldfokus und unveränderte Adresse geprüft'
  })
  await step('US-3.1 Duplikat standard gegen Standard', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Formular für doppelten Profilnamen')
    await fill('#profile-name', ' standard ')
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#profile-name')`, 'Exakter Duplikatfehler und Feldfokus')
    await require(await evaluate(`document.querySelector('#profile-name').value === ' standard '`), 'Eingabe beim Feldfehler nicht erhalten')
    return 'NAME_TAKEN am Feld, exakter Text, Eingabe und Fokus erhalten'
  })
  await step('US-3.1 leerer Name und Doppelklick', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    await fill('#profile-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim() === 'Namen eingeben.' && document.activeElement === document.querySelector('#profile-name')`, 'Pflichtfehler und Feldfokus')
    await fill('#profile-name', `Doppelklick ${K.profileSuffix }`)
    const createBefore = profileCreateRequests.length
    await send('Network.emulateNetworkConditions', {offline:false,latency:700,downloadThroughput:500000,uploadThroughput:500000,connectionType:'wifi'})
    try { await doubleClick(`document.querySelector('button[type=submit]')`, 'Doppelklick auf Prüfprofil anlegen') }
    finally { await send('Network.emulateNetworkConditions', {offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,connectionType:'wifi'}).catch(() => undefined) }
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].filter((row) => row.textContent.includes(${JSON.stringify(`Doppelklick ${K.profileSuffix }`)})).length === 1`, 'Genau ein Profil nach Doppelklick')
    await require(profileCreateRequests.length === createBefore + 1, `Doppelklick muss genau einen POST ergeben, erhielt ${profileCreateRequests.length - createBefore}`)
    return 'Pflichtfehler fokussiert; Doppelklick hat genau ein Profil angelegt'
  })
  await step('US-3.1 Verwerfen-Dialog und 320 px', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Formular vor Verwerfen')
    await fill('#profile-name', `Verwerfen ${K.profileSuffix }`)
    await clickText('a', 'Abbrechen', 'Formularabbruch anfordern')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog und sicherer Fokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector('a.button--secondary') && document.querySelector('#profile-name')?.value === ${JSON.stringify(`Verwerfen ${K.profileSuffix }`)}`, 'Escape schließt Dialog, Fokus und Eingabe bleiben erhalten')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth === 320 && document.documentElement.scrollWidth <= 320`, 'Profilformular bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await clickText('a', 'Abbrechen', 'Profilformular erneut verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut öffnen')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Eingaben verwerfen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !!document.querySelector('table')`, 'Profiliste nach Verwerfen')
    await clickText('a', 'Zur Mandantenübersicht', 'Zur Mandantenübersicht zurückkehren')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(S.profileHelperClientName )}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(S.profileHelperClientName )}`, 'Mandantenübersicht des Hilfsmandanten')
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(demoClientName)}/categories/${encodeURIComponent(demoCategoryName)}`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Rückweg zum Zustand nach Löschen mit Abhängigkeit')
    return 'Dialog/Escape, Eingabe und Fokus geprüft; 320 px ohne Seitenscroll; anna zurück auf Kategorie Sanitär in Klinik Nord'
  })
  await step('US-3.1 Administrator ohne Prüfprofile', async () => {
    await logout('anna vor Administratorprüfung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung ohne Prüfprofilrecht')
    S.loggedIn  = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Administrator ohne Fachrecht anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung' && ![...document.querySelectorAll('a')].some((link) => link.textContent.trim() === 'Prüfprofile') && ![...document.querySelectorAll('button,a')].some((item) => item.textContent.trim() === 'Prüfprofil anlegen')`, 'Administrator sieht weder Bereich noch Anlegeaktion')
    await logout('Administrator vor Wiederherstellung des Managerzustands abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'anna zur Wiederherstellung anmelden')
    S.loggedIn  = false
    await fill('#username', 'anna'); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna nach Administratorprüfung anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna wieder angemeldet')
    S.loggedIn  = true
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Abschnittszustand anna auf Sanitärdetail')
    return 'Administrator erhält Keine Berechtigung; Abschnitt endet wieder als anna auf Sanitärdetail in Klinik Nord'
  })
  }

  await step('Doppelter Name', async () => {
    await navigateDirect(`${baseUrl}${K.demoCategoriesPath }/new`)
    await waitExpression(`!!document.querySelector('#category-name')`, 'Formular für doppelten Kategorienamen')
    await fill('#category-name', 'sanitär')
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Kategorienamen absenden')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await waitExpression(`document.activeElement === document.querySelector('#category-name')`, 'Fokus auf fehlerhaftem Kategorienamen')
    await require(await evaluate(`document.querySelector('#category-name').value === 'sanitär'`), 'Eingabe beim Feldfehler nicht erhalten')
    return 'Dieser Name ist bereits vergeben.; Eingabe und Feldfokus erhalten'
  })

  await step('Löschen mit Abhängigkeit', async () => {
    await clickText('a', 'Abbrechen', 'Doppeltes Kategorienformular verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Angaben für die neue Kategorie gehen verloren.')`, 'Verwerfungsdialog nach Duplikatfehler')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Doppeltes Kategorienformular verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoCategoriesPath )} && !!document.querySelector('table')`, 'Kategorienliste nach Verwerfen')
    await navigateDirect(`${baseUrl}${K.demoUnitPath }`)
    const removeCheckElement = `button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${demoTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Prüfmerkmal zum Auflösen der Abhängigkeit')
    await click(`document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Prüfmerkmal entfernen öffnen')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen', 'Prüfmerkmal entfernen bestätigen')
    await waitExpression(`!document.querySelector('.check-elements__list li')`, 'Prüfmerkmal entfernt')
    const removeAssignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${demoTypeName}‘ entfernen`)}]`
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung von Sauberkeit')
    const assignmentBefore = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung entfernen bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]') && ![...document.querySelectorAll('.category-types__list li')].some((item)=>item.textContent.includes(${JSON.stringify(demoTypeName)}))`, 'Zuordnung entfernt')
    await require(categoryTypeDeleteRequests.length === assignmentBefore + 1, `Erwartet genau ein Zuordnungs-DELETE, erhielt ${categoryTypeDeleteRequests.length - assignmentBefore}`)
    const categoryTrigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${demoCategoryName}‘ löschen`)}]`
    await click(`document.querySelector(${JSON.stringify(categoryTrigger)})`, 'Kategorie löschen öffnen')
    const categoryDeleteBefore = categoryDeleteRequests.length
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`, 'Abhängige Kategorie löschen (Doppelklick)')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(demoUnitName)})`, 'Dialog bleibt mit betroffenem WC offen')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`, 'Fokus im offenen Dialog')
    await require(categoryDeleteRequests.length === categoryDeleteBefore + 1, `Erwartet genau ein Kategorie-DELETE, erhielt ${categoryDeleteRequests.length - categoryDeleteBefore}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Kategoriedialog schließen')
    return 'Prüfmerkmal, Prüfobjekt und Zuordnung entfernt; Kategorie nennt WC und bleibt offen (ein DELETE)'
  })

  await runProfileSmokeSteps()
}

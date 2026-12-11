export async function run(ctx) {
  const { step, logout, waitExpression, loggedIn, fill, newPassword, click, evaluate, profileHelperClientName, require, profileHelperClientCreated, deletionManagerNewPassword, navigateDirect, baseUrl, profileName, profileSuffix, profileRenameRequests, clickText, profileCreateRequests, send, doubleClick, pressEscape, restoreWindowViewport, demoClientName, demoCategoryName, demoCategoryPath, demoCategoriesPath, demoUnitPath, demoTypeName, categoryTypeDeleteRequests, categoryDeleteRequests, demoUnitName, clickFirstLine, qualityElementTypeCreateRequests, qualityElementTypeRenameRequests, randomBytes, matrixCategoryName, matrixCheckTypeName, matrixQualityTypeName, qualityElementCreateRequests, pressKey, S, K } = ctx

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

  await step('US-3.3 Profil im Hilfsmandanten vorbereiten', async () => {
    const clients = await evaluate(`fetch('/api/my/clients', {cache:'no-store'}).then((response) => response.json())`)
    const helper = clients.clients?.find((client) => client.name.startsWith('Prüfprofile '))
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Prüfprofil-Hilfsmandanten')
    S.profileHelperClientName  = helper.name
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const profilePath = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const created = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const response = await fetch(${JSON.stringify(profilePath)}, {method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(K.profileName )}}),cache:'no-store'})
      const body = await response.json().catch(() => ({}))
      return {status:response.status,code:body.code}
    })()`)
    // Im Volllauf legt runProfileSmokeSteps (US-3.1) das Profil schon an (409), im Teillauf vom Abzug nicht (201): beides gilt als vorhanden.
    await require(created.status === 201 || (created.status === 409 && created.code === 'PROFILE_ALREADY_EXISTS'), `Prüfprofil für US-3.3 konnte nicht angelegt werden: ${created.status} ${created.code ?? ''}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`[...document.querySelectorAll('tbody a')].some((link) => link.textContent.trim() === ${JSON.stringify(K.profileName )})`, 'Konkreter Prüfprofil-Link nach Vorbereitung')
    return 'Eigenes Prüfprofil im Snapshot-Hilfsmandanten angelegt; manager anna auf der Profilliste'
  })

  // US-3.3 endet wie der Folgeschritt: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  await step('US-3.3 Detailseite über Namenslink', async () => {
    const listPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const detailProfileName = K.profileName 
    await navigateDirect(`${baseUrl}${listPath}`)
    const profileLink = `[...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(detailProfileName)})`
    await waitExpression(`!!${profileLink}`, 'Namenslink zum Prüfprofil')
    const detailHref = await evaluate(`${profileLink}?.getAttribute('href')`)
    await clickFirstLine(profileLink, 'Prüfprofildetail über Namenslink öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(`${listPath}/${encodeURIComponent(detailProfileName)}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfprofil ‚${detailProfileName}‘`)} && document.activeElement === document.querySelector('h1') && !![...document.querySelectorAll('a')].find((link) => link.textContent.trim() === 'Umbenennen')`, 'Detailüberschrift, konkrete Umbenennen-Aktion und Fokus')
    return 'Namenslink, URL-kodierte Adresse, Detail-h1 und h1-Fokus geprüft'
  })

  await step('US-3.3 Qualitätsmerkmaltyp anlegen', async () => {
    const name = `Krümelfrei ${K.profileSuffix }`
    await waitExpression(`!!document.querySelector('#quality-element-type-name')`, 'Formular für Qualitätsmerkmaltyp')
    await fill('#quality-element-type-name', name)
    const before = qualityElementTypeCreateRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Qualitätsmerkmaltyp anlegen')
    await waitExpression(`!![...document.querySelectorAll('.quality-element-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(name)}) && item.textContent.includes('Neu angelegt')) && document.activeElement === document.querySelector('#quality-element-type-name') && document.querySelector('#quality-element-type-name').value === ''`, 'Neu angelegter Typ, Marker, leeres Formular und Feldfokus')
    // Seit US-3.5 steht der Zähler im Tab (kein eigener Abschnittstitel mehr, AC1).
    await require(await evaluate(`document.querySelector('#profile-tab-types')?.textContent.trim() === 'Qualitätsmerkmaltypen (1)'`), 'Zähler nennt nicht einen Qualitätsmerkmaltyp')
    await require(qualityElementTypeCreateRequests.length === before + 1, `Anlegen muss genau einen POST ergeben, erhielt ${qualityElementTypeCreateRequests.length - before}`)
    return 'POST einmal; Ergebnis, Neu-Marker, Zähler und leeres fokussiertes Feld geprüft'
  })

  await step('US-3.3 Doppelter Name', async () => {
    const currentPath = await evaluate('location.pathname')
    const name = `KRÜMELFREI ${K.profileSuffix }`
    await fill('#quality-element-type-name', name)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#quality-element-type-name')`, 'NAME_TAKEN am Feld und Feldfokus')
    await require(await evaluate(`document.querySelector('#quality-element-type-name').value === ${JSON.stringify(name)}`), 'Eingabe beim Duplikatfehler nicht erhalten')
    await require(await evaluate(`location.pathname === ${JSON.stringify(currentPath)}`), 'Duplikatfehler darf Adresse nicht ändern')
    return '409 NAME_TAKEN am Feld; Eingabe und Fokus erhalten'
  })

  await step('US-3.3 leerer Name', async () => {
    await fill('#quality-element-type-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-name-error')?.textContent.trim() === 'Namen eingeben.' && document.activeElement === document.querySelector('#quality-element-type-name')`, 'NAME_REQUIRED am Feld und Feldfokus')
    return 'Pflichtfehler am Feld mit Fokus'
  })

  await step('US-3.3 Detailseite bei 320 px', async () => {
    await fill('#quality-element-type-name', '')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth === 320 && document.documentElement.scrollWidth <= 320 && document.querySelector('#quality-element-type-name') && document.querySelector('.quality-element-types__list')`, 'Alle Funktionen bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: Detailseite der Demo-Kategorie')
    return 'Detailformular und Liste bei 320 px ohne Seitenscroll; anna zurück auf Kategorie Sanitär in Klinik Nord'
  })

  // US-3.4 folgt auf US-3.3: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  await step('US-3.4 Typ im Hilfsmandanten vorbereiten', async () => {
    const helper = await evaluate(`fetch('/api/my/clients', {cache:'no-store'}).then((response) => response.json()).then((body) => body.clients?.find((client) => client.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen Hilfsmandanten für US-3.4')
    S.profileHelperClientName  = helper.name
    const profilePath = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles`
    const profileReady = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()); const response=await fetch(${JSON.stringify(profilePath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(K.profileName )}}),cache:'no-store'}); const body=await response.json().catch(()=>({})); return {status:response.status,code:body.code} })()`)
    // US-3.1/3.3 können im Volllauf das Profil bereits angelegt haben.
    await require(profileReady.status === 201 || (profileReady.status === 409 && profileReady.code === 'PROFILE_ALREADY_EXISTS'), `Profil für US-3.4 nicht verfügbar: ${profileReady.status} ${profileReady.code ?? ''}`)
    const typeName = `Krümelfrei ${K.profileSuffix }`
    const typesPath = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}/quality-element-types`
    const typeReady = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()); const response=await fetch(${JSON.stringify(typesPath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(typeName)}}),cache:'no-store'}); const body=await response.json().catch(()=>({})); return {status:response.status,code:body.code} })()`)
    await require(typeReady.status === 201 || (typeReady.status === 409 && typeReady.code === 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'), `Qualitätsmerkmaltyp für US-3.4 nicht verfügbar: ${typeReady.status} ${typeReady.code ?? ''}`)
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}`)
    const renameLabel = `Qualitätsmerkmaltyp ‚${typeName}‘ umbenennen`
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(renameLabel)})`, 'Konkrete Umbenennen-Aktion des Qualitätsmerkmaltyps')
    return 'Hilfsmandant-Profil und eigener Typ vorhanden; anna auf dessen Detailseite'
  })

  await step('US-3.4 Schreibweise ändern -> Marker und Fokus', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}`
    const oldName = `Krümelfrei ${K.profileSuffix }`
    const newName = `KRÜMELFREI ${K.profileSuffix }`
    const renameLabel = `Qualitätsmerkmaltyp ‚${oldName}‘ umbenennen`
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(renameLabel)})`, 'Typaktion nach direkter Navigation')
    await click(`document.querySelector('a[aria-label='+CSS.escape(${JSON.stringify(renameLabel)})+']')`, 'Qualitätsmerkmaltyp umbenennen öffnen')
    await waitExpression(`!!document.querySelector('#quality-element-type-rename-name') && document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(oldName)} && document.querySelectorAll('h1').length === 1`, 'Vorausgefülltes Typformular mit einzelner h1')
    await fill('#quality-element-type-rename-name', newName)
    const before = qualityElementTypeRenameRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Qualitätsmerkmaltyp umbenennen speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !![...document.querySelectorAll('.quality-element-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(newName)}) && item.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker an Typ in Detailseite')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('.quality-element-types__name')].find((item) => item.textContent.includes(${JSON.stringify(newName)}))`, 'Fokus auf dem umbenannten Typ')
    await require(qualityElementTypeRenameRequests.length === before + 1, `Umbenennen muss genau ein PUT ergeben, erhielt ${qualityElementTypeRenameRequests.length - before}`)
    return 'Schreibweise geändert, Textmarker, Elementfokus und genau ein PUT geprüft'
  })

  await step('US-3.4 Abbrechen', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}`
    const currentName = `KRÜMELFREI ${K.profileSuffix }`
    await navigateDirect(`${baseUrl}${detailPath}/quality-element-types/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#quality-element-type-rename-name') && document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Typ-Umbenennenformular')
    await fill('#quality-element-type-rename-name', `Abbruch ${K.profileSuffix }`)
    await clickText('a', 'Abbrechen', 'Qualitätsmerkmaltypumbenennung abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')`, 'Verwerfungsrückfrage für geänderten Typnamen')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Typänderung verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !![...document.querySelectorAll('.quality-element-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(currentName)}))`, 'Unveränderter Typ auf Detailseite')
    return 'Abbruch bestätigt; vorhandener Name bleibt erhalten'
  })

  await step('US-3.4 Duplikat', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}`
    const currentName = `KRÜMELFREI ${K.profileSuffix }`
    const duplicateName = `Doppelt ${K.profileSuffix }`
    const typesPath = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}/quality-element-types`
    const created = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()); const response=await fetch(${JSON.stringify(typesPath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(duplicateName)}}),cache:'no-store'}); const body=await response.json().catch(()=>({})); return {status:response.status,code:body.code} })()`)
    await require(created.status === 201 || (created.status === 409 && created.code === 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'), `Duplikatvergleich für US-3.4 nicht verfügbar: ${created.status} ${created.code ?? ''}`)
    await navigateDirect(`${baseUrl}${detailPath}/quality-element-types/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#quality-element-type-rename-name') && document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Umbenennenformular für Duplikat')
    await fill('#quality-element-type-rename-name', duplicateName)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-rename-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#quality-element-type-rename-name')`, 'NAME_TAKEN am Feld und Eingabefokus')
    await require(await evaluate(`document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(duplicateName)}`), 'Name beim Duplikatfehler nicht erhalten')
    await clickText('a', 'Abbrechen', 'Fehlerformular schließen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsrückfrage nach Duplikat')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Fehlgeschlagene Eingabe verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !!document.querySelector('.quality-element-types__list')`, 'Rückweg zur Profildetailseite')
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return '409 NAME_TAKEN, Eingabe und Fokus geprüft; anna endet auf Kategorie Sanitär in Klinik Nord'
  })

  // US-3.5 folgt auf US-3.4 und endet wie dessen Folgeschritt: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  await step('US-3.5 Matrix im Hilfsmandanten vorbereiten', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen Hilfsmandanten für US-3.5')
    S.profileHelperClientName  = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const category = `Matrix ${suffix}`
    const checkType = `Sauberkeit ${suffix}`
    const qualityType = `Krümelfrei ${suffix}`
    S.matrixCategoryName  = category
    S.matrixCheckTypeName  = checkType
    S.matrixQualityTypeName  = qualityType
    const base = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}`
    const profileListPath = `${base}/profiles`
    const profilePath = `${base}/profiles/${encodeURIComponent(K.profileName )}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const send=async(path,body)=>{const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const value=await response.json().catch(()=>({}));return {status:response.status,code:value.code}}
      const profile=await send(${JSON.stringify(profileListPath)},{name:${JSON.stringify(K.profileName )}})
      const category=await send(${JSON.stringify(`${base}/categories`)},{name:${JSON.stringify(category)}})
      const type=await send(${JSON.stringify(`${base}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'Stück'})
      const assignment=await send(${JSON.stringify(`${base}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const quality=await send(${JSON.stringify(`${profilePath}/quality-element-types`)},{name:${JSON.stringify(qualityType)}})
      return {profile,category,type,assignment,quality}
    })()`)
    await require(result.profile.status === 201 || (result.profile.status === 409 && result.profile.code === 'PROFILE_ALREADY_EXISTS'), `Prüfprofil für US-3.5 konnte nicht angelegt werden: ${result.profile.status} ${result.profile.code ?? ''}`)
    await require(result.category.status === 201, `Kategorie für Matrix konnte nicht angelegt werden: ${result.category.status} ${result.category.code ?? ''}`)
    await require(result.type.status === 201, `Prüfmerkmaltyp für Matrix konnte nicht angelegt werden: ${result.type.status} ${result.type.code ?? ''}`)
    await require(result.assignment.status === 201, `Zuordnung für Matrix konnte nicht angelegt werden: ${result.assignment.status} ${result.assignment.code ?? ''}`)
    await require(result.quality.status === 201 || (result.quality.status === 409 && result.quality.code === 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'), `Qualitätsmerkmaltyp für Matrix ist nicht verfügbar: ${result.quality.status} ${result.quality.code ?? ''}`)
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}?tab=quality-elements`)
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(`${category}, ${checkType}, ${qualityType}`)})`, 'Konkretes Matrix-Kontrollkästchen nach direkter Navigation')
    return 'Eigene Kategorie, Prüfmerkmaltyp, Zuordnung und Qualitätsmerkmaltyp vorhanden; anna auf Matrix-Tab'
  })

  await step('US-3.5 Tabs und Zähler', async () => {
    await require(await evaluate(`new URLSearchParams(location.search).get('tab')==='quality-elements'`), 'Matrix-Tab steht nicht in der Adresse')
    await require(await evaluate(`document.querySelector('[role=tab][aria-selected=true]')?.textContent.trim().startsWith('Qualitätsmerkmale (')`), 'Matrix-Tab ist nicht ausgewählt oder trägt keinen Zähler')
    await require(await evaluate(`!!document.querySelector('[role=tabpanel][aria-labelledby="profile-tab-elements"]') && ![...document.querySelectorAll('[role=tabpanel][aria-labelledby="profile-tab-elements"] h1,[role=tabpanel][aria-labelledby="profile-tab-elements"] h2')].some(h=>h.textContent.trim()==='Qualitätsmerkmale')`), 'Matrix-Panel ist nicht benannt oder wiederholt den Tabnamen')
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}?tab=quality-elements`)
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')?.startsWith('Matrix '))`, 'Matrix-Tab nach erneutem Laden konkret sichtbar')
    return 'URL stellt den Tab wieder her; Panel ist über aria-labelledby benannt'
  })

  await step('US-3.5 Qualitätsmerkmal setzen: Fokus und POST', async () => {
    const label = `${S.matrixCategoryName }, ${S.matrixCheckTypeName }, ${S.matrixQualityTypeName }`
    const expression = `document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(label)})+']')`
    const before = qualityElementCreateRequests.length
    const countBefore = await evaluate(`fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}/quality-elements`)},{cache:'no-store'}).then(r=>r.json()).then(m=>m.categories.reduce((n,c)=>n+c.rows.reduce((sum,row)=>sum+row.selected.length,0),0))`)
    await click(expression, 'Qualitätsmerkmal setzen')
    await waitExpression(`${expression}?.checked && document.activeElement===${expression} && [...document.querySelectorAll('[role=tab]')].find(t=>t.textContent.startsWith('Qualitätsmerkmale'))?.textContent.trim().endsWith(${JSON.stringify(`(${countBefore + 1})`)})`, 'Gesetzte Zelle, Fokus und aktualisierter Zähler')
    await require(qualityElementCreateRequests.length === before + 1, `Setzen muss genau einen POST ergeben, erhielt ${qualityElementCreateRequests.length - before}`)
    return 'Ein POST; fokussierte Checkbox gesetzt und Zähler aktualisiert'
  })

  await step('US-3.5 Qualitätsmerkmal persistiert nach Neuladen', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}?tab=quality-elements`
    const label = `${S.matrixCategoryName }, ${S.matrixCheckTypeName }, ${S.matrixQualityTypeName }`
    await navigateDirect(`${baseUrl}${detailPath}`)
    const expression = `document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(label)})+']')`
    await waitExpression(`${expression}?.checked`, 'Gesetzte Zelle nach Neuladen')
    await evaluate(`${expression}.focus()`)
    await pressKey(' ', 'Space', 32)
    await waitExpression(`!${expression}?.checked && document.activeElement===${expression}`, 'Leertaste entfernt Zelle und Fokus bleibt')
    return 'Neuladen zeigt Persistenz; Leertaste entfernt die Zelle mit Fokus'
  })

  await step('US-3.5 Konflikt 409 aktualisiert Matrix', async () => {
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const qualityType = `Konflikt ${suffix}`
    const category = S.matrixCategoryName 
    const row = S.matrixCheckTypeName 
    const base = `/api/clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}`
    const detailPath = `/my-clients/${encodeURIComponent(S.profileHelperClientName )}/profiles/${encodeURIComponent(K.profileName )}?tab=quality-elements`
    await navigateDirect(`${baseUrl}${detailPath}`)
    const sessionToken = await evaluate(`fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()).then(s=>s.csrfToken)`)
    const typePath = `${base}/quality-element-types`
    const typeCreated = await evaluate(`(async()=>{const response=await fetch(${JSON.stringify(typePath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':${JSON.stringify(sessionToken)}},body:JSON.stringify({name:${JSON.stringify(qualityType)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));return {status:response.status,code:body.code}})()`)
    await require(typeCreated.status === 201, `Konflikt-Typ konnte nicht angelegt werden: ${typeCreated.status} ${typeCreated.code ?? ''}`)
    const label = `${category}, ${row}, ${qualityType}`
    const expression = `document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(label)})+']')`
    await waitExpression(`!!${expression} && !${expression}.checked`, 'Konfliktzelle mit veraltetem UI-Zustand')
    const created = await evaluate(`(async()=>{const response=await fetch(${JSON.stringify(`${base}/quality-elements`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':${JSON.stringify(sessionToken)}},body:JSON.stringify({category:${JSON.stringify(category)},checkElementType:${JSON.stringify(row)},qualityElementType:${JSON.stringify(qualityType)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));return {status:response.status,code:body.code}})()`)
    await require(created.status === 201, `Zelle für Konflikt konnte nicht zwischenzeitlich gesetzt werden: ${created.status} ${created.code ?? ''}`)
    await click(expression, 'Zelle mit zwischenzeitlich gesetztem Eintrag aktivieren')
    await waitExpression(`document.querySelector('[role=alert]')?.textContent.trim()==='Dieses Qualitätsmerkmal war bereits gesetzt. Die Matrix wurde aktualisiert.' && ${expression}?.checked && document.activeElement===${expression}`, '409-Hinweis, Matrix-Neuladen und Fokus')
    return '409 vorab über API erzeugt; UI meldet Konflikt, lädt gesetzt neu und behält Fokus'
  })

  await step('US-3.5 Matrix bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320 && document.documentElement.scrollWidth<=320 && document.querySelectorAll('.quality-matrix__table input[type=checkbox]').length>0 && [...document.querySelectorAll('.quality-matrix__table tbody td')].every(td=>getComputedStyle(td.querySelector('.quality-matrix__mobile-name')).display!=='none')`, 'Matrix-Zeilen als Gruppen bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Sichtbare Zelllabels und Funktionen bei 320 px ohne Seitenscroll; anna zurück auf Kategorie Sanitär'
  })
}

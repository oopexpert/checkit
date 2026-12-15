import { PROFILE_DEZIMAL } from '../dataset.mjs'

// US-3.11 Dezimal-Standardmenge (Datenabschnitt, Phase 3; Aufruf: --only "US-3.11 " --login anna).
// Ersetzt den Altlauf-Schritt "US-3.11 Dezimal-Standardmenge" (e3-matrix-nachlauf.mjs). Nutzt nur die Datenbasis
// (Mandant "Profile Dezimal", scripts/smoke/dataset/profilkette.mjs: anna Managerin, Kategorie mit zwei Prüfmerkmaltypen
// (m² und Stück), Prüfobjekt A ohne Prüfmerkmale, Prüfobjekt B mit Prüfmerkmal "Dezimaltyp" und Standardmenge 12,5) und legt
// nichts per fetch an. Das Konto stellt prepareDataSection her (DATA_SECTIONS: anna, Gruppe rollen-anna); die Schritte melden
// NICHT selbst um.
// Je Interaktion ein eigenes Objekt:
//   Prüfobjekt B, nur lesend/ablehnend: Punkt als Trennzeichen abgelehnt (Schritt 1), Vorbelegung 12,5 im Ändern-Formular (Schritt 4)
//   Prüfobjekt A, VERBRAUCHT: 12,5 anlegen (Schritt 2) und Anzeige nach Neuladen (Schritt 3, setzt Schritt 2 voraus)
//   Prüfobjekt B, VERBRAUCHT: Ändern auf 7,125 (Schritt 5, letzter Schritt)
// Wiederholung nur nach frischer Basis (scripts\dev\db-up.ps1 -Fresh -Name basis, dann scripts\dev\backend-up.ps1).
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, fill, click, clickText, pressKey, settle, checkElementCreateRequests } = ctx

  const { name: clientName, typeFirst, typeSecond, unitCreate, unitChange, presetQuantity } = PROFILE_DEZIMAL
  const unitPath = (unit) => `/my-clients/${encodeURIComponent(clientName)}/units-under-test/${encodeURIComponent(unit)}`
  const listItem = (type, quantity) => `[...document.querySelectorAll('.check-elements__list li')].find(item=>item.textContent.includes(${JSON.stringify(type)})&&item.textContent.includes(${JSON.stringify(`Standardmenge ${quantity}`)}))`
  const countHeading = (count) => `document.querySelector('.check-elements h2')?.textContent.trim()==='Prüfmerkmale (${count})'`
  const quantityInput = '#check-element-default-quantity'
  const dotMessage = 'Geben Sie die Standardmenge als Zahl mit Komma an, zum Beispiel 12,5.'
  const changeTrigger = `button[aria-label=${JSON.stringify(`Standardmenge von ‚${typeFirst}‘ ändern`)}]`

  // Öffnet das Prüfobjekt per Direktnavigation und wartet auf das konkrete Formular mit dem erwarteten Zähler.
  const openUnit = async (unit, count, label) => {
    await navigateDirect(`${baseUrl}${unitPath(unit)}`)
    await waitExpression(`location.pathname===${JSON.stringify(unitPath(unit))}&&${countHeading(count)}&&!!document.querySelector('[role=combobox]')&&!!document.querySelector(${JSON.stringify(quantityInput)})`, label)
    // Netzwerkruhe abwarten: Die Typauswahl lädt ihre Optionen und setzt sich danach noch einmal zurück; Eingaben in diesem
    // Fenster gehen verloren (Beleg: Auswahl blieb leer, Meldung "Wählen Sie einen Prüfmerkmaltyp.").
    await settle(400, 4000)
  }
  const selectType = async (name, description) => {
    await fill('[role=combobox]', name)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some(option=>option.textContent.trim().startsWith(${JSON.stringify(`${name} (`)}))`, `${description}: Auswahloption`)
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await waitExpression(`document.querySelector('[role=combobox]')?.value.startsWith(${JSON.stringify(`${name} (`)})`, `${description}: Auswahl übernommen`)
  }

  // Fehlerpfad zuerst und auf Prüfobjekt B: ändert nichts, bildet mit den Folgeschritten keine Kette.
  await step('US-3.11 Dezimal Punkt als Trennzeichen abgelehnt', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await openUnit(unitChange, 1, `Prüfobjekt ${unitChange} mit einem Prüfmerkmal nach Direktnavigation`)
    await selectType(typeSecond, 'Zweiter Dezimaltyp auswählen')
    const before = checkElementCreateRequests.length
    await fill(quantityInput, '12.5')
    await click(`document.querySelector('button[type=submit]')`, 'Punkt als Dezimaltrennzeichen ablehnen')
    await waitExpression(`document.querySelector('#check-element-default-quantity-error')?.textContent.trim()===${JSON.stringify(dotMessage)}&&document.activeElement===document.querySelector(${JSON.stringify(quantityInput)})`, 'Formatfehler und Fokus am Standardmengenfeld')
    await require(await evaluate(`document.querySelector(${JSON.stringify(quantityInput)}).value==='12.5'`), 'Ungültige Eingabe blieb nicht erhalten')
    await require(checkElementCreateRequests.length === before, 'Formatfehler hat eine Anfrage gesendet')
    await require(await evaluate(countHeading(1)), 'Anzahl der Prüfmerkmale nach Fehlerpfad stimmt nicht')
    return `Punkt „12.5“ ohne Request abgelehnt (Meldung, Fokus am Feld, Eingabe bleibt), ${unitChange} behält 1 Prüfmerkmal`
  })

  await step('US-3.11 Dezimal 12,5 anlegen als JSON-Zahl', async () => {
    await openUnit(unitCreate, 0, `Prüfobjekt ${unitCreate} ohne Prüfmerkmal nach Direktnavigation`)
    await selectType(typeFirst, 'Dezimaltyp auswählen')
    const before = checkElementCreateRequests.length
    await fill(quantityInput, '12,5')
    await click(`document.querySelector('button[type=submit]')`, 'Dezimalwert anlegen')
    await waitExpression(`!!(${listItem(typeFirst, '12,5')})&&${countHeading(1)}`, 'Anzeige der angelegten Standardmenge 12,5')
    await require(checkElementCreateRequests.length === before + 1, `Anlegen muss genau eine Anfrage erzeugen, erhalten ${checkElementCreateRequests.length - before}`)
    const request = checkElementCreateRequests.at(-1)
    await require(request?.postData && JSON.parse(request.postData).defaultQuantity === 12.5, `Anfrage enthält nicht den JSON-Dezimalwert 12.5: ${request?.postData}`)
    return `„12,5“ angelegt: ein Request mit JSON-Zahl 12.5, Anzeige „Standardmenge 12,5“, 1 Prüfmerkmal in ${unitCreate} (verbraucht ${unitCreate})`
  })

  // Setzt Schritt 2 voraus (gleiches Prüfobjekt): belegt, dass 12,5 gespeichert und nicht nur lokal angezeigt wurde.
  await step('US-3.11 Dezimal 12,5 nach Neuladen angezeigt', async () => {
    await navigateDirect(`${baseUrl}${unitPath(unitCreate)}`)
    await waitExpression(`location.pathname===${JSON.stringify(unitPath(unitCreate))}&&!!(${listItem(typeFirst, '12,5')})&&${countHeading(1)}`, 'Neugeladene Standardmenge 12,5')
    return `Standardmenge „12,5“ bleibt nach Neuladen von ${unitCreate} erhalten`
  })

  await step('US-3.11 Dezimal Vorbelegung im Ändern-Formular', async () => {
    await navigateDirect(`${baseUrl}${unitPath(unitChange)}`)
    await waitExpression(`location.pathname===${JSON.stringify(unitPath(unitChange))}&&!!(${listItem(typeFirst, String(presetQuantity).replace('.', ','))})&&!!document.querySelector(${JSON.stringify(changeTrigger)})`, `Vorbelegte Standardmenge von ${unitChange} nach Direktnavigation`)
    await click(`document.querySelector(${JSON.stringify(changeTrigger)})`, 'Dezimalwert ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')&&document.querySelector('#check-element-edit-default-quantity').value==='12,5'`, 'Vorbelegtes Komma im Ändern-Formular')
    return `Ändern-Formular ist mit „12,5“ (Komma) vorbelegt; nichts gespeichert`
  })

  await step('US-3.11 Dezimal ändern auf 7,125', async () => {
    await navigateDirect(`${baseUrl}${unitPath(unitChange)}`)
    await waitExpression(`location.pathname===${JSON.stringify(unitPath(unitChange))}&&!!(${listItem(typeFirst, '12,5')})&&!!document.querySelector(${JSON.stringify(changeTrigger)})`, `Prüfobjekt ${unitChange} vor dem Ändern`)
    await click(`document.querySelector(${JSON.stringify(changeTrigger)})`, 'Dezimalwert zum Ändern öffnen')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')&&document.querySelector('#check-element-edit-default-quantity').value==='12,5'`, 'Ändern-Formular mit 12,5 vorbelegt')
    await fill('#check-element-edit-default-quantity', '7,125')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`!!(${listItem(typeFirst, '7,125')})`, 'Geänderte Standardmenge 7,125')
    await require(await evaluate(countHeading(1)), 'Anzahl der Prüfmerkmale nach dem Ändern stimmt nicht')
    return `Standardmenge auf „7,125“ geändert und angezeigt, 1 Prüfmerkmal (verbraucht ${unitChange})`
  })

  // Position: Phase 3 nach "US-3.6 " (e3-profilsperre) und vor "Rollen anna " (e3-rollen): gleiche Gruppe rollen-anna, keine Neuanmeldung.
  // Folgezustand: anna angemeldet auf dem Prüfobjekt "Dezimalraum B" von "Profile Dezimal"; "Dezimalraum A" und "Dezimalraum B"
  // sind verbraucht (Frische Basis vor einem Wiederholungslauf). Der nächste Abschnitt (Rollen anna) navigiert selbst.
}

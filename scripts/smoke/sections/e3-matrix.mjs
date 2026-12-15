import { PROFILE_MATRIX } from '../dataset.mjs'

// US-3.5 Matrix der Qualitätsmerkmale (Datenabschnitt, Phase 3; Aufruf: --only "US-3.5 " --login anna).
// Ersetzt die sechs Altlauf-Schritte "US-3.5 ..." (e3-profile-1-5.mjs), die im Hilfsmandanten Profil, Kategorie, Prüfmerkmaltyp,
// Zuordnung und Qualitätsmerkmaltyp per fetch anlegten. Nutzt nur die Datenbasis (Mandant "Profile Matrix",
// scripts/smoke/dataset/profilmatrix.mjs: anna Managerin, Kategorie "Matrix" mit Prüfmerkmaltyp "Sauberkeit"; Profil "Matrix Setzen"
// mit den Typen "Krümelfrei" (Zelle gesetzt) und "Staubfrei" (Zelle frei); Profil "Matrix Konflikt" mit dem Typ "Konflikt" ohne Zelle).
// Das Konto stellt prepareDataSection her (DATA_SECTIONS: anna, Gruppe rollen-anna); die Schritte melden NICHT selbst um.
// Einzige Schreibaktion außerhalb der Oberfläche: das bewusste 409-Rennen in Schritt 2 (Zelle per fetch setzen, nachdem die Seite
// geladen ist).
// Zwei Schritte, zwei Navigationen plus ein Neuladen (der Altlauf hatte sechs Schritte, fünf Navigationen und fünf fetch-Anlagen):
//   1 Tabs, Zähler, Setzen, Persistenz, 320 px   "Matrix Setzen": setzt "Staubfrei" und entfernt sie wieder (Ausgangszustand)
//   2 Konflikt 409                                "Matrix Konflikt": VERBRAUCHT (die Zelle ist danach gesetzt)
// Wiederholung: Schritt 1 ist ohne frische Basis wiederholbar, Schritt 2 nicht (sonst ist die Zelle schon gesetzt und der Schritt
// wartet vergeblich auf eine freie Zelle): scripts\dev\db-up.ps1 -Fresh -Name basis, dann scripts\dev\backend-up.ps1.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, send, pressKey, restoreWindowViewport, qualityElementCreateRequests } = ctx

  const { name: clientName, category, checkType, profileSet, qualityPreset, qualityClick, profileConflict, qualityConflict } = PROFILE_MATRIX
  const detailPath = (profile) => `/my-clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profile)}`
  const matrixUrl = (profile) => `${baseUrl}${detailPath(profile)}?tab=quality-elements`
  const cell = (quality) => `document.querySelector(${JSON.stringify(`input[type=checkbox][aria-label=${JSON.stringify(`${category}, ${checkType}, ${quality}`)}]`)})`
  // Zähler im Tab "Qualitätsmerkmale (n)" (der Tab ist ausgewählt, solange die Matrix angezeigt wird)
  const tabCount = `Number(document.querySelector('[role=tab][aria-selected=true]')?.textContent.match(/[0-9]+/)?.[0])`

  await step('US-3.5 Matrix Tabs, Zähler, Setzen und Persistenz', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await navigateDirect(matrixUrl(profileSet))
    await waitExpression(`location.pathname===${JSON.stringify(detailPath(profileSet))}&&!!${cell(qualityPreset)}&&!!${cell(qualityClick)}`, `Konkrete Zellen der Matrix von ${profileSet} nach Direktnavigation`)

    // Tabs und Zähler
    await require(await evaluate(`new URLSearchParams(location.search).get('tab')==='quality-elements'`), 'Matrix-Tab steht nicht in der Adresse')
    await require(await evaluate(`document.querySelector('[role=tab][aria-selected=true]')?.textContent.trim().startsWith('Qualitätsmerkmale (')`), 'Matrix-Tab ist nicht ausgewählt oder trägt keinen Zähler')
    await require(await evaluate(`!!document.querySelector('[role=tabpanel][aria-labelledby="profile-tab-elements"]') && ![...document.querySelectorAll('[role=tabpanel][aria-labelledby="profile-tab-elements"] h1,[role=tabpanel][aria-labelledby="profile-tab-elements"] h2')].some(h=>h.textContent.trim()==='Qualitätsmerkmale')`), 'Matrix-Panel ist nicht benannt oder wiederholt den Tabnamen')
    const countBefore = await evaluate(tabCount)
    await require(countBefore === 1, `Der Tab muss vor dem Setzen genau eine gesetzte Zelle (${qualityPreset}) zählen, zählt ${countBefore}`)
    await require(await evaluate(`${cell(qualityPreset)}.checked&&!${cell(qualityClick)}.checked`), `${qualityPreset} muss gesetzt und ${qualityClick} frei sein`)

    // Setzen: Fokus, genau ein POST, Zähler
    const before = qualityElementCreateRequests.length
    await click(cell(qualityClick), `US-3.5 Qualitätsmerkmal ${qualityClick} setzen`)
    await waitExpression(`${cell(qualityClick)}?.checked&&document.activeElement===${cell(qualityClick)}&&${tabCount}===${countBefore + 1}`, 'Gesetzte Zelle, Fokus und aktualisierter Zähler')
    await require(qualityElementCreateRequests.length === before + 1, `Setzen muss genau einen POST ergeben, erhielt ${qualityElementCreateRequests.length - before}`)

    // Persistenz nach Neuladen, Entfernen per Leertaste
    await navigateDirect(matrixUrl(profileSet))
    await waitExpression(`${cell(qualityClick)}?.checked&&${cell(qualityPreset)}?.checked`, 'Gesetzte Zellen nach Neuladen')
    await waitExpression(`${tabCount}===${countBefore + 1}&&document.querySelector('[role=tab][aria-selected=true]')?.textContent.trim().startsWith('Qualitätsmerkmale (')`, 'Nach dem Neuladen stellt die Adresse den Matrix-Tab mit dem gesetzten Zähler wieder her')
    await evaluate(`${cell(qualityClick)}.focus()`)
    await pressKey(' ', 'Space', 32)
    await waitExpression(`!${cell(qualityClick)}?.checked&&document.activeElement===${cell(qualityClick)}`, 'Leertaste entfernt die Zelle und der Fokus bleibt')

    // 320 px
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelectorAll('.quality-matrix__table input[type=checkbox]').length>0&&[...document.querySelectorAll('.quality-matrix__table tbody td')].every(td=>getComputedStyle(td.querySelector('.quality-matrix__mobile-name')).display!=='none')`, 'Matrix-Zeilen als Gruppen bei 320 px ohne Seitenscroll')
    } finally { await restoreWindowViewport() }
    return `${profileSet}: Tab in der Adresse, Panel benannt, Zähler ${countBefore} -> ${countBefore + 1}, ${qualityClick} per Klick gesetzt (ein POST, Fokus), nach Neuladen gesetzt, per Leertaste entfernt, 320 px ohne Seitenscroll`
  })

  await step('US-3.5 Matrix Konflikt 409 aktualisiert die Matrix', async () => {
    await navigateDirect(matrixUrl(profileConflict))
    await waitExpression(`location.pathname===${JSON.stringify(detailPath(profileConflict))}&&!!${cell(qualityConflict)}&&!${cell(qualityConflict)}.checked`, `Konfliktzelle von ${profileConflict} mit veraltetem UI-Zustand (frei)`)
    // Bewusste Schreibaktion: die Zelle wird gesetzt, während die Seite sie noch als frei zeigt.
    const created = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profileConflict)}/quality-elements`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({category:${JSON.stringify(category)},checkElementType:${JSON.stringify(checkType)},qualityElementType:${JSON.stringify(qualityConflict)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));return {status:response.status,code:body.code}})()`)
    await require(created.status === 201, `Zelle für den Konflikt konnte nicht zwischenzeitlich gesetzt werden: ${created.status} ${created.code ?? ''}`)
    await click(cell(qualityConflict), 'US-3.5 Zelle mit zwischenzeitlich gesetztem Eintrag aktivieren')
    await waitExpression(`document.querySelector('[role=alert]')?.textContent.trim()==='Dieses Qualitätsmerkmal war bereits gesetzt. Die Matrix wurde aktualisiert.'&&${cell(qualityConflict)}?.checked&&document.activeElement===${cell(qualityConflict)}`, '409-Hinweis, Matrix-Neuladen und Fokus')
    return `${profileConflict}: Zelle ${qualityConflict} vorab per API gesetzt (verbraucht); 409 meldet den Konflikt, lädt die Matrix gesetzt neu und behält den Fokus`
  })

  // Position: Phase 3 nach "US-3.7 " (e3-vorschau) und vor "Rollen anna " (e3-rollen): gleiche Gruppe rollen-anna, keine Neuanmeldung.
  // Folgezustand: anna angemeldet auf der Matrix von "Matrix Konflikt" in "Profile Matrix" (Tab Qualitätsmerkmale); die Zelle
  // "Konflikt" ist verbraucht. Der nächste Abschnitt (Rollen anna) navigiert selbst.
}

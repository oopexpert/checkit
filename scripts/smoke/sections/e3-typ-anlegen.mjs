import { PROFILE_DETAIL } from '../dataset.mjs'

// US-3.3 Prüfprofil-Detailseite und Qualitätsmerkmaltyp anlegen (Datenabschnitt, Phase 3; Aufruf: --only "US-3.3 " --login anna).
// Ersetzt die sechs Altlauf-Schritte "US-3.3 ..." (e3-profile-1-5.mjs), die im Hilfsmandanten ein Profil per fetch anlegten und
// über den angelegten Typ des Vorgängers verkettet waren (Doppelter Name, leerer Name und 320 px nutzten den Typ aus "anlegen").
// Nutzt nur die Datenbasis (Mandant "Profile Detail", scripts/smoke/dataset/profilmatrix.mjs: anna Managerin; Profil "Öl & Wasser"
// mit dem Typ "Krümelfrei"; Profil "Anlegeprofil" ohne Typen) und legt nichts per fetch an. Das Konto stellt prepareDataSection her
// (DATA_SECTIONS: anna, Gruppe rollen-anna); die Schritte melden NICHT selbst um.
// Zwei Schritte, zwei Navigationen (der Altlauf hatte sechs Schritte, drei Navigationen und eine fetch-Anlage):
//   1 Detailseite, Duplikat, leerer Name, 320 px  "Öl & Wasser": nichts verbraucht (beide Fehlerpfade scheitern, es entsteht nichts)
//   2 Qualitätsmerkmaltyp anlegen                  "Anlegeprofil": VERBRAUCHT den Zähler 0 -> 1 (danach hat das Profil einen Typ)
// Der Zähler "(1)" setzt ein Profil ohne Typen voraus; deshalb hat der Anlegeschritt sein eigenes Profil, und der Duplikatvergleich
// ("KRÜMELFREI" gegen "Krümelfrei") steht schon in "Öl & Wasser". Wiederholung von Schritt 2 nur nach frischer Basis
// (scripts\dev\db-up.ps1 -Fresh -Name basis, dann scripts\dev\backend-up.ps1), sonst zählt "Anlegeprofil" schon 1.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, fill, click, clickFirstLine, send, restoreWindowViewport, qualityElementTypeCreateRequests } = ctx

  const { name: clientName, profileLink, existingType, duplicateAttempt, profileCreate, newType } = PROFILE_DETAIL
  const listPath = `/my-clients/${encodeURIComponent(clientName)}/profiles`
  const detailPath = (profile) => `${listPath}/${encodeURIComponent(profile)}`
  const nameInput = `document.querySelector('#quality-element-type-name')`
  const typesTab = `document.querySelector('#profile-tab-types')?.textContent.trim()`

  await step('US-3.3 Detailseite über Namenslink, doppelter und leerer Name, 320 px', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    const profileAnchor = `[...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(profileLink)})`
    await waitExpression(`!!${profileAnchor}`, 'Namenslink zum Prüfprofil')
    await clickFirstLine(profileAnchor, 'US-3.3 Prüfprofildetail über Namenslink öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(detailPath(profileLink))}&&document.querySelector('h1')?.textContent.trim()===${JSON.stringify(`Prüfprofil ‚${profileLink}‘`)}&&document.activeElement===document.querySelector('h1')&&!![...document.querySelectorAll('a')].find((link)=>link.textContent.trim()==='Umbenennen')`, 'Detailüberschrift, konkrete Umbenennen-Aktion und Fokus')
    await waitExpression(`!!${nameInput}&&${typesTab}==='Qualitätsmerkmaltypen (1)'`, 'Typformular und Zähler der Datenbasis (ein Typ)')
    const currentPath = await evaluate('location.pathname')

    // Doppelter Name: gleicher Typname in anderer Schreibweise
    await fill('#quality-element-type-name', duplicateAttempt)
    await click(`document.querySelector('button[type=submit]')`, 'US-3.3 doppelten Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-name-error')?.textContent.trim()==='Dieser Name ist bereits vergeben.'&&document.activeElement===${nameInput}`, 'NAME_TAKEN am Feld und Feldfokus')
    await require(await evaluate(`${nameInput}.value===${JSON.stringify(duplicateAttempt)}`), 'Eingabe beim Duplikatfehler nicht erhalten')
    await require(await evaluate(`location.pathname===${JSON.stringify(currentPath)}`), 'Duplikatfehler darf Adresse nicht ändern')

    // Leerer Name
    await fill('#quality-element-type-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'US-3.3 leeren Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-name-error')?.textContent.trim()==='Namen eingeben.'&&document.activeElement===${nameInput}`, 'NAME_REQUIRED am Feld und Feldfokus')

    // 320 px
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!${nameInput}&&!!document.querySelector('.quality-element-types__list')`, 'Alle Funktionen bei 320 px ohne Seitenscroll')
    } finally { await restoreWindowViewport() }
    return `${profileLink}: Namenslink, URL-kodierte Adresse, h1 mit Fokus, Zähler (1); Duplikat „${duplicateAttempt}“ = NAME_TAKEN mit Eingabe und Fokus; leerer Name = Pflichtfehler; 320 px ohne Seitenscroll (nichts verbraucht)`
  })

  await step('US-3.3 Qualitätsmerkmaltyp anlegen', async () => {
    await navigateDirect(`${baseUrl}${detailPath(profileCreate)}`)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath(profileCreate))}&&!!${nameInput}&&${typesTab}==='Qualitätsmerkmaltypen (0)'`, `Formular für Qualitätsmerkmaltyp und Zähler 0 von ${profileCreate}`)
    await fill('#quality-element-type-name', newType)
    const before = qualityElementTypeCreateRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'US-3.3 Qualitätsmerkmaltyp anlegen')
    await waitExpression(`!![...document.querySelectorAll('.quality-element-types__list li')].find((item)=>item.textContent.includes(${JSON.stringify(newType)})&&item.textContent.includes('Neu angelegt'))&&document.activeElement===${nameInput}&&${nameInput}.value===''`, 'Neu angelegter Typ, Marker, leeres Formular und Feldfokus')
    await waitExpression(`${typesTab}==='Qualitätsmerkmaltypen (1)'`, 'Zähler nennt einen Qualitätsmerkmaltyp')
    await require(qualityElementTypeCreateRequests.length === before + 1, `Anlegen muss genau einen POST ergeben, erhielt ${qualityElementTypeCreateRequests.length - before}`)
    return `${profileCreate}: „${newType}“ angelegt (verbraucht den Zähler 0 -> 1): ein POST, Neu-Marker, Zähler (1), leeres fokussiertes Feld`
  })

  // Position: Phase 3 nach "US-3.4 " (e3-typ-umbenennen) und vor "Rollen anna " (e3-rollen): gleiche Gruppe rollen-anna, keine
  // Neuanmeldung. Folgezustand: anna angemeldet auf der Detailseite von "Anlegeprofil" in "Profile Detail"; "Anlegeprofil" hat
  // jetzt den Typ "Staubfrei". Der nächste Abschnitt navigiert selbst.
}

import { PROFILE_VORSCHAU } from '../dataset.mjs'

// US-3.7 Notwendige Bewertungen (Datenabschnitt, Phase 3; Aufruf: --only "US-3.7 " --login anna).
// Ersetzt den Altlauf-Schritt "US-3.7 Notwendige Bewertungen vorbereiten" (e3-rest-nachlauf.mjs). Nutzt nur die Datenbasis
// (Mandant "Profile Vorschau", scripts/smoke/dataset/profilkette.mjs: anna Managerin, eine Kategorie mit einem Prüfmerkmaltyp, zwei
// Prüfobjekte "WC" und "Waschbecken" ohne Prüfmerkmale, Profile "Vorschau Leer" und "Vorschau Klick" je ohne Zellen) und legt
// nichts per fetch an. Das Konto stellt prepareDataSection her (DATA_SECTIONS: anna, Gruppe rollen-anna); die Schritte melden
// NICHT selbst um.
// Zwei Schritte, zwei Navigationen (der Altschritt hatte drei plus Aufbau per fetch): verschiedene Profile, daher keine Kette.
//   1 Leerzustand        "Vorschau Leer": nur lesend
//   2 Zellen und Vorschau "Vorschau Klick": VERBRAUCHT (zwei Zellen werden per Mausklick gesetzt)
// Das Profil "Vorschau Voll" (vier Zellen) braucht dieser Abschnitt nicht: nach den Klicks zeigt "Vorschau Klick" denselben
// Zustand (4 Bewertungen für 2 Prüfobjekte, 320 px). Wiederholung nur nach frischer Basis (scripts\dev\db-up.ps1 -Fresh -Name basis,
// dann scripts\dev\backend-up.ps1), sonst sind die Zellen von "Vorschau Klick" schon gesetzt.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, send, restoreWindowViewport } = ctx

  const { name: clientName, category, checkType, qualityTypes, unitFirst, unitSecond, profileEmpty, profileClick } = PROFILE_VORSCHAU
  const detailPath = (profile) => `/my-clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profile)}`
  const cell = (quality) => `input[type=checkbox][aria-label=${JSON.stringify(`${category}, ${checkType}, ${quality}`)}]`
  const emptyText = 'Dieses Prüfprofil verlangt noch keine Bewertungen.'

  await step('US-3.7 Notwendige Bewertungen Leerzustand', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await navigateDirect(`${baseUrl}${detailPath(profileEmpty)}?tab=required-ratings`)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath(profileEmpty))}&&document.querySelector('[role=tab][aria-selected=true]')?.textContent.trim()==='Notwendige Bewertungen'&&!!document.querySelector('.required-ratings__uncovered')&&document.querySelector('.required-ratings')?.innerText.includes(${JSON.stringify(emptyText)})`, `Konkreter Leerzustand von ${profileEmpty}`)
    await require(await evaluate(`new URLSearchParams(location.search).get('tab')==='required-ratings'`), 'Notwendige Bewertungen stehen nicht in der Adresse')
    await require(await evaluate(`document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(unitFirst)})&&document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(unitSecond)})`), 'Beide Prüfobjekte ohne Qualitätsmerkmal werden nicht als nicht abgedeckt angezeigt')
    return `${profileEmpty}: Leerzustand „${emptyText}“, Tab in der Adresse, ${unitFirst} und ${unitSecond} nicht abgedeckt`
  })

  await step('US-3.7 Notwendige Bewertungen nach Zellen', async () => {
    await navigateDirect(`${baseUrl}${detailPath(profileClick)}?tab=quality-elements`)
    const cellsPresent = qualityTypes.map((quality) => `!!document.querySelector(${JSON.stringify(cell(quality))})`).join('&&')
    await waitExpression(`location.pathname===${JSON.stringify(detailPath(profileClick))}&&${cellsPresent}`, `Konkrete Zellen der Matrix von ${profileClick} nach Direktnavigation`)
    for (const quality of qualityTypes) {
      await click(`document.querySelector(${JSON.stringify(cell(quality))})`, `US-3.7 Zelle ${quality} in der Matrix setzen`)
      await waitExpression(`document.querySelector(${JSON.stringify(cell(quality))})?.checked`, `Matrixzelle ${quality} gesetzt`)
    }
    await click('document.querySelector("#profile-tab-required-ratings")', 'US-3.7 Tab Notwendige Bewertungen öffnen')
    await waitExpression(`new URLSearchParams(location.search).get('tab')==='required-ratings'&&document.querySelector('.required-ratings__summary')?.textContent.trim()==='4 notwendige Bewertungen für 2 Prüfobjekte'&&document.querySelector('.required-ratings__covered')?.textContent.trim()==='Alle Prüfobjekte sind abgedeckt.'`, 'Tabwechsel lädt alle vier Bewertungen für beide Prüfobjekte und bestätigt Abdeckung')
    await require(await evaluate(`!document.documentElement.scrollWidth||document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Vorschau erzeugt horizontales Seitenscrollen')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelector('.required-ratings__summary')?.textContent.includes('4 notwendige Bewertungen')&&document.querySelectorAll('.required-ratings__group').length===2&&document.querySelector('.required-ratings__group li')?.textContent.includes(${JSON.stringify(qualityTypes[1])})`, 'Vorschau bei 320 px vollständig und ohne horizontales Scrollen')
    } finally { await restoreWindowViewport() }
    return `${profileClick}: zwei Zellen per Klick gesetzt, Vorschau „4 notwendige Bewertungen für 2 Prüfobjekte“ mit Abdeckung, 320 px ohne Seitenscroll (verbraucht ${profileClick})`
  })

  // Position: Phase 3 nach "US-3.8 " (e3-qualitaetstyp-loeschen) und vor "Rollen anna " (e3-rollen): gleiche Gruppe rollen-anna,
  // keine Neuanmeldung. Folgezustand: anna angemeldet auf "Vorschau Klick" in "Profile Vorschau" (Tab Notwendige Bewertungen);
  // "Vorschau Klick" ist verbraucht. Der nächste Abschnitt (Rollen anna) navigiert selbst.
}

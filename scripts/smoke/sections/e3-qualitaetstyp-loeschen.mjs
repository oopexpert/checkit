import { PROFILE_TYP_LOESCHEN } from '../dataset.mjs'

// US-3.8 Qualitätsmerkmaltyp löschen (Datenabschnitt, Phase 3; Aufruf: --only "US-3.8 " --login anna).
// Ersetzt den Altlauf-Schritt "US-3.8 Qualitätsmerkmaltyp löschen" (e3-rest-nachlauf.mjs). Nutzt nur die Datenbasis
// (Mandant "Profile Typ Loeschen", scripts/smoke/dataset/profilkette.mjs: anna Managerin, Profil "Typtest" mit genau zwei
// Qualitätsmerkmaltypen: "Blockiert" mit gesetzter Zelle, "Frei" ohne Zelle) und legt nichts per fetch an. Das Konto stellt
// prepareDataSection her (DATA_SECTIONS: anna, Gruppe rollen-anna); der Schritt meldet NICHT selbst um.
// Ein Hauptschritt mit EINER Navigation: Blockade (nur lesend: das Backend lehnt das DELETE ab) und Löschen des freien Typs lesen
// dieselbe Seite und verbrauchen verschiedene Objekte; eine Trennung kostete nur eine zweite Navigation. Verbraucht: Typ "Frei"
// (wird gelöscht), "Blockiert" bleibt. Der Fokus auf der h1 ist ein eigener Schritt (Kette über den Seitenzustand des Hauptschritts,
// Begründung unten). Wiederholung nur nach frischer Basis (scripts\dev\db-up.ps1 -Fresh -Name basis, dann
// scripts\dev\backend-up.ps1), sonst scheitert "genau zwei Typen".
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, clickText, send, restoreWindowViewport } = ctx

  const { name: clientName, category, checkType, profile, blockedType, removableType } = PROFILE_TYP_LOESCHEN
  const detailPath = `/my-clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profile)}`
  const blockedAction = `button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${blockedType}‘ löschen`)}]`
  const freeAction = `button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${removableType}‘ löschen`)}]`
  const typeCount = `Number(document.querySelector('[role=tab][aria-selected=true]')?.textContent.match(/[0-9]+/)?.[0])`

  await step('US-3.8 Qualitätsmerkmaltyp löschen', async () => {
    const mine = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)
    await require(mine.status === 200 && mine.clients.some((client) => client.name === clientName && client.role === 'MANAGER'), `Datenbasis: anna muss ${clientName} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&document.querySelectorAll('.quality-element-types__list li').length===2&&!!document.querySelector(${JSON.stringify(blockedAction)})&&!!document.querySelector(${JSON.stringify(freeAction)})`, `Beide Qualitätsmerkmaltypen von ${profile} samt Löschaktionen nach Direktnavigation`)
    const initialTypeCount = await evaluate(typeCount)
    await require(initialTypeCount === 2, `Der Tab muss vorher genau zwei Typen zählen, zählt ${initialTypeCount}`)

    // Blockade: der Typ mit gesetzter Zelle lässt sich nicht löschen (nur lesend).
    await click(`document.querySelector(${JSON.stringify(blockedAction)})`, 'US-3.8 Blockadedialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement===document.querySelector('dialog[open] button:not(.button--danger)')`, 'Sicherer Dialogfokus auf Abbrechen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.8 blockiertes Löschen bestätigen')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.innerText.includes(${JSON.stringify(`${category} / ${checkType}`)})&&document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Blockade nennt Kategorie / Prüfmerkmaltyp und fokussiert die Aktion')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(blockedAction)})`), 'Blockiertes Löschen hat den Typ aus der Liste entfernt')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await require(await evaluate(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('dialog[open] [role=alert]')`), 'US-3.8 Blockadedialog bei 320 px nicht vollständig oder mit horizontalem Scrollen')
    } finally { await restoreWindowViewport() }
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.8 Blockadedialog schließen')

    // Freier Typ ohne Zelle: Löschen gelingt, Zähler sinkt (der Fokus auf der h1 folgt als eigener Schritt, siehe unten).
    await click(`document.querySelector(${JSON.stringify(freeAction)})`, 'US-3.8 Dialog für unbenutzten Typ öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.8 unbenutzten Typ löschen')
    await waitExpression(`!document.querySelector(${JSON.stringify(freeAction)})&&${typeCount}===${initialTypeCount - 1}`, 'Erfolgreiches Löschen aktualisiert den Zähler')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(blockedAction)})`), 'Der blockierte Typ fehlt nach dem Löschen des freien Typs')
    return `„${blockedType}“ blockiert (Dialog nennt ${category} / ${checkType}, Fokus, 320 px ohne Scroll), „${removableType}“ gelöscht (Zähler ${initialTypeCount} -> ${initialTypeCount - 1}; verbraucht „${removableType}“)`
  })

  // Setzt den Schritt davor voraus (liest dessen Seitenzustand, keine Navigation): Fokus auf der h1 nach erfolgreichem Löschen.
  // BEFUND (behoben 2026-12-20): DeleteEntityAction rief focusTargetAfterDelete in einem requestAnimationFrame nach der
  // Serverantwort auf; der Frame lief vor dem React-Commit, der den Eintrag samt Bestätigungsdialog entfernt. Der Dialog war noch
  // modal (:modal), die Seite inert und h1.focus() wirkungslos (Fokus auf BODY); Docker-Build und Dev-Server unterschieden sich
  // nur im Timing. Jetzt fokussiert DeleteEntityAction das Ziel erst in einem Effekt nach dem Schließen bzw. Entfernen des
  // Dialogs, kein Rennen mehr. Die Assertion bleibt unverändert streng.
  await step('US-3.8 Fokus nach Löschen auf der h1', async () => {
    await waitExpression(`document.activeElement===document.querySelector('.profile-detail h1')`, 'Fokus nach erfolgreichem Löschen auf der h1')
    return 'Fokus liegt nach dem Löschen des freien Typs auf der Profil-h1'
  })

  // Position: Phase 3 nach "US-3.9 " (e3-profil-loeschen) und vor "US-3.7 " (e3-vorschau): gleiche Gruppe rollen-anna, keine Neuanmeldung.
  // Folgezustand: anna angemeldet auf der Detailseite von "Typtest" in "Profile Typ Loeschen"; Typ "Frei" ist verbraucht.
  // Der nächste Abschnitt navigiert selbst.
}

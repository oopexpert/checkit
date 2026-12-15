import { FREIGABE, clientNames, profile } from '../dataset.mjs'

// US-3.10 Mandantengrenze (Datenabschnitt, Phase 3; Aufruf: --only "US-3.10 Mandantengrenze" --login anna).
// Pilot der E3-Umstellung: nutzt nur die vorhandene Datenbasis, legt keine Daten an und veraendert keine (nur lesend,
// beliebig oft hintereinander ohne frische Basis lauffaehig). Fremdmandant ist "Freigabe Fremd" (Managerin nur cora, anna
// hat dort keine Rolle); Eigenmandant der Positivkontrolle ist "Klinik Nord" (anna ist Managerin).
// Das Konto stellt prepareDataSection her (DATA_SECTIONS: anna); die Schritte melden NICHT selbst um.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require } = ctx

  const profilesPath = (clientName) => `/my-clients/${encodeURIComponent(clientName)}/profiles`
  const foreignClient = FREIGABE.fremd.name
  const ownClient = clientNames.klinikNord

  // Der Schrittname bleibt fuer die Gegenprobe 2 in README.md (ClientContextResolver) stabil.
  await step('US-3.10 Mandantengrenze Prüfprofile', async () => {
    // Voraussetzung belegen: anna hat im Fremdmandanten keine Rolle, im Eigenmandanten schon.
    const memberships = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,names:r.ok?(await r.json()).clients.map(c=>c.name):[]}))`)
    await require(memberships.status === 200 && !memberships.names.includes(foreignClient) && memberships.names.includes(ownClient), `Datenbasis: anna darf ${foreignClient} nicht, ${ownClient} aber schon verwalten: ${JSON.stringify(memberships)}`)
    const path = profilesPath(foreignClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`, 'Prüfprofiladresse des fremden Mandanten zeigt Nichtvorhanden')
    await require(await evaluate(`!document.querySelector('table')&&![...document.querySelectorAll('a')].some(link=>link.getAttribute('href')?.endsWith('/profiles/new'))`), 'Prüfprofiladresse des fremden Mandanten zeigt Profilliste oder Anlegen-Aktion')
    return `anna sieht die Profiladresse von „${foreignClient}“ nicht (Nichtvorhanden-Meldung, keine Liste)`
  })

  // Positivkontrolle: ohne sie waere der Negativschritt auch gruen, wenn die Route immer "nicht vorhanden" zeigte.
  await step('US-3.10 Mandantengrenze Eigener Mandant sichtbar', async () => {
    const path = profilesPath(ownClient)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('h1')?.textContent.trim()==='Prüfprofile'&&[...document.querySelectorAll('table a')].some(link=>link.textContent.trim()===${JSON.stringify(profile)})`, 'Prüfprofilliste des eigenen Mandanten zeigt das Profil')
    return `anna sieht die Prüfprofilliste von „${ownClient}“ mit „${profile}“`
  })

  // Position: Phase 3, nach den E4-Datenabschnitten (US-4.30c) und vor dem Abschnitt aufraeumen-datenbasis, der sie ausfuehrt.
  // Folgezustand: anna angemeldet auf der Prüfprofilliste von Klinik Nord; keine Daten geaendert, kein Neu-Seed noetig.
  // Der naechste Abschnitt (c1-impressum) meldet selbst ab.
}

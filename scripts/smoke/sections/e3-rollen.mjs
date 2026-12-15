import { accounts, clientNames } from '../dataset.mjs'

// Rollen- und Berechtigungsgrenzen (Datenabschnitt, Phase 3), ersetzt die Altlauf-Schritte "US-3.10 Prüfer und Administrator
// ohne Prüfprofile", "US-3.10 Administrator ohne Prüfprofile", "US-3.10 Manager ernennt keinen Manager", "Prüfer ohne
// Pflegefunktionen", "Administrator ohne Fachdaten" und "Manager ernennt keinen Manager" (E2). Nutzt nur die vorhandene
// Datenbasis (Mandant "Klinik Nord": anna Managerin, ben Prüfer), legt nichts an und verändert nichts: alle Schritte sind nur
// lesend und ohne frische Basis beliebig oft wiederholbar (der POST der Managerzuordnung wird vom Backend mit 403 abgelehnt).
// Je Konto ein Präfix (DATA_SECTIONS): "Rollen anna ", "Rollen ben ", "Rollen admin ". Die Konten stellt prepareDataSection her,
// die Schritte melden NICHT selbst um. Aufruf: --only "Rollen anna " --login anna (analog ben, admin).
// Jede Aussage hat einen eigenen Schritt oder eine require-Zeile mit eigener Meldung; die Positivkontrolle je Konto belegt,
// dass der Schutz kein Pauschalverbot ist.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require } = ctx

  const ownClient = clientNames.klinikNord
  const encodedClient = encodeURIComponent(ownClient)
  const clientPath = `/my-clients/${encodedClient}`
  const profilesPath = `${clientPath}/profiles`
  const categoriesPath = `${clientPath}/categories`
  const inspectorsPath = `${clientPath}/inspectors`
  const checksPath = `${clientPath}/checks`
  const managersPath = `/clients/${encodedClient}/managers`
  const forbiddenText = 'Sie dürfen diese Seite nicht aufrufen.'

  const navLink = (label) => `[...document.querySelectorAll('nav a')].some(link=>link.textContent.trim()===${JSON.stringify(label)})`
  const forbiddenPage = (path) => `location.pathname===${JSON.stringify(path)}&&document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`

  // Datenbasis belegen: Rolle des angemeldeten Kontos im Mandanten (MANAGER, INSPECTOR) bzw. gar keine Mandantenrolle (Administrator).
  const readMyClients = () => evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(async r=>({status:r.status,clients:r.ok?(await r.json()).clients:[]}))`)

  // ---- anna (Managerin von Klinik Nord) ----

  await step('Rollen anna Managerzuordnung nicht angeboten', async () => {
    const mine = await readMyClients()
    await require(mine.status === 200 && mine.clients.some((client) => client.name === ownClient && client.role === 'MANAGER'), `Datenbasis: anna muss ${ownClient} als Managerin verwalten: ${JSON.stringify(mine)}`)
    await navigateDirect(`${baseUrl}${managersPath}`)
    await waitExpression(forbiddenPage(managersPath), 'Managerzuordnung ist für anna nicht verfügbar')
    await require(await evaluate(`!document.querySelector('[role=combobox]')&&!document.querySelector('.assignment-list')`), 'Managerzuordnung zeigt anna Auswahl oder Zuordnungsliste')
    return `anna sieht die Managerzuordnung von „${ownClient}“ nicht (Keine Berechtigung, keine Auswahl)`
  })

  await step('Rollen anna Manager-POST liefert 403', async () => {
    const response = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(`/api/clients/${encodedClient}/managers`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({username:${JSON.stringify(accounts.ben.username)}}),cache:'no-store'});return {status:r.status,body:await r.json().catch(()=>({}))}})()`)
    await require(response.status === 403 && response.body.code === 'FORBIDDEN', `Manager-POST soll 403 FORBIDDEN liefern, erhielt ${response.status} ${response.body.code ?? ''}`)
    return 'direkter POST einer Managerzuordnung durch anna liefert 403 FORBIDDEN'
  })

  // Positivkontrollen: Der Manager darf Prüfer zuordnen (die Managerzuordnung ist dagegen gesperrt) und hat in der Mandantenübersicht
  // den Bereich Prüfprofile (die Navigation "Prüfprofile" gibt es nur dort; sonst wären die Negativschritte auch bei Pauschalverbot grün).
  await step('Rollen anna Prüferzuordnung sichtbar', async () => {
    await navigateDirect(`${baseUrl}${inspectorsPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(inspectorsPath)}&&document.querySelector('h1')?.textContent.trim()===${JSON.stringify(`Prüfer von ${ownClient}`)}&&!!document.querySelector('[role=combobox]')&&document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(accounts.ben.username)})`, 'Prüferzuordnung mit Auswahl und ben für anna')
    return `anna sieht die Prüferzuordnung von „${ownClient}“ mit Auswahl und ben`
  })

  await step('Rollen anna Mandantenübersicht zeigt Prüfprofile', async () => {
    await navigateDirect(`${baseUrl}${clientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(clientPath)}&&${navLink('Prüfprofile')}&&${navLink('Prüfer')}`, 'Mandantenübersicht mit Bereich Prüfprofile für anna')
    return `anna sieht in der Übersicht von „${ownClient}“ die Bereiche Prüfprofile und Prüfer`
  })

  // ---- ben (Prüfer in Klinik Nord) ----

  await step('Rollen ben Prüfprofile gesperrt', async () => {
    const mine = await readMyClients()
    await require(mine.status === 200 && mine.clients.some((client) => client.name === ownClient && client.role === 'INSPECTOR'), `Datenbasis: ben muss ${ownClient} als Prüfer sehen: ${JSON.stringify(mine)}`)
    await navigateDirect(`${baseUrl}${profilesPath}`)
    await waitExpression(`${forbiddenPage(profilesPath)}&&document.body.innerText.includes(${JSON.stringify(forbiddenText)})`, 'Prüfer hat keine Pflegeberechtigung für Prüfprofile')
    await require(await evaluate(`!(${navLink('Prüfprofile')})`), 'Prüfer darf den Navigationspunkt Prüfprofile nicht sehen')
    return 'ben sieht Keine Berechtigung auf der Prüfprofilliste und keinen Navigationspunkt Prüfprofile'
  })

  await step('Rollen ben Kategorien gesperrt', async () => {
    await navigateDirect(`${baseUrl}${categoriesPath}`)
    await waitExpression(forbiddenPage(categoriesPath), 'Prüfer hat keinen Kategoriezugriff')
    return 'ben kann die Kategorien nicht öffnen'
  })

  // Positivkontrollen: Der Prüfer darf die Prüfungsliste seines Mandanten sehen; die Mandantenübersicht bietet ihm Prüfungen, aber
  // keine Prüfprofile an (dort steht die Navigation; auf der gesperrten Profilseite ist sie nie vorhanden).
  await step('Rollen ben Prüfungsliste sichtbar', async () => {
    await navigateDirect(`${baseUrl}${checksPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(checksPath)}&&document.querySelector('h1')?.textContent.trim()==='Prüfungen'&&!!document.querySelector('a[href$="/checks/new"]')`, 'Prüfungsliste mit Aktion Neue Prüfung für ben')
    return `ben sieht die Prüfungsliste von „${ownClient}“ mit der Aktion Neue Prüfung`
  })

  await step('Rollen ben Mandantenübersicht ohne Prüfprofile', async () => {
    await navigateDirect(`${baseUrl}${clientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(clientPath)}&&${navLink('Prüfungen')}`, 'Mandantenübersicht mit Bereich Prüfungen für ben')
    await require(await evaluate(`!(${navLink('Prüfprofile')})`), 'Prüfer sieht in der Mandantenübersicht den Bereich Prüfprofile')
    return `ben sieht in der Übersicht von „${ownClient}“ Prüfungen, aber keine Prüfprofile`
  })

  // ---- Administrator ----

  await step('Rollen admin Prüfprofile gesperrt', async () => {
    await navigateDirect(`${baseUrl}${profilesPath}`)
    await waitExpression(`${forbiddenPage(profilesPath)}&&document.body.innerText.includes(${JSON.stringify(forbiddenText)})`, 'Administrator hat keinen Fachdatenzugriff auf Prüfprofile')
    await require(await evaluate(`!(${navLink('Prüfprofile')})&&! [...document.querySelectorAll('a,button')].some((item)=>item.textContent.trim()==='Prüfprofil anlegen')`), 'Administrator darf weder Prüfprofile noch die Anlegeaktion sehen')
    return 'Administrator sieht Keine Berechtigung auf der Prüfprofilliste, keinen Prüfprofile-Link und keine Anlegeaktion'
  })

  await step('Rollen admin Kategorien gesperrt', async () => {
    await navigateDirect(`${baseUrl}${categoriesPath}`)
    await waitExpression(forbiddenPage(categoriesPath), 'Administrator hat keinen Kategoriezugriff')
    return 'Administrator kann die Kategorien nicht öffnen'
  })

  await step('Rollen admin Benutzerliste sichtbar', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/users'&&document.querySelector('h1')?.textContent.trim()==='Benutzer'&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(accounts.anna.username)}))`, 'Benutzerliste für den Administrator')
    return 'Administrator sieht die Benutzerliste mit anna'
  })

  // Position: Phase 3 nach dem Abschnitt Mandantengrenze (anna), danach ben, danach Administrator, vor dem Aufräumabschnitt,
  // der die Datenschritte ausführt. Folgezustand: Administrator angemeldet auf der Benutzerliste, nichts verändert, kein
  // Neu-Seed nötig. Der nächste Abschnitt (c1-impressum) meldet selbst ab.
}

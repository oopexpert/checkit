import { PROFILE_REISE } from '../dataset.mjs'

// US-3.10 B16: Profile Erstanlage, ausschliesslich anna; Profil und zwei Qualitätsmerkmaltypen
// werden in der Oberfläche angelegt und damit verbraucht. Die Datenbasis enthält bereits
// Sanitär/Sauberkeit, sodass Formularhinweis und Schemafeld geprüft werden können.
// Position: Phase 3 nach den bestehenden E3-Profilabschnitten, vor Rollen anna.
// Folgezustand: anna auf dem Profil Standard; ein weiterer Lauf braucht frische Basis.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, fill, click, clickFirstLine, profileCreateRequests, qualityElementTypeCreateRequests } = ctx
  const clientName = PROFILE_REISE.nameFirst
  const profileName = PROFILE_REISE.profile
  const qualityTypes = [PROFILE_REISE.qualityVisible, PROFILE_REISE.qualityOdorFree]
  const listPath = `/my-clients/${encodeURIComponent(clientName)}/profiles`
  const detailPath = `${listPath}/${encodeURIComponent(profileName)}`
  const createProfilePath = `${listPath}/new`
  const nameInput = '#profile-name'
  const profileLink = `[...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(profileName)})`

  await step('US-3.10 Reise Erstanlage Positivkontrolle Leerzustand', async () => {
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&document.querySelector('h1')?.textContent.trim()==='Prüfprofile'&&document.body.innerText.includes('Noch keine Prüfprofile.')`, `Leere Profilliste von ${clientName}`)
    const profiles = await evaluate(`JSON.stringify([...document.querySelectorAll('tbody a')].map(link=>link.textContent.trim()))`)
    await require(profiles === '[]', `Vorherzustand soll eine leere Profilliste sein; gefunden: ${profiles}`)
    return `${clientName}: Profilliste leer vor der Erstanlage`
  })

  await step('US-3.10 Reise Erstanlage Pflichtfeldfehler', async () => {
    await navigateDirect(`${baseUrl}${createProfilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(createProfilePath)}&&!!document.querySelector(${JSON.stringify(nameInput)})&&document.querySelector('#profile-name-hint')?.textContent.includes(${JSON.stringify(`Prüfschema von ‚${clientName}‘`)})`, 'Profilformular mit Prüfschemahinweis')
    await require(await evaluate(`!document.querySelector('select')&&! [...document.querySelectorAll('input')].some((input)=>input.name.toLowerCase().includes('schema'))`), 'Prüfprofilformular darf kein Schema-Auswahlfeld enthalten')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim()==='Namen eingeben.'&&document.activeElement===document.querySelector(${JSON.stringify(nameInput)})`, 'NAME_REQUIRED am Profilnamen und Feldfokus')
    return 'Leerer Profilname: „Namen eingeben.“ am Feld, Fokus bleibt im Formular'
  })

  await step('US-3.10 Reise Erstanlage Profil und Qualitätsmerkmaltypen anlegen', async () => {
    await navigateDirect(`${baseUrl}${createProfilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(createProfilePath)}&&!!document.querySelector(${JSON.stringify(nameInput)})&&document.querySelector('#profile-name-hint')?.textContent.includes(${JSON.stringify(`Prüfschema von ‚${clientName}‘`)})`, 'Konkretes Formular nach Direktnavigation')
    await fill(nameInput, profileName)
    const profileRequestsBefore = profileCreateRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil Standard anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&!!(${profileLink})`, 'Standard erscheint als Profil in der Liste')
    await require(profileCreateRequests.length === profileRequestsBefore + 1, `Profilanlage muss genau einen POST ergeben, erhielt ${profileCreateRequests.length - profileRequestsBefore}`)
    await clickFirstLine(profileLink, 'Prüfprofil Standard öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!document.querySelector('#quality-element-type-name')&&document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (0)'`, 'Qualitätsmerkmaltypenformular von Standard')
    for (const qualityType of qualityTypes) {
      const before = qualityElementTypeCreateRequests.length
      await fill('#quality-element-type-name', qualityType)
      await click(`document.querySelector('#profile-panel-types button[type=submit]')`, `${qualityType} anlegen`)
      await waitExpression(`[...document.querySelectorAll('.quality-element-types__list li')].some((item)=>item.textContent.includes(${JSON.stringify(qualityType)}))&&document.querySelector('#profile-tab-types')?.textContent.trim()===${JSON.stringify(`Qualitätsmerkmaltypen (${qualityTypes.indexOf(qualityType) + 1})`)}`, `${qualityType} sichtbar, Zähler aktualisiert`)
      await require(qualityElementTypeCreateRequests.length === before + 1, `${qualityType} muss genau einen POST erzeugen, erhielt ${qualityElementTypeCreateRequests.length - before}`)
    }
    await waitExpression(`document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (2)'&&document.querySelectorAll('.quality-element-types__list li').length===2`, 'Standard zeigt beide Qualitätsmerkmaltypen und Zähler (2)')
    await require(await evaluate(`${JSON.stringify(qualityTypes)}.every(name=>[...document.querySelectorAll('.quality-element-types__list li')].some((item)=>item.textContent.includes(name)))`), 'Im Standardprofil fehlt ein erwarteter Qualitätsmerkmaltyp')
    return `Standard und ${qualityTypes.join(' sowie ')} angelegt; Zähler Qualitätsmerkmaltypen (2)`
  })
}

import { PROFILE_REISE } from '../dataset.mjs'

// US-3.10 B17 Abnahmefall: Profile Abnahme startet mit drei gesetzten Zellen (5/3),
// drei Prüfobjekten und Fenster als unzugeordnetem Prüfmerkmaltyp. Die beiden API-Schreibungen
// (WC 3 und Zuordnung) sind die bewussten Laufzeitinteraktionen; die Fensterzelle wird per UI gesetzt.
// Position: Phase 3 nach dem Haken-Abschnitt, gleiche Gruppe rollen-anna.
// Folgezustand: WC 3, Fensterzuordnung und Fensterzelle verbraucht; Wiederholung nur nach frischer Basis.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click } = ctx
  const clientName = PROFILE_REISE.nameAcceptance
  const profileName = PROFILE_REISE.profile
  const detailPath = `/my-clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profileName)}`
  const categoryTypesPath = `/api/clients/${encodeURIComponent(clientName)}/categories/${encodeURIComponent(PROFILE_REISE.categorySanitary)}/check-element-types`
  const unitsPath = `/api/clients/${encodeURIComponent(clientName)}/units-under-test`
  const ratingsUrl = `${baseUrl}${detailPath}?tab=required-ratings`
  const matrixUrl = `${baseUrl}${detailPath}?tab=quality-elements`
  const cellLabel = `${PROFILE_REISE.categorySanitary}, ${PROFILE_REISE.typeWindow}, ${PROFILE_REISE.qualityOdorFree}`
  const cellSelector = `input[type=checkbox][aria-label=${JSON.stringify(cellLabel)}]`
  const presetCells = [PROFILE_REISE.labelCellCleanVisible, PROFILE_REISE.labelCellOdorFree, PROFILE_REISE.labelCellHallVisible]
  const groupsAtThree = [PROFILE_REISE.unitHall, PROFILE_REISE.unitWc1, PROFILE_REISE.unitWc2]
  const groupsAtFour = [...groupsAtThree, PROFILE_REISE.unitWc3].sort((a, b) => a.localeCompare(b, 'de'))
  const summary = (ratings, objects) => `document.querySelector('.required-ratings__summary')?.textContent.trim()===${JSON.stringify(`${ratings} notwendige Bewertungen für ${objects} Prüfobjekte`)}`
  const groupNames = `JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map((heading)=>heading.textContent.trim()))`

  await step('US-3.10 Reise Abnahme Positivkontrolle Ausgangszustand 5', async () => {
    await navigateDirect(ratingsUrl)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&${summary(5, 3)}&&${groupNames}===JSON.stringify(${JSON.stringify(groupsAtThree)})`, 'Datenbasisvorschau 5/3 mit drei alphabetischen Prüfobjektgruppen')
    await navigateDirect(matrixUrl)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&document.querySelector('#profile-tab-elements')?.getAttribute('aria-selected')==='true'&&document.querySelectorAll('.quality-matrix__table input[type=checkbox]').length>=6`, 'Matrix des Prüfprofils nach Direktnavigation')
    const matrixState = await evaluate(`(() => {
      const inputs=[...document.querySelectorAll('input[type=checkbox]')]
      const selected=${JSON.stringify(presetCells)}.map(label=>({label,checked:inputs.find(input=>input.getAttribute('aria-label')===label)?.checked??null}))
      return {selected,labels:inputs.map(input=>input.getAttribute('aria-label'))}
    })()`)
    const sanitaryAssignments = await evaluate(`fetch(${JSON.stringify(categoryTypesPath)},{cache:'no-store'}).then(async response=>({status:response.status,types:(await response.json()).checkElementTypes??[]}))`)
    await require(matrixState.selected.every((cell) => cell.checked)
      && sanitaryAssignments.status === 200
      && !sanitaryAssignments.types.some((type) => type.name === PROFILE_REISE.typeWindow),
      `Datenbasiszellen stimmen nicht mit der Abnahme überein: ${JSON.stringify(matrixState)}`)
    return 'Ausgangszustand aus Datenbasis: 5/3, drei Zellen gesetzt und Fenster keiner Kategorie zugeordnet'
  })

  await step('US-3.10 Reise Abnahme Abnahmefall 5, 7, 10', async () => {
    const createdUnit = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(response=>response.json())
      const response=await fetch(${JSON.stringify(unitsPath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(PROFILE_REISE.unitWc3)},category:${JSON.stringify(PROFILE_REISE.categorySanitary)}}),cache:'no-store'})
      return {status:response.status,body:await response.json().catch(()=>({}))}
    })()`)
    await require(createdUnit.status === 201, `Prüfobjekt ${PROFILE_REISE.unitWc3} konnte nicht angelegt werden: ${createdUnit.status} ${createdUnit.body.code ?? ''}`)
    await navigateDirect(ratingsUrl)
    await waitExpression(summary(7, 4), 'WC 3 erhöht die Vorschau auf 7/4')
    await require(await evaluate(`${groupNames}===JSON.stringify(${JSON.stringify(groupsAtFour)})`), 'Prüfobjektgruppen nach WC 3 sind nicht alphabetisch sortiert')

    const assignment = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(response=>response.json())
      const response=await fetch(${JSON.stringify(categoryTypesPath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({checkElementType:${JSON.stringify(PROFILE_REISE.typeWindow)},importance:${PROFILE_REISE.importanceWindow}}),cache:'no-store'})
      return {status:response.status,body:await response.json().catch(()=>({}))}
    })()`)
    await require(assignment.status === 201, `Fenster-Zuordnung konnte nicht angelegt werden: ${assignment.status} ${assignment.body.code ?? ''}`)
    await navigateDirect(matrixUrl)
    await navigateDirect(ratingsUrl)
    await waitExpression(summary(7, 4), 'Unmarkierte Fenster-Zuordnung lässt Vorschau bei 7/4')
    await require(await evaluate(`${groupNames}===JSON.stringify(${JSON.stringify(groupsAtFour)})`), 'Prüfobjektgruppen nach Fenster-Zuordnung sind nicht alphabetisch sortiert')

    await navigateDirect(matrixUrl)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!document.querySelector(${JSON.stringify(cellSelector)})&&!document.querySelector(${JSON.stringify(cellSelector)}).checked`, 'Konkrete Fensterzelle vor dem Setzen')
    await click(`document.querySelector(${JSON.stringify(cellSelector)})`, 'Fenster / geruchsfrei auswählen')
    await waitExpression(`document.querySelector(${JSON.stringify(cellSelector)})?.checked`, 'Fenster-Qualitätsmerkmal gespeichert')
    await navigateDirect(ratingsUrl)
    await waitExpression(summary(10, 4), 'Fensterzelle erhöht Vorschau auf 10/4 mit vier Prüfobjekten')
    await require(await evaluate(`${groupNames}===JSON.stringify(${JSON.stringify(groupsAtFour)})`), 'Abnahmefallgruppen sind nicht alphabetisch sortiert')
    return `WC 3: 7/4; Fenster-Zuordnung Gewichtung ${PROFILE_REISE.importanceWindow}: weiterhin 7/4; Fensterhaken: 10/4`
  })
}

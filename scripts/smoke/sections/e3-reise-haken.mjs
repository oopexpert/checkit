import { PROFILE_REISE } from '../dataset.mjs'

// US-3.10 B17: Profile Haken beginnt ohne Matrixzellen. Der Abschnitt setzt die drei
// vorgegebenen Zellen, prüft Vorschau, Persistenz nach Direktnavigation und 320-px-Layout.
// Position: Phase 3 nach Erstanlage; anna bleibt in der Gruppe rollen-anna angemeldet.
// Folgezustand: drei Haken in Profile Haken gesetzt; Wiederholung nur nach frischer Basis.
export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, click, send, restoreWindowViewport } = ctx
  const clientName = PROFILE_REISE.nameHooks
  const profileName = PROFILE_REISE.profile
  const detailPath = `/my-clients/${encodeURIComponent(clientName)}/profiles/${encodeURIComponent(profileName)}`
  const matrixUrl = `${baseUrl}${detailPath}?tab=quality-elements`
  const ratingsUrl = `${baseUrl}${detailPath}?tab=required-ratings`
  const cells = [
    PROFILE_REISE.labelCellCleanVisible,
    PROFILE_REISE.labelCellOdorFree,
    PROFILE_REISE.labelCellHallVisible,
  ]
  const selector = (label) => `input[type=checkbox][aria-label=${JSON.stringify(label)}]`
  const expectedGroups = [PROFILE_REISE.unitHall, PROFILE_REISE.unitWc1, PROFILE_REISE.unitWc2]

  await step('US-3.10 Reise Haken Positivkontrolle Leerzustand', async () => {
    await navigateDirect(matrixUrl)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!document.querySelector('#profile-tab-required-ratings')&&document.querySelectorAll('.quality-matrix__category').length===2`, 'Matrix von Profile Haken mit beiden Kategorien geladen')
    const matrix = await evaluate(`JSON.stringify([...document.querySelectorAll('input[type=checkbox]')].map(input=>({label:input.getAttribute('aria-label'),checked:input.checked})))`)
    const currentCells = JSON.parse(matrix)
    await require(cells.every((label) => currentCells.some((cell) => cell.label === label && !cell.checked)),
      `Die drei vorgesehenen Zellen müssen vor dem Haken frei sein: ${matrix}`)
    await navigateDirect(ratingsUrl)
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&document.querySelector('#profile-tab-required-ratings')?.getAttribute('aria-selected')==='true'&&document.body.innerText.includes('Dieses Prüfprofil verlangt noch keine Bewertungen.')`, 'Vorschau-Leerzustand vor dem Setzen')
    return 'Matrixzelle ist frei; Vorschau zeigt den Leerzustand vor dem Setzen'
  })

  await step('US-3.10 Reise Haken setzen, Vorschau und Persistenz', async () => {
    await navigateDirect(matrixUrl)
    for (const label of cells) {
      const cell = selector(label)
      await waitExpression(`!!document.querySelector(${JSON.stringify(cell)})`, `Konkrete Matrixzelle ${label}`)
      if (!await evaluate(`document.querySelector(${JSON.stringify(cell)}).checked`)) {
        await click(`document.querySelector(${JSON.stringify(cell)})`, `Matrixhaken ${label} setzen`)
      }
      await waitExpression(`document.querySelector(${JSON.stringify(cell)})?.checked`, `Matrixhaken ${label} gespeichert`)
    }
    await navigateDirect(ratingsUrl)
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='5 notwendige Bewertungen für 3 Prüfobjekte'`, 'Vorschau zeigt fünf notwendige Bewertungen für drei Prüfobjekte')
    await require(await evaluate(`JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map((heading)=>heading.textContent.trim()))===JSON.stringify(${JSON.stringify(expectedGroups)})`), 'Prüfobjektgruppen sind nicht alphabetisch sortiert')

    await navigateDirect(matrixUrl)
    await waitExpression(`(${JSON.stringify(cells)}).every(label=>{const cell=[...document.querySelectorAll('input[type=checkbox]')].find(input=>input.getAttribute('aria-label')===label);return !!cell&&cell.checked})`, 'Alle drei Matrixhaken nach Neuladen gesetzt')
    await navigateDirect(ratingsUrl)
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='5 notwendige Bewertungen für 3 Prüfobjekte'&&JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map((heading)=>heading.textContent.trim()))===JSON.stringify(${JSON.stringify(expectedGroups)})`, 'Vorschau nach Neuladen bleibt vollständig')

    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: true })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelector('.required-ratings__summary')?.textContent.trim()==='5 notwendige Bewertungen für 3 Prüfobjekte'&&document.querySelectorAll('.required-ratings__group h2').length===3`, 'Vorschau bei 320 px ohne Seitenscroll')
    } finally {
      await restoreWindowViewport()
    }
    return 'Drei Haken persistent; Vorschau 5/3, alphabetische Gruppen und 320 px geprüft'
  })
}

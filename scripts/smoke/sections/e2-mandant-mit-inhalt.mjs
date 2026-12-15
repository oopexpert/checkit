export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, require, demoClientName,
    readDemoClientContentCountsAsAdministrator, assertClientDeleteCounts, click, pressEscape } = ctx
  const clientPath = `/clients/${encodeURIComponent(demoClientName)}/rename`
  const deleteTrigger = `button[aria-label=${JSON.stringify(`Mandant ‚${demoClientName}‘ mit allen Daten löschen`)}]`

  await step('E2 admin Mandant mit Inhalt Löschfolgen sichtbar, Abbruch ohne Wirkung', async () => {
    const expectedCounts = await readDemoClientContentCountsAsAdministrator(demoClientName)
    await require(expectedCounts.status === 200 && Object.values(expectedCounts.counts ?? {}).every(Number.isInteger),
      `Fachdaten des Mandanten konnten vor dem Öffnen des Dialogs nicht gelesen werden: ${JSON.stringify(expectedCounts)}`)
    await navigateDirect(`${baseUrl}${clientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(clientPath)} && !!document.querySelector(${JSON.stringify(deleteTrigger)})`, 'Mandantenlöschaktion nach Direkturnavigation')
    await click(`document.querySelector(${JSON.stringify(deleteTrigger)})`, 'Löschdialog für Klinik Nord öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Mandantenlöschdialog mit Inhalt geöffnet')
    const text = await evaluate(`document.querySelector('dialog[open]')?.innerText ?? ''`)
    await require(text.includes(`Mandant ‚${demoClientName}‘ mit allen Daten löschen?`),
      `Mandantenlöschdialog nennt nicht den erwarteten Mandanten: ${text}`)
    assertClientDeleteCounts(text, expectedCounts.counts, 'Mandantenlöschdialog')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schließt Mandantenlöschdialog')
    return `Fachdaten und Dialog stimmen überein (${JSON.stringify(expectedCounts.counts)}); Escape bricht ab`
  })
}

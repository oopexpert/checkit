export async function run(ctx) {
  const { step, waitExpression, fill, click, evaluate, require, navigateDirect, baseUrl, clickText, doubleClick, demoTypeName, demoCategoryName, categoryTypeDeleteRequests, categoryDeleteRequests, demoUnitName, K } = ctx

  // US-3.1 und US-3.2 laufen als Datenabschnitte in Phase 3; dieses Modul enthält die E2-Prüfungen.

  await step('Doppelter Name', async () => {
    await navigateDirect(`${baseUrl}${K.demoCategoriesPath }/new`)
    await waitExpression(`!!document.querySelector('#category-name')`, 'Formular für doppelten Kategorienamen')
    await fill('#category-name', 'sanitär')
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Kategorienamen absenden')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await waitExpression(`document.activeElement === document.querySelector('#category-name')`, 'Fokus auf fehlerhaftem Kategorienamen')
    await require(await evaluate(`document.querySelector('#category-name').value === 'sanitär'`), 'Eingabe beim Feldfehler nicht erhalten')
    return 'Dieser Name ist bereits vergeben.; Eingabe und Feldfokus erhalten'
  })

  await step('Löschen mit Abhängigkeit', async () => {
    await clickText('a', 'Abbrechen', 'Doppeltes Kategorienformular verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Angaben für die neue Kategorie gehen verloren.')`, 'Verwerfungsdialog nach Duplikatfehler')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Doppeltes Kategorienformular verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(K.demoCategoriesPath )} && !!document.querySelector('table')`, 'Kategorienliste nach Verwerfen')
    await navigateDirect(`${baseUrl}${K.demoUnitPath }`)
    const removeCheckElement = `button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${demoTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Prüfmerkmal zum Auflösen der Abhängigkeit')
    await click(`document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Prüfmerkmal entfernen öffnen')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen', 'Prüfmerkmal entfernen bestätigen')
    await waitExpression(`!document.querySelector('.check-elements__list li')`, 'Prüfmerkmal entfernt')
    const removeAssignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${demoTypeName}‘ entfernen`)}]`
    await navigateDirect(`${baseUrl}${K.demoCategoryPath }`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung von Sauberkeit')
    const assignmentBefore = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung entfernen bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]') && ![...document.querySelectorAll('.category-types__list li')].some((item)=>item.textContent.includes(${JSON.stringify(demoTypeName)}))`, 'Zuordnung entfernt')
    await require(categoryTypeDeleteRequests.length === assignmentBefore + 1, `Erwartet genau ein Zuordnungs-DELETE, erhielt ${categoryTypeDeleteRequests.length - assignmentBefore}`)
    const categoryTrigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${demoCategoryName}‘ löschen`)}]`
    await click(`document.querySelector(${JSON.stringify(categoryTrigger)})`, 'Kategorie löschen öffnen')
    const categoryDeleteBefore = categoryDeleteRequests.length
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`, 'Abhängige Kategorie löschen (Doppelklick)')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(demoUnitName)})`, 'Dialog bleibt mit betroffenem WC offen')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`, 'Fokus im offenen Dialog')
    await require(categoryDeleteRequests.length === categoryDeleteBefore + 1, `Erwartet genau ein Kategorie-DELETE, erhielt ${categoryDeleteRequests.length - categoryDeleteBefore}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Kategoriedialog schließen')
    return 'Prüfmerkmal, Prüfobjekt und Zuordnung entfernt; Kategorie nennt WC und bleibt offen (ein DELETE)'
  })

}

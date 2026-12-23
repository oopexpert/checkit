import { completeQuality, doorType, odorFreeQuality, profile, sinkType, wc10Unit, wc2Unit } from '../dataset.mjs'

export async function run(ctx) {
  const { step, navigateDirect, baseUrl, checkUrl, waitExpression, evaluate, require, clickFirstLine, pageState, send, restoreWindowViewport, checkCompletionRequests, clickText, completionPath, click, inspectLogin, doubleClick, until, pause, fill, ApiClient, accounts, CHECK_IDS, checkBase, checkReopenRequests, pressEscape, checkDeleteRequests, checkEntryWriteRequests, focusDescription, timeoutMs, recentResponses, logout, INSPECTION_IDS, S, K } = ctx


  await step('US-4.17 Offene Übersicht: Abschließen-Spalte im Kopf', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('luecken', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('luecken', ''))}&&!!document.querySelector('.check-overview__complete')`, 'Konkreter Abschlusslink der offenen Übersicht')
    const state = await evaluate(`(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right,width:r.width}};const label=[...document.querySelectorAll('.check-overview__completed dt')].find(e=>e.textContent.trim()==='Abgeschlossen am');const link=document.querySelector('.check-overview__complete');const continueLink=document.querySelector('.check-overview__continue');const column=document.querySelector('.check-overview__completed');const otherValues=[...document.querySelectorAll('.check-overview__metadata > div:not(.check-overview__completed) dd')].map(rect);const dateCell=column?.querySelector('dd:first-of-type');const del=[...document.querySelectorAll('.check-overview__header button')].find(e=>e.textContent.trim()==='Prüfung löschen');const meta=document.querySelector('.check-overview__metadata');return {label:label?rect(label):null,link:link?rect(link):null,completeDecoration:link&&getComputedStyle(link).textDecorationLine,continueDecoration:continueLink&&getComputedStyle(continueLink).textDecorationLine,href:link?.getAttribute('href'),times:column?.querySelectorAll('time').length,emptyDate:dateCell?rect(dateCell):null,actionGap:column&&getComputedStyle(column.querySelector('dd + dd')).marginTop,otherValues,del:del?rect(del):null,meta:meta?rect(meta):null}})()`)
    await require(state.label !== null, `Spaltenbeschriftung „Abgeschlossen am“ fehlt: ${JSON.stringify(state)}`)
    await require(state.completeDecoration === 'none', `Link „Prüfung abschließen“ darf nicht unterstrichen sein: ${JSON.stringify(state)}`)
    await require(state.continueDecoration === 'none', `Link „Fortsetzen“ darf nicht unterstrichen sein: ${JSON.stringify(state)}`)
    await require(state.times === 0, `Offene Prüfung darf in der Abschlussspalte kein time-Element zeigen: ${JSON.stringify(state)}`)
    await require(state.link !== null && state.link.top >= state.label.bottom, `Abschlusslink muss unter der Beschriftung liegen: ${JSON.stringify(state)}`)
    const otherDateBottom = state.otherValues.length ? Math.max(...state.otherValues.map((value) => value.bottom)) : 0
    await require(state.emptyDate !== null && state.otherValues.length > 0 && Math.abs(state.link.top - otherDateBottom - Number.parseFloat(state.actionGap)) <= 2, `Abschlusslink muss mit dem Abstand der Aktionszeile direkt unter den Datumswerten der anderen Spalten stehen: ${JSON.stringify(state)}`)
    await require(state.emptyDate.bottom > state.emptyDate.top, `Leere Datumszelle muss eine unsichtbare Textzeile reservieren: ${JSON.stringify(state)}`)
    await require(await evaluate(`document.querySelector('.check-overview__complete')?.getAttribute('href')===location.pathname+'/summary'`), `Abschlusslink muss auf die konkrete Zusammenfassung zeigen: ${JSON.stringify(state)}`)
    await require(state.link !== null && state.meta !== null && Math.abs(state.meta.right - state.link.right) <= 2, `Abschlusslink muss rechts am Kopfbereich liegen: ${JSON.stringify(state)}`)
    await require(state.del === null || Math.abs(state.del.width - state.link.width) <= 1, `Abschlusslink muss dieselbe Breite wie „Prüfung löschen“ haben: ${JSON.stringify(state)}`)
    await click(`document.querySelector('.check-overview__complete')`, 'Prüfung abschließen zur Zusammenfassung')
    await waitExpression(`location.pathname===${JSON.stringify(`${K.checkUrl ('luecken', '')}/summary`)}&&document.querySelector('.check-summary__units a')`, 'Konkreter Link zu fehlender Bewertung in der Zusammenfassung')
    await require(await evaluate(`document.querySelector('h1')?.textContent.trim()==='Prüfung abschließen'`), 'Zusammenfassung muss die Überschrift „Prüfung abschließen“ zeigen')
    return `Abschlusslink unter der Beschriftung, ohne Datum und mit gleicher Aktionsbreite; Zusammenfassung zeigt fehlende Bewertungen; ${await pageState()}`
  })


  await step('US-4.17 Lücken: Zusammenfassung und Link zur Erfassung', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('luecken')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('luecken'))}&&!!document.querySelector('.check-summary__units a')`, 'Konkreter Link der vollständigen Lückenliste')
    const text = await evaluate(`document.querySelector('.check-summary__content')?.innerText ?? ''`)
    await require(text.includes('3 Bewertungen fehlen.') && text.includes('2 Prüfmerkmale wurden begründet nicht bewertet.'), `Lückenzusammenfassung unvollständig: ${text}`)
    const links = await evaluate(`([...document.querySelectorAll('.check-summary__units a')]).map((link)=>({text:link.textContent.trim(),href:link.getAttribute('href')}))`)
    await require(links.length===3&&links.some((link)=>link.text===`${wc2Unit}: ${sinkType}, ${completeQuality}`)&&links.some((link)=>link.text===`${wc10Unit}: ${doorType}, ${odorFreeQuality}`)&&links.every((link)=>link.href?.includes('/units/')), `Erwartet alle drei verständlichen fehlenden Bewertungen als Links: ${JSON.stringify(links)}`)
    await require(await evaluate(`!![...document.querySelectorAll('a')].find((link)=>link.textContent.trim()==='Fehlende ausfüllen')&&!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Mit 3 fehlenden Bewertungen abschließen')`), 'Primär- oder Sekundäraktion fehlt')
    await clickFirstLine(`document.querySelector('.check-summary__units a')`, 'Linkzeile zur fehlenden Bewertung')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('luecken',`/units/${encodeURIComponent(wc2Unit)}/items/${sinkType}`))}&&!!document.querySelector('#capture-quantity')`, 'Konkretes Erfassungsfeld nach Linknavigation')
    return `3 fehlende Bewertungen verlinkt; begründetes Nichtbewerten genannt; ${await pageState()}`
  })


  await step('US-4.17 320 px: vollständige Zusammenfassung ohne Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('luecken')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('luecken'))}&&document.querySelectorAll('.check-summary__units a').length===3`, 'Lückenzusammenfassung vor 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelectorAll('.check-summary__units a').length===3&&document.querySelector('.check-summary__fill')&&document.querySelector('.check-summary__content button')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Liste und beide Aktionen bei 320 px ohne Seitenscroll')
      await require(await evaluate(`document.querySelector('.check-summary__units')?.innerText.includes('${wc10Unit}: ${doorType}, ${odorFreeQuality}')&&document.querySelector('.check-summary__content')?.innerText.includes('2 Prüfmerkmale wurden begründet nicht bewertet.')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Zusammenfassung unvollständig oder horizontaler Seitenscroll bei 320 px')
    } finally { await restoreWindowViewport() }
    return '3 Links, Hinweise und Aktionen bei 320 px vorhanden; kein horizontaler Seitenscroll'
  })


  await step('US-4.17 Lücken abschließen: Hinweis und h1-Fokus', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('luecken')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('luecken'))}&&!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Mit 3 fehlenden Bewertungen abschließen')`, 'Abschlussaktion mit drei Lücken')
    const before = checkCompletionRequests.length
    await clickText('button', 'Mit 3 fehlenden Bewertungen abschließen')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('luecken',''))}&&document.querySelector('.check-overview__completed')?.textContent.includes('Abgeschlossen am')`, 'Abgeschlossene Ansicht mit Zeitpunkt')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Abschluss auf h1')
    await require(checkCompletionRequests.length===before+1&&checkCompletionRequests.at(-1)?.path===K.completionPath ('luecken')&&checkCompletionRequests.at(-1)?.status===200, `Erwartet genau einen erfolgreichen POST ${K.completionPath ('luecken')}, erhalten ${JSON.stringify(checkCompletionRequests.slice(before))}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unerwartete Erfolgsmeldung nach Zustandswechsel')
    return `Ein POST /completion (200); Abgeschlossen am sichtbar, h1 fokussiert; ${await pageState()}`
  })


  await step('US-4.17 Abgeschlossen: nur lesbar und Erfassung leitet um', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen','')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen',''))}&&[...document.querySelectorAll('.check-overview__item-name')].some(link=>link.tagName==='A'&&link.textContent.trim()==='${doorType}')`, 'Konkreter Link zum abgeschlossenen Prüfmerkmal Tür')
    const doorLink = `[...document.querySelectorAll('.check-overview__item-name')].find((link)=>link.textContent.trim()==='${doorType}')`
    await click(doorLink, 'Link Tür zur Erfassung im Lesemodus')
    const doorPath = K.checkUrl ('abgeschlossen',`/units/${encodeURIComponent(wc2Unit)}/items/${encodeURIComponent(doorType)}`)
    await waitExpression(`location.pathname===${JSON.stringify(doorPath)}&&!!document.querySelector('#capture-quantity')`, 'Erfassungsseite Tür im Lesemodus')
    await require(await evaluate(`!document.body.innerText.includes('Diese Prüfung ist abgeschlossen und kann nur gelesen werden.')&&!document.querySelector('.check-capture__progress')&&!document.querySelector('.check-capture__readonly')`), 'Lesemodus zeigt noch Prüfungsinformationen (Hinweissatz oder Fortschritt) statt nur der Zeilen')
    await require(await evaluate(`document.body.innerText.includes('Tür verschlossen, kein Zutritt')`), 'Prüfmerkmalbegründung Tür verschlossen fehlt im Lesemodus')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.readOnly===true&&[...document.querySelectorAll('#capture-rating-0,#capture-rating-1,#capture-rating-2')].every(field=>field.readOnly)`), 'Menge und Bewertungsfelder der Tür müssen readonly sein')
    // Begründet nicht bewertete Zeilen in der Ansicht: "(nicht bewertet)" hinter dem Namen, kein zweiter Statustext, kein Rahmen um die Zeile, keine Überlappung.
    const reasonedRows = await evaluate(`(()=>{const rows=[...document.querySelectorAll('.check-capture__rating--reasoned')];return {count:rows.length,labels:rows.map(row=>row.querySelector('label').textContent.trim()),hints:rows.filter(row=>row.querySelector('.check-capture__hint')).length,valueFields:rows.filter(row=>row.querySelector('.check-capture__rating-input')).length,counters:document.querySelectorAll('.check-capture__rating-reason .check-capture__hint').length,radii:rows.map(row=>getComputedStyle(row).borderTopLeftRadius+'/'+getComputedStyle(row).borderTopRightRadius),reasonGaps:rows.filter(row=>row.querySelector('.check-capture__rating-reason')).map(row=>Math.round(row.querySelector('.check-capture__rating-reason').getBoundingClientRect().top-row.querySelector('.check-capture__rating-heading').getBoundingClientRect().bottom)),outlines:rows.map(row=>getComputedStyle(row).outlineStyle),overlaps:rows.slice(1).filter((row,index)=>row.getBoundingClientRect().top<rows[index].getBoundingClientRect().bottom-0.5).length}})()`)
    await require(reasonedRows.count>0&&reasonedRows.labels.every(label=>label.endsWith(' (nicht bewertet)'))&&reasonedRows.hints===0&&reasonedRows.valueFields===0&&reasonedRows.counters===0&&reasonedRows.radii.every(radius=>radius==='0px/0px')&&reasonedRows.reasonGaps.every(gap=>gap>=10)&&reasonedRows.outlines.every(style=>style==='none')&&reasonedRows.overlaps===0, `Begründet nicht bewertete Zeilen im Lesemodus: Name mit "(nicht bewertet)", kein Statustext, kein Wertefeld, kein Zeichenzähler, gerade Trennlinien, >= 10 px über der Begründung, kein Zeilenrahmen, keine Überlappung erwartet: ${JSON.stringify(reasonedRows)}`)
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen','')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen',''))}&&[...document.querySelectorAll('.check-overview__item-name')].some(link=>link.tagName==='A'&&link.textContent.trim()==='${sinkType}')`, 'Konkreter Link zum abgeschlossenen Prüfmerkmal Waschbecken')
    const reasonedLink = `[...document.querySelectorAll('.check-overview__item-name')].filter((link)=>link.textContent.trim()==='${sinkType}').at(-1)`
    await click(reasonedLink, 'Link begründet nicht bewertetes Waschbecken zur Erfassung')
    const reasonedPath = K.checkUrl ('abgeschlossen',`/units/${encodeURIComponent(wc10Unit)}/items/${sinkType}`)
    await waitExpression(`location.pathname===${JSON.stringify(reasonedPath)}&&[...document.querySelectorAll('.check-capture__reason')].some(element=>element.getClientRects().length>0&&element.innerText.trim()==='Prüfmerkmal nicht bewertet: Prüfmerkmal nicht vorhanden')`, 'Begründetes Nichtbewerten im Lesemodus des Waschbeckens sichtbar')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.value===''&&document.querySelector('#capture-quantity')?.readOnly===true`), 'Begründetes Nichtbewerten muss ohne Menge lesbar sein')
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen',`/units/${encodeURIComponent(wc10Unit)}/items/${encodeURIComponent(doorType)}`)}`)
    const missingPath = K.checkUrl ('abgeschlossen',`/units/${encodeURIComponent(wc10Unit)}/items/${encodeURIComponent(doorType)}`)
    await waitExpression(`location.pathname===${JSON.stringify(missingPath)}&&!!document.querySelector('#capture-rating-0')`, 'Erfassungsseite Tür mit fehlender Qualitätsbewertung')
    await require(await evaluate(`document.body.innerText.includes('Fehlt: nicht bewertet')`), 'Fehlende Zeile muss im Lesemodus textlich gekennzeichnet sein')
    await require(await evaluate(`[...document.querySelectorAll('.check-capture__rating-input input')].every(field=>field.readOnly)`), 'Fehlende Bewertung muss ebenfalls readonly sein')
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen',`/units/${encodeURIComponent(wc2Unit)}/items/${sinkType}`)}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen',`/units/${encodeURIComponent(wc2Unit)}/items/${sinkType}`))}&&!!document.querySelector('#capture-quantity')`, 'Erfassungsdirektaufruf bleibt im Lesemodus auf dem konkreten Prüfmerkmal')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.readOnly===true`), 'Erfassungsfeld im Direktaufruf nicht readonly')
    // Nur-Lese-Ansicht: bewertete Zeilen zeigen nur Name, Feld und "von N erfüllt" in EINER Zeile (Name senkrecht mittig zum Feld, kein zweiter Statustext);
    // Menge am rechten Rand; keine Zeile "Gespeichert"; kein Button unten, oben links "Zurück zur Prüfung".
    const readOnlyView = await evaluate(`(()=>{const mid=(box)=>(box.top+box.bottom)/2;const rows=[...document.querySelectorAll('.check-capture__rating--rated')];const nameGaps=rows.map(row=>{const range=document.createRange();range.selectNodeContents(row.querySelector('label'));return Math.abs(mid(range.getBoundingClientRect())-mid(row.querySelector('input').getBoundingClientRect()))});const back=document.querySelector('.check-capture__topbar .check-capture__overview-link');const bar=document.querySelector('.check-capture__topbar').getBoundingClientRect();const headingRow=document.querySelector('.check-capture__heading-row').getBoundingClientRect();const unit=document.querySelector('.check-capture__unit')||document.querySelector('#capture-quantity');return {rated:rows.length,hints:rows.filter(row=>row.querySelector('.check-capture__hint')).length,suffixes:rows.map(row=>row.querySelector('.check-capture__rating-input span')?.textContent.trim()),nameGaps,backText:back?.textContent.trim(),backFromLeft:back?back.getBoundingClientRect().left-bar.left:null,topbarLinks:document.querySelectorAll('.check-capture__topbar a').length,bottomButtons:document.querySelectorAll('.check-capture__actions').length,quantityGap:headingRow.right-unit.getBoundingClientRect().right,quantityBoxWidth:document.querySelector('.check-capture__quantity-field').getBoundingClientRect().width,headingLines:Math.round(document.querySelector('h1').getBoundingClientRect().height/parseFloat(getComputedStyle(document.querySelector('h1')).lineHeight)),statusText:document.querySelector('.check-capture__status')?.textContent.trim()}})()`)
    await require(readOnlyView.rated>0&&readOnlyView.hints===0&&readOnlyView.nameGaps.every(gap=>gap<=2)&&readOnlyView.suffixes.every(text=>text?.startsWith('von ')&&text.endsWith(' erfüllt')), `Bewertete Zeilen im Lesemodus: Name mittig zum Feld (<= 2 px), "von N erfüllt", kein Statustext erwartet: ${JSON.stringify(readOnlyView)}`)
    await require(readOnlyView.quantityGap>=0&&readOnlyView.quantityGap<=2, `Menge steht nicht am rechten Rand der Überschriftzeile: ${JSON.stringify(readOnlyView)}`)
    await require(readOnlyView.quantityBoxWidth<=200&&readOnlyView.headingLines===1, `Die Überschrift hat zu wenig Platz (Mengenbox ${readOnlyView.quantityBoxWidth} px, ${readOnlyView.headingLines} Zeilen): ${JSON.stringify(readOnlyView)}`)
    await require(readOnlyView.statusText==='', `Die Ansicht zeigt noch eine Statuszeile statt nichts: ${JSON.stringify(readOnlyView.statusText)}`)
    await require(readOnlyView.backText==='Zurück zur Prüfung'&&readOnlyView.backFromLeft<=2&&readOnlyView.topbarLinks===1&&readOnlyView.bottomButtons===0, `Ansicht: oben links nur "Zurück zur Prüfung", kein Button unten erwartet: ${JSON.stringify(readOnlyView)}`)
    const rowGaps = await evaluate(`(()=>{const rows=[...document.querySelectorAll('.check-capture__rating--readonly')];return rows.map((row,index)=>{const box=row.getBoundingClientRect();const parts=[...row.children].filter(child=>!child.classList.contains('visually-hidden')&&getComputedStyle(child).display!=='none').map(child=>child.getBoundingClientRect());const top=Math.min(...parts.map(part=>part.top));const bottom=Math.max(...parts.map(part=>part.bottom));const lineBelow=rows[index+1]?rows[index+1].getBoundingClientRect().top:box.bottom;return {above:Math.round(top-(box.top+1)),below:Math.round(lineBelow-bottom)}})})()`)
    await require(rowGaps.length>0&&rowGaps.every(gap=>Math.abs(gap.above-gap.below)<=2), `Inhalt der Zeilen steht nicht mittig zwischen den Trennlinien (Abstand oben/unten in px): ${JSON.stringify(rowGaps)}`)
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen',''))}&&!!document.querySelector('.check-overview__items')`, 'Zusammenfassungsaufruf leitet weiterhin zur Übersicht um')
    return 'Abgeschlossene Übersicht verlinkt in readonly Erfassung; Begründung und fehlende Zeile lesbar; ausgeschlossene Prüfobjekte ohne Link'
  })


  await step('US-4.17 Abgeschlossene Übersicht: Kopfbereich ohne Zähl- und Zustandszeilen, Angaben in einer Zeile', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen','')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen',''))}&&!!document.querySelector('.check-overview__completed')`, 'Abgeschlossene Übersicht mit Kopfbereich')
    const r = await evaluate(`(()=>{const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,left:r.left,right:r.right}};const dts=[...document.querySelectorAll('.check-overview__metadata dt')].map(dt=>({text:dt.textContent.trim(),rect:rect(dt)}));const values=[...document.querySelectorAll('.check-overview__metadata > div:not(.check-overview__completed) dd')].map(rect);const completed=document.querySelector('.check-overview__completed');const completedDate=completed?.querySelector('dd:first-of-type');const reopen=document.querySelector('.check-overview__reopen');const del=[...document.querySelectorAll('.check-overview__header button')].find(b=>b.textContent.trim()==='Prüfung löschen');const h1=document.querySelector('h1');const back=document.querySelector('.check-overview__back');const body=document.body.innerText;return {labels:dts.map(d=>d.text),dts,values,completedDate:completedDate?rect(completedDate):null,reopen:reopen?rect(reopen):null,actionGap:completed?.querySelector('dd + dd')?getComputedStyle(completed.querySelector('dd + dd')).marginTop:null,heading:rect(h1),back:back?rect(back):null,backMargin:getComputedStyle(back).marginBlockEnd,backText:back?.textContent.trim(),backHref:back?.getAttribute('href'),del:del?rect(del):null,zaehlzeile:!!document.querySelector('.check-overview__counts')||body.includes('Prüfobjekte, ')||body.includes('Prüfobjekt, '),keineFehlenden:body.includes('Es fehlen keine Bewertungen'),zustand:dts.some(d=>d.text==='Zustand'),doppelt:(body.match(/Abgeschlossen am/g)||[]).length}})()`)
    await require(!r.zaehlzeile && !r.keineFehlenden && !r.zustand && r.doppelt === 1, `Kopfbereich zeigt noch Zähl-, Zustands- oder doppelte Abschlusszeilen: ${JSON.stringify(r)}`)
    await require(r.labels.includes('Angelegt am') && r.labels.includes('Abgeschlossen am') && r.dts.every((d) => Math.abs(d.rect.top - r.dts[0].rect.top) < 4), `Angaben müssen in einer Zeile stehen: ${JSON.stringify(r.dts)}`)
    const otherDateBottom = r.values.length ? Math.max(...r.values.map((value) => value.bottom)) : 0
    await require(r.completedDate !== null && r.values.length > 0 && (r.reopen === null || Math.abs(r.reopen.top - otherDateBottom - Number.parseFloat(r.actionGap)) <= 2),
    `„Wieder öffnen“ muss mit dem Abstand der Aktionszeile direkt unter den Datumswerten der anderen Spalten stehen: ${JSON.stringify({ values: r.values, date: r.completedDate, reopen: r.reopen, actionGap: r.actionGap })}`)
    await require(r.back && r.backText === 'Zu den Prüfungen' && r.backHref === '/my-clients/Abschluss/checks'
      && r.back.bottom <= r.heading.top && Math.abs(r.back.left - r.heading.left) < 1 && r.backMargin === '12px',
    `Zurück-Link muss links oberhalb der h1 mit Abstand wie auf der Erfassungsseite stehen: ${JSON.stringify({ back: r.back, heading: r.heading, margin: r.backMargin, text: r.backText, href: r.backHref })}`)
    await require(r.del === null || (r.del.top < r.heading.bottom && r.del.bottom > r.heading.top && r.del.left > r.heading.left), `Prüfung löschen (nur für Manager vorhanden) muss rechts in der Zeile der Überschrift stehen: ${JSON.stringify({ heading: r.heading, del: r.del })}`)
    await click(`document.querySelector('.check-overview__back')`, 'Zu den Prüfungen von der Prüfungsübersicht')
    await waitExpression(`location.pathname==='/my-clients/Abschluss/checks'&&!!document.querySelector('.checks-list')`, 'Prüfungsliste nach Rücknavigation')
    return `Zurück-Link links oberhalb h1 (Abstand ${r.backMargin}), Klick öffnet Prüfungsliste; Beschriftungen ${r.labels.join(', ')} in einer Zeile; keine Zähl- oder Zustandszeile; "Abgeschlossen am" einmal`
  })


  await step('US-4.17 Offene Übersicht bei 320 px: Aktionsbreite und kein Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('komplett', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('komplett', ''))}&&!!document.querySelector('.check-overview__completed dt')`, 'Abschlussspalte der offenen Prüfung komplett vor 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!!document.querySelector('.check-overview__completed dt')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Abschlussspalte bei 320 px ohne Seitenscroll')
      await waitExpression(`!!document.querySelector('.check-overview__complete')`, 'Abschlusslink nach responsive Umbruch')
      const state = await evaluate(`(()=>{const link=document.querySelector('.check-overview__complete');const del=[...document.querySelectorAll('.check-overview__header button')].find(e=>e.textContent.trim()==='Prüfung löschen');const rect=e=>{const r=e.getBoundingClientRect();return {top:r.top,left:r.left,right:r.right,width:r.width}};return {link:link?rect(link):null,del:del?rect(del):null,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth}})()`)
      await require(state.scrollWidth <= state.clientWidth, `Seitenscroll bei 320 px: ${JSON.stringify(state)}`)
      await require(state.link !== null && state.link.right <= state.clientWidth, `Abschlusslink ragt bei 320 px aus dem Viewport: ${JSON.stringify(state)}`)
      await require(state.del === null || state.link?.width === state.del.width, `Aktionsbreite springt bei 320 px: ${JSON.stringify(state)}`)
    } finally { await restoreWindowViewport() }
    return 'Abschlusslink bei 320 px vollständig erreichbar, Aktionsbreite bleibt stabil, kein Seitenscroll'
  })
  await step('US-4.17 Prüfmerkmale als Tabelle mit vier Spalten und eigener Mengenspalte', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&document.querySelectorAll('.check-overview__items tbody th[scope="row"]').length>0`, 'Prüfmerkmaltabelle mit Zeilenköpfen')
    const table = await evaluate(`(()=>{const table=document.querySelector('.check-overview__items');const headers=[...table.querySelectorAll('thead th')].map(cell=>cell.textContent.trim());const row=[...table.querySelectorAll('tbody tr.check-overview__item')].find(entry=>entry.querySelector('th[scope="row"]')?.textContent.trim()==='${sinkType}');return {headers,columns:row?.cells.length,quantity:row?.querySelector('.check-overview__item-quantity')?.textContent.trim(),name:row?.querySelector('th[scope="row"]')?.textContent.trim(),status:row?.querySelector('.check-overview__item-status')?.textContent.trim(),link:row?.querySelector('th[scope="row"] a')?.getAttribute('href')}})()`)
    await require(table.headers.join('|') === 'Prüfmerkmal|Menge|Hinweis|Zustand', `Spaltenköpfe fehlen oder sind nicht korrekt: ${JSON.stringify(table.headers)}`)
    await require(table.columns === 4, `Prüfmerkmalzeile muss vier Spalten verwenden: ${JSON.stringify(table)}`)
    await require(table.name === sinkType && table.quantity === '2 Stück' && table.status === 'Offen' && table.link, `Prüfmerkmalname, Link, separate Menge oder Zustand fehlt: ${JSON.stringify(table)}`)
    return 'Vier Spalten semantisch benannt; Menge getrennt vom Prüfmerkmal, Name als Link'
  })

  await step('US-4.17 Begründungshinweis ist in der betroffenen Prüfmerkmalzeile zugänglich', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&[...document.querySelectorAll('.check-overview__item')].some(row=>row.querySelector('th[scope="row"]')?.textContent.trim()==='${doorType}')`, 'Begründetes Prüfmerkmal Tür in der abgeschlossenen Übersicht')
    const state = await evaluate(`(()=>{const row=[...document.querySelectorAll('.check-overview__item')].find(entry=>entry.querySelector('th[scope="row"]')?.textContent.trim()==='${doorType}');const hint=row?.querySelector('.check-overview__reasoned-hint');const description=hint?.querySelector('.visually-hidden');const icon=hint?.querySelector('svg');const style=hint&&getComputedStyle(hint);const background=row&&getComputedStyle(row.closest('.check-overview__unit')).backgroundColor;const rgb=value=>value.match(/[\\d.]+/g)?.slice(0,3).map(Number)??[];const luminance=value=>{const [r,g,b]=rgb(value).map(component=>component/255).map(component=>component<=.04045?component/12.92:((component+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b};const contrast=style&&background?(Math.max(luminance(style.color),luminance(background))+.05)/(Math.min(luminance(style.color),luminance(background))+.05):0;return {hint:hint?.getAttribute('aria-label'),description:description?.textContent.trim(),title:hint?.getAttribute('title'),tabIndex:hint?.tabIndex,iconHidden:icon?.getAttribute('aria-hidden'),iconPaths:icon?.querySelectorAll('path').length??0,color:style?.color,background,contrast,doorStatus:row?.querySelector('.check-overview__item-status')?.textContent.trim(),cleanRowHasHint:[...document.querySelectorAll('.check-overview__item')].find(entry=>entry.querySelector('th[scope="row"]')?.textContent.trim()==='${sinkType}')?.querySelector('.check-overview__reasoned-hint')!==null,reasonedSummary:document.querySelector('.check-overview__summary')?.innerText.includes('Prüfmerkmal begründet nicht bewertet')??false}})()`)
    await require(state.hint === 'Prüfmerkmal begründet nicht bewertet', `Hinweisdreieck fehlt in der Begründungszeile oder nennt den falschen Hinweis: ${JSON.stringify(state)}`)
    await require(state.description === 'Prüfmerkmal begründet nicht bewertet' && state.title === state.description && state.tabIndex === 0, `Hinweistext muss für Screenreader und Tastatur erreichbar sein: ${JSON.stringify(state)}`)
    await require(state.iconHidden === 'true' && state.iconPaths > 0, `Warndreieck muss als Symbolform sichtbar und vor Assistenztechnik verborgen sein: ${JSON.stringify(state)}`)
    await require(state.contrast >= 3, `Warndreieck-Kontrast unter 3:1: ${JSON.stringify(state)}`)
    await require(state.doorStatus === 'Bewertet', `Begründete, erledigte Zeile muss ihren Haken behalten: ${JSON.stringify(state)}`)
    await require(state.cleanRowHasHint === false, `Nicht begründete Waschbecken-Zeile darf kein Warndreieck zeigen: ${JSON.stringify(state)}`)
    await require(state.reasonedSummary === false, `Übersicht zeigt weiterhin die entfallene Zusammenfassung begründeter Prüfmerkmale: ${JSON.stringify(state)}`)
    return `Dreieck nur an Tür, Text per Screenreader und Tastatur, Haken erhalten, Kontrast ${state.contrast.toFixed(2)}:1`
  })

  await step('US-4.17 Prüfmerkmal-Tabelle bei 320 px ohne Seitenscroll und Mengen fluchten', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&document.querySelectorAll('.check-overview__items').length===2`, 'Beide Prüfmerkmaltabellen der abgeschlossenen Prüfung')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelectorAll('.check-overview__items').length===2&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Beide Prüfmerkmaltabellen bei 320 px ohne Seitenscroll')
      const state = await evaluate(`(()=>{const tables=[...document.querySelectorAll('.check-overview__items')];const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,width:r.width}};return {clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,tables:tables.map(table=>({rect:rect(table),names:[...table.querySelectorAll('tbody th[scope="row"]')].map(cell=>rect(cell)),quantities:[...table.querySelectorAll('.check-overview__item-quantity')].filter(cell=>cell.textContent.trim()).map(cell=>rect(cell))}))}})()`)
      await require(state.scrollWidth <= state.clientWidth, `Seitenscroll bei 320 px durch Prüfmerkmaltabellen: ${JSON.stringify(state)}`)
      await require(state.tables.every(table=>table.rect.left>=0&&table.rect.right<=state.clientWidth), `Prüfmerkmaltabelle ragt bei 320 px über den Viewport: ${JSON.stringify(state.tables)}`)
      await require(state.tables.every(table=>table.names.every(name=>name.left>=table.rect.left&&name.right<=table.rect.right)), `Prüfmerkmalname liegt bei 320 px nicht vollständig im Viewport: ${JSON.stringify(state.tables)}`)
      await require(state.tables.every(table=>table.quantities.length<2||Math.max(...table.quantities.map(cell=>cell.right))-Math.min(...table.quantities.map(cell=>cell.right))<1), `Mengenspalte fluchtet innerhalb mindestens einer Karte nicht: ${JSON.stringify(state.tables)}`)
    } finally { await restoreWindowViewport() }
    return 'Tabellen und Namen vollständig sichtbar; Mengen innerhalb der Karte rechtsbündig; kein Seitenscroll bei 320 px'
  })

  await step('US-4.17 Komplett: Zusammenfassung ohne Lücken', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('komplett')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('komplett'))}&&document.querySelector('.check-summary__missing')?.textContent.trim()==='Es fehlen keine Bewertungen.'`, 'Zusammenfassung ohne fehlende Bewertungen')
    await require(await evaluate(`!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`), 'Primäraktion zum Abschließen fehlt')
    return 'Es fehlen keine Bewertungen; Prüfung abschließen ist verfügbar, blieb unangetastet'
  })


  await step('US-4.17 Leer als Manager: zwölf Lücken und Abschluss', async () => {
    await K.inspectLogin ('anna', 'US-4.17 Managerin anna')
    await navigateDirect(`${baseUrl}${K.checkUrl ('leer')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('leer'))}&&!!document.querySelector('.check-summary__units a')`, 'Konkrete Lückenliste der leeren Prüfung')
    const summary = await evaluate(`document.querySelector('.check-summary__content')?.innerText??''`)
    const missingLinks = await evaluate(`document.querySelectorAll('.check-summary__units a').length`)
    await require(summary.includes('12 Bewertungen fehlen.')&&missingLinks===12&&summary.includes('Sie können sie wieder öffnen.'), `Leere Prüfung/Managerhinweis unerwartet: links=${missingLinks}; ${summary}`)
    await clickText('button', 'Mit 12 fehlenden Bewertungen abschließen')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('leer',''))}&&!!document.querySelector('.check-overview__completed')`, 'Leere Prüfung abgeschlossen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Managerabschluss auf h1')
    return '12 Bewertungen vollständig verlinkt; Managerhinweis; Abschluss ohne Bewertungen erfolgreich'
  })


  await step('US-4.17 Doppelklick: genau ein Abschluss, Wiederaufruf lesend', async () => {
    await K.inspectLogin ('ben', 'US-4.17 Prüfer ben für Doppelklick')
    await navigateDirect(`${baseUrl}${K.checkUrl ('doppelklick')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('doppelklick'))}&&!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`, 'Zusammenfassung vor Doppelklick')
    const before = checkCompletionRequests.length
    await doubleClick(` [...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`, 'Prüfung abschließen doppelklicken')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('doppelklick',''))}&&!!document.querySelector('.check-overview__completed')`, 'Doppelklick-Abschlussansicht')
    await until(() => checkCompletionRequests.length >= before + 1, 'Abschlussanfrage im Netzwerkmitschnitt')
    await pause(500)
    const requests = checkCompletionRequests.slice(before).filter((request)=>request.path===K.completionPath ('doppelklick'))
    await require(requests.length===1&&requests[0]?.status===200, `Doppelklick muss genau einen POST mit 200 senden: ${JSON.stringify(requests)}`)
    await navigateDirect(`${baseUrl}${K.checkUrl ('doppelklick')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('doppelklick',''))}&&!!document.querySelector('.check-overview__completed')`, 'Veraltete Zusammenfassung leitet zur Ansicht um')
    return 'Doppelklick genau ein POST /completion; Zusammenfassungsdirektaufruf leitet um'
  })


  await step('US-4.17 Parallel: Abschluss während Eingabe verwirft Speichern sichtbar', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('parallel',`/units/${encodeURIComponent(wc2Unit)}/items/${sinkType}`)}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('parallel',`/units/${encodeURIComponent(wc2Unit)}/items/${sinkType}`))}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, 'Menge und Bewertung im parallelen Erfassungsbildschirm')
    const entered = '1'
    await fill('#capture-rating-0', entered)
    const api = new ApiClient(baseUrl, 'anna')
    await api.login(accounts.anna.username, accounts.anna.password)
    await api.post(`/api/clients/Abschluss/checks/${CHECK_IDS.parallel}/completion`, {}, [200])
    await click(`document.querySelector('#capture-quantity')`, 'Feld verlassen und Schreibvorgang auslösen')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Diese Prüfung wurde abgeschlossen. Ihre letzten Eingaben wurden nicht übernommen.'&&document.querySelector('#capture-quantity')?.readOnly&&document.activeElement===document.querySelector('h1')`, 'CHECK_COMPLETED-Status, lesend und Fokus auf h1')
    await require(await evaluate(`document.querySelector('#capture-rating-0')?.value===${JSON.stringify(entered)}&&document.querySelector('#capture-rating-0')?.readOnly`), 'Eingegebener Wert bleibt sichtbar und die Seite ist lesend')
    return 'Hintergrundabschluss per anna-API mit ApiClient/CSRF; Ben bleibt lesend, Wert sichtbar und Konfliktstatus gemeldet'
  })


  await step('US-4.17 404: Prüfung nicht mehr vorhanden', async () => {
    const unknownCheck = 'a4c10000-0000-4000-8000-000000000099'
    const missingPath = `${K.checkBase }/${unknownCheck}/summary`
    await navigateDirect(`${baseUrl}${missingPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(missingPath)}&&document.querySelector('[role=alert]')?.textContent.trim()==='Diese Prüfung existiert nicht mehr.'&&[...document.querySelectorAll('a')].some((link)=>link.textContent.trim()==='Zur Prüfungsliste')`, '404 Nicht-mehr-vorhanden-Seite mit Link zur Prüfungsliste')
    return 'CHECK_NOT_FOUND zeigt „Diese Prüfung existiert nicht mehr.“ und Link zur Prüfungsliste'
  })


  // US-4.18 verwendet ausschliesslich Datenbasis basis (Mandant Abschluss, Konten anna/ben).
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf: --only "US-4.18" --login anna.
  // Pruefungen: abgeschlossen (nur lesen), wiederoeffnen (Manager-Doppelklick, danach ben), bereitsOffen (zweites Fenster).
  // Folgezustand: wiederoeffnen und bereitsOffen offen, alle anderen unveraendert; fuer einen weiteren Lauf basis neu einspielen.
  // Der 404-Pfad ist durch US-4.17 abgedeckt. Ohne --only ueberspringt step() die Schritte, weil der Volllauf basis nicht hat.
  const reopenPath = (key) => K.completionPath (key)


  await step('US-4.18 Prüfer ohne Aktion und API-Rechtsschutz', async () => {
    await K.inspectLogin ('ben', 'US-4.18 Prüfer ben')
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&!!document.querySelector('.check-overview__items')`, 'Konkrete abgeschlossene Prüfungsansicht')
    await require(await evaluate(`![...document.querySelectorAll('button')].some((button)=>button.textContent.trim()==='Wieder öffnen')`), 'Prüfer sieht unerwartet die Aktion „Wieder öffnen“')
    const benApi = new ApiClient(baseUrl, 'ben')
    await benApi.login(accounts.ben.username, accounts.ben.password)
    const rejected = await benApi.request('DELETE', reopenPath('abgeschlossen'), undefined, [403])
    await require(rejected?.code === 'FORBIDDEN', `Prüfer-API muss FORBIDDEN liefern, erhalten: ${JSON.stringify(rejected)}`)
    const unchanged = await benApi.get(`/api/clients/Abschluss/checks/${CHECK_IDS.abgeschlossen}`)
    await require(unchanged.state === 'COMPLETED', `Prüfung wurde nach verbotener Aktion verändert: ${unchanged.state}`)
    return 'Kein Wiederöffnen-Button; DELETE mit CSRF 403 FORBIDDEN, Prüfung bleibt COMPLETED'
  })


  await step('US-4.18 Manager sieht Aktion bei 320 px', async () => {
    await K.inspectLogin ('anna', 'US-4.18 Managerin anna')
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    const reopenButton = `[...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Wieder öffnen')`
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&!!${reopenButton}`, 'Wiederöffnen-Aktion der Managerin')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    let reopenWidth
    try {
      await waitExpression(`innerWidth===320&&!!${reopenButton}&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Manageraktion bei 320 px ohne Seitenscroll')
      const buttons = await evaluate(`(()=>{const reopen=${reopenButton};const remove=document.querySelector('.check-overview__header .delete-entity-action--compact > button');const rect=e=>{const r=e.getBoundingClientRect();return {width:r.width,height:r.height,left:r.left,right:r.right}};return {reopen:rect(reopen),remove:rect(remove),scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth}})()`)
      await require(Math.abs(buttons.reopen.width - buttons.remove.width) < 1
        && buttons.reopen.height > 0 && buttons.reopen.left >= 0 && buttons.reopen.right <= buttons.clientWidth
        && buttons.scrollWidth <= buttons.clientWidth, `Wieder öffnen und Prüfung löschen müssen gleich breit, sichtbar und bei 320 px ohne Seitenscroll sein: ${JSON.stringify(buttons)}`)
      reopenWidth = buttons.reopen.width
    } finally { await restoreWindowViewport() }
    return `Wieder öffnen und Prüfung löschen je ${reopenWidth.toFixed(0)} px breit; 320 px ohne horizontalen Seitenscroll`
  })

  await step('US-4.18 Wieder öffnen behält beim Warten die Breite', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    const path = reopenPath('abgeschlossen')
    const reopenButton = `document.querySelector('.check-overview__reopen')`
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&!!${reopenButton}`, 'Abgeschlossene Manageransicht mit Wiederöffnen-Aktion')
    await evaluate(`(()=>{const nativeFetch=window.fetch.bind(window);window.__us418Pending=false;window.fetch=(input,init)=>{const url=String(input&&input.url?input.url:input);const method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();if(method==='DELETE'&&url.endsWith(${JSON.stringify(path)})){window.__us418Pending=true;return new Promise(()=>{})}return nativeFetch(input,init)}})()`)
    const before = await evaluate(`(()=>${reopenButton}.getBoundingClientRect().width)()`)
    await click(reopenButton, 'Wieder öffnen für Wartetext-Breitenprüfung')
    await waitExpression(`window.__us418Pending===true&&${reopenButton}?.textContent.trim()==='Prüfung wird wieder geöffnet…'`, 'Wartetext der Wiederöffnen-Aktion')
    const during = await evaluate(`(()=>{const button=${reopenButton};return {width:button.getBoundingClientRect().width,text:button.textContent.trim()}})()`)
    await require(Math.abs(before - during.width) < 1, `Knopfbreite darf beim Wartetext nicht springen: vorher ${before}px, währenddessen ${JSON.stringify(during)}`)
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&!!document.querySelector('.check-overview__reopen')`, 'Abgeschlossene Ansicht nach abgebrochener Breitenprüfung')
    return `Breite vor und während „${during.text}“ unverändert: ${during.width.toFixed(0)} px; Request künstlich gehalten und vor Ausführung verlassen`
  })


  await step('US-4.18 Manager öffnet wieder mit Doppelklick-Schutz', async () => {
    await navigateDirect(`${baseUrl}${K.checkUrl ('wiederoeffnen', '')}`)
    const reopenButton = `[...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Wieder öffnen')`
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('wiederoeffnen', ''))}&&!!${reopenButton}`, 'Wiederöffnen-Schaltfläche vor Doppelklick')
    const api = new ApiClient(baseUrl, 'anna')
    await api.login(accounts.anna.username, accounts.anna.password)
    const beforeDetail = await api.get(`/api/clients/Abschluss/checks/${CHECK_IDS.wiederoeffnen}`)
    const before = checkReopenRequests.length
    await doubleClick(reopenButton, 'Wieder öffnen doppelklicken')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('wiederoeffnen', ''))}&&!!document.querySelector('.check-overview__progress')&&!!document.querySelector('.check-overview__continue')`, 'Bearbeitbare Übersicht nach Wiederöffnen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Wiederöffnen auf Hauptüberschrift')
    await until(() => checkReopenRequests.length >= before + 1, 'Wiederöffnungsanfrage im Netzwerkmitschnitt')
    await pause(500)
    const requests = checkReopenRequests.slice(before).filter((request) => request.path === reopenPath('wiederoeffnen'))
    await require(requests.length === 1 && requests[0]?.status === 200, `Doppelklick muss genau ein DELETE mit 200 senden: ${JSON.stringify(requests)}`)
    await require(await evaluate(`!!document.querySelector('.check-overview__progress')&&!!document.querySelector('.check-overview__continue')&&!!document.querySelector('.check-overview__complete')&&!document.querySelector('[role=alert]')`), 'Offener Zustand, Erfassungsaktionen oder Abschlusslink fehlen oder unerwartete Erfolgsmeldung sichtbar')
    const detail = await api.get(`/api/clients/Abschluss/checks/${CHECK_IDS.wiederoeffnen}`)
    await require(detail.state === 'OPEN' && detail.summary.missing === 3 && !detail.completedAt, `Wiederöffnen änderte Daten oder Abschlusszeitpunkt unerwartet: ${JSON.stringify({ state: detail.state, missing: detail.summary.missing, completedAt: detail.completedAt })}`)
    const values = (value) => value.units.map((unit) => ({ name: unit.name, items: unit.items.map((item) => ({ checkElementType: item.checkElementType, quantity: item.quantity, reason: item.reason, ratings: item.ratings.map((rating) => ({ qualityElementType: rating.qualityElementType, value: rating.value, state: rating.state })) })) }))
    await require(JSON.stringify(values(detail)) === JSON.stringify(values(beforeDetail)), 'Menge, Bewertungen oder Begründungen wurden beim Wiederöffnen verändert')
    return 'Genau ein DELETE (200); offen/bearbeitbar mit 3 Lücken, Mengen/Bewertungen/Begründungen erhalten, completedAt fehlt; h1 fokussiert, keine Erfolgsmeldung'
  })


  await step('US-4.18 Prüfer arbeitet an wieder geöffneter Prüfung weiter', async () => {
    await K.inspectLogin ('ben', 'US-4.18 Prüfer ben setzt Arbeit fort')
    await navigateDirect(`${baseUrl}${K.checkBase }`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkBase )}&&!![...document.querySelectorAll('.checks-list a')].find((link)=>link.getAttribute('href')?.endsWith(${JSON.stringify(CHECK_IDS.wiederoeffnen)}))`, 'Prüfung in Prüferliste')
    const row = await evaluate(`(()=>{const link=[...document.querySelectorAll('.checks-list a')].find((entry)=>entry.getAttribute('href')?.endsWith(${JSON.stringify(CHECK_IDS.wiederoeffnen)}));return link?.innerText??''})()`)
    await require(row.includes('Offen'), `Prüfung in der Liste nicht offen: ${row}`)
    const capture = `${K.checkUrl ('wiederoeffnen', '')}/units/${encodeURIComponent(wc2Unit)}/items/${sinkType}`
    await navigateDirect(`${baseUrl}${capture}`)
    await waitExpression(`location.pathname===${JSON.stringify(capture)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, 'Erfassungsfelder der wieder geöffneten Prüfung')
    await require(await evaluate(`!document.querySelector('#capture-quantity').readOnly&&!document.querySelector('#capture-rating-0').readOnly`), 'Erfassungsfelder sind nicht bearbeitbar')
    return 'Ben sieht „Offen“ in der Liste und bearbeitbare Menge/Bewertung'
  })


  await step('US-4.18 zweites Fenster meldet bereits offen und aktualisiert', async () => {
    await K.inspectLogin ('anna', 'US-4.18 Managerin anna zweites Fenster')
    await navigateDirect(`${baseUrl}${K.checkUrl ('bereitsOffen', '')}`)
    const reopenButton = `[...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Wieder öffnen')`
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('bereitsOffen', ''))}&&!!${reopenButton}`, 'Abgeschlossene Ansicht im zweiten Fenster')
    const otherWindow = new ApiClient(baseUrl, 'anna')
    await otherWindow.login(accounts.anna.username, accounts.anna.password)
    await otherWindow.delete(reopenPath('bereitsOffen'), [200])
    const before = checkReopenRequests.length
    await click(reopenButton, 'Wieder öffnen nach Änderung im zweiten Fenster')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('bereitsOffen', ''))}&&!!document.querySelector('.check-overview__progress')&&!!document.querySelector('.check-overview__continue')`, 'Nach Konflikt neu geladene bearbeitbare Ansicht')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Konflikt auf das tatsächlich fokussierte Element h1')
    await require(await evaluate(`document.body.innerText.includes('Diese Prüfung ist bereits offen.')&&!!document.querySelector('.check-overview__completed')&&!!document.querySelector('.check-overview__complete')`), 'CHECK_NOT_COMPLETED-Meldung oder geladener offener Kopfbereich mit Abschlusslink fehlt')
    const requests = checkReopenRequests.slice(before).filter((request) => request.path === reopenPath('bereitsOffen'))
    await require(requests.length === 1 && requests[0]?.status === 409, `Erwartet genau ein Konflikt-DELETE mit 409: ${JSON.stringify(requests)}`)
    return 'Hintergrund-DELETE 200; Klick ergibt genau ein DELETE 409, Meldung „Diese Prüfung ist bereits offen.“, neu geladen/bearbeitbar, Fokus auf h1'
  })


  // US-4.19 verwendet ausschliesslich die feste Datenbasis basis (Mandant Abschluss, Konten anna/ben).
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf: --only "US-4.19" --login ben.
  // Pruefungen: abgeschlossen (nur lesen), loeschenPruefer (Abbruch/Escape, dann loeschen),
  // loeschenManager (anna loescht), schonGeloescht (anna loescht im zweiten Fenster).
  // Folgezustand: loeschenPruefer, loeschenManager und schonGeloescht geloescht; alle anderen unveraendert.
  // Ohne --only werden die Schritte in step() uebersprungen; der Volllauf hat diese Datenbasis nicht.
  const checkDeletePath = (key) => `/api/clients/Abschluss/checks/${CHECK_IDS[key]}`

  const deleteAction = `[...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung löschen')`

  const openDeleteDialog = async (key, label) => {
    await navigateDirect(`${baseUrl}${K.checkUrl (key, '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl (key, ''))}&&!!${deleteAction}`, `${label}: konkrete Prüfungsansicht und Löschaktion`)
    await click(deleteAction, `${label}: Prüfung löschen öffnen`)
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]')?.innerText.includes('12 erfassten Bewertungen')`, `${label}: Dialog mit 12 Bewertungen`)
  }


  await step('US-4.19 Prüfer ohne Aktion und API-Rechtsschutz', async () => {
    await K.inspectLogin ('ben', 'US-4.19 Prüfer ben')
    await navigateDirect(`${baseUrl}${K.checkUrl ('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(K.checkUrl ('abgeschlossen', ''))}&&!!document.querySelector('.check-overview__items')`, 'Konkrete abgeschlossene Prüfungsansicht')
    await require(await evaluate(`![...document.querySelectorAll('button')].some((button)=>button.textContent.trim()==='Prüfung löschen')`), 'Prüfer sieht unerwartet die Aktion „Prüfung löschen“')
    const benApi = new ApiClient(baseUrl, 'ben')
    await benApi.login(accounts.ben.username, accounts.ben.password)
    const rejected = await benApi.request('DELETE', checkDeletePath('abgeschlossen'), undefined, [403])
    await require(rejected?.code === 'FORBIDDEN', `Prüfer-API muss FORBIDDEN liefern, erhalten: ${JSON.stringify(rejected)}`)
    const unchanged = await benApi.get(checkDeletePath('abgeschlossen'))
    await require(unchanged.state === 'COMPLETED', `Prüfung wurde nach verbotener Aktion verändert: ${unchanged.state}`)
    const missing = await benApi.request('DELETE', `${checkDeletePath('abgeschlossen').replace(CHECK_IDS.abgeschlossen, 'a4c10000-0000-4000-8000-000000000099')}`, undefined, [404])
    await require(missing?.code === 'CHECK_NOT_FOUND', `Unbekannte Prüfung muss CHECK_NOT_FOUND liefern: ${JSON.stringify(missing)}`)
    return 'Kein Löschbutton; DELETE mit CSRF 403 FORBIDDEN, bleibt COMPLETED; unbekannte UUID 404 CHECK_NOT_FOUND'
  })


  await step('US-4.19 Dialog abbrechen und Escape', async () => {
    await K.inspectLogin ('ben', 'US-4.19 Prüfer ben für Abbruch')
    await openDeleteDialog('loeschenPruefer', 'Prüfer')
    const dialog = `document.querySelector('dialog[open]')`
    await require(await evaluate(`${dialog}.innerText.includes('Die Prüfung')&&${dialog}.innerText.includes('${profile}')&&${dialog}.innerText.includes('12 erfassten Bewertungen')&&!${dialog}.innerText.includes(${JSON.stringify(CHECK_IDS.loeschenPruefer)})`), 'Dialog nennt Profil, Datum/Bewertungszahl nicht oder zeigt technische ID')
    const cancel = `${dialog} && [...${dialog}.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Abbrechen')`
    await waitExpression(`document.activeElement===(${cancel})`, 'Anfangsfokus auf Abbrechen')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===${deleteAction}`, 'Escape schliesst Dialog und stellt Fokus auf Auslöser wieder her')
    await openDeleteDialog('loeschenPruefer', 'Prüfer erneut')
    await clickText('dialog[open] button', 'Abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===${deleteAction}`, 'Abbrechen schliesst Dialog und stellt Fokus wieder her')
    const api = new ApiClient(baseUrl, 'ben')
    await api.login(accounts.ben.username, accounts.ben.password)
    const stillThere = await api.get(checkDeletePath('loeschenPruefer'))
    await require(stillThere.state === 'OPEN' && stillThere.summary.recorded === 12, `Abbruch änderte Prüfung: ${JSON.stringify({ state: stillThere.state, recorded: stillThere.summary.recorded })}`)
    return 'Escape und Abbrechen ohne Wirkung, Rückfokus auf Auslöser; GET bestätigt offene Prüfung mit 12 Bewertungen'
  })


  await step('US-4.19 Dialog bei 320 px', async () => {
    await openDeleteDialog('loeschenPruefer', '320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=document.documentElement.clientWidth&&document.querySelectorAll('dialog[open] button').length>=2`, 'Dialog und Aktionen bei 320 px ohne Seitenscroll')
      await require(await evaluate(`[...document.querySelectorAll('dialog[open] button')].filter(button=>button.getBoundingClientRect().width>0&&button.getBoundingClientRect().height>0&&button.getBoundingClientRect().left>=0&&button.getBoundingClientRect().right<=document.documentElement.clientWidth).length>=2`), 'Dialogbuttons sind bei 320 px nicht beide sichtbar')
    } finally {
      await pressEscape()
      await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog per Escape schliessen')
      await restoreWindowViewport()
    }
    return 'Dialogbuttons sichtbar; kein horizontaler Seitenscroll; Escape schliesst Dialog'
  })


  await step('US-4.19 Prüfer löscht eigene offene Prüfung mit Doppelklick', async () => {
    await openDeleteDialog('loeschenPruefer', 'Prüfer')
    const dialog = `document.querySelector('dialog[open]')`
    const confirm = `${dialog} && [...${dialog}.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung löschen')`
    const before = checkDeleteRequests.length
    await doubleClick(confirm, 'Prüfung löschen doppelklicken')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkBase )}&&!!document.querySelector('.checks-list')`, 'Prüfungsliste nach Löschen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Löschen auf Listenüberschrift')
    await waitExpression(`!!document.querySelector('[role=status]')&&/^Prüfung vom \\d{2}\\.\\d{2}\\.\\d{4} gelöscht$/.test(document.querySelector('[role=status]').textContent.trim())`, 'Hinweiszeile mit Löschdatum')
    await until(() => checkDeleteRequests.length >= before + 1, 'Löschanfrage im Netzwerkmitschnitt')
    await pause(500)
    const requests = checkDeleteRequests.slice(before).filter((request) => request.path === checkDeletePath('loeschenPruefer'))
    await require(requests.length === 1 && requests[0]?.status === 204, `Doppelklick muss genau ein DELETE mit 204 senden: ${JSON.stringify(requests)}`)
    await require(await evaluate(`![...document.querySelectorAll('.checks-list a')].some(link=>link.getAttribute('href')?.endsWith(${JSON.stringify(CHECK_IDS.loeschenPruefer)}))`), 'Gelöschte Prüfung steht noch in der Liste')
    const api = new ApiClient(baseUrl, 'ben')
    await api.login(accounts.ben.username, accounts.ben.password)
    const missing = await api.request('GET', checkDeletePath('loeschenPruefer'), undefined, [404])
    await require(missing?.code === 'CHECK_NOT_FOUND', `GET nach Löschen muss CHECK_NOT_FOUND liefern: ${JSON.stringify(missing)}`)
    return 'Genau ein DELETE 204; Liste, Hinweis mit Datum und h1-Fokus; GET 404 CHECK_NOT_FOUND'
  })


  await step('US-4.19 Manager löscht abgeschlossene Prüfung', async () => {
    await K.inspectLogin ('anna', 'US-4.19 Managerin anna')
    await openDeleteDialog('loeschenManager', 'Managerin')
    const dialog = `document.querySelector('dialog[open]')`
    await require(await evaluate(`${dialog}.innerText.includes('12 erfassten Bewertungen')`), 'Managerdialog nennt nicht 12 Bewertungen')
    await clickText('dialog[open] button', 'Prüfung löschen')
    await waitExpression(`location.pathname===${JSON.stringify(K.checkBase )}&&!!document.querySelector('.checks-list')`, 'Prüfungsliste nach Managerlöschung')
    await waitExpression(`!!document.querySelector('[role=status]')&&/^Prüfung vom \\d{2}\\.\\d{2}\\.\\d{4} gelöscht$/.test(document.querySelector('[role=status]').textContent.trim())`, 'Manager-Löschhinweis mit Datum')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Managerlöschung auf Listenüberschrift')
    const api = new ApiClient(baseUrl, 'anna')
    await api.login(accounts.anna.username, accounts.anna.password)
    const missing = await api.request('GET', checkDeletePath('loeschenManager'), undefined, [404])
    await require(missing?.code === 'CHECK_NOT_FOUND', `Managerlöschung muss GET 404 CHECK_NOT_FOUND ergeben: ${JSON.stringify(missing)}`)
    return 'Manager bestätigt Löschung der abgeschlossenen Prüfung; Liste mit Hinweis und h1-Fokus, GET 404'
  })


  await step('US-4.19 zweites Fenster: Prüfung bereits gelöscht', async () => {
    await K.inspectLogin ('ben', 'US-4.19 Prüfer ben im ersten Fenster')
    await openDeleteDialog('schonGeloescht', 'Zweites Fenster')
    const anna = new ApiClient(baseUrl, 'anna')
    await anna.login(accounts.anna.username, accounts.anna.password)
    await anna.delete(checkDeletePath('schonGeloescht'), [204])
    const before = checkDeleteRequests.length
    const confirm = ` [...document.querySelectorAll('dialog[open] button')].find((button)=>button.textContent.trim()==='Prüfung löschen')`
    await click(confirm, 'Bestätigen nach Löschung im zweiten Fenster')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]').innerText.includes('Diese Prüfung existiert nicht mehr.')&&!!document.querySelector('dialog[open] a')`, '404-Meldung und Listenlink im offenen Dialog')
    await waitExpression(`document.activeElement=== [...document.querySelectorAll('dialog[open] button')].find((button)=>button.textContent.trim()==='Prüfung löschen')`, 'Fokus auf tatsächlich fokussierter Bestätigung')
    await require(checkDeleteRequests.length === before + 1 && checkDeleteRequests.at(-1)?.path === checkDeletePath('schonGeloescht') && checkDeleteRequests.at(-1)?.status === 404,
      `Erwartet ein DELETE 404 nach Hintergrundlöschung: ${JSON.stringify(checkDeleteRequests.slice(before))}`)
    return 'Anna löscht per API (204); Ben erhält DELETE 404, Dialog bleibt mit Listenlink offen und Fokus auf Bestätigung'
  })


  // US-4.20 verwendet sechs eigene Prüfungen aus der frisch eingespielten Datenbasis basis.
  // Voraussetzung: Mandant Abschluss, Konten ben/anna; Aufruf: --only "US-4.20" --login ben.
  // Prüfungen: netzAus (am Ende gesendet), neuladen (automatisch gesendet), sitzung (nach Anmeldung gesendet),
  // abgelehnt (Mengenfehler bleibt lokal), ohneSpeicher (keine Persistenz), abschlussOffline (abgeschlossen).
  // Folgezustand: alle sechs Prüfungen verändert; vor jedem weiteren Lauf Datenbasis basis neu einspielen.
  // Ohne --only überspringt step() die Datenbasis-Schritte, da der Volllauf sie nicht enthält.
  const captureUrl = (key, unit = wc2Unit, item = sinkType) => `${K.checkUrl (key, '')}/units/${encodeURIComponent(unit)}/items/${encodeURIComponent(item)}`

  const captureApi = (key) => `/api/clients/Abschluss/checks/${CHECK_IDS[key]}`

  const setNetworkOffline = async (offline) => {
    await send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    await evaluate(`Object.defineProperty(navigator,'onLine',{configurable:true,value:${!offline}})`)
    await evaluate(`window.dispatchEvent(new Event(${JSON.stringify(offline ? 'offline' : 'online')}))`)
    await waitExpression(`navigator.onLine===${!offline}`, `Browser meldet Netz ${offline ? 'offline' : 'online'}`)
  }

  const indexedDrafts = async () => evaluate(`(async()=>{if(!indexedDB) return [];const databases=await indexedDB.databases();if(!databases.some((database)=>database.name==='checkit-local-drafts'))return [];return new Promise((resolve,reject)=>{const request=indexedDB.open('checkit-local-drafts');request.onerror=()=>reject(request.error);request.onsuccess=()=>{const db=request.result;if(!db.objectStoreNames.contains('drafts')){db.close();resolve([]);return}const read=db.transaction('drafts').objectStore('drafts').getAll();read.onsuccess=()=>{db.close();resolve(read.result)};read.onerror=()=>reject(read.error)}})})()`)

  const waitCapture = async (key, label) => waitExpression(`location.pathname===${JSON.stringify(captureUrl(key))}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, label)

  const waitIndexedDraftCount = async (key, count) => until(async () => (await indexedDrafts()).filter((entry) => entry.check === CHECK_IDS[key] && entry.username === 'ben').length === count, `${key}: ${count} Einträge in IndexedDB`)

  const offlineEntryCount = async (key, count) => {
    await waitIndexedDraftCount(key, count)
    await waitExpression(`document.querySelector('.check-capture__pending-count')?.textContent.trim()===${JSON.stringify(`${count} ${count === 1 ? 'Änderung' : 'Änderungen'} noch nicht gesendet`)}`, `${key}: ${count} lokale Änderungen`)
    const entries = await indexedDrafts()
    await require(entries.filter((entry) => entry.check === CHECK_IDS[key] && entry.username === 'ben').length === count, `${key}: IndexedDB enthält nicht genau ${count} Einträge: ${JSON.stringify(entries)}`)
    await require(entries.every((entry) => !Object.keys(entry).some((field) => /password|token|csrf|cookie|session/i.test(field))), `${key}: IndexedDB enthält unzulässige Zugangsdatenfelder`)
    return entries
  }


  await step('US-4.20 Netz weg: lokal sichern, Bildschirmwechsel und 320 px', async () => {
    await K.inspectLogin ('ben', 'US-4.20 Prüfer ben: Netzausfall')
    const path = captureUrl('netzAus')
    await navigateDirect(`${baseUrl}${path}`)
    await waitCapture('netzAus', 'Konkrete Menge und Bewertung nach Direktnavigation')
    try {
      await fill('#capture-quantity', '3')
      await click(`document.querySelector('#capture-rating-0')`, 'Online-Vorbedingung: Menge mit aktiver Sitzung sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Online-Vorbedingung für CSRF und Sitzung')
      await setNetworkOffline(true)
      await require(await evaluate(`navigator.onLine===false`), 'CDP-Offline-Modus wird im Browser nicht angezeigt')
      await fill('#capture-quantity', '2')
      await click(`document.querySelector('#capture-rating-0')`, 'Bewertung verlassen und offline lokal sichern')
      await waitIndexedDraftCount('netzAus', 1)
      await fill('#capture-rating-0', '2')
      await click(`document.querySelector('#capture-quantity')`, 'Menge verlassen und zweite Eingabe offline sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.innerText.includes('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.')&&!![...document.querySelectorAll('.check-capture__status button')].find((button)=>button.textContent.trim()==='Jetzt senden')`, 'Offline-Statuszeile und Aktion Jetzt senden')
      await offlineEntryCount('netzAus', 2)
      await require(await evaluate(`!document.querySelector('[role=alert]')?.textContent.trim()`), 'Netzausfall zeigt ein rotes Fehlerbanner')
      const currentStatus = await evaluate(`document.querySelector('.check-capture__status')?.innerText.trim()`)
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
      try {
        await waitExpression(`innerWidth===320&&document.querySelector('.check-capture__pending-count')?.textContent.includes('2 Änderungen noch nicht gesendet')&&!![...document.querySelectorAll('.check-capture__status button')].find((button)=>button.textContent.trim()==='Jetzt senden')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Offline-Status, Zähler und Senden bei 320 px ohne Seitenscroll')
      } finally { await restoreWindowViewport() }
      await click(`document.querySelector('.check-capture__primary')`, 'Offline zum nächsten Erfassungsbildschirm wechseln')
      const nextPath = captureUrl('netzAus', wc10Unit, doorType)
      // Das Mengenfeld wird beim Wechsel wiederverwendet; der Zielpfad allein garantiert noch nicht den neuen Feldwert.
      await waitExpression(`location.pathname===${JSON.stringify(nextPath)}&&document.querySelector('#capture-quantity')?.value==='1'&&!!document.querySelector('#capture-rating-0')`, 'Offline-Zielbildschirm mit Standardmenge 1 und Bewertungsfeld')
      const offlineNextState = await evaluate(`({quantity:document.querySelector('#capture-quantity')?.value,count:document.querySelector('.check-capture__pending-count')?.textContent.trim(),alert:[...document.querySelectorAll('[role=alert]')].map((element)=>element.textContent.trim()).filter(Boolean)})`)
      await require(offlineNextState.quantity==='1'&&/\d+ Änderungen? noch nicht gesendet/.test(offlineNextState.count??'')&&!offlineNextState.alert.length, `Gecachte Struktur oder lokaler Zähler fehlt: ${JSON.stringify(offlineNextState)}`)
      return `2 lokale Einträge; anderer Erfassungsbildschirm offline mit gecachter Struktur/Zähler; kein Fehlerbanner; 320 px ohne Seitenscroll; ${currentStatus}`
    } finally { await setNetworkOffline(false) }
  })


  await step('US-4.20 Netz zurück: genau ein Sendedurchlauf und bestätigte Werte', async () => {
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(captureUrl('netzAus', wc10Unit, doorType).split('/items/')[0])})&&!!document.querySelector('#capture-quantity')`, 'Erfassung vor Jetzt senden')
    const before = checkEntryWriteRequests.length
    if (await evaluate(`!!document.querySelector('.check-capture__status .button')`))
      await click(`document.querySelector('.check-capture__status .button')`, 'Ungesendete Eingaben jetzt senden')
    else await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')?.textContent.trim()`, 'Automatisches Senden nach Netzrückkehr')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')?.textContent.trim()`, 'Bestätigter Status und entfernter Zähler')
    await waitExpression(`document.activeElement===document.querySelector('body')||document.activeElement===document.querySelector('h1')||document.activeElement?.closest('.check-capture__status')`, 'Tatsächlich fokussiertes Element nach erfolgreichem Senden')
    const focus = await focusDescription()
    if (focus === 'body') console.log('HINWEIS US-4.20 Fokus nach erfolgreichem Senden fiel auf body: Jetzt-senden-Schaltfläche verschwindet nach Bestätigung (Browserbeleg, Review F11).')
    const writes = checkEntryWriteRequests.filter((entry) => entry.path.includes(CHECK_IDS.netzAus))
    await until(() => writes.length >= 2 && writes.every((entry) => entry.status !== undefined), 'Mengen- und Bewertungsantworten im Mitschnitt')
    await require(writes.length>=2&&writes[0].path.endsWith('/quantity')&&writes.some((entry)=>entry.path.includes('/ratings')&&entry.status===200)&&writes.every((entry)=>entry.status===200), `Erwartet Menge vor Bewertung und ausschliesslich bestätigte PUTs: ${JSON.stringify(writes)}`)
    const remaining = await indexedDrafts()
    await require(!remaining.some((entry) => entry.check===CHECK_IDS.netzAus), 'Bestätigte Einträge blieben in IndexedDB')
    const api = new ApiClient(baseUrl, 'ben'); await api.login(accounts.ben.username, accounts.ben.password)
    const detail = await api.get(captureApi('netzAus'))
    const item = detail.units.find((unit)=>unit.name===wc2Unit).items.find((entry)=>entry.checkElementType===sinkType)
    await require(item.quantity===2&&item.ratings[0].value===2, `Serverwerte stimmen nicht: ${JSON.stringify({quantity:item.quantity,ratings:item.ratings})}`)
    return `${writes.length} PUTs nach lokalem Screenwechsel, Menge zuerst und alle 200; Serverwerte bestätigt; IndexedDB leer; tatsächlicher Fokus ${focus}`
  })


  await step('US-4.20 Neuladen: lokalen Wert wiederherstellen und automatisch senden', async () => {
    const path = captureUrl('neuladen')
    await navigateDirect(`${baseUrl}${path}`); await waitCapture('neuladen', 'Erfassungsfelder vor Neuladen')
    try {
      await fill('#capture-quantity', '3'); await click(`document.querySelector('#capture-rating-0')`, 'Online-Vorbedingung für Neuladen sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Online-Vorbedingung vor Offlineänderung')
      await setNetworkOffline(true)
      await require(await evaluate(`navigator.onLine===false`), 'CDP-Offline-Modus wird im Browser nicht angezeigt')
      await fill('#capture-quantity', '2')
      await click(`document.querySelector('#capture-rating-0')`, 'Menge offline sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.includes('Nur auf diesem Gerät gespeichert.')`, 'Menge lokal gespeichert vor Neuladen')
      await offlineEntryCount('neuladen', 1)
      await send('Network.emulateNetworkConditions', { offline: false, latency: 800, downloadThroughput: -1, uploadThroughput: -1 })
      await evaluate(`Object.defineProperty(navigator,'onLine',{configurable:true,value:true});window.dispatchEvent(new Event('online'))`)
      await waitExpression(`navigator.onLine===true`, 'Netz vor Neuladen wieder verfügbar')
      await waitExpression(`document.body.innerText.includes('nur auf diesem Gerät gespeichert')&&document.querySelector('#capture-quantity')?.value==='2'`, 'Wiederhergestellter lokaler Wert vor Sendung')
    } finally { await setNetworkOffline(false) }
    // Im Produktions-Build ist das Senden nach dem Neuladen nach wenigen Millisekunden fertig; der Gerätehinweis stünde nur so lange im DOM
    // (Beleg: Docker-Läufe 2026-12-11, in 2 von 6 Läufen nie sichtbar, Produkt war in Ordnung: PUT 200). Das Mengen-PUT wird deshalb im Browser
    // um 2 s verzögert, damit der Zustand "lokal gespeichert, noch nicht gesendet" deterministisch beobachtbar ist.
    const slowSend = await send('Page.addScriptToEvaluateOnNewDocument', { source: `const nativeFetch=window.fetch.bind(window);window.fetch=(input,init)=>{const url=String(input&&input.url?input.url:input);const method=String((init&&init.method)||(input&&input.method)||'GET').toUpperCase();return method==='PUT'&&url.endsWith('/quantity')?new Promise((resolve)=>setTimeout(resolve,2000)).then(()=>nativeFetch(input,init)):nativeFetch(input,init)}` })
    try {
      await send('Page.reload', { ignoreCache: true })
      await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-quantity')?.value==='2'&&document.querySelector('.check-capture__quantity-local-hint')?.textContent.trim()==='nur auf diesem Gerät gespeichert'`, 'Wiederhergestellter Wert 2 mit Gerätehinweis "nur auf diesem Gerät gespeichert"', timeoutMs * 2)
    } finally { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: slowSend.identifier }).catch(() => undefined) }
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')?.textContent.trim()`, 'Automatisches Senden nach Neuladen')
    const api = new ApiClient(baseUrl, 'ben'); await api.login(accounts.ben.username, accounts.ben.password)
    const detail = await api.get(captureApi('neuladen'))
    const item = detail.units.find((unit)=>unit.name===wc2Unit).items.find((entry)=>entry.checkElementType===sinkType)
    await require(item.quantity===2&&await evaluate(`document.querySelector('#capture-quantity')?.value==='2'`), `Neuer Wert nicht serverseitig und sichtbar: ${item.quantity}`)
    return 'Neuladen stellte lokalen Wert mit Wort-Hinweis wieder her, sandte automatisch und zeigte den neuen Serverwert'
  })


  await step('US-4.20 Sitzung abgelaufen: Eingabe bleibt und Anmeldung setzt fort', async () => {
    if (await evaluate(`location.pathname==='/login'`)) {
      await fill('#username', accounts.ben.username); await fill('#password', accounts.ben.password)
      await click(`document.querySelector('button[type=submit]')`, 'Ben vor Sitzungsablauf anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('ben')`, 'Ben vor Sitzungsablauf angemeldet')
    }
    const path = captureUrl('sitzung')
    await navigateDirect(`${baseUrl}${path}`); await waitCapture('sitzung', 'Erfassungsfelder vor Sitzungsablauf')
    let sessionCookie
    try {
      await fill('#capture-quantity', '3'); await click(`document.querySelector('#capture-rating-0')`, 'Online-Vorbedingung für Sitzungsablauf sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Online-Vorbedingung vor Sitzungsablauf')
      await setNetworkOffline(true)
      await require(await evaluate(`navigator.onLine===false`), 'CDP-Offline-Modus wird im Browser nicht angezeigt')
      await fill('#capture-quantity', '2'); await click(`document.querySelector('#capture-rating-0')`, 'Eingabe offline lokal sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.includes('Nur auf diesem Gerät gespeichert.')`, 'Eingabe vor Sitzungsablauf lokal gespeichert')
      await offlineEntryCount('sitzung', 1)
      const cookies = await send('Network.getCookies', { urls: [baseUrl] })
      sessionCookie = cookies.cookies.find((cookie)=>cookie.name==='checkit_session'&&new URL(baseUrl).hostname===cookie.domain.replace(/^\./,''))
      await require(Boolean(sessionCookie), 'HttpOnly-Sitzungscookie für Basis-URL nicht gefunden')
      const browserCookies = cookies.cookies.filter((cookie)=>new URL(baseUrl).hostname===cookie.domain.replace(/^\./,'')).map((cookie)=>`${cookie.name}=${cookie.value}`).join('; ')
      const sessionResponse = await fetch(`${baseUrl}/api/auth/session`, { headers: { Cookie: browserCookies }, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
      const session = await sessionResponse.json()
      await require(sessionResponse.status===200&&typeof session.csrfToken==='string', `CSRF-Token für Browser-Sitzung nicht verfügbar: ${sessionResponse.status}`)
      const logoutResponse = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST', headers: { Cookie: browserCookies, 'X-CSRF-Token': session.csrfToken }, cache: 'no-store', signal: AbortSignal.timeout(timeoutMs) })
      await require(logoutResponse.status===200, `Serverseitiges Abmelden für Sitzungsablauf ergab ${logoutResponse.status}`)
    } finally { await setNetworkOffline(false) }
    await require((await indexedDrafts()).some((entry)=>entry.check===CHECK_IDS.sitzung&&entry.username==='ben'), 'Eingabe nach SESSION_EXPIRED fehlt in IndexedDB')
    await evaluate(`window.dispatchEvent(new Event('online'))`)
    await until(()=>checkEntryWriteRequests.some((entry)=>entry.path.includes(CHECK_IDS.sitzung)&&entry.status===401),'Browser-Schreibanfrage nach Serverabmeldung liefert 401 SESSION_EXPIRED')
    const expiredRequest = checkEntryWriteRequests.find((entry)=>entry.path.includes(CHECK_IDS.sitzung)&&entry.status===401)
    await require(Boolean(expiredRequest), `Sitzung wurde nicht mit HTTP 401 abgelehnt: ${JSON.stringify(recentResponses.slice(-8))}`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')&&document.body.innerText.includes('Ihre Sitzung ist abgelaufen.')`, 'Sitzungsablauf leitet zur Anmeldung mit Hinweis')
    await send('Page.reload', { ignoreCache: true })
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Anmeldeseite erneuert CSRF-Token nach Sitzungsablauf')
    await fill('#username', accounts.ben.username); await fill('#password', accounts.ben.password)
    await click(`document.querySelector('button[type=submit]')`, 'Ben erneut anmelden')
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&document.activeElement===document.querySelector('h1')`, 'Rückkehr zur selben Erfassung mit tatsächlichem h1-Fokus')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')?.textContent.trim()&&!(document.querySelector('[role=alert]')?.textContent.trim())`, 'Automatisches Senden nach Anmeldung ohne Erfolgsbanner und mit entferntem Zähler', timeoutMs * 2)
    await require(!(await indexedDrafts()).some((entry)=>entry.check===CHECK_IDS.sitzung), 'Nach Anmeldung gesendeter Eintrag wurde nicht entfernt')
    const api = new ApiClient(baseUrl, 'ben'); await api.login(accounts.ben.username, accounts.ben.password)
    const detail = await api.get(captureApi('sitzung'))
    await require(detail.units.find((unit)=>unit.name===wc2Unit).items.find((entry)=>entry.checkElementType===sinkType).quantity===2, 'Sitzungsänderung fehlt am Server')
    await logout('US-4.20 für Sichtbarkeit unter anna abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Anna anmelden nach Ben')
    await fill('#username', accounts.anna.username); await fill('#password', accounts.anna.password); await click(`document.querySelector('button[type=submit]')`, 'Anna anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'Anna angemeldet')
    await navigateDirect(`${baseUrl}${path}`); await waitCapture('sitzung', 'Erfassungsfelder unter anna')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.value==='2'&&!document.querySelector('.check-capture__quantity-local-hint')?.textContent.trim()&&![...document.querySelectorAll('.check-capture__local-hint')].some(element=>element.textContent.trim())&&!document.querySelector('.check-capture__pending-count')?.textContent.trim()`), 'Anna sieht oder sendet Bens lokalen Eintrag statt des gespeicherten Serverwerts')
    return 'SESSION_EXPIRED: IDB-Eintrag blieb; Anmeldung kehrte zur gleichen Prüfung mit h1-Fokus zurück, sendete automatisch; anna sah keinen lokalen Eintrag'
  })


  await step('US-4.20 Abgelehnt: 422 bleibt als Feldfehler, Rest wird gesendet', async () => {
    if (await evaluate(`document.querySelector('.app-account')?.innerText.includes('anna')`)) await logout('Anna für Ablehnungsprüfung abmelden')
    if (await evaluate(`location.pathname==='/login'`)) {
      await fill('#username', accounts.ben.username); await fill('#password', accounts.ben.password)
      await click(`document.querySelector('button[type=submit]')`, 'Ben vor Ablehnungsprüfung anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('ben')`, 'Ben vor Ablehnungsprüfung angemeldet')
    }
    const path = captureUrl('abgelehnt')
    await navigateDirect(`${baseUrl}${path}`); await waitCapture('abgelehnt', 'Menge und Bewertung im Fehlerfall')
    const before = checkEntryWriteRequests.length
    try {
      await fill('#capture-rating-0', '2'); await click(`document.querySelector('#capture-quantity')`, 'Online-Vorbedingung: Rating mit aktiver Sitzung sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Online-Vorbedingung vor Ablehnung')
      await setNetworkOffline(true)
      await require(await evaluate(`navigator.onLine===false`), 'CDP-Offline-Modus wird im Browser nicht angezeigt')
      await fill('#capture-quantity', '1'); await click(`document.querySelector('#capture-rating-0')`, 'Menge offline sichern')
      await waitIndexedDraftCount('abgelehnt', 1)
      await fill('#capture-rating-1', '0'); await click(`document.querySelector('#capture-quantity')`, 'Anderes Bewertungsfeld offline ändern')
      await offlineEntryCount('abgelehnt', 2)
    } finally { await setNetworkOffline(false) }
    await waitExpression(`document.querySelector('#capture-quantity')?.getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-rating-0')?.getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-rating-error-0')?.textContent.trim()==='Höchstens 1 möglich, die Menge ist 1.'`, 'Widerspruch Menge/Bewertung: Menge rot ohne Text, zu hohe Bewertung rot mit Text')
    await require(await evaluate(`document.querySelector('#capture-quantity-error')?.textContent.trim()===''`), 'Die Menge darf keinen Fehlertext eines anderen Felds zeigen')
    // Reihenfolge: Menge (422, Wert 2 liegt schon auf dem Server), Bewertung 2 (200), Menge noch einmal (422, endgueltig abgelehnt).
    const writesNow = () => checkEntryWriteRequests.slice(before).filter((entry)=>entry.path.includes(CHECK_IDS.abgelehnt))
    await until(()=>writesNow().length>=3&&writesNow().every((entry)=>entry.status!==undefined),'422, erfolgreiche Bewertungsantwort und zweiter Mengenversuch')
    const writes = writesNow()
    await require(writes.length===3&&writes[0].path.endsWith('/quantity')&&writes[0].status===422&&writes[1].path.includes('/ratings/')&&writes[1].status===200&&writes[2].path.endsWith('/quantity')&&writes[2].status===422,`Erwartet Mengen-422, Wert-200, Mengen-422: ${JSON.stringify(writes)}`)
    const drafts = await indexedDrafts()
    await require(drafts.some((entry)=>entry.check===CHECK_IDS.abgelehnt&&entry.kind==='quantity'&&entry.value===1)&&!drafts.some((entry)=>entry.check===CHECK_IDS.abgelehnt&&entry.kind==='rating'),`Abgelehnter Eintrag/erfolgreicher Rest unerwartet: ${JSON.stringify(drafts)}`)
    return 'Menge 422 QUANTITY_BELOW_VALUES bleibt als lokaler Eintrag, Menge und zu hohe Bewertung rot (Text nur an der Bewertung); Bewertungs-PUT 200 entfernt den übrigen Eintrag'
  })


  await step('US-4.20 Kein IndexedDB: Warnung und kein falscher Gespeichert-Status', async () => {
    const path = captureUrl('ohneSpeicher')
    const injected = await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window,'indexedDB',{configurable:true,value:undefined})` })
    try {
      await navigateDirect(`${baseUrl}${path}`); await waitCapture('ohneSpeicher', 'Erfassungsfelder ohne IndexedDB')
      await waitExpression(`document.querySelector('.check-capture__storage-warning')?.textContent.includes('Dieses Gerät kann Eingaben nicht lokal sichern. Bei Netzausfall gehen ungesendete Eingaben verloren.')`, 'Persistenter Hinweis zu fehlendem lokalem Speicher')
      try {
        await setNetworkOffline(true)
        // US-F1.3: Die Vorbelegung ist die zuletzt eingetragene Menge des Mandanten (frueher 4.20-Schritte tragen 2 und 3 ein). Eine Eingabe gleich der
        // Vorbelegung loest keine Aenderung aus; 7 kommt in diesem Mandanten sonst nirgends vor und ist damit unabhaengig von der Reihenfolge.
        await fill('#capture-quantity', '7'); await click(`document.querySelector('#capture-rating-0')`, 'Offline-Eingabe ohne lokalen Speicher')
        await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()!=='Gespeichert'`, 'Offline-Eingabe darf nicht fälschlich als gespeichert gelten')
        await require(await evaluate(`document.querySelector('.check-capture__storage-warning')?.textContent.includes('Bei Netzausfall gehen ungesendete Eingaben verloren.')&&document.querySelector('.check-capture__status')?.textContent.trim()!=='Gespeichert'`), 'Hinweis fehlt oder ungespeicherte Eingabe wird als Gespeichert angezeigt')
      } finally { await setNetworkOffline(false) }
    } finally { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: injected.identifier }) }
    return 'IndexedDB vor Seitenladen deaktiviert; Warnung sichtbar; offline kein falscher Gespeichert-Status; Injektion entfernt'
  })


  await step('US-4.20 Prüfung während Offline-Eingabe abgeschlossen: drei Werte verworfen', async () => {
    if (await evaluate(`document.querySelector('.app-account')?.innerText.includes('anna')`)) await logout('Anna für Abschlusskonflikt abmelden')
    if (await evaluate(`location.pathname==='/login'`)) {
      await fill('#username', accounts.ben.username); await fill('#password', accounts.ben.password)
      await click(`document.querySelector('button[type=submit]')`, 'Ben vor Abschlusskonflikt anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('ben')`, 'Ben vor Abschlusskonflikt angemeldet')
    }
    const path = captureUrl('abschlussOffline')
    await navigateDirect(`${baseUrl}${path}`); await waitCapture('abschlussOffline', 'Erfassungsfelder vor parallelem Abschluss')
    try {
      await fill('#capture-quantity', '3'); await click(`document.querySelector('#capture-rating-0')`, 'Online-Vorbedingung für Abschluss sichern')
      await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`, 'Online-Vorbedingung vor Abschlusskonflikt')
      await setNetworkOffline(true)
      await require(await evaluate(`navigator.onLine===false`), 'CDP-Offline-Modus wird im Browser nicht angezeigt')
      await fill('#capture-quantity', '2'); await click(`document.querySelector('#capture-rating-0')`, 'Menge offline sichern')
      await waitIndexedDraftCount('abschlussOffline', 1)
      await fill('#capture-rating-0', '2'); await click(`document.querySelector('#capture-rating-1')`, 'Erste Bewertung offline sichern')
      await waitIndexedDraftCount('abschlussOffline', 2)
      await fill('#capture-rating-1', '1'); await click(`document.querySelector('#capture-quantity')`, 'Zweite Bewertung offline sichern')
      await offlineEntryCount('abschlussOffline', 3)
      const anna = new ApiClient(baseUrl, 'anna'); await anna.login(accounts.anna.username, accounts.anna.password)
      await anna.post(`${captureApi('abschlussOffline')}/completion`, {}, [200])
    } finally { await setNetworkOffline(false) }
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.includes('Diese Prüfung wurde abgeschlossen. 3 Eingaben wurden nicht übernommen.')&&document.querySelector('#capture-quantity')?.readOnly&&document.querySelector('#capture-rating-0')?.readOnly`, 'Abschlussmeldung mit Zahl und lesenden Feldern')
    await require(!(await indexedDrafts()).some((entry)=>entry.check===CHECK_IDS.abschlussOffline), 'Abgeschlossene Prüfung hinterließ lokale Eingaben')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Abschlusszustand setzt den Fokus auf die Hauptüberschrift')
    const focusEvidence = await evaluate(`({activeElement:document.activeElement?.tagName?.toLowerCase(), activeText:document.activeElement?.textContent?.trim(), alertText:[...document.querySelectorAll('[role=alert]')].map((element)=>element.textContent.trim()).filter(Boolean)})`)
    await require(focusEvidence.activeElement==='h1'&&focusEvidence.alertText.length===0, `Abschlusszustand zeigt Fehlerbanner oder falschen Fokus: ${JSON.stringify(focusEvidence)}`)
    return `Anna schloss per ApiClient im Hintergrund ab; genau 3 Eingaben verworfen, Anzeige lesend, IndexedDB bereinigt; Browserbeleg ${JSON.stringify(focusEvidence)}`
  })


  // US-4.21 nutzt ausschließlich Mandant Abschluss und Profil Standard aus der frischen Datenbasis basis.
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf: --only "US-4.21" --login ben.
  // Position: direkt nach den US-4.20-Datenabschnitten; Folgezustand: eigene Prüfung per anna-API gelöscht,
  // Datenbasis unverändert. Der Teillauf startet als ben; die API-Sitzung von anna berührt den Browser nicht.
  let us421CheckId

  await step('US-4.21 Klicks bis zur fertigen Prüfung', async () => {
    const api = new ApiClient(baseUrl, 'ben')
    await api.login(accounts.ben.username, accounts.ben.password)
    let clicks = 0
    const trackedClick = async (expression, label) => {
      clicks++
      await click(expression, label)
    }
    const startPage = `${baseUrl}/my-clients/Abschluss/checks/new`
    await navigateDirect(startPage)
    await waitExpression(`location.pathname==='/my-clients/Abschluss/checks/new'&&!![...document.querySelectorAll('.check-profile-card button')].find((button)=>button.textContent.trim()==='Mit ${profile} beginnen')`, 'US-4.21 Profilstart auf der Seite Neue Prüfung')
    await trackedClick(`[...document.querySelectorAll('.check-profile-card button')].find((button)=>button.textContent.trim()==='Mit ${profile} beginnen')`, 'US-4.21 Mit Standard beginnen')
    const overviewPrefix = `${K.checkBase }/`
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(overviewPrefix)})&&!!document.querySelector('.check-overview__continue')&&!!document.querySelector('.check-overview__units')`, 'US-4.21 Übersicht mit Fortsetzen-Aktion')
    const overviewPath = await evaluate('location.pathname')
    S.us421CheckId  = decodeURIComponent(overviewPath.slice(overviewPrefix.length))
    await require(Boolean(S.us421CheckId ) && !S.us421CheckId .includes('/'), `Prüfungsadresse enthält keine eindeutige ID: ${overviewPath}`)
    const checkPath = `/api/clients/Abschluss/checks/${encodeURIComponent(S.us421CheckId )}`
    const initial = await api.get(checkPath)
    const items = initial.units.flatMap((unit) => unit.items.map((item) => ({ unit: unit.name, ...item })))
    await require(initial.state === 'OPEN' && initial.profile === profile && items.length === 4,
      `Erwartet offene Prüfung Standard mit vier Prüfmerkmalen: ${JSON.stringify({ state: initial.state, profile: initial.profile, items: items.map(({ unit, checkElementType }) => `${unit}/${checkElementType}`) })}`)
    await trackedClick('document.querySelector(".check-overview__continue")', 'US-4.21 zum ersten Erfassungsbildschirm fortsetzen')
    const itemPath = (item) => `${overviewPrefix}${encodeURIComponent(S.us421CheckId )}/units/${encodeURIComponent(item.unit)}/items/${encodeURIComponent(item.checkElementType)}`
    await waitExpression(`location.pathname.includes('/units/')&&!!document.querySelector('#capture-quantity')&&document.querySelectorAll('.check-capture__rating input').length===3`, 'US-4.21 erster Erfassungsbildschirm')
    const firstCaptureState = await evaluate(`({path:location.pathname,quantity:!!document.querySelector('#capture-quantity'),ratings:document.querySelectorAll('.check-capture__rating input').length})`)
    await require(firstCaptureState.path.includes('/units/') && firstCaptureState.quantity && firstCaptureState.ratings === 3,
      `Erster Erfassungsbildschirm unvollständig: ${JSON.stringify(firstCaptureState)}`)
    const clicksToFirstScreen = clicks
    const expectedClicksToFirstScreen = 2
    await require(clicksToFirstScreen === expectedClicksToFirstScreen,
      `Klickzahl bis zum ersten Erfassungsbildschirm geändert: erwartet ${expectedClicksToFirstScreen}, gemessen ${clicksToFirstScreen}`)

    for (const [index, item] of items.entries()) {
      const currentPath = itemPath(item)
      await waitExpression(`!!document.querySelector('#capture-quantity')&&document.querySelectorAll('.check-capture__rating input').length===3&&document.querySelector('h1')?.textContent.trim().includes(${JSON.stringify(item.checkElementType)})`, `US-4.21 Erfassungsbildschirm ${index + 1} von ${items.length}`)
      const controls = await evaluate(`({quantity:document.querySelector('#capture-quantity')?.value,ratings:[...document.querySelectorAll('.check-capture__rating input')].map((input)=>input.value)})`)
      await require(String(controls.quantity) === String(item.defaultQuantity) && controls.ratings.length === 3 && controls.ratings.every((value) => value === ''),
        `Standardwerte nicht unverändert oder Bewertung schon ausgefüllt bei ${item.unit}/${item.checkElementType}: ${JSON.stringify(controls)}`)
      if (index < items.length - 1) {
        const label = `Alle ${item.defaultQuantity} erfüllt, weiter`
        await trackedClick(`[...document.querySelectorAll('button')].find((button)=>button.textContent.trim().startsWith('Alle ')&&button.textContent.trim().endsWith(', weiter'))`, `US-4.21 ${item.unit}/${item.checkElementType}: ${label}`)
        await waitExpression(`document.querySelector('h1')?.textContent.trim().includes(${JSON.stringify(items[index + 1].checkElementType)})&&!!document.querySelector('#capture-quantity')`, `US-4.21 nächstes Prüfmerkmal ${index + 2}`)
      } else {
        await trackedClick(`document.querySelector('a.check-capture__primary')`, 'US-4.21 letztes Prüfmerkmal zur Zusammenfassung')
        await waitExpression(`location.pathname===${JSON.stringify(`${overviewPrefix}${encodeURIComponent(S.us421CheckId )}/summary`)}&&[...document.querySelectorAll('.check-summary__content button')].some((button)=>button.textContent.trim()==='Prüfung abschließen')`, 'US-4.21 Zusammenfassung mit Abschlussknopf')
      }
    }

    const beforeCompletion = await api.get(checkPath)
    await require(beforeCompletion.state === 'OPEN' && beforeCompletion.summary.missing === 0,
      `Zusammenfassung muss vor Abschluss ohne fehlende Bewertungen sein: ${JSON.stringify({ state: beforeCompletion.state, missing: beforeCompletion.summary.missing })}`)
    await trackedClick(`[...document.querySelectorAll('.check-summary__content button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`, 'US-4.21 Prüfung abschließen')
    await waitExpression(`location.pathname===${JSON.stringify(`${overviewPrefix}${encodeURIComponent(S.us421CheckId )}`)}&&!!document.querySelector('.check-overview__completed')`, 'US-4.21 abgeschlossene Prüfung')
    const completedCheck = await api.get(checkPath)
    await require(completedCheck.state === 'COMPLETED' && completedCheck.summary.missing === 0,
      `API bestätigt nicht COMPLETED/missing 0: ${JSON.stringify({ state: completedCheck.state, missing: completedCheck.summary.missing })}`)
    const expectedTotal = expectedClicksToFirstScreen + items.length + 1
    await require(clicks === expectedTotal,
      `Klickzahl weicht von ${expectedClicksToFirstScreen} + ${items.length} + 1 ab: ${clicks}`)
    const breakdown = `${clicksToFirstScreen} beginnen und bis zum ersten Bildschirm, ${items.length} Prüfmerkmale, 1 abschließen`
    console.log(`HINWEIS Klicks bis zur fertigen Prüfung: ${clicks} (${breakdown})`)
    return `Klicks gesamt ${clicks}: ${breakdown}; Standardmengen unverändert, nichts getippt; API ${completedCheck.state}, missing ${completedCheck.summary.missing}`
  })


  await step('US-4.21 Prüfung entfernen (Aufräumen)', async () => {
    if (!S.us421CheckId ) {
      const path = await evaluate('location.pathname').catch(() => '')
      const match = path.match(/^\/my-clients\/Abschluss\/checks\/([^/]+)/)
      if (match) S.us421CheckId  = decodeURIComponent(match[1])
    }
    if (!S.us421CheckId ) return 'Keine US-4.21-Prüfung angelegt; nichts aufzuräumen'
    const anna = new ApiClient(baseUrl, 'anna')
    await anna.login(accounts.anna.username, accounts.anna.password)
    await anna.delete(`/api/clients/Abschluss/checks/${encodeURIComponent(S.us421CheckId )}`, [204])
    return 'Prüfung als anna per API mit 204 gelöscht; Browser-Sitzung von ben unverändert'
  })



  // US-4.8/4.11 liegen nach US-4.21 in Phase 3, direkt vor den US-4.12-Erfassungsabschnitten.
  // Voraussetzung: frisch eingespielte Datenbasis basis; Aufruf: --only "US-4.8 " --login ben bzw. --only "US-4.11 " --login ben.
  // Beide Abschnitte lesen Mandant/Prüfung Pruefung Anzeige und verändern nichts; US-4.8 endet als admin auf /checks,
  // US-4.11 endet als ben auf der Prüfungsübersicht. Beide sind als Gruppe checks-ben registriert;
  // nach dem Rollenwechsel meldet sich der zweite Abschnitt wieder als ben an.
  const inspectionClientPath = K.inspectionClientPath = '/my-clients/Pruefung%20Anzeige'

  const inspectionProfilePath = K.inspectionProfilePath = `${K.inspectionClientPath }/checks/new`

  const structureCheckPath = K.structureCheckPath = `${K.inspectionClientPath }/checks/${encodeURIComponent(INSPECTION_IDS.struktur)}`

  const hasNavigationLink = K.hasNavigationLink = (name) => `[...document.querySelectorAll('nav a')].some(a=>a.textContent.trim()===${JSON.stringify(name)})`
}

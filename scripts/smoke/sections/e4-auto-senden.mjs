import { captureType, odorFreeQuality, wc2Unit } from '../dataset.mjs'

export async function run(ctx) {
  const { step, baseUrl, navigateDirect, waitExpression, evaluate, send, fill, click, require, pause,
    until, CAPTURE_IDS, checkEntryWriteRequests } = ctx
  const clickText = async (selector, text, label = text) => {
    await click(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(element=>element.offsetParent!==null&&element.textContent.trim().includes(${JSON.stringify(text)}))`, label)
  }
  const capturePath = (key) => `/my-clients/Erfassung/checks/${encodeURIComponent(CAPTURE_IDS[key])}/units/${encodeURIComponent(wc2Unit)}/items/${captureType}`
  const captureApi = (key) => `/api/clients/Erfassung/checks/${encodeURIComponent(CAPTURE_IDS[key])}`
  const expectedValue = 2
  const setNetworkOffline = async (offline) => {
    await send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
    const restoredAt = await evaluate(`(()=>{Object.defineProperty(navigator,'onLine',{configurable:true,value:${!offline}});window.dispatchEvent(new Event(${JSON.stringify(offline ? 'offline' : 'online')}));return !${offline}?Date.now():null})()`)
    await waitExpression(`navigator.onLine===${!offline}`, `Browser meldet Netz ${offline ? 'offline' : 'online'}`)
    return restoredAt
  }
  const waitCapture = async (key, label) => {
    const path = capturePath(key)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, label)
  }
  const serverRating = async (key) => evaluate(`fetch(${JSON.stringify(captureApi(key))},{cache:'no-store'}).then(async response=>({status:response.status,detail:response.ok?await response.json():null})).then(({status,detail})=>({status,value:detail?.units.find(unit=>unit.name==='${wc2Unit}')?.items.find(item=>item.checkElementType==='${captureType}')?.ratings.find(rating=>rating.qualityElementType==='${odorFreeQuality}')?.value}))`)
  const waitWriteRequest = async (key, fromIndex, startedAt) => {
    const deadline = startedAt + 40000
    while (Date.now() < deadline) {
      const request = checkEntryWriteRequests.slice(fromIndex).find((entry) => entry.path.includes(CAPTURE_IDS[key]) && entry.path.endsWith(`/ratings/${odorFreeQuality}`) && entry.startedAt >= startedAt && entry.status !== undefined)
      if (request) return {
        request,
        requestStartedMs: request.startedAt - startedAt,
        responseReceivedMs: request.completedAt - startedAt,
      }
      await pause(1000)
    }
    const requests = checkEntryWriteRequests.slice(fromIndex).filter((entry) => entry.path.includes(CAPTURE_IDS[key])).map((entry) => ({ suffix: entry.path.split('/').at(-1), status: entry.status }))
    const page = await evaluate(`({online:navigator.onLine,status:document.querySelector('.check-capture__status')?.textContent.trim(),hint:document.querySelector('.check-capture__local-hint')?.textContent.trim(),pending:document.querySelector('.check-capture__pending-count')?.textContent.trim()})`)
    throw new Error(`Schreibanfrage für ${key} kam nicht an (${Date.now() - startedAt} ms); Requests=${JSON.stringify(requests)}, Seite=${JSON.stringify(page)}`)
  }
  const waitForServerValue = async (key, expected, startedAt, label) => {
    let result
    while (Date.now() - startedAt < 40000) {
      result = await serverRating(key)
      if (result.status === 200 && result.value === expected) return { elapsedMs: Date.now() - startedAt, result }
      await pause(1000)
    }
    const writes = checkEntryWriteRequests.filter((entry) => entry.path.includes(CAPTURE_IDS[key]))
    const page = await evaluate(`({status:document.querySelector('.check-capture__status')?.textContent.trim(),hint:document.querySelector('.check-capture__local-hint')?.textContent.trim(),pending:document.querySelector('.check-capture__pending-count')?.textContent.trim(),online:navigator.onLine,visibility:document.visibilityState})`)
    throw new Error(`${label}: Wert ${expected} nach 40 Sekunden nicht auf dem Server; letzter API-Stand ${JSON.stringify(result)}, Schreibanfragen ${JSON.stringify(writes)}, Browserstatus ${JSON.stringify(page)}`)
  }
  const waitRatingWriteSince = async (key, value, label) => {
    let stored
    await until(async () => {
      stored = await serverRating(key)
      return stored.status === 200 && stored.value === value
    }, label, 10000)
    await require(stored.status === 200 && stored.value === value, `${label}: Backend-API erwartete Wert ${value}, erhielt ${JSON.stringify(stored)}`)
  }
  const assertSavedState = async (label) => {
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__local-hint')?.textContent.trim()`, `${label}: Status Gespeichert und lokaler Zeilenhinweis entfernt`)
  }
  // Phase 3 direkt nach US-4.31; beide Prüfungen sind eigenständig, weil beide Interaktionen Werte schreiben.
  // Folgezustand: autoSenden enthält geruchsfrei=2 auf dem Server; vor erneutem Lauf Basis frisch einspielen.
  await step('US-4.33 Netz weg: Eingabe lokal sichern', async () => {
    await waitCapture('autoSenden', 'Konkrete Erfassungsfelder nach Direktnavigation')
    await fill('#capture-rating-0', '1')
    await click(`document.querySelector('#capture-quantity')`, 'Vorwert online speichern, bevor das Netz getrennt wird')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&document.querySelector('#capture-rating-0')?.value==='1'`, 'Online-Vorbedingung für Netzausfall')
    await waitRatingWriteSince('autoSenden', 1, 'Online-Vorwert 1 per Backend-API bestätigt')
    await setNetworkOffline(true)
    await fill('#capture-rating-0', '2')
    await click(`document.querySelector('#capture-quantity')`, 'Bewertungsfeld offline verlassen und lokal speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.includes('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.')&&[...document.querySelectorAll('.check-capture__local-hint')].some(element=>element.textContent.trim())&&document.querySelector('#capture-rating-0')?.value==='2'`, 'Offline-Status, lokaler Zeilenhinweis und eingegebener Wert')
    const localState = await evaluate(`({status:document.querySelector('.check-capture__status')?.textContent.trim(),hint:document.querySelector('.check-capture__local-hint')?.textContent.trim(),value:document.querySelector('#capture-rating-0')?.value})`)
    await require(localState.status.includes('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.') && localState.hint === 'nur auf diesem Gerät gespeichert' && localState.value === '2', `Offlinewert oder Status stimmt nicht: ${JSON.stringify(localState)}`)
    return 'Netz emuliert offline; Wert 2 bleibt lokal gespeichert und ersetzt den Servervorwert 1'
  })

  await step('US-4.33 Netz zurück: ohne Klick automatisch an Server senden', async () => {
    await waitExpression(`location.pathname===${JSON.stringify(capturePath('autoSenden'))}&&!!document.querySelector('#capture-rating-0')`, 'Konkretes Erfassungsfeld vor Netzrückkehr')
    const requestStartIndex = checkEntryWriteRequests.length
    const sentAt = await setNetworkOffline(false)
    const write = await waitWriteRequest('autoSenden', requestStartIndex, sentAt)
    await require(write.request.status === 200, `Automatisches PUT endete nicht erfolgreich: ${JSON.stringify(write.request)}`)
    const server = await waitForServerValue('autoSenden', expectedValue, sentAt, 'Automatisches Senden nach Netzrückkehr')
    await assertSavedState('Netzrückkehr')
    const stored = await serverRating('autoSenden')
    await require(stored.status === 200 && stored.value === expectedValue, `Backend-API bestätigt den Wert nicht: ${JSON.stringify(stored)}`)
    console.log(`HINWEIS US-4.33 autoSenden: erste Schreibanfrage nach ${write.requestStartedMs} ms; Serverantwort nach ${write.responseReceivedMs} ms; Backend-API bestätigt Wert ${expectedValue} nach ${server.elapsedMs} ms ab Netzwiederkehr`)
    return `Ohne Jetzt-senden-Klick: API-Wert ${expectedValue} bestätigt; Gespeichert, Gerätehinweis entfernt; erste Anfrage ${write.requestStartedMs} ms, Serverantwort ${write.responseReceivedMs} ms, API-Bestätigung ${server.elapsedMs} ms`
  })
}

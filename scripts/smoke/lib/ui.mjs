import { send, pause, until, port, connectToPage, evaluate, waitExpression, settle, safeDiagnosticText, recentBrowserErrors, recentResponses } from './browser.mjs'
import { S } from './state.mjs'

export async function navigateDirect(url) {
  const command = send('Page.navigate', { url }).catch(() => undefined)
  await Promise.race([command, pause(700)])
  await until(async () => {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      const page = targets.find((item) => item.type === 'page')
      if (!page) return false
      if (page.id !== S.pageTargetId ) await connectToPage()
      return true
    } catch { return false }
  }, 'DevTools-Seite nach Direktnavigation')
}

export async function leaveUnsavedCreateForm() {
  if (await evaluate(`location.pathname !== '/users/new'`)) return
  await clickText('nav a', 'Benutzer', 'Benutzerliste')
  await waitExpression(`!!document.querySelector('[role=dialog]')`, 'Bestaetigung fuer ungespeicherte Eingaben')
  await clickText('[role=dialog] button', 'Eingaben verwerfen')
  await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste nach Verwerfen')
}

export async function targetRect(expression, label) {
  await settle()
  const point = await evaluate(`(async () => {
    const e = ${expression}
    if (!e) return null
    e.scrollIntoView({block:'center'})
    const frame = () => new Promise(requestAnimationFrame)
    const sample = () => {
      const r = e.getBoundingClientRect()
      return { x:r.x, y:r.y, width:r.width, height:r.height,
        innerWidth, innerHeight, clientWidth:document.documentElement.clientWidth,
        clientHeight:document.documentElement.clientHeight }
    }
    const same = (a, b) => Object.keys(a).every((key) => a[key] === b[key])
    let previous = null
    for (let frameNumber = 0; frameNumber < 120; frameNumber++) {
      await frame()
      if (!e.isConnected) return null
      const current = sample()
      if (previous && same(previous, current)) {
        return { x:current.x+current.width/2, y:current.y+current.height/2 }
      }
      previous = current
    }
    return null
  })()`)
  if (!point) throw new Error(`Nicht gefunden: ${label}`)
  return point
}

export async function click(expression, label) {
  // Rennen zwischen Messung und Klick: Springt das Layout nach der Messung (z. B. verschwindet eine "wird geladen"-Zeile
  // ueber der Liste), trifft die gemessene Mitte das Element nicht mehr und der Klick bleibt ohne Wirkung. Deshalb vor dem
  // Druecken pruefen, ob an der Stelle noch das Ziel (oder ein Nachfahre) liegt, und sonst neu messen.
  let point
  for (let attempt = 1; attempt <= 3; attempt++) {
    point = await targetRect(expression, label)
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
    const hit = await evaluate(`(() => { const e = ${expression}; const t = document.elementFromPoint(${point.x}, ${point.y}); return !!e && !!t && e.contains(t) })()`)
    if (hit) break
    const top = await evaluate(`(() => { const e = ${expression}; const t = document.elementFromPoint(${point.x}, ${point.y}); const r = e?.getBoundingClientRect(); return { top: t ? t.tagName + '.' + String(t.className).slice(0, 40) + ' "' + (t.textContent ?? '').trim().slice(0, 30) + '"' : null, target: e ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null, point: { x: Math.round(${point.x}), y: Math.round(${point.y}) }, scrollY: Math.round(scrollY) } })()`).catch(() => null)
    if (attempt < 3) console.log(`HINWEIS Layout hat sich vor dem Klick verschoben, messe neu (${attempt}): ${safeDiagnosticText(label, 80)} ${safeDiagnosticText(JSON.stringify(top), 260)}`)
    if (attempt === 3) console.log(`HINWEIS Klickziel verfehlt nach 3 Messungen, klicke trotzdem: ${safeDiagnosticText(label, 80)} ${safeDiagnosticText(JSON.stringify(top), 260)}`)
  }
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
}

export async function hover(expression, label) {
  const point = await targetRect(expression, label)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
}

export async function clickFirstLine(expression, label) {
  await targetRect(expression, label)
  const point = await evaluate(`(() => { const r = (${expression}).getClientRects()[0]; return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
}

export async function doubleClick(expression, label) {
  const point = await targetRect(expression, label)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  for (const clickCount of [1, 2]) {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount })
  }
}

export async function clickText(selector, text, label = text) {
  await click(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.offsetParent !== null && e.textContent.trim().includes(${JSON.stringify(text)}))`, `${label} (Probe)`)
}

export async function fill(selector, value) {
  await click(`document.querySelector(${JSON.stringify(selector)})`, selector)
  await evaluate(`(() => { const e=document.querySelector(${JSON.stringify(selector)}); e.focus(); e.select(); })()`)
  await send('Input.insertText', { text: value })
}

export async function focusDescription() {
  return evaluate(`(() => { const e=document.activeElement; return !e || e===document.body ? 'body' : e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(e.type?'[type='+e.type+']':'') })()`)
}

export async function pageState() {
  return evaluate(`location.pathname+' | h1="'+((document.querySelector('h1')||{}).textContent||'').trim()+'" | Titel="'+document.title+'" | Fokus='+((document.activeElement?.tagName||'').toLowerCase())+(document.activeElement?.id?'#'+document.activeElement.id:'')`)
}

export async function failureDiagnostic() {
  let page = 'Browserzustand nicht verfuegbar'
  try {
    const snapshot = await evaluate(`(() => {
      const visible = (e) => e.offsetParent !== null || e.getClientRects().length > 0
      const text = (selector) => [...document.querySelectorAll(selector)].filter(visible).map((e) => e.innerText?.trim() || e.getAttribute('aria-label') || '').filter(Boolean).slice(0, 8)
      const buttons = [...document.querySelectorAll('button')].filter(visible).slice(0, 8).map((e) => { const r=e.getBoundingClientRect(); const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return {text:e.innerText.trim(), disabled:e.disabled, rect:{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}, hit:hit?.innerText?.trim()?.slice(0,50) || hit?.tagName} })
      return JSON.stringify({path:location.pathname, viewport:{innerWidth,innerHeight,clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}, h1:document.querySelector('h1')?.innerText?.trim() || '', buttons, navigation:text('nav a'), alerts:text('[role=alert],.field-error'), body:(document.body?.innerText || '').slice(0, 500)})
    })()`)
    page = safeDiagnosticText(snapshot, 850)
  } catch (error) { page += ` (${safeDiagnosticText(error?.message, 100)})` }
  const errors = recentBrowserErrors.slice(-5).map((item) => safeDiagnosticText(item, 140)).join(' | ') || 'keine'
  const responses = recentResponses.slice(-10).map((item) => safeDiagnosticText(item, 120)).join(' | ') || 'keine'
  return `Diagnose: Seite=${page}; Browserfehler=${errors}; letzte HTTP-Antworten=${responses}`
}

export async function pressEscape() {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
}

export async function pressEnter() {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
}

export async function pressKey(key, code, windowsVirtualKeyCode) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode })
}

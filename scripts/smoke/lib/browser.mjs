import { spawn } from 'node:child_process'
import { mkdtemp, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { argument, cpuThrottle, timeoutMs } from './config.mjs'
import { S } from './state.mjs'
import { traceWorker } from './worker-trace.mjs'



export function findChrome() {
  const override = argument('--chrome') ?? process.env.CHROME_PATH
  if (override) return override
  const candidates = process.platform === 'win32'
    ? [
        `${process.env.PROGRAMFILES ?? 'C:\\Program Files'}\\Google\\Chrome\\Application\\chrome.exe`,
        `${process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)'}\\Google\\Chrome\\Application\\chrome.exe`,
        `${process.env.LOCALAPPDATA ?? ''}\\Google\\Chrome\\Application\\chrome.exe`,
        `${process.env.PROGRAMFILES ?? 'C:\\Program Files'}\\Microsoft\\Edge\\Application\\msedge.exe`,
        `${process.env['PROGRAMFILES(X86)'] ?? 'C:\\Program Files (x86)'}\\Microsoft\\Edge\\Application\\msedge.exe`,
      ]
    : ['google-chrome', 'google-chrome-stable', 'microsoft-edge', 'chromium', 'chromium-browser', 'chrome']
  if (process.platform === 'win32') return candidates.find((candidate) => candidate && existsSync(candidate))
  for (const candidate of candidates) {
    try { return execFileSync('which', [candidate], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() }
    catch { /* naechsten gaengigen Programmnamen pruefen */ }
  }
  return undefined
}


export const chromePath = findChrome()


export let port = 0

export const pending = new Map()

// Netzwerkruhe: Layout und Zustand der Seite aendern sich meist kurz nach der Antwort eines API-Aufrufs (Liste erscheint,
// "wird geladen"-Zeile verschwindet, Optionen werden geladen). Klicks direkt in diesem Fenster gehen ins Leere.
export const inflightRequests = new Set()

export const completed = []

export const recentBrowserErrors = []

export const recentResponses = []

export const categoryTypeDeleteRequests = []

export const unitUnderTestDeleteRequests = []

export const categoryDeleteRequests = []

export const checkElementTypeDeleteRequests = []

export const checkElementCreateRequests = []

export const clientDeleteRequests = []

export const userDeleteRequests = []

export const profileDeleteRequests = []

  export const profileCreateRequests = []

  export const profileRenameRequests = []

export const profileReleaseRequests = []

export const profileReleaseResponses = []

export const qualityElementTypeCreateRequests = []

export const qualityElementTypeRenameRequests = []

export const qualityElementCreateRequests = []

export const qualityElementDeleteRequests = []

export const checkCreateRequests = []

export const checkCompletionRequests = []

export const checkReopenRequests = []

export const checkDeleteRequests = []

export const checkEntryWriteRequests = []


export const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// Schnellabbruch: Antwortet der Browser dreimal in Folge nicht auf DevTools-Befehle (je 10 s), gilt er als tot.
// Ohne diese Grenze wartet jeder weitere Schritt erneut (frueher: 18 Minuten Stille bei 50 Folgefehlern).
export const maxConsecutiveCdpTimeouts = 3

export class BrowserDeadError extends Error {
  constructor() { super(`Browser antwortet nicht mehr (${maxConsecutiveCdpTimeouts} DevTools-Zeitueberschreitungen in Folge)`) }
}

export function send(method, params = {}) {
  if (S.browserDead) return Promise.reject(new Error('Browser antwortet nicht mehr'))
  if (!S.socket || S.socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error('DevTools-Verbindung geschlossen'))
  const id = ++S.nextId
  traceWorker('cdp-send', { id, method })
  S.socket.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      if (++S.consecutiveCdpTimeouts  >= maxConsecutiveCdpTimeouts) S.browserDead  = true
      reject(new Error(`CDP-Timeout: ${method}`))
    }, 10000)
    pending.set(id, { resolve, reject, timer, method })
  })
}

export async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) throw new Error(`JavaScript-Auswertung im Browser fehlgeschlagen: ${response.exceptionDetails.exception?.description ?? response.exceptionDetails.text ?? ''}`)
  return response.result?.value
}

export async function until(test, description, ms = timeoutMs) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try { if (await test()) return true } catch { /* Rendern/Navigation laeuft noch */ }
    await pause(100)
  }
  throw new Error(`Zeitlimit: ${description}`)
}

export async function waitExpression(expression, description, ms = timeoutMs) {
  await until(() => evaluate(`Boolean(${expression})`), description, ms)
}

// Wartet, bis die letzte Netzwerkaktivitaet quietMs her ist (hoechstens maxMs). Ohne Netzwerkaktivitaet kostet der Aufruf
// nichts. Offene Anfragen werden bewusst NICHT gezaehlt: Nicht jede Anfrage meldet ein Ende (Messung: Wartezeit je Klick
// stieg auf die Obergrenze, Schritte dauerten bis zu 47 s statt 3 s).
export async function settle(quietMs = 150, maxMs = 3000) {
  const end = Date.now() + maxMs
  while (Date.now() < end && Date.now() - S.lastNetworkActivity < quietMs) await pause(25)
}

export async function restoreWindowViewport() {
  await send('Emulation.clearDeviceMetricsOverride').catch(() => undefined)
  await waitExpression('innerWidth > 320 && document.documentElement.clientWidth > 320', 'Wiederherstellung der Fensterbreite nach 320-px-Emulation')
}

export async function connectToPage() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const page = targets.find((item) => item.type === 'page')
  if (!page) throw new Error('Chrome-Seite nicht verfuegbar')
  if (S.socket?.readyState === WebSocket.OPEN && S.pageTargetId === page.id) return
  try { S.socket?.close() } catch { /* alte Seitensitzung wird ersetzt */ }
  S.pageTargetId = page.id
  traceWorker('cdp-connect')
  S.socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DevTools-WebSocket-Verbindung fehlgeschlagen')), 5000)
    S.socket .addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
    S.socket .addEventListener('error', () => { clearTimeout(timer); reject(new Error('DevTools-WebSocket-Verbindung fehlgeschlagen')) }, { once: true })
  })
  S.socket.addEventListener('message', (message) => {
    const data = JSON.parse(message.data)
    traceWorker('cdp-receive', { id: data.id, method: data.method ?? pending.get(data.id)?.method })
    if (!data.id) {
      // Ein offener JavaScript-Dialog (z. B. beforeunload der Formulare bei ungespeicherten Eingaben) blockiert den Renderer:
      // Danach laufen alle DevTools-Befehle in die Zeitueberschreitung. Daher bestaetigen und sichtbar melden.
      if (data.method === 'Page.javascriptDialogOpening') {
        console.log(`HINWEIS JavaScript-Dialog (${data.params?.type ?? 'unbekannt'}) automatisch bestaetigt: ${safeDiagnosticText(data.params?.message ?? '', 80)}`)
        void send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {})
      }
      if (data.method === 'Network.requestWillBeSent' && ['Fetch', 'XHR'].includes(data.params?.type)) {
        inflightRequests.add(data.params.requestId)
        S.lastNetworkActivity  = Date.now()
      }
      if (data.method === 'Network.loadingFinished' || data.method === 'Network.loadingFailed') {
        inflightRequests.delete(data.params?.requestId)
        S.lastNetworkActivity  = Date.now()
      }
      if (data.method === 'Runtime.exceptionThrown') recentBrowserErrors.push(`JS-Ausnahme ${data.params?.exceptionDetails?.text ?? 'unbekannt'}`)
      if (data.method === 'Log.entryAdded' && data.params?.entry?.level === 'error') recentBrowserErrors.push(`Konsole ${data.params.entry.text ?? data.params.entry.source ?? 'Fehler'}`)
      if (data.method === 'Network.loadingFailed') recentBrowserErrors.push(`Netzwerk ${data.params?.type ?? 'Request'} ${data.params?.errorText ?? 'fehlgeschlagen'}`)
      if (data.method === 'Network.requestWillBeSent' && /\/api\/auth\/(logout|login)/.test(data.params?.request?.url ?? '')) {
        recentResponses.push(`${data.params.request.method} ${new URL(data.params.request.url).pathname} gesendet`)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /\/categories\/[^/]+\/check-element-types\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        categoryTypeDeleteRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /\/units-under-test\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        unitUnderTestDeleteRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /\/categories\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        categoryDeleteRequests.push(new URL(data.params.request.url).pathname)
      }
       if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
         && /\/api\/clients\/[^/]+\/check-element-types\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        checkElementTypeDeleteRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /^\/api\/clients\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        clientDeleteRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /^\/api\/users\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        userDeleteRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /^\/api\/clients\/[^/]+\/profiles\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        profileDeleteRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'POST'
        && /^\/api\/clients\/[^/]+\/profiles$/.test(new URL(data.params.request.url).pathname)) {
        profileCreateRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'PUT'
        && /^\/api\/clients\/[^/]+\/profiles\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        profileRenameRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'POST'
        && /^\/api\/clients\/[^/]+\/profiles\/[^/]+\/releases$/.test(new URL(data.params.request.url).pathname)) {
        profileReleaseRequests.push(new URL(data.params.request.url).pathname)
        profileReleaseResponses.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'POST'
        && /\/profiles\/[^/]+\/quality-element-types$/.test(new URL(data.params.request.url).pathname)) {
        qualityElementTypeCreateRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'PUT'
        && /\/profiles\/[^/]+\/quality-element-types\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        qualityElementTypeRenameRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'POST'
        && /\/profiles\/[^/]+\/quality-elements$/.test(new URL(data.params.request.url).pathname)) {
        qualityElementCreateRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'PUT'
        && /^\/api\/clients\/[^/]+\/checks\/[0-9a-f-]+$/i.test(new URL(data.params.request.url).pathname)) {
        checkCreateRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'POST'
        && /\/checks\/[0-9a-f-]+\/completion$/i.test(new URL(data.params.request.url).pathname)) {
        checkCompletionRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /\/checks\/[0-9a-f-]+\/completion$/i.test(new URL(data.params.request.url).pathname)) {
        checkReopenRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /^\/api\/clients\/[^/]+\/checks\/[0-9a-f-]+$/i.test(new URL(data.params.request.url).pathname)) {
        checkDeleteRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'PUT'
        && /\/checks\/[0-9a-f-]+\/units\/[^/]+\/(?:items\/[^/]+\/(?:quantity|ratings(?:\/[^/]+)?(?:\/reason|\/comment)?|reason)|reason)$/.test(new URL(data.params.request.url).pathname)) {
        checkEntryWriteRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, startedAt: Date.now(), completedAt: undefined, status: undefined })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'POST'
        && /\/units-under-test\/[^/]+\/check-elements$/.test(new URL(data.params.request.url).pathname)) {
        checkElementCreateRequests.push({ path: new URL(data.params.request.url).pathname, postData: data.params.request.postData ?? '' })
      }
      if (data.method === 'Network.requestWillBeSent' && data.params?.request?.method === 'DELETE'
        && /\/profiles\/[^/]+\/quality-elements\/[^/]+\/[^/]+\/[^/]+$/.test(new URL(data.params.request.url).pathname)) {
        qualityElementDeleteRequests.push(new URL(data.params.request.url).pathname)
      }
      if (data.method === 'Network.responseReceived') {
        const response = data.params?.response
        const clientDelete = clientDeleteRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (clientDelete && response) clientDelete.status = response.status
        const userDelete = userDeleteRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (userDelete && response) userDelete.status = response.status
        const profileDelete = profileDeleteRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (profileDelete && response) profileDelete.status = response.status
        const profileRelease = profileReleaseResponses.findLast((request) => request.requestId === data.params?.requestId)
        if (profileRelease && response) profileRelease.status = response.status
        const checkCreate = checkCreateRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (checkCreate && response) checkCreate.status = response.status
        const checkCompletion = checkCompletionRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (checkCompletion && response) checkCompletion.status = response.status
        const checkReopen = checkReopenRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (checkReopen && response) checkReopen.status = response.status
        const checkDelete = checkDeleteRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (checkDelete && response) checkDelete.status = response.status
        const checkEntryWrite = checkEntryWriteRequests.findLast((request) => request.requestId === data.params?.requestId)
        if (checkEntryWrite && response) { checkEntryWrite.status = response.status; checkEntryWrite.completedAt = Date.now() }
        if (response && (response.status >= 400 || response.url.includes('/api/'))) {
          let path = '[request]'
          try { path = new URL(response.url).pathname } catch { /* URL-Inhalt nicht protokollieren */ }
          recentResponses.push(`${response.status} ${path}`)
          if (recentResponses.length > 12) recentResponses.shift()
        }
      }
      if (recentBrowserErrors.length > 12) recentBrowserErrors.shift()
      return
    }
    if (!pending.has(data.id)) return
    const item = pending.get(data.id)
    clearTimeout(item.timer)
    pending.delete(data.id)
    S.consecutiveCdpTimeouts  = 0
    if (data.error) item.reject(new Error(data.error.message))
    else item.resolve(data.result ?? data)
  })
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Network.enable')
  // Drosselung gilt je DevTools-Sitzung der Seite und bleibt ueber Navigationen erhalten; connectToPage setzt sie bei jeder neuen Sitzung.
  if (cpuThrottle > 1) await send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle })
}

export function safeDiagnosticText(value, limit = 180) {
  return String(value ?? '')
    .replace(/(password|token|cookie|authorization|csrf)[\s"'=:#]+[^\s,;"']+/gi, '$1=[redacted]')
    .replace(/https?:\/\/[^\s"']+/gi, (url) => {
      try { const parsed = new URL(url); return `${parsed.origin}${parsed.pathname}` } catch { return '[url]' }
    })
    .replace(/[\r\n]+/g, ' ').slice(0, limit)
}


// Feste Browsersprache: Die Oberflaeche folgt der Browsersprache (en-* = Englisch), die Pruefungen erwarten deutsche Texte.
const BROWSER_LANGUAGE = 'de-DE'

// Chrome waehlt den Debug-Port selbst (--remote-debugging-port=0) und schreibt ihn als erste Zeile nach <Profil>/DevToolsActivePort.
// Gleichzeitige Prozesse (Worker) teilen damit nie einen Port; frueher: zufaelliger Port ohne Pruefung auf Belegung. Das Profil ist je Prozess eigen.
async function readDebugPort() {
  const end = Date.now() + 15000
  while (Date.now() < end) {
    if (S.chrome.exitCode !== null) throw new Error('Chrome konnte nicht gestartet werden')
    try {
      const lines = (await readFile(join(S.profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)
      const value = Number(lines[0])
      if (lines.length > 1 && lines[1] !== '' && Number.isInteger(value) && value > 0) return value
    } catch { /* Datei entsteht erst beim Start von Chrome */ }
    await pause(50)
  }
  throw new Error('Zeitlimit: Chrome meldet den DevTools-Port nicht')
}

export async function startBrowser() {
  S.profile = await mkdtemp(join(tmpdir(), 'checkit-smoke-'))
  S.chrome = spawn(chromePath, [
    '--headless=new', `--lang=${BROWSER_LANGUAGE}`, '--remote-debugging-port=0', `--user-data-dir=${S.profile}`,
    '--window-size=1100,900', '--no-first-run', '--disable-gpu', '--disable-background-networking', 'about:blank',
  ], { stdio: 'ignore', windowsHide: true, detached: process.platform !== 'win32' })
  traceWorker('chrome-start', { pid: S.chrome.pid, profile: S.profile })
  port = await readDebugPort()
  const debugUrl = `http://127.0.0.1:${port}/json`
  let targets
  await until(async () => {
    try { targets = await (await fetch(debugUrl, { signal: AbortSignal.timeout(1000) })).json(); return targets.some((item) => item.type === 'page') }
    catch { if (S.chrome .exitCode !== null) throw new Error('Chrome konnte nicht gestartet werden'); return false }
  }, 'Chrome DevTools wird bereit', 15000)
  S.pageTargetId = targets.find((item) => item.type === 'page')?.id
  await connectToPage()
}

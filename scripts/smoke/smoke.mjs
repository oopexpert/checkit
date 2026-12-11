#!/usr/bin/env node
// E1-Browserreise mit echten Mausereignissen ueber Chrome DevTools Protocol.
import { spawn } from 'node:child_process'
import { mkdtemp, rm } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { ApiClient } from './lib/api.mjs'
import { datasetHash, validateSnapshot } from './lib/snapshot.mjs'
import { accounts, CHECK_IDS, INSPECTION_IDS } from './dataset.mjs'

const args = process.argv.slice(2)
function argument(name) {
  const index = args.indexOf(name)
  return index < 0 ? undefined : args[index + 1]
}
// Abzug und Teilausfuehrung (scripts/smoke/README.md, Abschnitt "Entwicklung mit Abzug"):
//   --snapshot-dir <Ordner>   erzeugt vor "Aufräumen und Mandant löschen" einen Datenbankabzug (pg_dump) dorthin
//   --snapshot-name <Name>    Dateiname ohne Endung (Standard: vor-aufraeumen)
//   --compose-project <Name>  Compose-Projekt des Stacks (Standard: checkitsmoke); der DB-Container heisst <Name>-db-1
//   --only <Praefix>          fuehrt nur Schritte aus, deren Name mit dem Praefix beginnt (kein Aufraeumen)
//   --login <Benutzer>        meldet sich vor den Schritten mit dem Seed-Passwort an (admin, anna oder ben)
//   --seed                    feste Dummy-Passwoerter aus seed-accounts.json (gilt automatisch fuer die drei Optionen oben)
const snapshotDir = argument('--snapshot-dir')
const snapshotName = argument('--snapshot-name') ?? 'vor-aufraeumen'
const composeProject = argument('--compose-project') ?? 'checkitsmoke'
const basisName = argument('--basis') ?? 'basis'
const basisRestored = args.includes('--basis-restored')
const legacyOnly = args.includes('--legacy-only')
const dataOnly = args.includes('--data-only')
const adminChanged = args.includes('--admin-changed')
if (!/^[a-zA-Z0-9_-]+$/.test(basisName)) {
  console.error('FAIL Konfiguration: --basis erlaubt nur Buchstaben, Zahlen, Bindestrich und Unterstrich.')
  process.exit(2)
}
const onlyPrefix = argument('--only')
const partialLoginAccount = argument('--login')
const seedMode = true
let dataPhase = false
let inLoginPretest = false
const DATA_SECTIONS = [{ prefix: 'US-4.17 ', login: 'ben' }, { prefix: 'US-4.18 ', login: 'anna' }, { prefix: 'US-4.19 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.20 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.21 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.8 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.11 ', login: 'ben', group: 'checks-ben' }]
const DATA_PREFIXES = DATA_SECTIONS.map((section) => section.prefix)
let activeDataSection
let activeDataGroup
let prepareDataSection = async () => {}
const deferredDataSteps = []
const PRETEST_STEPS = [
  'Geschuetzte Seite ohne Anmeldung -> Login',
  'Anmeldefehler: Eingabefelder bleiben bedienbar und Fokus bleibt im Formular',
  'Administrator anmelden -> Passwortwechsel mit Titel, h1 und Fokus',
  '/users waehrend Pflichtwechsel gesperrt',
  'Zu kurzes Passwort -> Feldfehler und Fokus auf erstes ungueltiges Feld',
  'Passwort aendern -> Startseite',
]
const positional = args.find((value, index) => !value.startsWith('--') && !(index > 0 && args[index - 1].startsWith('--') && !['--seed'].includes(args[index - 1])))
const baseUrl = (argument('--base-url') ?? positional ?? process.env.BASE_URL ?? 'http://127.0.0.1:18081').replace(/\/$/, '')
const seed = seedMode ? JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'seed-accounts.json'), 'utf8')) : undefined
const startPassword = process.env.SMOKE_ADMIN_START_PASSWORD
const newPassword = seed?.admin.password ?? process.env.SMOKE_ADMIN_NEW_PASSWORD ?? `Sm-${randomBytes(24).toString('base64url')}!`
const managerInitialPassword = `Mg-${randomBytes(24).toString('base64url')}!`
const managerNewPassword = `Mg-${randomBytes(24).toString('base64url')}!`
const deletionManagerInitialPassword = `Mg-${randomBytes(24).toString('base64url')}!`
const deletionManagerNewPassword = seed?.anna.password ?? `Mg-${randomBytes(24).toString('base64url')}!`
const deletionOtherManagerInitialPassword = `Mg-${randomBytes(24).toString('base64url')}!`
const deletionOtherManagerNewPassword = `Mg-${randomBytes(24).toString('base64url')}!`
const demoClientName = 'Klinik Nord'
const demoManagerName = 'anna'
const demoInspectorName = 'ben'
const demoCategoryName = 'Sanitär'
const demoTypeName = 'Sauberkeit'
const demoUnitName = 'WC'
const demoBenInitialPassword = `Bn-${randomBytes(24).toString('base64url')}!`
const demoBenNewPassword = seed?.ben.password ?? `Bn-${randomBytes(24).toString('base64url')}!`
const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS ?? 10000)

  if (partialLoginAccount && !seed?.[partialLoginAccount]) {
  console.error('FAIL Konfiguration: --login erwartet admin, anna oder ben.')
  process.exit(2)
}
if (!startPassword && !onlyPrefix && !(dataOnly && basisRestored)) {
  console.error('FAIL Konfiguration: SMOKE_ADMIN_START_PASSWORD ist erforderlich (Wert nicht ausgeben).')
  process.exit(2)
}

function findChrome() {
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

const chromePath = findChrome()
if (!chromePath) {
  console.error('FAIL Konfiguration: Chrome/Edge nicht gefunden; CHROME_PATH setzen.')
  process.exit(2)
}

const port = 19000 + randomBytes(2).readUInt16BE() % 40000
let profile
let chrome
let socket
let nextId = 0
const pending = new Map()
// Netzwerkruhe: Layout und Zustand der Seite aendern sich meist kurz nach der Antwort eines API-Aufrufs (Liste erscheint,
// "wird geladen"-Zeile verschwindet, Optionen werden geladen). Klicks direkt in diesem Fenster gehen ins Leere.
const inflightRequests = new Set()
let lastNetworkActivity = 0
const completed = []
const recentBrowserErrors = []
const recentResponses = []
const categoryTypeDeleteRequests = []
const unitUnderTestDeleteRequests = []
const categoryDeleteRequests = []
const checkElementTypeDeleteRequests = []
const checkElementCreateRequests = []
const clientDeleteRequests = []
const profileDeleteRequests = []
  const profileCreateRequests = []
  const profileRenameRequests = []
const profileReleaseRequests = []
const profileReleaseResponses = []
const qualityElementTypeCreateRequests = []
const qualityElementTypeRenameRequests = []
const qualityElementCreateRequests = []
const qualityElementDeleteRequests = []
const checkCreateRequests = []
const checkCompletionRequests = []
const checkReopenRequests = []
const checkDeleteRequests = []
const checkEntryWriteRequests = []
let userName
let loggedIn = false
let userCreated = false
let secondManagerCreated = false
let deletionManagerCreated = false
let deletionManagerName
let deletionOtherManagerCreated = false
let deletionOtherManagerName
let us43ManagerCreated = false
let us43ManagerName
let us44ManagerCreated = false
let us44ManagerName
let us44InspectorCreated = false
let us44InspectorName
let us45ManagerCreated = false
let us45ManagerName
let us45ClientCreated = false
let us45ClientName
let us46ClientCreated = false
let us46ClientName
const waveCheckUsers = []
let demoClientCreated = false
let profileHelperClientCreated = false
let demoBenCreated = false
let matrixCategoryName
let matrixCheckTypeName
let matrixQualityTypeName
let secondManagerName
let pageTargetId

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
// Schnellabbruch: Antwortet der Browser dreimal in Folge nicht auf DevTools-Befehle (je 10 s), gilt er als tot.
// Ohne diese Grenze wartet jeder weitere Schritt erneut (frueher: 18 Minuten Stille bei 50 Folgefehlern).
const maxConsecutiveCdpTimeouts = 3
let consecutiveCdpTimeouts = 0
let browserDead = false
class BrowserDeadError extends Error {
  constructor() { super(`Browser antwortet nicht mehr (${maxConsecutiveCdpTimeouts} DevTools-Zeitueberschreitungen in Folge)`) }
}
function send(method, params = {}) {
  if (browserDead) return Promise.reject(new Error('Browser antwortet nicht mehr'))
  if (!socket || socket.readyState !== WebSocket.OPEN) return Promise.reject(new Error('DevTools-Verbindung geschlossen'))
  const id = ++nextId
  socket.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      if (++consecutiveCdpTimeouts >= maxConsecutiveCdpTimeouts) browserDead = true
      reject(new Error(`CDP-Timeout: ${method}`))
    }, 10000)
    pending.set(id, { resolve, reject, timer })
  })
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (response.exceptionDetails) throw new Error(`JavaScript-Auswertung im Browser fehlgeschlagen: ${response.exceptionDetails.exception?.description ?? response.exceptionDetails.text ?? ''}`)
  return response.result?.value
}
async function until(test, description, ms = timeoutMs) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try { if (await test()) return true } catch { /* Rendern/Navigation laeuft noch */ }
    await pause(100)
  }
  throw new Error(`Zeitlimit: ${description}`)
}
async function waitExpression(expression, description, ms = timeoutMs) {
  await until(() => evaluate(`Boolean(${expression})`), description, ms)
}
// Wartet, bis die letzte Netzwerkaktivitaet quietMs her ist (hoechstens maxMs). Ohne Netzwerkaktivitaet kostet der Aufruf
// nichts. Offene Anfragen werden bewusst NICHT gezaehlt: Nicht jede Anfrage meldet ein Ende (Messung: Wartezeit je Klick
// stieg auf die Obergrenze, Schritte dauerten bis zu 47 s statt 3 s).
async function settle(quietMs = 150, maxMs = 3000) {
  const end = Date.now() + maxMs
  while (Date.now() < end && Date.now() - lastNetworkActivity < quietMs) await pause(25)
}
async function restoreWindowViewport() {
  await send('Emulation.clearDeviceMetricsOverride').catch(() => undefined)
  await waitExpression('innerWidth > 320 && document.documentElement.clientWidth > 320', 'Wiederherstellung der Fensterbreite nach 320-px-Emulation')
}
async function connectToPage() {
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
  const page = targets.find((item) => item.type === 'page')
  if (!page) throw new Error('Chrome-Seite nicht verfuegbar')
  if (socket?.readyState === WebSocket.OPEN && pageTargetId === page.id) return
  try { socket?.close() } catch { /* alte Seitensitzung wird ersetzt */ }
  pageTargetId = page.id
  socket = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('DevTools-WebSocket-Verbindung fehlgeschlagen')), 5000)
    socket.addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
    socket.addEventListener('error', () => { clearTimeout(timer); reject(new Error('DevTools-WebSocket-Verbindung fehlgeschlagen')) }, { once: true })
  })
  socket.addEventListener('message', (message) => {
    const data = JSON.parse(message.data)
    if (!data.id) {
      // Ein offener JavaScript-Dialog (z. B. beforeunload der Formulare bei ungespeicherten Eingaben) blockiert den Renderer:
      // Danach laufen alle DevTools-Befehle in die Zeitueberschreitung. Daher bestaetigen und sichtbar melden.
      if (data.method === 'Page.javascriptDialogOpening') {
        console.log(`HINWEIS JavaScript-Dialog (${data.params?.type ?? 'unbekannt'}) automatisch bestaetigt: ${safeDiagnosticText(data.params?.message ?? '', 80)}`)
        void send('Page.handleJavaScriptDialog', { accept: true }).catch(() => {})
      }
      if (data.method === 'Network.requestWillBeSent' && ['Fetch', 'XHR'].includes(data.params?.type)) {
        inflightRequests.add(data.params.requestId)
        lastNetworkActivity = Date.now()
      }
      if (data.method === 'Network.loadingFinished' || data.method === 'Network.loadingFailed') {
        inflightRequests.delete(data.params?.requestId)
        lastNetworkActivity = Date.now()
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
        && /\/checks\/[0-9a-f-]+\/units\/[^/]+\/items\/[^/]+\/(quantity|ratings(?:\/[^/]+)?|reason)$/.test(new URL(data.params.request.url).pathname)) {
        checkEntryWriteRequests.push({ path: new URL(data.params.request.url).pathname, requestId: data.params.requestId, status: undefined })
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
        if (checkEntryWrite && response) checkEntryWrite.status = response.status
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
    consecutiveCdpTimeouts = 0
    if (data.error) item.reject(new Error(data.error.message))
    else item.resolve(data.result ?? data)
  })
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Log.enable')
  await send('Network.enable')
}
async function navigateDirect(url) {
  const command = send('Page.navigate', { url }).catch(() => undefined)
  await Promise.race([command, pause(700)])
  await until(async () => {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json()
      const page = targets.find((item) => item.type === 'page')
      if (!page) return false
      if (page.id !== pageTargetId) await connectToPage()
      return true
    } catch { return false }
  }, 'DevTools-Seite nach Direktnavigation')
}
async function leaveUnsavedCreateForm() {
  if (await evaluate(`location.pathname !== '/users/new'`)) return
  await clickText('nav a', 'Benutzer', 'Benutzerliste')
  await waitExpression(`!!document.querySelector('[role=dialog]')`, 'Bestaetigung fuer ungespeicherte Eingaben')
  await clickText('[role=dialog] button', 'Eingaben verwerfen')
  await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste nach Verwerfen')
}
async function targetRect(expression, label) {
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
async function click(expression, label) {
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
async function hover(expression, label) {
  const point = await targetRect(expression, label)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
}
// Klick auf die erste Textzeile eines Elements: Bricht ein Inline-Link auf mehrere Zeilen um, liegt die Mitte seiner
// umschliessenden Box in der Luecke neben der kurzen Zeile und trifft das umgebende Element (Skriptfehler, kein Anwendungsmangel).
async function clickFirstLine(expression, label) {
  await targetRect(expression, label)
  const point = await evaluate(`(() => { const r = (${expression}).getClientRects()[0]; return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
}
async function doubleClick(expression, label) {
  const point = await targetRect(expression, label)
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
  for (const clickCount of [1, 2]) {
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount })
  }
}
async function clickText(selector, text, label = text) {
  await click(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.offsetParent !== null && e.textContent.trim().includes(${JSON.stringify(text)}))`, label)
}
async function logout(label = 'Abmelden') {
  // Das Kontomenue schliesst, sobald der Fokus den Bereich verlaesst. Laedt die Seite gerade (z. B. PageHeading mit
  // focusOnMount setzt den Fokus auf die h1), schliesst das Menue zwischen Oeffnen und Klick. Abmelden endet immer auf
  // /login; bleibt die Seite stehen, wird das Oeffnen und Klicken bis zu dreimal wiederholt.
  const panelVisible = `(() => { const trigger=document.querySelector('.account-menu__trigger'); const panel=document.querySelector('.account-menu__panel'); return trigger?.getAttribute('aria-expanded') === 'true' && !!panel && panel.getBoundingClientRect().height > 0 && getComputedStyle(panel).visibility !== 'hidden' })()`
  for (let attempt = 1; attempt <= 3; attempt++) {
    if (!await evaluate(`Boolean(${panelVisible})`)) await click('document.querySelector(\'.account-menu__trigger\')', `${label}: Kontomenue oeffnen`)
    await waitExpression(panelVisible, `${label}: Kontomenue sichtbar`)
    await click('document.querySelector(\'.account-menu__logout\')', label)
    try { await until(() => evaluate(`location.pathname === '/login'`), `${label}: Anmeldeseite`, 3000); return } catch (error) {
      if (attempt === 3) return
      console.log(`HINWEIS Abmelden ohne Wirkung, Kontomenue schloss vermutlich beim Seitenladen; Versuch ${attempt + 1}: ${safeDiagnosticText(label, 80)}`)
    }
  }
}
async function loginAs(accountKey, label = `Anmeldung ${accountKey}`) {
  const account = accounts[accountKey]
  if (!account) throw new Error(`Unbekanntes Seed-Konto ${accountKey}`)
  if (loggedIn) await logout(`${label}: abmelden`)
  await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
  loggedIn = false
  await fill('#username', account.username)
  await fill('#password', account.password)
  await click(`document.querySelector('button[type=submit]')`, `${label}: anmelden`)
  await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(account.username)})`, `${label}: angemeldet`)
  loggedIn = true
}
async function apiSession(accountKey) {
  const account = typeof accountKey === 'string' ? accounts[accountKey] : accountKey
  if (!account) throw new Error(`Unbekanntes Seed-Konto ${String(accountKey)}`)
  const client = new ApiClient(baseUrl, account.username)
  await client.login(account.username, account.password)
  return client
}
async function ensureAdministrator(label) {
  if (loggedIn && await evaluate(`document.querySelector('.app-account')?.innerText.includes('security_admin')`)) return
  if (loggedIn) {
    await logout(`${label}: abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
    loggedIn = false
  } else {
    await navigateDirect(`${baseUrl}/login`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
  }
  await fill('#username', 'security_admin'); await fill('#password', newPassword)
  await click(`document.querySelector('button[type=submit]')`, `${label}: als Administrator anmelden`)
  await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, `${label}: Administrator angemeldet`)
  loggedIn = true
}
async function deleteClientAsAdministrator(clientName, label) {
  await ensureAdministrator(label)
  const status = await evaluate(`(async()=>{
    const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
    return fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(clientName)}),{method:'DELETE',headers:{'X-CSRF-Token':session.csrfToken},cache:'no-store'}).then(r=>r.status)
  })()`)
  if (status !== 204 && status !== 404) throw new Error(`${label}: Mandant löschen ergab ${status}`)
  return status
}
async function fill(selector, value) {
  await click(`document.querySelector(${JSON.stringify(selector)})`, selector)
  await evaluate(`(() => { const e=document.querySelector(${JSON.stringify(selector)}); e.focus(); e.select(); })()`)
  await send('Input.insertText', { text: value })
}
async function focusDescription() {
  return evaluate(`(() => { const e=document.activeElement; return !e || e===document.body ? 'body' : e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+(e.type?'[type='+e.type+']':'') })()`)
}
async function pageState() {
  return evaluate(`location.pathname+' | h1="'+((document.querySelector('h1')||{}).textContent||'').trim()+'" | Titel="'+document.title+'" | Fokus='+((document.activeElement?.tagName||'').toLowerCase())+(document.activeElement?.id?'#'+document.activeElement.id:'')`)
}
function safeDiagnosticText(value, limit = 180) {
  return String(value ?? '')
    .replace(/(password|token|cookie|authorization|csrf)[\s"'=:#]+[^\s,;"']+/gi, '$1=[redacted]')
    .replace(/https?:\/\/[^\s"']+/gi, (url) => {
      try { const parsed = new URL(url); return `${parsed.origin}${parsed.pathname}` } catch { return '[url]' }
    })
    .replace(/[\r\n]+/g, ' ').slice(0, limit)
}
async function failureDiagnostic() {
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
async function verifyManagerLoginOverApi(username, password) {
  const sessionResponse = await fetch(`${baseUrl}/api/auth/session`, { cache: 'no-store' })
  const session = await sessionResponse.json()
  if (!sessionResponse.ok || typeof session.csrfToken !== 'string') throw new Error(`API session setup fehlgeschlagen (${sessionResponse.status})`)
  const cookieHeader = sessionResponse.headers.getSetCookie().map((cookie) => cookie.split(';', 1)[0]).join('; ')
  const loginResponse = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST', headers: { Cookie: cookieHeader, 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
    body: JSON.stringify({ username, password }), cache: 'no-store',
  })
  const body = await loginResponse.json()
  return { status: loginResponse.status, authenticatedUsername: body.user?.username ?? '', passwordChangeRequired: body.user?.passwordChangeRequired ?? null,
    permissions: body.user?.permissions ?? null, csrfPresent: typeof body.csrfToken === 'string' }
}
async function require(condition, reason) {
  if (!condition) throw new Error(reason)
}
function clientContentCountPhrase(count, singular, plural) {
  return `${count} ${count === 1 ? singular : plural}`
}
function assertClientDeleteCounts(text, counts, description) {
  const expected = [
    [counts.profiles, 'Prüfprofil', 'Prüfprofile'],
    [counts.categories, 'Kategorie', 'Kategorien'],
    [counts.checkElementTypes, 'Prüfmerkmaltyp', 'Prüfmerkmaltypen'],
    [counts.unitsUnderTest, 'Prüfobjekt', 'Prüfobjekte'],
  ]
  for (const [count, singular, plural] of expected) {
    if (count > 0) {
      const phrase = clientContentCountPhrase(count, singular, plural)
      if (!text.includes(phrase)) throw new Error(`${description} erwartet „${phrase}“: ${text}`)
    } else if (new RegExp(`\\b\\d+\\s+(?:${singular}|${plural})\\b`).test(text)) {
      throw new Error(`${description} enthält unerwartet ${singular}/${plural}: ${text}`)
    }
  }
  if (counts.releasedProfiles > 0) {
    const releasedProfilePhrase = counts.releasedProfiles === 1
      ? 'davon 1 freigegebenes Prüfprofil'
      : `davon ${counts.releasedProfiles} freigegebene Prüfprofile`
    if (!text.includes(releasedProfilePhrase)) throw new Error(`${description} erwartet „${releasedProfilePhrase}“: ${text}`)
  }
  if (!expected.some(([count]) => count > 0)) throw new Error(`${description} erwartet mindestens einen Inhalt: ${text}`)
}
async function readDemoClientContentCountsAsAdministrator(clientName) {
  return evaluate(`fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(clientName)}`)},{cache:'no-store'})
    .then(async response=>({status:response.status,counts:(await response.json()).counts}))`)
}
async function pressEscape() {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
}
async function pressEnter() {
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
}
async function pressKey(key, code, windowsVirtualKeyCode) {
  await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key, code, windowsVirtualKeyCode })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode })
}
async function step(name, action) {
  const dataStep = DATA_PREFIXES.some((prefix) => name.startsWith(prefix))
  if (onlyPrefix && !name.startsWith(onlyPrefix)) return
  if (!onlyPrefix) {
    if (legacyOnly && (dataStep || name.startsWith('Datenbasis'))) return
    if (dataOnly && !dataStep && !name.startsWith('Datenbasis')) return
    if (dataStep && !dataPhase) {
      deferredDataSteps.push(() => step(name, action))
      return
    }
  }
  const start = Date.now()
  try {
    if (dataStep && !onlyPrefix) {
      const section = DATA_SECTIONS.find((candidate) => name.startsWith(candidate.prefix))
      const group = section.group ?? section.prefix
      // Vorbereitung nur beim Wechsel des ABSCHNITTS (nicht bei jedem Schritt): sonst wird vor jedem Schritt das Netz zurueckgesetzt
      // und neu navigiert (Beleg: US-4.20 "Netz zurueck" startete nicht mehr dort, wo "Netz weg" endete).
      if (section !== activeDataSection) {
        const sameGroup = group === activeDataGroup
        activeDataSection = section
        activeDataGroup = group
        await prepareDataSection(section, sameGroup)
      }
    }
    const detail = await action()
    const entry = { name, ok: true, ms: Date.now() - start }
    completed.push(entry)
    console.log(`OK   ${name} (${entry.ms} ms)${detail ? ` — ${detail}` : ''}`)
    if (PRETEST_STEPS.includes(name) && name === PRETEST_STEPS.at(-1)) inLoginPretest = false
  } catch (error) {
    const reason = safeDiagnosticText(error?.message ?? error, 220)
    try {
      if (await evaluate(`!!document.querySelector('dialog[open]')`)) {
        await pressEscape()
        await waitExpression(`!document.querySelector('dialog[open]')`, 'Offenen Dialog nach fehlgeschlagenem Schritt schließen')
      }
    } catch (closeError) {
      console.log(`HINWEIS Offener Dialog nach Schrittfehler konnte nicht geschlossen werden: ${safeDiagnosticText(closeError?.message ?? closeError, 160)}`)
    }
    const diagnostic = await failureDiagnostic()
    const entry = { name, ok: false, ms: Date.now() - start, reason: `${reason} — ${diagnostic}` }
    completed.push(entry)
    console.log(`FAIL ${name} (${entry.ms} ms) — ${entry.reason}`)
    if (inLoginPretest) throw new LoginPretestError()
    if (browserDead) throw new BrowserDeadError()
  }
}

class LoginPretestError extends Error { constructor() { super('Vortest Erstanmeldung fehlgeschlagen') } }

async function startBrowser() {
  profile = await mkdtemp(join(tmpdir(), 'checkit-smoke-'))
  chrome = spawn(chromePath, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--window-size=1100,900', '--no-first-run', '--disable-gpu', '--disable-background-networking', 'about:blank',
  ], { stdio: 'ignore', windowsHide: true, detached: process.platform !== 'win32' })
  const debugUrl = `http://127.0.0.1:${port}/json`
  let targets
  await until(async () => {
    try { targets = await (await fetch(debugUrl, { signal: AbortSignal.timeout(1000) })).json(); return targets.some((item) => item.type === 'page') }
    catch { if (chrome.exitCode !== null) throw new Error('Chrome konnte nicht gestartet werden'); return false }
  }, 'Chrome DevTools wird bereit', 15000)
  pageTargetId = targets.find((item) => item.type === 'page')?.id
  await connectToPage()
}

function docker(...dockerArgs) {
  return execFileSync('docker', dockerArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })
}

function restoreBasisSnapshot(name) {
  const db = `${composeProject}-db-1`
  const backend = `${composeProject}-backend-1`
  const dump = join(dirname(fileURLToPath(import.meta.url)), 'snapshots', `${name}.dump`)
  docker('compose', '-p', composeProject, 'stop', 'backend')
  let restoreError
  try {
    docker('cp', dump, `${db}:/tmp/checkit-basis.dump`)
    docker('exec', db, 'sh', '-c', 'dropdb --if-exists --force -U "$POSTGRES_USER" "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB" && pg_restore --clean --if-exists --no-owner --exit-on-error -U "$POSTGRES_USER" -d "$POSTGRES_DB" /tmp/checkit-basis.dump')
    docker('exec', db, 'rm', '-f', '/tmp/checkit-basis.dump')
  } catch (error) { restoreError = error }
  finally {
    try { docker('compose', '-p', composeProject, 'start', 'backend') } catch (error) { restoreError ??= error }
  }
  if (restoreError) throw new Error(`Abzug ${name} konnte nicht eingespielt werden: ${String(restoreError.stderr ?? restoreError.message).slice(0, 400)}`)
  const deadline = Date.now() + 120000
  while (Date.now() < deadline) {
    try {
      execFileSync('node', ['-e', `fetch(${JSON.stringify(`${baseUrl}/api/health`)}).then(r=>process.exit(r.status===200?0:1)).catch(()=>process.exit(1))`], { stdio: 'ignore', timeout: 5000 })
      return `Abzug ${name} eingespielt; ${backend} bereit`
    } catch { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000) }
  }
  throw new Error(`Backend ${backend} nach Abzugseinspielen nicht innerhalb von 120 s gesund`)
}

// Sichert die Datenbank des Stacks (pg_dump im DB-Container, Datei per docker cp, keine Pipe wegen Binaerdaten).
// Metadaten (ohne Passwoerter) liegen daneben; die Dummy-Passwoerter stehen in seed-accounts.json.
function createSnapshot() {
  const db = `${composeProject}-db-1`
  const dir = resolve(snapshotDir)
  mkdirSync(dir, { recursive: true })
  const remote = `/tmp/${snapshotName}.dump`
  docker('exec', db, 'sh', '-c', `pg_dump -Fc -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f ${remote}`)
  docker('cp', `${db}:${remote}`, join(dir, `${snapshotName}.dump`))
  docker('exec', db, 'rm', '-f', remote)
  const flywayVersion = docker('exec', db, 'sh', '-c', `psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Atc "SELECT version FROM flyway_schema_history WHERE success ORDER BY installed_rank DESC LIMIT 1"`).trim()
  let commit = 'unbekannt'
  let uncommittedChanges = null
  try {
    commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim()
    uncommittedChanges = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim().length > 0
  } catch { /* ohne Git-Arbeitskopie nur ohne Commit-Angabe */ }
  writeFileSync(join(dir, `${snapshotName}.json`), JSON.stringify({
    name: snapshotName,
    createdAt: new Date().toISOString(),
    commit,
    uncommittedChanges,
    flywayVersion,
    datasetHash: datasetHash(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')),
    accounts: { admin: seed.admin.username, manager: seed.anna.username, inspector: seed.ben.username },
    demoClient: demoClientName,
    zustand: 'Abzug unmittelbar vor "Aufräumen und Mandant löschen": Klinik Nord mit anna, ben, Sanitär, Sauberkeit und WC; Passwörter siehe seed-accounts.json',
  }, null, 2) + '\n', 'utf8')
  return `${snapshotName}.dump, Flyway-Stand ${flywayVersion}, Commit ${commit}`
}

// Meldet sich fuer eine Teilausfuehrung (--only) mit einem Seed-Konto an; Voraussetzung ist ein eingespielter Abzug.
async function loginForPartialRun(account) {
  await navigateDirect(`${baseUrl}/login`)
  await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Teilausfuehrung')
  await fill('#username', seed[account].username)
  await fill('#password', seed[account].password)
  await click(`document.querySelector('button[type=submit]')`, `${seed[account].username} fuer Teilausfuehrung anmelden`)
  await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(seed[account].username)})`, `${seed[account].username} angemeldet`)
  loggedIn = true
  console.log(`Teilausfuehrung: angemeldet als ${seed[account].username}, nur Schritte mit Praefix "${onlyPrefix}"`)
}

async function attemptCleanup() {
  if (onlyPrefix) return // Teilausfuehrung gegen einen eingespielten Abzug: nichts aufraeumen
  if (!socket || socket.readyState !== WebSocket.OPEN) return
  try {
    await leaveUnsavedCreateForm()
    if (demoClientCreated) {
      try {
        if (!loggedIn || !await evaluate(`document.querySelector('.app-account')?.innerText.includes('security_admin')`)) {
          if (loggedIn) {
            await logout('Für Mandantenbereinigung abmelden')
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
            loggedIn = false
          } else {
            await navigateDirect(`${baseUrl}/login`)
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
          }
          await fill('#username', 'security_admin'); await fill('#password', newPassword)
          await click(`document.querySelector('button[type=submit]')`, 'Administrator für Mandantenbereinigung anmelden')
          await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Mandantenbereinigung angemeldet')
          loggedIn = true
        }
        if (!loggedIn || !await evaluate(`document.querySelector('.app-account')?.innerText.includes('security_admin')`)) {
          if (loggedIn) {
            await logout('Für Mandantenbereinigung abmelden')
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
            loggedIn = false
          } else {
            await navigateDirect(`${baseUrl}/login`)
            await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Mandantenbereinigung')
          }
          await fill('#username', 'security_admin'); await fill('#password', newPassword)
          await click(`document.querySelector('button[type=submit]')`, 'Administrator für Mandantenbereinigung anmelden')
          await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Mandantenbereinigung angemeldet')
          loggedIn = true
        }
        const status = await deleteClientAsAdministrator(demoClientName, 'Demo-Mandant bereinigen')
        if (status === 204 || status === 404) demoClientCreated = false
      } catch { /* Bereinigung darf einen bereits fehlgeschlagenen Lauf nicht zusaetzlich rot machen */ }
    }
  if (profileHelperClientCreated) {
      try {
        if (loggedIn) {
          await logout('Für Prüfprofil-Hilfsmandantbereinigung abmelden')
          await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Prüfprofil-Hilfsmandantbereinigung')
          loggedIn = false
        } else {
          await navigateDirect(`${baseUrl}/login`)
          await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Prüfprofil-Hilfsmandantbereinigung')
        }
        const removed = await deleteClientAsAdministrator(profileHelperClientName, 'Prüfprofil-Hilfsmandant bereinigen')
        profileHelperClientCreated = false
      } catch (error) {
        console.error(`HINWEIS Bereinigung des Prüfprofil-Hilfsmandanten fehlgeschlagen: ${String(error?.message ?? error).slice(0, 160)}`)
      }
    }
    if (!loggedIn) {
      await navigateDirect(`${baseUrl}/login`)
      await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratorlogin zur Benutzerbereinigung')
      await fill('#username', 'security_admin'); await fill('#password', newPassword)
      await click(`document.querySelector('button[type=submit]')`, 'Administrator zur Benutzerbereinigung anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator zur Benutzerbereinigung angemeldet')
      loggedIn = true
    }
    for (const [created, name, label] of [
      [us45ClientCreated, us45ClientName, 'US-4.5 Mandant'],
      [us46ClientCreated, us46ClientName, 'US-4.6 Mandant'],
    ]) {
      if (!created || !name) continue
      try {
        await deleteClientAsAdministrator(name, `${label} fehlgeschlagenen Lauf bereinigen`)
        if (name === us45ClientName) us45ClientCreated = false
        if (name === us46ClientName) us46ClientCreated = false
      } catch (error) {
        console.error(`HINWEIS ${label} konnte nicht bereinigt werden: ${String(error?.message ?? error).slice(0, 160)}`)
      }
    }
  const cleanupUsers = [
      ...(userCreated && userName ? [{ username: userName, markDeleted: () => { userCreated = false } }] : []),
      ...(secondManagerCreated && secondManagerName ? [{ username: secondManagerName, markDeleted: () => { secondManagerCreated = false } }] : []),
      ...(deletionManagerCreated && deletionManagerName ? [{ username: deletionManagerName, markDeleted: () => { deletionManagerCreated = false } }] : []),
      ...(deletionOtherManagerCreated && deletionOtherManagerName ? [{ username: deletionOtherManagerName, markDeleted: () => { deletionOtherManagerCreated = false } }] : []),
      ...(us43ManagerCreated && us43ManagerName ? [{ username: us43ManagerName, markDeleted: () => { us43ManagerCreated = false } }] : []),
      ...(us44ManagerCreated && us44ManagerName ? [{ username: us44ManagerName, markDeleted: () => { us44ManagerCreated = false } }] : []),
      ...(us44InspectorCreated && us44InspectorName ? [{ username: us44InspectorName, markDeleted: () => { us44InspectorCreated = false } }] : []),
      ...(us45ManagerCreated && us45ManagerName ? [{ username: us45ManagerName, markDeleted: () => { us45ManagerCreated = false } }] : []),
      ...waveCheckUsers.map((username) => ({ username, markDeleted: () => { const index = waveCheckUsers.indexOf(username); if (index >= 0) waveCheckUsers.splice(index, 1) } })),
      ...(demoBenCreated ? [{ username: demoInspectorName, markDeleted: () => { demoBenCreated = false } }] : []),
    ]
    for (const user of cleanupUsers) {
      if (await evaluate(`location.pathname !== '/users'`)) {
        await clickText('nav a', 'Benutzer')
      }
      await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste zur Bereinigung')
      const exists = await evaluate(`[...document.querySelectorAll('tbody tr')].some((row)=>row.textContent.includes(${JSON.stringify(user.username)}))`)
      if (!exists) { user.markDeleted(); continue }
      await clickText('table a', user.username, 'Testbenutzer-Detail zur Bereinigung')
      await waitExpression(`location.pathname === ${JSON.stringify(`/users/${user.username}`)} && !!document.querySelector('h1')`, 'Testbenutzer-Detail zum Aufraeumen')
      await waitExpression(`[...document.querySelectorAll('button')].some((button) => button.textContent.trim() === 'Benutzer löschen')`, `Loeschaktion fuer ${user.username} sichtbar`)
      await clickText('button', 'Benutzer löschen')
      await waitExpression(`!!document.querySelector('dialog[open]')`, 'Loeschdialog zur Bereinigung')
      await clickText('dialog[open] button', 'Benutzer löschen', 'Benutzerloeschung')
      await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Rueckkehr zur Benutzerliste')
      user.markDeleted()
    }
  } catch (error) {
    console.error(`HINWEIS Bereinigung des Testbenutzers fehlgeschlagen: ${String(error?.message ?? error).slice(0, 160)}`)
  }
}

try {
  userName = `rauchtest-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  const clientSuffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  const validClientName = `Ähre & Co ${clientSuffix}`
  const doubleClickClientName = `Doppelklick ${clientSuffix}`
  const longClientName = 'L'.repeat(100)
  const managerClientName = `Manager ${clientSuffix}`
  const foreignClientName = `Fremd ${clientSuffix}`
  let profileHelperClientName = `Prüfprofile ${clientSuffix}`
  const profileSuffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  const profileName = `Öl & Wasser ${profileSuffix}`
  secondManagerName = `rauchtest-z-${randomBytes(4).toString('hex')}`
  deletionManagerName = 'anna'
  deletionOtherManagerName = `rauchtest-inhalt-${randomBytes(4).toString('hex')}`
  await startBrowser()
  if (onlyPrefix && partialLoginAccount) await loginForPartialRun(partialLoginAccount)
  inLoginPretest = !onlyPrefix && !dataOnly // Vortest Erstanmeldung: Fail-fast in jedem Lauf mit Altlauf

  await step('Geschuetzte Seite ohne Anmeldung -> Login', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('input[type=password]')`, 'Login-Umleitung')
    return await pageState()
  })
  await step('Anmeldefehler: Eingabefelder bleiben bedienbar und Fokus bleibt im Formular', async () => {
    await fill('#username', 'unbekannt-smoke')
    await fill('#password', 'falsches-smoke-passwort')
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 800,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    let disabledInputs = []
    try {
      await click(`document.querySelector('button[type=submit]')`, 'Anmelden')
      await waitExpression(`document.querySelector('button[type=submit]')?.disabled`, 'laufende Anmeldung')
      disabledInputs = await evaluate(`[...document.querySelectorAll('form input')].filter((input) => input.disabled).map((input) => input.id)`)
      await waitExpression(`!!document.querySelector('[role=alert]')`, 'Fehlermeldung bei falscher Anmeldung')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    if (disabledInputs.length > 0) {
      await navigateDirect(`${baseUrl}/login`)
      await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Folgeschritte wiederherstellen')
    }
    await require(disabledInputs.length === 0, `Eingabefelder waehrend pending deaktiviert: ${disabledInputs.join(', ')}`)
    const focus = await focusDescription()
    await require(focus !== 'body' && focus.startsWith('input'), `Fokus nicht in Eingabefeld: ${focus}`)
    await require(await evaluate(`document.querySelector('[role=alert]').textContent.trim().length > 0`), 'Fehlermeldung ist leer')
    await require(await evaluate(`document.querySelector('#password').value === ''`), 'Passwort nach fachlichem Anmeldefehler nicht geleert')
    return `Fokus=${focus}`
  })
  await step('Administrator anmelden -> Passwortwechsel mit Titel, h1 und Fokus', async () => {
    await fill('#username', 'security_admin')
    await fill('#password', startPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('h1')`, 'Passwortwechsel-Seite')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf h1')
    const heading = await evaluate(`document.querySelector('h1').textContent.trim()`)
    const title = await evaluate('document.title')
    await require(heading === 'Neues Passwort festlegen', `Unerwartete h1: ${heading}`)
    await require(title.includes(heading), `Seitentitel nennt die Ansicht nicht: ${title}`)
    loggedIn = true
    return await pageState()
  })
  await step('US-2.34 Passwortwechsel: Kontomenue nur mit Abmelden', async () => {
    await click('document.querySelector(\'.account-menu__trigger\')', 'Kontomenue beim Pflichtwechsel oeffnen')
    await waitExpression(`(() => { const trigger=document.querySelector('.account-menu__trigger'); const panel=document.querySelector('.account-menu__panel'); return trigger?.getAttribute('aria-expanded') === 'true' && !!panel && panel.getBoundingClientRect().height > 0 })()`, 'Kontomenue beim Pflichtwechsel sichtbar')
    const menu = await evaluate(`(() => { const panel=document.querySelector('.account-menu__panel'); return {text:panel?.innerText ?? '', accountLink:!!panel?.querySelector('.account-menu__link-control'), logout:!!panel?.querySelector('.account-menu__logout'), navigation:[...document.querySelectorAll('nav a')].map((link)=>link.textContent.trim())} })()`)
    await require(menu.logout && !menu.accountLink && menu.text.includes('Abmelden') && menu.text.includes('Angemeldet als'), `Kontomenue beim Pflichtwechsel ist unerwartet: ${JSON.stringify(menu)}`)
    await require(menu.navigation.length === 0, `Navigation ist beim Pflichtwechsel nicht gesperrt: ${menu.navigation.join(', ')}`)
    await pressEscape()
    await waitExpression(`document.querySelector('.account-menu__trigger')?.getAttribute('aria-expanded') === 'false' && document.activeElement === document.querySelector('.account-menu__trigger')`, 'Escape schliesst Kontomenue und stellt Fokus auf Ausloeser wieder her')
    return 'Abmelden und Identitaet sichtbar; kein Mein Konto/Navigation; Escape schliesst mit Ausloeserfokus'
  })
  await step('/users waehrend Pflichtwechsel gesperrt', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('h1')`, 'Sperre des Benutzerbereichs')
    return await pageState()
  })
  await step('Zu kurzes Passwort -> Feldfehler und Fokus auf erstes ungueltiges Feld', async () => {
    await fill('#current-password', startPassword)
    await fill('#new-password', 'kurz')
    await fill('#repeat-password', 'kurz')
    await click(`document.querySelector('button[type=submit]')`, 'Passwort ändern')
    await waitExpression(`!!document.querySelector('[aria-invalid=true]') && !!document.querySelector('.field-error')`, 'Feldfehler zum kurzen Passwort')
    const focus = await focusDescription()
    await require(focus.startsWith('input#new-password') || focus.startsWith('input#current-password'), `Fokus nicht auf ungueltigem Passwortfeld: ${focus}`)
    await require(await evaluate(`!!document.querySelector('[aria-invalid=true]')?.getAttribute('aria-describedby')`), 'Feldfehler nicht mit Feld verknuepft')
    return `Fokus=${focus}; ${await evaluate(`document.querySelector('.field-error').textContent.trim()`)}`
  })
  await step('Passwort aendern -> Startseite', async () => {
    await fill('#current-password', startPassword)
    await fill('#new-password', newPassword)
    await fill('#repeat-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Passwort ändern')
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Willkommens-h1 nach Passwortwechsel')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Willkommens-h1')
    return await pageState()
  })
  // US-2.31 endet im selben Zustand: Administrator angemeldet auf '/'.
  await step('US-2.31 Startseite: Text und Grafik, 320 px', async () => {
    const expectedIntro = 'CheckIt macht die Qualität Ihrer Reinigung prüfbar: Prüfschemata festlegen, Prüfungen durchführen, Ergebnisse auswerten.'
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt' && !!document.querySelector('.start-illustration[aria-hidden="true"]')`, 'Willkommensseite mit konkreter h1 und Grafik')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus liegt nicht auf der Willkommens-h1')
    await require(await evaluate(`document.body.innerText.includes(${JSON.stringify(expectedIntro)})`), 'Erklärender Satz fehlt')
    await require(await evaluate(`document.title === 'Start - CheckIt'`), 'Dokumenttitel ist nicht Start - CheckIt')
    const desktop = await evaluate(`(() => { const svg=document.querySelector('.start-illustration[aria-hidden="true"]'); const paragraph=[...document.querySelectorAll('p')].find((item)=>item.textContent.trim()===${JSON.stringify(expectedIntro)}); if(!svg||!paragraph) return null; const graphic=svg.getBoundingClientRect(); const text=paragraph.getBoundingClientRect(); return {svg:{left:graphic.left,right:graphic.right,width:graphic.width},paragraph:{left:text.left,right:text.right}} })()`)
    await require(desktop && desktop.svg.width > 0 && desktop.svg.left >= desktop.paragraph.right - 1, `Grafik und Text stehen am Desktop nicht nebeneinander: ${JSON.stringify(desktop)}`)

    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`(() => { const svg=document.querySelector('.start-illustration[aria-hidden="true"]'); return !!svg && svg.getBoundingClientRect().width > 0 && getComputedStyle(svg).visibility === 'visible' && getComputedStyle(svg).display !== 'none' && [...document.querySelectorAll('p')].some((item)=>item.textContent.trim()===${JSON.stringify(expectedIntro)}) })()`, 'Sichtbare Grafik und Beschreibung nach 320-px-Emulation')
      const mobile = await evaluate(`(() => { const svg=document.querySelector('.start-illustration[aria-hidden="true"]'); const paragraph=[...document.querySelectorAll('p')].find((item)=>item.textContent.trim()===${JSON.stringify(expectedIntro)}); if(!svg||!paragraph) return null; const graphic=svg.getBoundingClientRect(); const text=paragraph.getBoundingClientRect(); return {scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth,svgBottom:graphic.bottom,textTop:text.top,svgWidth:graphic.width,visible:getComputedStyle(svg).visibility==='visible'&&getComputedStyle(svg).display!=='none'&&graphic.width>0} })()`)
      await require(mobile && mobile.scrollWidth <= mobile.clientWidth, `Seitlicher Scroll bei 320 px: ${JSON.stringify(mobile)}`)
      await require(mobile && mobile.svgBottom <= mobile.textTop + 1, `Grafik steht bei 320 px nicht über dem Text: ${JSON.stringify(mobile)}`)
      return `Desktop SVG links=${desktop.svg.left.toFixed(1)}, Text rechts=${desktop.paragraph.right.toFixed(1)}; 320 px scroll=${mobile.scrollWidth}/${mobile.clientWidth}, SVG unten=${mobile.svgBottom.toFixed(1)}, Text oben=${mobile.textTop.toFixed(1)}`
    } finally {
      await restoreWindowViewport()
      await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Willkommensseite nach Viewport-Wiederherstellung')
    }
  })
  await step('US-2.32 Administrator sieht keine zuletzt bearbeiteten Objekte', async () => {
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Startseite des Administrators')
    await require(await evaluate(`!Array.from(document.querySelectorAll('h2')).some((heading) => heading.textContent.trim() === 'Zuletzt bearbeitet')`), 'Administrator sieht den Abschnitt Zuletzt bearbeitet')
    return 'Administrator angemeldet auf /; kein Abschnitt Zuletzt bearbeitet'
  })
  // US-2.34 Kopfzeile endet wie US-2.31: Administrator angemeldet auf '/'.
  await step('US-2.34 Kopfzeile: Navigation und Symbole', async () => {
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1') && !!document.querySelector('.account-menu__trigger')`, 'Startseite mit Kopfzeile')
    const navigation = await evaluate(`(() => [...document.querySelectorAll('nav a')].map((link) => { const style=getComputedStyle(link); const icon=link.querySelector('svg[aria-hidden="true"]'); const rect=icon?.getBoundingClientRect(); return {text:link.textContent.trim(),current:link.getAttribute('aria-current'),decoration:style.textDecorationLine,fontWeight:Number(style.fontWeight),boxShadow:style.boxShadow,borderBottom:style.borderBottomStyle,iconWidth:rect?.width ?? 0,iconTitle:icon?.querySelector('title')?.textContent ?? null} }))()`)
    const labels = navigation.map((link) => link.text)
    await require(labels.join('|') === 'Start|Benutzer|Mandanten', `Administrator-Navigation falsch: ${labels.join(', ')}`)
    await require(navigation.every((link) => link.iconWidth > 0 && link.iconTitle === null && link.decoration === 'none'), `Navigationssymbol/Linkdarstellung falsch: ${JSON.stringify(navigation)}`)
    const active = navigation.find((link) => link.text === 'Start')
    await require(active?.current === 'page' && active.fontWeight >= 600 && (active.boxShadow !== 'none' || active.borderBottom !== 'none'), `Aktiver Startlink nicht hervorgehoben: ${JSON.stringify(active)}`)
    const userLink = ` [...document.querySelectorAll('nav a')].find((link)=>link.textContent.trim()==='Benutzer')`
    const resting = await evaluate(`(() => { const link=${userLink}; const style=getComputedStyle(link); return {background:style.backgroundColor,color:style.color} })()`)
    await hover(userLink, 'Navigationslink Benutzer')
    await waitExpression(`getComputedStyle(${userLink}).backgroundColor === 'rgb(241, 244, 248)' && getComputedStyle(${userLink}).color === 'rgb(11, 92, 173)'`, 'Benutzerlink-Hover mit Flaechen- und Aktionsfarbe')
    const hovered = await evaluate(`(() => { const style=getComputedStyle(${userLink}); return {background:style.backgroundColor,color:style.color} })()`)
    await require(hovered.background !== resting.background && hovered.color !== resting.color, `Hover unterscheidet sich nicht von Ruhe: ${JSON.stringify({resting,hovered})}`)
    await hover('document.querySelector(\'h1\')', 'Hover vom Navigationslink entfernen')
    await waitExpression(`(() => { const link=${userLink}; const style=getComputedStyle(link); return style.backgroundColor === ${JSON.stringify(resting.background)} && style.color === ${JSON.stringify(resting.color)} })()`, 'Benutzerlink nach Hover wieder im Ruhezustand')
    const username = await evaluate(`(() => { const trigger=document.querySelector('.account-menu__trigger'); const strong=trigger?.querySelector('strong'); return {name:strong?.textContent.trim() ?? '',weight:Number(strong ? getComputedStyle(strong).fontWeight : 0)} })()`)
    await require(Boolean(username.name) && username.weight >= 600, `Anmeldename im Kontomenue-Ausloeser nicht fett: ${JSON.stringify(username)}`)
    return `Navigation=${labels.join(', ')}; Symbole > 0; Start ${active.fontWeight}; Hover ${resting.background}/${resting.color} -> ${hovered.background}/${hovered.color} -> Ruhe; Anmeldename ${username.weight}`
  })
  // US-2.34 Kontomenue endet nach Rueckkehr ueber Start: Administrator angemeldet auf '/'.
  await step('US-2.34 Kontomenue: Öffnen, Escape, Klick außerhalb, Mein Konto', async () => {
    const trigger = `document.querySelector('.account-menu__trigger')`
    const panel = `document.querySelector('.account-menu__panel')`
    await waitExpression(`location.pathname === '/' && !!${trigger} && ${trigger}.getAttribute('aria-expanded') === 'false' && ${panel}?.hidden`, 'Geschlossenes Kontomenue auf Start')
    await click(trigger, 'Kontomenue-Ausloeser')
    await waitExpression(`(() => { const panel=${panel}; return ${trigger}?.getAttribute('aria-expanded') === 'true' && !!panel && panel.getBoundingClientRect().height > 0 })()`, 'Kontomenue nach Mausklick sichtbar')
    const menuState = await evaluate(`(() => { const trigger=${trigger}; const panel=${panel}; return {focus:document.activeElement===trigger,text:panel.innerText,account:!!panel.querySelector('.account-menu__link-control'),logout:!!panel.querySelector('.account-menu__logout')} })()`)
    await require(menuState.focus && menuState.account && menuState.logout && menuState.text.includes('Angemeldet als') && menuState.text.includes('Mein Konto') && menuState.text.includes('Abmelden'), `Kontomenue-Zustand/Fokus falsch: ${JSON.stringify(menuState)}`)
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && document.activeElement === ${trigger}`, 'Escape schliesst Kontomenue und fokussiert Ausloeser')
    await waitExpression(`document.activeElement === ${trigger}`, 'Fokus vor Enter auf Kontomenue-Ausloeser')
    await pressEnter()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && ${panel}.getBoundingClientRect().height > 0`, 'Enter oeffnet Kontomenue')
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && document.activeElement === ${trigger}`, 'Escape nach Enter')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && ${panel}.getBoundingClientRect().height > 0`, 'Leertaste oeffnet Kontomenue')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`document.activeElement === ${panel}.querySelector('.account-menu__link-control')`, 'Tab fokussiert Mein Konto')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`document.activeElement === ${panel}.querySelector('.account-menu__logout')`, 'Weiterer Tab fokussiert Abmelden')
    await pressKey('Tab', 'Tab', 9)
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && !${panel}.getBoundingClientRect().height`, 'Tab nach Abmelden verlaesst Bereich und schliesst Menue')
    await click(trigger, 'Kontomenue fuer Aussenklick oeffnen')
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && ${panel}.getBoundingClientRect().height > 0`, 'Kontomenue vor Aussenklick sichtbar')
    await click('document.querySelector(\'h1\')', 'Seitenueberschrift ausserhalb des Menues')
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && !${panel}.getBoundingClientRect().height`, 'Aussenklick schliesst Kontomenue')
    await click(trigger, 'Kontomenue fuer Mein Konto oeffnen')
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'true' && !!${panel}.querySelector('.account-menu__link-control')`, 'Mein Konto Link im Kontomenue')
    await click(`${panel}.querySelector('.account-menu__link-control')`, 'Mein Konto')
    await waitExpression(`location.pathname === '/account' && !!document.querySelector('h1') && ${trigger}.getAttribute('aria-current') === 'page' && ${trigger}.getAttribute('aria-expanded') === 'false'`, 'Mein Konto-Seite und aktueller Ausloeser')
    await click(trigger, 'Kontomenue auf Mein Konto oeffnen')
    await waitExpression(`${panel}.querySelector('.account-menu__link-control')?.getAttribute('aria-current') === 'page' && ${panel}.getBoundingClientRect().height > 0`, 'Mein Konto-Eintrag als aktuelle Seite')
    await pressEscape()
    await waitExpression(`${trigger}.getAttribute('aria-expanded') === 'false' && document.activeElement === ${trigger}`, 'Kontomenue auf Mein Konto per Escape schliessen')
    await clickText('nav a', 'Start', 'Zur Startseite zurueckkehren')
    await waitExpression(`location.pathname === '/' && document.querySelector('h1')?.textContent.trim() === 'Willkommen bei CheckIt'`, 'Startseite nach Kontomenue-Abfolge')
    return 'Maus/Enter/Leertaste, Escape/Fokus, Tab-Reihenfolge, Aussenklick und Mein Konto /account; zurueck auf /'
  })
  // US-2.34 320-px-Abschnitt endet wie c): Administrator angemeldet auf '/'.
  await step('US-2.34 Kopfzeile bei 320 px', async () => {
    let widths
    let menu
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`location.pathname === '/' && !!document.querySelector('.account-menu__trigger') && document.documentElement.clientWidth <= 320`, 'Kopfzeile nach 320-px-Emulation')
      widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,viewport:innerWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kopfzeile hat bei 320 px Seitenscroll: ${JSON.stringify(widths)}`)
      const before = await evaluate(`(() => { const trigger=document.querySelector('.account-menu__trigger'); return {name:trigger?.querySelector('strong')?.textContent.trim() ?? '',links:[...document.querySelectorAll('nav a')].map((link)=>{const r=link.getBoundingClientRect();return {text:link.textContent.trim(),left:r.left,right:r.right}})} })()`)
      await require(Boolean(before.name) && before.links.length > 0 && before.links.every((link) => link.left >= 0 && link.right <= widths.client), `Name oder Navigationslinks ausserhalb des 320-px-Bereichs: ${JSON.stringify(before)}`)
      await click('document.querySelector(\'.account-menu__trigger\')', 'Kontomenue bei 320 px oeffnen')
      await waitExpression(`(() => { const trigger=document.querySelector('.account-menu__trigger'); const panel=document.querySelector('.account-menu__panel'); const rect=panel?.getBoundingClientRect(); return trigger?.getAttribute('aria-expanded') === 'true' && !!rect && rect.height > 0 })()`, 'Kontomenue bei 320 px sichtbar')
      menu = await evaluate(`(() => { const rect=document.querySelector('.account-menu__panel').getBoundingClientRect(); return {left:rect.left,right:rect.right,width:innerWidth,name:document.querySelector('.account-menu__trigger strong')?.textContent.trim() ?? ''} })()`)
      await require(menu.left >= 0 && menu.right <= menu.width, `Kontomenue liegt bei 320 px nicht vollstaendig im sichtbaren Bereich: ${JSON.stringify(menu)}`)
      await require(menu.name === before.name, 'Anmeldename fehlt im Kontomenue-Ausloeser bei 320 px')
      await pressEscape()
      await waitExpression(`document.querySelector('.account-menu__trigger')?.getAttribute('aria-expanded') === 'false' && document.activeElement === document.querySelector('.account-menu__trigger')`, 'Kontomenue bei 320 px per Escape schliessen')
    } finally {
      await restoreWindowViewport()
      await waitExpression(`location.pathname === '/' && !!document.querySelector('.account-menu__trigger') && innerWidth > 320`, 'Startseite und Kopfzeile nach Viewport-Wiederherstellung')
    }
    return `320 px; scroll=${widths.scroll}/${widths.client}; Navigation innerhalb; Menue ${menu.left.toFixed(1)}..${menu.right.toFixed(1)}/${menu.width}; Name=${menu.name}; Fensterbreite wiederhergestellt`
  })
  await step('US-2.9 Navigation, leerer Zustand und h1-Fokus', async () => {
    await clickText('nav a', 'Mandanten')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('h1')`, 'Mandantenliste')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandanten-h1')
    await waitExpression(`document.body.innerText.includes('Noch keine Mandanten.')`, 'Leerzustand der Mandantenliste')
    await require(await evaluate(`document.title === 'Mandanten – CheckIt'`), 'Dokumenttitel nennt Mandanten nicht')
    await require(await evaluate(`document.body.innerText.includes('Noch keine Mandanten. Legen Sie den ersten Mandanten an.')`), 'Leerzustand fehlt')
    await require(await evaluate(`[...document.querySelectorAll('a')].filter((link) => link.offsetParent !== null && link.textContent.trim() === 'Mandant anlegen' && link.getAttribute('href') === '/clients/new').length === 1`), 'Im Leerzustand muss genau eine feste Aktion Mandant anlegen sichtbar sein')
    return await pageState()
  })
  // US-2.33 endet als Administrator im Mandantenformular, bereit zum Abbruch.
  await step('US-2.33 Hover sekundärer Knopf bleibt lesbar', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name') && !![...document.querySelectorAll('a.button--secondary')].find((link) => link.textContent.trim() === 'Abbrechen')`, 'Mandantenformular mit Abbrechen-Link')
    await hover(` [...document.querySelectorAll('a.button--secondary')].find((link) => link.textContent.trim() === 'Abbrechen')`, 'Abbrechen-Link als sekundaerer Knopf')
    await waitExpression(`(() => { const e=[...document.querySelectorAll('a.button--secondary')].find((link)=>link.textContent.trim()==='Abbrechen'); if(!e) return false; const s=getComputedStyle(e); return s.backgroundColor==='rgb(241, 244, 248)' && s.color==='rgb(8, 70, 127)' })()`, 'Stabile Hoverfarben des sekundaeren Knopfs')
    const colors = await evaluate(`(() => { const e=[...document.querySelectorAll('a.button--secondary')].find((link)=>link.textContent.trim()==='Abbrechen'); const s=getComputedStyle(e); const rgb=(value)=>value.match(/[\\d.]+/g).slice(0,3).map(Number).map((v)=>{v/=255;return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4}); const [a,b]=[rgb(s.color),rgb(s.backgroundColor)].map((c)=>0.2126*c[0]+0.7152*c[1]+0.0722*c[2]).sort((x,y)=>y-x); return {color:s.color,background:s.backgroundColor,contrast:(a+0.05)/(b+0.05)} })()`)
    await require(colors.color !== colors.background && colors.contrast >= 4.5, `Sekundaerer Hover ist nicht lesbar: ${JSON.stringify(colors)}`)
    return `Abbrechen-Link; ${colors.contrast.toFixed(2)}:1; Text und Flaeche verschieden`
  })
  await step('US-2.9 Leerer Name -> Feldfehler und Fokus', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Mandantenformular')
    await click(`document.querySelector('button[type=submit]')`, 'Mandant anlegen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Pflichtfeldfehler fuer Mandantenname')
    const focus = await focusDescription()
    await require(focus.startsWith('input#client-name'), `Fokus nicht auf leerem Namensfeld: ${focus}`)
    await require(await evaluate(`document.querySelector('#client-name-error').textContent.trim() === 'Namen eingeben.'`), 'Unerwarteter Pflichtfeldfehler')
    await require(await evaluate(`document.querySelector('#client-name').value === '' && document.querySelector('#client-name').getAttribute('aria-invalid') === 'true'`), 'Pflichtfeldzustand nicht am Feld abgebildet')
    return `Fokus=${focus}`
  })
  await step('US-2.9 Umlaut und & anlegen -> markierter, fokussierter Eintrag ohne Erfolgsmeldung', async () => {
    await fill('#client-name', validClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(validClientName)}))`, 'Neuer Mandant in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(validClientName)})`, 'Fokus auf neuem Mandanteneintrag')
    const row = await evaluate(`[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(validClientName)}))?.textContent.trim()`)
    await require(row === `${validClientName} Neu angelegt`, `Name oder Markierung weicht ab: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung nach Rueckkehr zur Liste')
    return `Fokus=${await focusDescription()}; ${row}`
  })
  // US-2.33 endet als Administrator in der Mandantenliste mit einem Mandanten.
  await step('US-2.33 Link-Hover und geschlossene Unterstreichung', async () => {
    await waitExpression(`location.pathname === '/clients' && !![...document.querySelectorAll('tbody a')].find((link)=>link.textContent.trim()==='Umbenennen')`, 'Mandantentabelle mit Inhaltslink')
    const linkExpression = `[...document.querySelectorAll('tbody a')].find((link)=>link.textContent.trim()==='Umbenennen')`
    const resting = await evaluate(`(() => { const s=getComputedStyle(${linkExpression}); return {color:s.color,skipInk:s.textDecorationSkipInk,thickness:s.textDecorationThickness} })()`)
    await require(resting.skipInk === 'none', `Unterstreichung spart Unterlaengen aus: ${JSON.stringify(resting)}`)
    await hover(linkExpression, 'Umbenennen-Inhaltslink')
    await waitExpression(`getComputedStyle(${linkExpression}).color === 'rgb(8, 70, 127)' && getComputedStyle(${linkExpression}).textDecorationThickness === '2px'`, 'Hoverfarbe und dickere Link-Unterstreichung')
    const hovered = await evaluate(`(() => { const s=getComputedStyle(${linkExpression}); return {color:s.color,skipInk:s.textDecorationSkipInk,thickness:s.textDecorationThickness} })()`)
    await require(resting.color !== hovered.color && hovered.skipInk === 'none' && hovered.thickness === '2px', `Link-Hover weicht nicht von der Ruhefarbe ab: ${JSON.stringify({resting,hovered})}`)
    return `Inhaltslink; Farbe ${resting.color} -> ${hovered.color}; skip-ink=${hovered.skipInk}`
  })
  await step('US-2.9 Duplikat ACME gegen Acme -> exakter Feldfehler, Eingabe bleibt', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular fuer Acme')
    await fill('#client-name', 'Acme')
    await click(`document.querySelector('button[type=submit]')`, 'Acme anlegen')
    await waitExpression(`location.pathname === '/clients' && document.body.innerText.includes('Acme')`, 'Acme in Mandantenliste')
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular fuer Duplikat')
    await fill('#client-name', 'ACME')
    await click(`document.querySelector('button[type=submit]')`, 'ACME anlegen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Duplikatmeldung am Namensfeld')
    const text = await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text === 'Dieser Mandantenname ist bereits vergeben.', `Unerwartete Duplikatmeldung: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#client-name') && document.querySelector('#client-name').value === 'ACME'`), 'Fokus oder Eingabe nach Duplikatfehler verloren')
    return text
  })
  await step('US-2.9 Schraegstrich -> Feldfehler', async () => {
    await fill('#client-name', `Ungültig/${clientSuffix}`)
    await click(`document.querySelector('button[type=submit]')`, 'Ungueltigen Mandant anlegen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Fehler fuer unzulaessigen Schraegstrich')
    const text = await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text === 'Der Name darf weder „/“ noch „\\“ noch Steuerzeichen enthalten.', `Unerwarteter Fehler fuer Schraegstrich: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#client-name') && document.querySelector('#client-name').value.includes('/')`), 'Fokus oder ungueltige Eingabe verloren')
    return text
  })
  await step('US-2.9 Doppelklick legt genau einen Mandanten an', async () => {
    await fill('#client-name', doubleClickClientName)
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 600,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Mandant anlegen (Doppelklick)')
      await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(doubleClickClientName)})).length === 1`, 'Genau ein neuer Mandant nach Doppelklick')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    const count = await evaluate(`[...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(doubleClickClientName)})).length`)
    await require(count === 1, `Mandant nach Doppelklick ${count}-mal gelistet`)
    return 'Ein Listeneintrag'
  })
  await step('US-2.9 Abbrechen: sicherer Dialogfokus, Escape bleibt im Formular', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Mandantenformular fuer Abbruch')
    await fill('#client-name', `Verwerfen ${clientSuffix}`)
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog')
    await require(await evaluate(`document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`), 'Dialogfokus liegt nicht auf Weiter bearbeiten')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog schliesst mit Escape')
    await require(await evaluate(`location.pathname === '/clients/new' && document.querySelector('#client-name').value === ${JSON.stringify(`Verwerfen ${clientSuffix}`)}`), 'Escape hat Formular oder Eingabe verlassen')
    await require(await evaluate(`document.querySelector('form')?.contains(document.activeElement)`), `Fokus bleibt nach Escape nicht im Formular: ${await focusDescription()}`)
    await clickText('nav a', 'Mandanten', 'Erneuter Verwerfungsversuch')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === '/clients' && !document.querySelector('dialog[open]')`, 'Mandantenliste nach Verwerfen')
    return 'Escape bearbeitet weiter; Verwerfen kehrt zur Liste zurueck'
  })
  await step('US-2.9 320 px ohne Seitenscroll, auch mit 100-Zeichen-Name', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const checkWidth = async (label) => {
        const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, viewport: window.innerWidth})`)
        await require(widths.scroll <= widths.client && widths.client <= 320, `${label}: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
      }
      await clickText('a,button', 'Mandant anlegen')
      await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular bei 320 px')
      await fill('#client-name', longClientName)
      await checkWidth('Formular mit 100 Zeichen')
      await click(`document.querySelector('button[type=submit]')`, 'Mandant mit 100 Zeichen anlegen')
      await waitExpression(`location.pathname === '/clients' && !!document.querySelector('table')`, 'Rueckkehr zur Mandantenliste mit langem Namen')
      const visibleName = await evaluate(`[...document.querySelectorAll('tbody td')].map((cell) => cell.textContent.trim()).find((text) => text.includes(${JSON.stringify(longClientName)}))`)
      await require(Boolean(visibleName), `100-Zeichen-Name nicht in Liste: ${String(await evaluate('document.body.innerText')).slice(-300)}`)
      await checkWidth('Liste mit 100 Zeichen')
    } finally {
      await restoreWindowViewport()
    }
    return '320 px; Formular und Liste ohne horizontalen Seitenscroll'
  })
  const renameOriginalName = `acme-${clientSuffix}`
  const renameCaseName = `ACME-${clientSuffix}`
  const renameDoubleClickName = `Umbenannt-${clientSuffix}`
  const conflictTemporaryName = `Konflikt-temp-${clientSuffix}`
  const conflictSubmitName = `Konflikt-eingabe-${clientSuffix}`
  await step('US-2.11 Umbenennen öffnen -> vorbelegtes Feld und sinnvoller Fokus', async () => {
    await clickText('a,button', 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Ausgangsmandant-Formular')
    await fill('#client-name', renameOriginalName)
    await click(`document.querySelector('button[type=submit]')`, 'Ausgangsmandant anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(renameOriginalName)}))`, 'Ausgangsmandant in Liste')
    const accessibleName = `Mandant ‚${renameOriginalName}‘ umbenennen`
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(accessibleName)})`, accessibleName)
    const renamePath = `/clients/${encodeURIComponent(renameOriginalName)}/rename`
    await waitExpression(`location.pathname === ${JSON.stringify(renamePath)} && document.querySelector('#client-name')?.value === ${JSON.stringify(renameOriginalName)}`, 'Umbenennen-Seite mit vorbelegtem Namen')
    await waitExpression(`document.activeElement === document.querySelector('h1') || document.activeElement === document.querySelector('#client-name')`, 'Sinnvoller Fokus auf Umbenennen-Seite')
    const focus = await focusDescription()
    await require(focus.startsWith('h1') || focus.startsWith('input#client-name'), `Fokus nach Seitenwechsel nicht auf h1 oder Namensfeld: ${focus}`)
    return `Vorbelegt; Fokus=${focus}`
  })
  await step('US-2.11 Schreibweise ändern -> Liste, Marker und Fokus ohne Erfolgsmeldung', async () => {
    await fill('#client-name', renameCaseName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant umbenennen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(renameCaseName)}))`, 'Umbenannter Mandant in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(renameCaseName)})`, 'Fokus auf umbenanntem Mandanteneintrag')
    const row = await evaluate(`[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(renameCaseName)}))?.textContent.trim()`)
    await require(row === `${renameCaseName} Umbenannt`, `Name oder Umbenannt-Markierung weicht ab: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung nach Rueckkehr zur Liste')
    return `Fokus=${await focusDescription()}; ${row}`
  })
  await step('US-2.11 vorhandenen Namen verwenden -> exakter Feldfehler, Eingabe bleibt', async () => {
    const accessibleName = `Mandant ‚${renameCaseName}‘ umbenennen`
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(accessibleName)})`, accessibleName)
    await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameCaseName)}/rename`)} && !!document.querySelector('#client-name')`, 'Formular fuer Namenskonflikt')
    await fill('#client-name', 'Acme')
    await click(`document.querySelector('button[type=submit]')`, 'Mandant umbenennen')
    await waitExpression(`!!document.querySelector('#client-name-error')`, 'Duplikatmeldung am Namensfeld')
    const text = await evaluate(`document.querySelector('#client-name-error').textContent.trim()`)
    await require(text === 'Dieser Mandantenname ist bereits vergeben.', `Unerwartete Duplikatmeldung: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#client-name') && document.querySelector('#client-name').value === 'Acme'`), 'Fokus oder Eingabe nach Duplikatfehler verloren')
    return `Fokus=${await focusDescription()}; ${text}`
  })
  await step('US-2.11 Doppelklick auf Umbenennen -> genau ein Eintrag, kein Fehler', async () => {
    await fill('#client-name', renameDoubleClickName)
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 600,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Mandant umbenennen (Doppelklick)')
      await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(renameDoubleClickName)})).length === 1`, 'Genau ein umbenannter Mandant nach Doppelklick')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    const count = await evaluate(`[...document.querySelectorAll('tbody td')].filter((cell) => cell.textContent.includes(${JSON.stringify(renameDoubleClickName)})).length`)
    await require(count === 1, `Mandant nach Doppelklick ${count}-mal gelistet`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Fehlermeldung nach erfolgreichem Doppelklick')
    return 'Ein Listeneintrag; keine Fehlermeldung'
  })
  await step('US-2.11 veralteter Stand -> VERSION_CONFLICT, Eingabe bleibt und Neu laden', async () => {
    const accessibleName = `Mandant ‚${renameDoubleClickName}‘ umbenennen`
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(accessibleName)})`, accessibleName)
    await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)} && !!document.querySelector('#client-name')`, 'Formular fuer Versionskonflikt')
    await fill('#client-name', conflictSubmitName)
    const result = await evaluate(`(async () => {
      const path = '/api/clients/' + encodeURIComponent(${JSON.stringify(renameDoubleClickName)});
      const currentResponse = await fetch(path, { credentials: 'same-origin', cache: 'no-store' });
      const current = await currentResponse.json();
      const sessionResponse = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
      const session = await sessionResponse.json();
      if (!currentResponse.ok || !sessionResponse.ok || !Number.isInteger(current.version) || typeof session.csrfToken !== 'string') {
        return { setup: false };
      }
      const rename = async (name, version) => {
        const response = await fetch(path, {
          method: 'PUT', credentials: 'same-origin', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
          body: JSON.stringify({ name, version }),
        });
        const body = await response.json();
        return { ok: response.ok, code: body.code, name: body.name, version: body.version };
      };
      const first = await rename(${JSON.stringify(conflictTemporaryName)}, current.version);
      if (!first.ok) return { setup: false, firstCode: first.code };
      const secondPath = '/api/clients/' + encodeURIComponent(${JSON.stringify(conflictTemporaryName)});
      const secondResponse = await fetch(secondPath, {
        method: 'PUT', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ name: ${JSON.stringify(renameDoubleClickName)}, version: first.version }),
      });
      const second = await secondResponse.json();
      const thirdResponse = await fetch('/api/clients/' + encodeURIComponent(${JSON.stringify(renameDoubleClickName)}), {
        method: 'PUT', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': session.csrfToken },
        body: JSON.stringify({ name: ${JSON.stringify(renameDoubleClickName)}, version: second.version }),
      });
      const third = await thirdResponse.json();
      return { setup: secondResponse.ok && thirdResponse.ok && third.name === ${JSON.stringify(renameDoubleClickName)} && third.version > current.version,
        firstVersion: first.version, secondVersion: third.version, secondCode: second.code };
    })()`)
    await require(result?.setup === true, `Konflikt-Setup per Browser-API fehlgeschlagen: ${JSON.stringify(result)}`)
    await click(`document.querySelector('button[type=submit]')`, 'Veralteten Mandant umbenennen')
    await waitExpression(`document.querySelector('.clients-version-conflict [role=alert]')?.textContent.trim() === 'Zwischenzeitlich geändert, bitte neu laden.'`, 'VERSION_CONFLICT-Meldung')
    await require(await evaluate(`!![...document.querySelectorAll('.clients-version-conflict button')].find((button) => button.textContent.trim() === 'Neu laden')`), 'Aktion Neu laden fehlt beim Versionskonflikt')
    await require(await evaluate(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)} && document.querySelector('#client-name').value === ${JSON.stringify(conflictSubmitName)}`), 'Eingabe beim Versionskonflikt verloren oder Seite verlassen')
    await clickText('.clients-version-conflict button', 'Neu laden')
    await waitExpression(`document.querySelector('#client-name')?.value === ${JSON.stringify(renameDoubleClickName)} && !document.querySelector('.clients-version-conflict')`, 'Aktuellen Namen nach Neu laden')
    return `Browser-Kontext mit echtem Sitzungs-Cookie/CSRF; Version ${result.firstVersion} -> ${result.secondVersion}`
  })
  await step('US-2.11 alte Adresse -> nicht mehr vorhanden und Link zur Liste', async () => {
    await navigateDirect(`${baseUrl}/clients/${encodeURIComponent(renameCaseName)}/rename`)
    await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameCaseName)}/rename`)} && document.body.innerText.includes('Dieser Mandant existiert nicht mehr.')`, 'Meldung fuer alte Mandantenadresse')
    await require(await evaluate(`document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`), 'Alte Adresse zeigt nicht die erwartete Hauptueberschrift')
    await require(await evaluate(`[...document.querySelectorAll('a')].some((link) => link.getAttribute('href') === '/clients' && link.textContent.trim() === 'Zur Mandantenliste')`), 'Link zur Mandantenliste fehlt auf alter Adresse')
    return 'Nicht-mehr-vorhanden-Meldung und Listenlink'
  })
  await step('US-2.11 Umbenennen-Seite bei 320 px ohne horizontalen Seitenscroll', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)
      await waitExpression(`location.pathname === ${JSON.stringify(`/clients/${encodeURIComponent(renameDoubleClickName)}/rename`)} && !!document.querySelector('#client-name')`, 'Umbenennen-Seite bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth, viewport: window.innerWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Umbenennen-Seite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally {
      await restoreWindowViewport()
    }
    return '320 px; Umbenennen-Seite ohne horizontalen Seitenscroll'
  })
  await step('Navigation zu Benutzer', async () => {
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('h1')`, 'Benutzerliste')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf h1 nach Navigation')
    return await pageState()
  })
  await step('Zu kurzer Anmeldename -> Feldfehler und Fokus', async () => {
    await clickText('a,button', 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular zum Anlegen')
    await fill('#new-username', 'ab')
    await fill('#initial-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`!!document.querySelector('#username-error')`, 'Feldfehler fuer kurzen Namen')
    const focus = await focusDescription()
    await require(focus.startsWith('input#new-username'), `Fokus nicht auf erstem ungueltigen Feld: ${focus}`)
    return `Fokus=${focus}; ${await evaluate(`document.querySelector('#username-error').textContent.trim()`)}`
  })
  await step('Gueltigen Testbenutzer anlegen -> Liste', async () => {
    await fill('#new-username', userName)
    await fill('#initial-password', managerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users' && document.body.innerText.includes(${JSON.stringify(userName)})`, 'Testbenutzer in Liste')
    userCreated = true
    return 'Testbenutzer sichtbar'
  })
  await step('US-2.12 Mandant fuer Managerzuordnung anlegen', async () => {
    await clickText('nav a', 'Mandanten')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('a[href="/clients/new"]')`, 'Mandantenliste mit Aktion fuer Managerzuordnung')
    await click(`document.querySelector('a[href="/clients/new"]')`, 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Mandantenformular fuer Managerzuordnung')
    await fill('#client-name', managerClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(managerClientName)}))`, 'Mandant fuer Managerzuordnung in Liste')
    return 'Mandant angelegt'
  })
  await step('US-2.14 fremden Mandanten fuer 404-Gegenprobe anlegen', async () => {
    await clickText('nav a', 'Mandanten')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('a[href="/clients/new"]')`, 'Mandantenliste mit Aktion fuer 404-Gegenprobe')
    await click(`document.querySelector('a[href="/clients/new"]')`, 'Zweiten Mandanten anlegen')
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name') && document.querySelector('h1')?.textContent.trim() === 'Mandant anlegen'`, 'Formular fuer zweiten Mandanten')
    await fill('#client-name', foreignClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten Mandanten speichern')
    await waitExpression(`location.pathname === '/clients' && document.body.innerText.includes(${JSON.stringify(foreignClientName)})`, 'Zweiter Mandant gespeichert')
    return 'Zweiter Mandant existiert, bleibt dem Manager fremd'
  })
  const managerPagePath = `/clients/${encodeURIComponent(managerClientName)}/managers`
  const managerLinkName = `Manager von ‚${managerClientName}‘`
  await step('US-2.12 Managerseite oeffnen -> h1-Fokus, Leerzustand und bereinigte Benutzerauswahl', async () => {
    await click(`[...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(managerLinkName)})`, managerLinkName)
    await waitExpression(`location.pathname === ${JSON.stringify(managerPagePath)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Manager von ${managerClientName}`)}`, 'Managerseite und Mandantenueberschrift')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Manager-h1')
    await waitExpression(`document.body.innerText.includes('Dieser Mandant hat noch keinen Manager.')`, 'Manager-Leerzustand')
    const input = `document.querySelector('[role=combobox]')`
    await require(await evaluate(`Boolean(${input})`), 'Benutzer-Combobox mit zugaenglichem Namen fehlt')
    await require(await evaluate(`${input}?.labels?.[0]?.textContent.trim() === 'Benutzer'`), 'Combobox hat kein sichtbares Label Benutzer')
    await require(await evaluate(`${input}.value === ''`), 'Benutzerfeld ist im leeren Zustand nicht leer')
    return 'h1-Fokus; Leerzustand; sichtbare Combobox Benutzer'
  })
  // US-2.35 endet weiterhin als Administrator auf der Manager-Zuordnungsseite, h1 fokussiert.
  await step('US-2.35 Fokusrahmen der Überschrift', async () => {
    await waitExpression(`document.activeElement === document.querySelector('h1.page-heading')`, 'Tatsaechlicher Fokus auf Seiten-h1')
    const sizes = await evaluate(`(() => { const heading=document.querySelector('h1.page-heading'); const content=document.querySelector('.page') || document.querySelector('main'); const range=document.createRange(); range.selectNodeContents(heading); const style=getComputedStyle(content); const contentBox=content.getBoundingClientRect().width-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight); return {active:document.activeElement===heading,heading:heading.getBoundingClientRect().width,text:range.getBoundingClientRect().width,contentBox} })()`)
    // Gegenprobe (Kopie mit altem base.css): Die h1 ist dort so breit wie der Inhaltsbereich (contentBox), nicht so breit wie ihr Text.
    await require(sizes.active && sizes.heading <= sizes.text + 4, `Fokussierte Ueberschrift umschliesst nicht nur den Text: ${JSON.stringify(sizes)}`)
    return `h1-Fokus; Rahmenbreite ${sizes.heading.toFixed(1)} px, Textbreite ${sizes.text.toFixed(1)} px, Inhaltsbreite ${sizes.contentBox.toFixed(1)} px`
  })
  await step('US-2.12 Leere Auswahl -> Feldfehler und Fokus', async () => {
    await require(await evaluate(`document.querySelector('[role=combobox]')?.value === ''`), 'Benutzerfeld ist vor dem Pflichtauswahltest nicht leer')
    await click(`document.querySelector('button[type=submit]')`, 'Manager zuordnen ohne Auswahl')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler an der Benutzerauswahl')
    const focus = await focusDescription()
    await require(focus.startsWith('input'), `Fokus nach leerer Auswahl nicht im Feld: ${focus}`)
    await require(await evaluate(`document.activeElement?.getAttribute('role') === 'combobox'`), 'Fokus liegt nicht auf der Benutzer-Combobox')
    return `Fokus=${focus}`
  })
  await step('US-2.12 per Tastatur zuordnen -> Neu zugeordnet, Feldfokus und Zaehler', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, userName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(userName)})`, 'Testbenutzer als Managerkandidat')
    const allChoices = await evaluate(`[...document.querySelectorAll('[role=option]')].map((option) => option.textContent.trim())`)
    await require(!allChoices.includes('security_admin'), 'security_admin wird als Manager angeboten')
    await require(allChoices.includes(userName), 'Der angelegte Testbenutzer fehlt in der Managerauswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await require(await evaluate(`document.querySelector(${JSON.stringify(inputSelector)}).value === ${JSON.stringify(userName)}`), 'Tastaturauswahl hat den Benutzer nicht gesetzt')
    await click(`document.querySelector('button[type=submit]')`, 'Manager zuordnen')
    await waitExpression(`location.pathname === ${JSON.stringify(managerPagePath)} && document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(userName)})`, 'Manager erscheint nach Zuordnung in der Liste')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes('Neu zugeordnet')`, 'Markierung Neu zugeordnet')
    await waitExpression(`document.querySelector(${JSON.stringify(inputSelector)})?.value === '' && document.activeElement === document.querySelector(${JSON.stringify(inputSelector)})`, 'Geleertes Feld behaelt den Fokus')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`), 'Zaehler nennt nicht exakt 1 Manager')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnoetige Erfolgsmeldung nach angezeigter Zuordnung')
    return `Neu zugeordnet; Feld geleert und fokussiert; 1 Manager`
  })
  // US-2.35 endet als Administrator auf derselben Manager-Zuordnungsseite mit Fensterbreite wiederhergestellt.
  await step('US-2.35 Zuordnungsliste: Abstand zwischen Marke und Aktion', async () => {
    const markerSelector = '.assignment-list .users-new'
    const actionSelector = `button[aria-label=${JSON.stringify(`Manager entziehen: ${userName}`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Marke und Managerentzug in der Zuordnungsliste')
    const gap = await evaluate(`(() => { const marker=document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect(); const action=document.querySelector(${JSON.stringify(actionSelector)}).getBoundingClientRect(); return action.left >= marker.right ? action.left-marker.right : marker.left-action.right })()`)
    await require(gap >= 8, `Abstand zwischen Marke und Aktion kleiner als 8 px: ${gap}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Zuordnungsmarke und Aktion bei 320 px')
      const mobileGap = await evaluate(`(() => { const marker=document.querySelector(${JSON.stringify(markerSelector)}).getBoundingClientRect(); const action=document.querySelector(${JSON.stringify(actionSelector)}).getBoundingClientRect(); const overlap=marker.top < action.bottom && action.top < marker.bottom; return overlap ? Math.max(0,action.left-marker.right,marker.left-action.right) : Math.max(0,action.top-marker.bottom,marker.top-action.bottom) })()`)
      await require(mobileGap >= 8, `Abstand zwischen Marke und Aktion bei 320 px kleiner als 8 px: ${mobileGap}`)
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,viewport:innerWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Zuordnungsliste bei 320 px hat horizontalen Seitenscroll: ${JSON.stringify(widths)}`)
    } finally {
      await restoreWindowViewport()
      await waitExpression(`!!document.querySelector(${JSON.stringify(markerSelector)}) && !!document.querySelector(${JSON.stringify(actionSelector)})`, 'Zuordnungsliste nach Wiederherstellung der Fensterbreite')
    }
    return `Marke und Aktion mindestens ${gap.toFixed(1)} px am Desktop und 8 px bei 320 px getrennt; kein Seitenscroll`
  })
  await step('US-2.12 zweiten Managerbenutzer fuer Doppelklick anlegen', async () => {
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('.users-create-link')`, 'Benutzerliste mit Aktion fuer zweiten Manager')
    await click(`document.querySelector('.users-create-link')`, 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular fuer zweiten Manager')
    await fill('#new-username', secondManagerName)
    await fill('#initial-password', managerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten Benutzer anlegen')
    await waitExpression(`location.pathname === '/users' && document.body.innerText.includes(${JSON.stringify(secondManagerName)})`, 'Zweiter Managerbenutzer in Liste')
    secondManagerCreated = true
    await navigateDirect(`${baseUrl}${managerPagePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(managerPagePath)} && !!document.querySelector('[role=combobox]')`, 'Managerseite fuer Doppelklick')
    return 'Zweiter Benutzer angelegt; Managerseite geoeffnet'
  })
  await step('US-2.12 Doppelklick auf Manager zuordnen -> genau ein Eintrag', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, secondManagerName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(secondManagerName)})`, 'Zweiten Manager als Option')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await send('Network.enable')
    await send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 600,
      downloadThroughput: 500000,
      uploadThroughput: 500000,
      connectionType: 'wifi',
    })
    try {
      await doubleClick(`document.querySelector('button[type=submit]')`, 'Manager zuordnen (Doppelklick)')
      await waitExpression(`document.querySelectorAll('.assignment-list li').length === 2`, 'Zwei Manager nach Doppelklick')
    } finally {
      await send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
        connectionType: 'wifi',
      }).catch(() => undefined)
    }
    const matches = await evaluate(`[...document.querySelectorAll('.assignment-list li')].filter((item) => item.textContent.includes(${JSON.stringify(secondManagerName)})).length`)
    await require(matches === 1, `Zweiter Benutzer nach Doppelklick ${matches}-mal zugeordnet`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Manager'`), 'Zaehler nach Doppelklick nicht 2 Manager')
    return 'Zweiter Manager genau einmal gelistet'
  })
  await step('US-2.12 Managerseite bei 320 px ohne horizontalen Seitenscroll', async () => {
    await require(await evaluate(`location.pathname === ${JSON.stringify(managerPagePath)} && !!document.querySelector('h1')`), 'Managerseite fehlt beim 320-px-Test')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Managerseite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally {
      await restoreWindowViewport()
    }
    return '320 px; Managerseite ohne horizontalen Seitenscroll'
  })
  await step('US-2.13 Fehlerpfad: Entzug abbrechen -> Liste unveraendert', async () => {
    const trigger = `document.querySelector('[aria-label="Manager entziehen: ${secondManagerName}"]')`
    await click(trigger, `Entzug fuer ${secondManagerName} oeffnen`)
    await waitExpression(`document.querySelector('dialog[open]')?.innerText.includes(${JSON.stringify(`${secondManagerName} verliert den Zugriff auf die Fachdaten von ${managerClientName}`)})`, 'Bestaetigungsdialog fuer zweiten Manager')
    await click(`document.querySelector('dialog[open] button')`, 'Entzug abbrechen')
    await require(await evaluate(`document.querySelectorAll('.assignment-list li').length === 2`), 'Abbrechen hat die Managerliste veraendert')
    return 'Abgebrochen; beide Manager bleiben gelistet'
  })
  await step('US-2.13 Entzug bestaetigen -> zweiter Manager entfernt, erster bleibt', async () => {
    const trigger = `document.querySelector('[aria-label="Manager entziehen: ${secondManagerName}"]')`
    await click(trigger, `Entzug fuer ${secondManagerName} oeffnen`)
    await waitExpression(`document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus im Dialog')
    await pressKey('Escape', 'Escape', 27)
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schliesst den Entzugsdialog')
    await click(trigger, `Entzug fuer ${secondManagerName} erneut oeffnen`)
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Entzug bestaetigen')
    await waitExpression(`document.querySelectorAll('.assignment-list li').length === 1 && document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(userName)})`, 'Erster Manager bleibt, zweiter entfernt')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`), 'Entzugszaehler ist nicht 1 Manager')
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]')`), 'Fokus nach Entzug liegt nicht auf der Benutzerauswahl')
    return 'Zweiter Manager entfernt; erster bleibt; 1 Manager; Fokus auf Benutzerauswahl'
  })
  await step('US-2.12 Manageranmeldung -> Mandanten und Benutzer verborgen', async () => {
    const apiLogin = await verifyManagerLoginOverApi(userName, managerInitialPassword)
    await require(apiLogin.status === 200 && apiLogin.authenticatedUsername === userName && apiLogin.passwordChangeRequired === true,
      `Manager-API-Anmeldung fehlgeschlagen: ${JSON.stringify(apiLogin)}`)
    console.log(`INFO Manager-API-Anmeldung: HTTP ${apiLogin.status}; passwordChangeRequired=${apiLogin.passwordChangeRequired}; Berechtigungen=${JSON.stringify(apiLogin.permissions)}`)
    await logout('Zum Managerlogin abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Manager', 30000)
    loggedIn = false
    await fill('#username', userName)
    await fill('#password', managerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager anmelden')
    await waitExpression(`location.pathname !== '/login' || !!document.querySelector('[role=alert]') || !!document.querySelector('.field-error')`, 'Antwort auf Manageranmeldung')
    await require(await evaluate(`location.pathname === '/password' && !!document.querySelector('h1')`), `Manageranmeldung nicht zum Passwortwechsel gefuehrt: ${await evaluate(`({path:location.pathname, message:document.querySelector('[role=alert]')?.textContent.trim() || document.querySelector('.field-error')?.textContent.trim() || ''})`).then(JSON.stringify)}`)
    await fill('#current-password', managerInitialPassword)
    await fill('#new-password', managerNewPassword)
    await fill('#repeat-password', managerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Managerpasswort aendern')
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite nach Managerpasswortwechsel')
    const navLabels = await evaluate(`[...document.querySelectorAll('nav a')].map((link) => link.textContent.trim())`)
    await require(navLabels.includes('Meine Mandanten') && !navLabels.includes('Mandanten') && !navLabels.includes('Benutzer'), `Arbeitsbereiche fuer Manager falsch: ${navLabels.join(', ')}`)
    return 'Erstpasswort geaendert; Manager sieht Meine Mandanten'
  })
  await step('US-2.14 Managerliste -> genau eigener Mandant und Rolle', async () => {
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && document.querySelector('table')`, 'Liste Meine Mandanten')
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Meine Mandanten' && document.activeElement === document.querySelector('h1')`, 'Liste und h1-Fokus')
    const body = await evaluate(`document.body.innerText`)
    await require(body.includes(managerClientName) && body.includes('Manager') && !body.includes(foreignClientName), 'Liste enthaelt nicht genau den zugeordneten Mandanten als Manager')
    return 'Eigener Mandant sichtbar, Rolle Manager; fremder Mandant fehlt'
  })
  await step('US-2.14 Übersicht -> kanonischer Name, Rolle und 320 px', async () => {
    await clickText('tbody a', managerClientName, 'Eigener Mandant öffnen')
    await waitExpression(`location.pathname.startsWith('/my-clients/') && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(managerClientName)}`, 'Mandantenübersicht')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandantenübersicht')
    await require(await evaluate(`document.body.innerText.includes('Manager') && [...document.querySelectorAll('a')].some((link) => link.textContent.trim() === 'Prüfer' && link.getAttribute('href') === ${JSON.stringify(`/my-clients/${encodeURIComponent(managerClientName)}/inspectors`)})`), 'Managerrolle oder Prüferbereich-Link fehlt')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Übersicht: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return 'Übersicht mit Mandantenname und Manager-Rolle; 320 px ohne Seitenscroll'
  })
  const categoriesPath = `/my-clients/${encodeURIComponent(managerClientName)}/categories`
  const categoriesCreatePath = `${categoriesPath}/new`
  const categoryName = `Ähre & Öl ${clientSuffix}`
  await step('US-2.17 Kategorienbereich -> Leerzustand, Aktion und h1-Fokus', async () => {
    await clickText('a', 'Kategorien', 'Bereich Kategorien')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && document.querySelector('h1')?.textContent.trim() === 'Kategorien'`, 'Kategorienseite')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorien-h1')
    await waitExpression(`document.body.innerText.includes('Noch keine Kategorien.')`, 'Kategorien-Leerzustand')
    await require(await evaluate(`document.title === ${JSON.stringify(`Kategorien von ${managerClientName} – CheckIt`)}`), 'Dokumenttitel nennt Kategorien und Mandant nicht')
    await require(await evaluate(`document.querySelector('a[href=${JSON.stringify(categoriesCreatePath)}]')?.textContent.trim() === 'Kategorie anlegen'`), 'Aktion Kategorie anlegen fehlt')
    await require(await evaluate(`!document.body.innerText.includes('0 Kategorien')`), 'Leerzustand zeigt eine Nullzählung')
    return 'Leerzustand, Aktion und h1-Fokus'
  })
  await step('US-2.17 Umlaut und & anlegen -> markierter, fokussierter Eintrag', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(categoriesCreatePath)}]')`, 'Kategorie anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorienformular')
    await fill('#category-name', categoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(categoryName)}))`, 'Neue Kategorie in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(categoryName)})`, 'Fokus auf neuem Kategorieeintrag')
    const row = await evaluate(`[...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(categoryName)}))?.textContent.trim()`)
    await require(row === `${categoryName} Neu angelegt`, `Name oder Markierung weicht ab: ${row}`)
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Kategorie'`), 'Zähler nennt nicht 1 Kategorie')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung nach Rückkehr zur Liste')
    return `Fokus=${await focusDescription()}; ${row}; 1 Kategorie`
  })
  await step('US-2.17 Duplikat mit anderer Schreibweise -> Feldfehler und Eingabe bleibt', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(categoriesCreatePath)}]')`, 'Kategorie erneut anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Formular für Duplikat')
    await fill('#category-name', categoryName.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatmeldung am Kategorienfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(categoryName.toUpperCase())}`), 'Fokus oder Eingabe nach Duplikatfehler verloren')
    return 'CATEGORY_ALREADY_EXISTS/NAME_TAKEN mit Eingabeerhalt und Feldfokus'
  })
  await step('US-2.17 leerer Name -> Pflichtfehler und Fokus', async () => {
    await fill('#category-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leere Kategorie speichern')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Namen eingeben.'`, 'Pflichtfehler am Kategorienfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name')`), 'Fokus nach Pflichtfehler nicht auf dem Kategorienamen')
    return 'Pflichtfehler und Feldfokus'
  })
  await step('US-2.17 Abbrechen mit Eingabe -> Dialog, Escape bleibt', async () => {
    await fill('#category-name', `Verwerfen ${clientSuffix}`)
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog für Kategorie')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Sicherer Dialogfokus')
    await require(await evaluate(`document.querySelector('dialog[open]')?.innerText.includes('Die Angaben für die neue Kategorie gehen verloren.')`), 'Dialog benennt Konsequenz nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schließt Verwerfungsdialog')
    await require(await evaluate(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && document.querySelector('#category-name').value === ${JSON.stringify(`Verwerfen ${clientSuffix}`)}`), 'Escape hat Formular oder Eingabe verlassen')
    await require(await evaluate(`document.querySelector('form')?.contains(document.activeElement)`), `Fokus bleibt nach Escape nicht im Formular: ${await focusDescription()}`)
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Dialog erneut für Verwerfen')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !document.querySelector('dialog[open]')`, 'Kategorienliste nach Abbruch')
    return 'Escape bearbeitet weiter; Verwerfen kehrt zur Liste zurück'
  })
  await step('US-2.18 Schreibweise ändern -> Marker und Fokus', async () => {
    const link = `a[aria-label=${JSON.stringify(`Kategorie ‚${categoryName}‘ umbenennen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(link)})`, 'Umbenennen-Link der Kategorie')
    await click(`document.querySelector(${JSON.stringify(link)})`, 'Kategorie umbenennen')
    await waitExpression(`!!document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(categoryName)}`, 'vorbelegtes Umbenennen-Formular')
    await fill('#category-name', categoryName.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie umbenennen')
    const renamed = categoryName.toUpperCase()
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(renamed)}))`, 'umbenannte Kategorie in der Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(renamed)})`, 'Fokus auf umbenannter Kategorie')
    await require(await evaluate(`[...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.trim() === ${JSON.stringify(`${renamed} Umbenannt`)})`), 'Marker Umbenannt fehlt')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung nach Umbenennen')
    return `Fokus=${await focusDescription()}; ${renamed} Umbenannt`
  })
  const secondCategoryName = `Andere ${clientSuffix}`
  await step('US-2.18 Duplikat -> Feldfehler und Abbrechen', async () => {
    await navigateDirect(`${baseUrl}${categoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Formular für zweite Kategorie')
    await fill('#category-name', secondCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Zweite Kategorie anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste nach zweiter Anlage')
    const renamed = categoryName.toUpperCase()
    const renameLink = `a[aria-label=${JSON.stringify(`Kategorie ‚${renamed}‘ umbenennen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(renameLink)})`, 'Umbenennen-Link für zweite Prüfung')
    await click(`document.querySelector(${JSON.stringify(renameLink)})`, 'Kategorie mit Duplikat umbenennen')
    await waitExpression(`!!document.querySelector('#category-name')`, 'Umbenennen-Formular für Duplikat')
    await fill('#category-name', secondCategoryName.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat umbenennen')
    await waitExpression(`document.querySelector('#category-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler beim Umbenennen')
    await require(await evaluate(`document.activeElement === document.querySelector('#category-name') && document.querySelector('#category-name').value === ${JSON.stringify(secondCategoryName.toUpperCase())}`), 'Eingabe/Fokus nach Duplikat verloren')
    await fill('#category-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog beim Umbenennen')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !document.querySelector('dialog[open]')`, 'Liste nach Abbrechen')
    return 'Duplikatfeldfehler mit Eingabeerhalt; Abbrechen fragt nach und verwirft'
  })
  const checkElementTypesPath = `/my-clients/${encodeURIComponent(managerClientName)}/check-element-types`
  const checkElementTypeCreatePath = `${checkElementTypesPath}/new`
  const checkElementTypeName = `Fenster ${clientSuffix}`
  await step('US-2.19 Prüfmerkmaltypen öffnen -> Leerzustand und feste Aktion', async () => {
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(managerClientName)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(managerClientName)}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(managerClientName)} && !!document.querySelector('a[href=${JSON.stringify(checkElementTypesPath)}]')`, 'Mandantenübersicht vor Prüfmerkmaltypen')
    await click(`document.querySelector('a[href=${JSON.stringify(checkElementTypesPath)}]')`, 'Bereich Prüfmerkmaltypen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && document.querySelector('h1')?.textContent.trim() === 'Prüfmerkmaltypen'`, 'Prüfmerkmaltypenliste')
    await waitExpression(`document.body.innerText.includes('Noch keine Prüfmerkmaltypen.')`, 'Leerzustand Prüfmerkmaltypen')
    await require(await evaluate(`document.activeElement === document.querySelector('h1') && !!document.querySelector('a[href=${JSON.stringify(checkElementTypeCreatePath)}]')`), 'Fokus oder feste Aktion fehlt')
    return 'Leerzustand, Aktion und h1-Fokus'
  })
  await step('US-2.19 mit Einheit anlegen -> markiert, fokussiert und Stück', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(checkElementTypeCreatePath)}]')`, 'Prüfmerkmaltyp anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypeCreatePath)} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular')
    await fill('#check-element-type-name', checkElementTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.includes(${JSON.stringify(checkElementTypeName)}))`, 'Neuer Typ in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.includes(${JSON.stringify(checkElementTypeName)})`, 'Fokus auf neuem Typ')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))?.innerText ?? ''`)
    await require(row.toLowerCase().includes(checkElementTypeName.toLowerCase()) && row.includes('Neu angelegt') && row.includes('Stück'), `Markierung oder Einheit fehlt: ${row}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung')
    return `Markierter Eintrag mit Stück und Fokus=${await focusDescription()}`
  })
  await step('US-2.19 Duplikat -> Feldfehler, Einheit zu lang und Pflichtfeld', async () => {
    await click(`document.querySelector('a[href=${JSON.stringify(checkElementTypeCreatePath)}]')`, 'Prüfmerkmaltyp erneut anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypeCreatePath)} && !!document.querySelector('#check-element-type-name')`, 'Neues Prüfmerkmaltypformular')
    await fill('#check-element-type-name', checkElementTypeName.toUpperCase()); await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#cet-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-name') && document.querySelector('#check-element-type-name').value === ${JSON.stringify(checkElementTypeName.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#check-element-type-name', `Länge ${clientSuffix}`); await fill('#check-element-type-unit', 'x'.repeat(21))
    await click(`document.querySelector('button[type=submit]')`, 'Ungültige Einheit speichern')
    await waitExpression(`document.querySelector('#cet-unit-error')?.textContent.trim() === 'Die Einheit darf höchstens 20 Zeichen lang sein.'`, 'Einheitsfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-unit')`), 'Fokus nicht auf ungültiger Einheit')
    await fill('#check-element-type-name', ''); await fill('#check-element-type-unit', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Namen speichern')
    await waitExpression(`!!document.querySelector('#cet-name-error') && document.activeElement === document.querySelector('#check-element-type-name')`, 'Pflichtfehler und Fokus')
    return 'Duplikat und zu lange Einheit mit erhaltener Eingabe/Fokus; Pflichtfeld'
  })
  await step('US-2.19 Eingaben abbrechen -> Verwerfungsdialog', async () => {
    await fill('#check-element-type-name', `Verwerfen ${clientSuffix}`); await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog')
    await require(await evaluate(`document.querySelector('dialog[open]')?.innerText.includes('Die Angaben für den neuen Prüfmerkmaltyp gehen verloren.')`), 'Dialog benennt verworfene Angaben nicht')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !document.querySelector('dialog[open]')`, 'Liste nach Verwerfen')
    return 'Verwerfen bestätigt und zur Liste zurückgekehrt'
  })
  await step('US-2.19 ohne Einheit -> Strich und zugängliche Beschriftung', async () => {
    const withoutUnitName = `Fläche ${clientSuffix}`
    await navigateDirect(`${baseUrl}${checkElementTypeCreatePath}`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Formular ohne Einheit')
    await fill('#check-element-type-name', withoutUnitName); await click(`document.querySelector('button[type=submit]')`, 'Typ ohne Einheit speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(withoutUnitName.toLowerCase())}))`, 'Typ ohne Einheit gelistet')
    await require(await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(withoutUnitName.toLowerCase())}) && [...row.querySelectorAll('td')].some((cell) => cell.textContent.trim() === '–' && cell.querySelector('[aria-label="ohne Einheit"]')))`), 'Strich oder zugänglicher Text ohne Einheit fehlt')
    return 'Ohne Einheit als – mit zugänglicher Beschriftung'
  })
  await step('US-2.19 Prüfmerkmaltypen bei 320 px und Rücklink', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${checkElementTypesPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !!document.querySelector('table')`, 'Typenliste bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Typenliste: Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(managerClientName)}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(managerClientName)}`, 'Mandantenübersicht nach Typenbereich')
    return '320 px ohne horizontalen Seitenscroll; Mandanten-Rücklink'
  })
  await step('US-2.20 Einheit ändern -> Geändert-Marker, persistiert nach Neuladen und Fokus', async () => {
    await navigateDirect(`${baseUrl}${checkElementTypesPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !!document.querySelector('tbody tr')`, 'Typenliste vor dem Aendern')
    const editLink = `a[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${checkElementTypeName}‘ ändern`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(editLink)})`, 'Ändern-Link des Prüfmerkmaltyps')
    await click(`document.querySelector(${JSON.stringify(editLink)})`, 'Prüfmerkmaltyp ändern')
    const editPath = `${checkElementTypesPath}/${encodeURIComponent(checkElementTypeName)}/edit`
    await waitExpression(`location.pathname === ${JSON.stringify(editPath)} && !!document.querySelector('#check-element-type-unit')`, 'vorbelegtes Bearbeitungsformular')
    await require(await evaluate(`document.querySelector('#check-element-type-unit').value === 'Stück'`), 'Vorhandene Einheit fehlt')
    await fill('#check-element-type-unit', 'm²')
    await click(`document.querySelector('button[type=submit]')`, 'Änderungen speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !!document.querySelector('tbody tr')`, 'Prüfmerkmaltypenliste nach Änderung')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))?.innerText ?? ''`)
    await require(row.toLowerCase().includes(checkElementTypeName.toLowerCase()) && row.includes('Geändert') && row.includes('m²'), `Änderungsmarker oder Einheit fehlt: ${row}`)
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())})`, 'Fokus auf geändertem Prüfmerkmaltyp')
    await navigateDirect(`${baseUrl}${checkElementTypesPath}`)
    await waitExpression(`[...document.querySelectorAll('tbody tr')].some((item) => item.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}) && item.innerText.includes('m²'))`, 'Einheit nach Neuladen gespeichert')
    return `m² bleibt nach Neuladen; Fokus=${await focusDescription()}`
  })
  await step('US-2.20 Einheit leeren -> ohne Einheit; Duplikat und zu lange Einheit zeigen Feldfehler', async () => {
    const editLink = `a[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${checkElementTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(editLink)})`, 'Einheit erneut ändern')
    await waitExpression(`!!document.querySelector('#check-element-type-unit')`, 'Einheitenformular')
    await fill('#check-element-type-unit', '')
    await click(`document.querySelector('button[type=submit]')`, 'Einheit leeren')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}) && row.querySelector('[aria-label="ohne Einheit"]'))`, 'Typ ohne Einheit in Liste')
    await click(`document.querySelector(${JSON.stringify(editLink)})`, 'Bearbeitung für Duplikat öffnen')
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Bearbeitungsformular für Duplikat')
    await fill('#check-element-type-name', `Fläche ${clientSuffix}`)
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#cet-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Namensfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-name')`), 'Fokus nach Duplikatfehler fehlt')
    await fill('#check-element-type-name', checkElementTypeName)
    await fill('#check-element-type-unit', 'x'.repeat(21))
    await click(`document.querySelector('button[type=submit]')`, 'Zu lange Einheit speichern')
    await waitExpression(`document.querySelector('#cet-unit-error')?.textContent.trim() === 'Die Einheit darf höchstens 20 Zeichen lang sein.'`, 'Einheitsfehler am Feld')
    await require(await evaluate(`document.activeElement === document.querySelector('#check-element-type-unit')`), 'Fokus nach Einheitsfehler fehlt')
    await fill('#check-element-type-unit', 'm²')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog für Prüfmerkmaltyp')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !document.querySelector('dialog[open]')`, 'Liste nach Verwerfen')
    return 'Einheit leer, Duplikat und Einheit >20 mit Feldfehler; Abbrechen fragt nach'
  })
  const unitsUnderTestPath = `/my-clients/${encodeURIComponent(managerClientName)}/units-under-test`
  const unitUnderTestCreatePath = `${unitsUnderTestPath}/new`
  const unitUnderTestName = `Raum ${clientSuffix}`
  await step('US-2.21 Prüfobjekteliste direkt öffnen -> Leerzustand und feste Aktion', async () => {
    await navigateDirect(`${baseUrl}${unitsUnderTestPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && document.querySelector('h1')?.textContent.trim() === 'Prüfobjekte'`, 'Prüfobjekte h1')
    await waitExpression(`document.body.innerText.includes('Noch keine Prüfobjekte.')`, 'Prüfobjekt-Leerzustand')
    await require(await evaluate(`!!document.querySelector('a[href=${JSON.stringify(unitUnderTestCreatePath)}]') && document.activeElement === document.querySelector('h1')`), 'Feste Aktion oder Seitenfokus fehlt')
    return 'Leerzustand, Aktion und h1-Fokus'
  })
  await step('US-2.21 Kategorieauswahl per Tastatur, Umlaut und Fokusmarker', async () => {
    await navigateDirect(`${baseUrl}${unitUnderTestCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestCreatePath)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular und Kategorieauswahl')
    await fill('#unit-under-test-name', unitUnderTestName)
    await fill('[role=combobox]', categoryName)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(unitUnderTestName.toLowerCase())}))`, 'Neu angelegtes Prüfobjekt')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.toLowerCase().includes(${JSON.stringify(unitUnderTestName.toLowerCase())})`, 'Fokus auf neuem Prüfobjekt')
    const row = await evaluate(`[...document.querySelectorAll('tbody tr')].find((item) => item.innerText.toLowerCase().includes(${JSON.stringify(unitUnderTestName.toLowerCase())}))?.innerText ?? ''`)
    await require(row.toLowerCase().includes(unitUnderTestName.toLowerCase()) && row.includes('Neu angelegt') && row.toLowerCase().includes(categoryName.toLowerCase()), `Marker, Name oder Kategorie fehlt: ${row}`)
    return 'Umlaut-Kategorie gewählt; neuer Eintrag markiert und fokussiert'
  })
  await step('US-2.21 Duplikat, Pflichtfehler, Verwerfen und 320 px', async () => {
    await navigateDirect(`${baseUrl}${unitUnderTestCreatePath}`)
    await waitExpression(`!!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für Fehlerpfade')
    await fill('#unit-under-test-name', unitUnderTestName.toUpperCase())
    await fill('[role=combobox]', categoryName)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat speichern')
    await waitExpression(`document.querySelector('#unit-under-test-name')?.parentElement?.querySelector('.field-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfeldfehler')
    await require(await evaluate(`document.activeElement === document.querySelector('#unit-under-test-name') && document.querySelector('#unit-under-test-name').value === ${JSON.stringify(unitUnderTestName.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#unit-under-test-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Namen absenden')
    await waitExpression(`!!document.querySelector('#unit-under-test-name').parentElement.querySelector('.field-error') && document.activeElement === document.querySelector('#unit-under-test-name')`, 'Namenspflichtfehler')
    await fill('#unit-under-test-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Angaben für das neue Prüfobjekt gehen verloren.')`, 'Verwerfungsdialog')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && !document.querySelector('dialog[open]')`, 'Zurück zur Prüfobjektliste')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try { await navigateDirect(`${baseUrl}${unitsUnderTestPath}`); await waitExpression(`!!document.querySelector('table')`, 'Prüfobjekttabelle bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüfobjekte: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await navigateDirect(`${baseUrl}${unitsUnderTestPath}`)
    await waitExpression(`!!document.querySelector('a.manager-back-link') && document.querySelector('a.manager-back-link').textContent.trim() === 'Zur Mandantenübersicht'`, 'Mandanten-Rücklink')
    return 'Duplikat und Pflichtfehler erhalten Eingabe/Fokus; Abbruchdialog, 320 px und Rücklink'
  })
  const renamedUnitName = unitUnderTestName.toLocaleUpperCase('de')
  const duplicateUnitName = `Zweitraum ${clientSuffix}`
  const unitUnderTestRenamePath = (name) => `${unitsUnderTestPath}/${encodeURIComponent(name)}/rename`
  await step('US-2.22 direkt öffnen und Schreibweise ändern -> Marker und Fokus', async () => {
    await navigateDirect(`${baseUrl}${unitUnderTestRenamePath(unitUnderTestName)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestRenamePath(unitUnderTestName))} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('#unit-under-test-category')`, 'Prüfobjekt-Umbenennen-Seite')
    await require(await evaluate(`document.querySelector('#unit-under-test-name').value === ${JSON.stringify(unitUnderTestName)} && document.querySelector('#unit-under-test-category').readOnly && document.querySelector('#unit-under-test-category-hint')?.textContent.includes('Die Kategorie lässt sich nicht ändern.')`), 'Vorbelegung oder schreibgeschützte Kategorie fehlt')
    await fill('#unit-under-test-name', renamedUnitName)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt umbenennen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.toLowerCase().includes(${JSON.stringify(renamedUnitName.toLowerCase())}) && cell.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker in Liste')
    await waitExpression(`document.activeElement?.matches('tbody td') && document.activeElement.textContent.toLowerCase().includes(${JSON.stringify(renamedUnitName.toLowerCase())})`, 'Fokus auf umbenanntem Prüfobjekt')
    return 'Schreibweise geändert, Kategorie blieb lesbar, Marker und Fokus vorhanden'
  })
  await step('US-2.22 Duplikatfehler und Abbrechen', async () => {
    await navigateDirect(`${baseUrl}${unitUnderTestCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestCreatePath)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Formular für zweites Prüfobjekt')
    await fill('#unit-under-test-name', duplicateUnitName)
    await fill('[role=combobox]', categoryName)
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowDown', code: 'ArrowDown' })
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' })
    await click(`document.querySelector('button[type=submit]')`, 'Zweites Prüfobjekt anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.includes(${JSON.stringify(duplicateUnitName)}))`, 'Zweites Prüfobjekt steht in der Liste')
    await navigateDirect(`${baseUrl}${unitUnderTestRenamePath(renamedUnitName)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestRenamePath(renamedUnitName))} && !!document.querySelector('#unit-under-test-name')`, 'Umbenennen für Duplikat')
    await fill('#unit-under-test-name', duplicateUnitName.toUpperCase())
    await click(`document.querySelector('button[type=submit]')`, 'Duplikat umbenennen')
    await waitExpression(`document.querySelector('#unit-under-test-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.'`, 'Duplikatfehler am Namensfeld')
    await require(await evaluate(`document.activeElement === document.querySelector('#unit-under-test-name') && document.querySelector('#unit-under-test-name').value === ${JSON.stringify(duplicateUnitName.toUpperCase())}`), 'Duplikat-Eingabe/Fokus verloren')
    await fill('#unit-under-test-name', 'Verwerfen')
    await clickText('a', 'Abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Die Änderungen am Prüfobjekt gehen verloren.')`, 'Verwerfungsdialog für Prüfobjekt')
    await clickText('dialog[open] button', 'Eingaben verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && !document.querySelector('dialog[open]')`, 'Liste nach Abbrechen')
    return 'Namenskonflikt zeigt Feldfehler und Eingabe; Abbrechen mit Rückfrage'
  })
  await step('US-2.32 Startseite listet zuletzt bearbeitete Objekte', async () => {
    const expectedPath = `${unitsUnderTestPath}/${encodeURIComponent(duplicateUnitName)}`
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && [...document.querySelectorAll('section')].some((section) => section.querySelector('h2')?.textContent.trim() === 'Zuletzt bearbeitet' && !!section.querySelector('li a'))`, 'Konkreter Zuletzt-bearbeitet-Abschnitt mit Eintrag auf Manager-Startseite')
    const details = await evaluate(`(() => { const section=[...document.querySelectorAll('section')].find((item)=>item.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet'); const rows=[...section.querySelectorAll('li')].map((row)=>({text:row.innerText,link:row.querySelector('a')?.getAttribute('href'),time:row.querySelector('time')?.textContent.trim(),dateTime:row.querySelector('time')?.getAttribute('datetime')})); return {rows,scrollWidth:document.documentElement.scrollWidth,clientWidth:document.documentElement.clientWidth} })()`)
    await require(details.rows.length >= 1 && details.rows.length <= 5, `Erwartet 1 bis 5 Einträge: ${details.rows.length}`)
    await require(details.rows.every((row) => row.link?.startsWith('/my-clients/') && !row.link.split('/').some((segment) => /^\d+$/.test(segment))), `Link enthält keinen Mandantenpfad oder eine ID: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => row.text.includes('Kategorie') || row.text.includes('Prüfmerkmaltyp') || row.text.includes('Prüfobjekt')), `Art fehlt: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => /^\d{2}\.\d{2}\.\d{4}, \d{2}:\d{2} Uhr$/.test(row.time ?? '') && !!row.dateTime), `Zeitformat oder dateTime ungültig: ${JSON.stringify(details.rows)}`)
    await require(details.rows.every((row) => row.text.includes(`von ${userName}`)), `Bearbeiter ist nicht ${userName}: ${JSON.stringify(details.rows)}`)
    await require(details.rows[0].link === expectedPath && details.rows[0].text.includes(duplicateUnitName), `Zuletzt bearbeitetes Prüfobjekt steht nicht vorn: ${JSON.stringify(details.rows[0])}`)
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    let mobileWidths
    try {
      await waitExpression(`!![...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet')?.querySelector('li a')`, 'Eintragslink bei 320 px')
      mobileWidths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(mobileWidths.scroll <= mobileWidths.client && mobileWidths.client <= 320, `Startseite mit zuletzt bearbeitetem Abschnitt scrollt horizontal: ${JSON.stringify(mobileWidths)}`)
    } finally { await restoreWindowViewport() }
    await waitExpression(`location.pathname === '/' && !![...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet')?.querySelector('li a')`, 'Konkreter Eintrag nach Viewport-Wiederherstellung')
    await click(`[...document.querySelectorAll('section')].find((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet').querySelector('li a')`, 'Zuletzt bearbeitetes Objekt öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(expectedPath)} && document.querySelector('h1')?.textContent.includes(${JSON.stringify(duplicateUnitName)})`, 'Prüfobjektseite des ersten Eintrags')
    const destination = await evaluate(`({path:location.pathname,heading:document.querySelector('h1')?.textContent.trim()})`)
    await clickText('nav a', 'Start')
    await waitExpression(`location.pathname === '/' && [...document.querySelectorAll('section')].some((section)=>section.querySelector('h2')?.textContent.trim()==='Zuletzt bearbeitet' && !!section.querySelector('li a'))`, 'Zurück auf Manager-Startseite mit Eintrag')
    return `Manager=${userName}; Anzahl=${details.rows.length}; zuerst=${details.rows[0].link}; Ziel=${destination.path}; 320 px=${mobileWidths.scroll}/${mobileWidths.client}`
  })
  // US-2.32 endet im Managerpfad nach der Rueckkehr ueber den Navigationslink Start auf '/' mit Eintraegen.
  const categoryDetailName = categoryName.toUpperCase()
  const categoryDetailPath = `${categoriesPath}/${encodeURIComponent(categoryDetailName)}`
  await step('US-2.23 Kategorie über Namenslink öffnen -> h1, Titel und Zuordnungsformular', async () => {
    await navigateDirect(`${baseUrl}${checkElementTypesPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !!document.querySelector('table')`, 'Prüfmerkmaltypen für Kategoriezuordnung')
    const typeExists = await evaluate(`[...document.querySelectorAll('tbody tr')].some((row) => row.innerText.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))`)
    if (!typeExists) {
      await navigateDirect(`${baseUrl}${checkElementTypeCreatePath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypeCreatePath)} && !!document.querySelector('#check-element-type-name')`, 'Formular zum Anlegen des fehlenden Typs')
      await fill('#check-element-type-name', checkElementTypeName)
      await fill('#check-element-type-unit', 'Stück')
      await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für Kategorie anlegen')
      await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.innerText.includes(${JSON.stringify(checkElementTypeName)}))`, 'Fehlender Prüfmerkmaltyp angelegt')
    }
    await navigateDirect(`${baseUrl}${categoriesPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !![...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(categoryDetailName)})`, 'Kategoriename als Detail-Link')
    await click(`[...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(categoryDetailName)})`, 'Kategorie öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoryDetailPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Kategorie-Detail und Zuordnungsformular')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorie-h1')
    await require(await evaluate(`document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Kategorie ‚${categoryDetailName}‘`)}`), 'Detailseitenüberschrift weicht ab')
    await require(await evaluate(`document.title === ${JSON.stringify(`Kategorie ${categoryDetailName} – ${managerClientName} – CheckIt`)}`), 'Dokumenttitel nennt Kategorie und Mandant nicht')
    return await pageState()
  })
  await step('US-2.23 Typ zuordnen -> Neu-Marker, Zähler und Auswahlfokus', async () => {
    const typeInput = '[role=combobox]'
    await fill(typeInput, checkElementTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Prüfmerkmaltyp mit aktueller Einheit in Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.innerText.includes(${JSON.stringify(checkElementTypeName)}) && item.innerText.includes('Neu zugeordnet'))`, 'Neu zugeordneter Prüfmerkmaltyp')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus nach Zuordnung im Auswahlfeld')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`), 'Zuordnungszähler ist nicht 1')
    await require(await evaluate(`document.querySelector('[role=combobox]').value === '' && document.querySelector('#category-type-importance').value === ''`), 'Zuordnungsformular wurde nicht geleert')
    return 'Neu zugeordnet; 1 Prüfmerkmaltyp; Auswahlfeld fokussiert'
  })
  await step('US-2.23 Gewichtung ändern -> Zahl gespeichert und Fokus zum Auslöser', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Gewichtung von ‚${checkElementTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtung ändern')
    await waitExpression(`!!document.querySelector('.category-types__edit input[type=number]')`, 'Inline-Gewichtungsfeld')
    await waitExpression(`document.activeElement === document.querySelector('.category-types__edit input[type=number]')`, 'Fokus im Zahlenfeld')
    await fill('.category-types__edit input[type=number]', '7')
    await clickText('.category-types__edit button', 'Gewichtung speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Fokus zurück auf Gewichtungsauslöser')
    await require(await evaluate(`[...document.querySelectorAll('.category-types__list li')].some((item) => item.innerText.includes(${JSON.stringify(checkElementTypeName)}) && item.innerText.includes('Gewichtung 7'))`), 'Neue Gewichtung wird nicht angezeigt')
    return 'Gewichtung 7; Auslöser fokussiert'
  })
  await step('US-2.23 Gewichtung 11 und leer -> Feldfehler mit Eingabe und Fokus', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Gewichtung von ‚${checkElementTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtung erneut ändern')
    await waitExpression(`!!document.querySelector('.category-types__edit input[type=number]')`, 'Zahlenfeld für Gewichtungsfehler')
    const input = '.category-types__edit input[type=number]'
    await fill(input, '11')
    await clickText('.category-types__edit button', 'Gewichtung speichern')
    await waitExpression(`document.querySelector('.category-types__edit .field-error')?.textContent.trim() === 'Die Gewichtung muss eine ganze Zahl von 1 bis 10 sein.'`, 'Bereichsfehler an der Gewichtung')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(input)}) && document.querySelector(${JSON.stringify(input)}).value === '11'`), 'Fokus oder Eingabe bei Gewichtung 11 verloren')
    await fill(input, '')
    await clickText('.category-types__edit button', 'Gewichtung speichern')
    await waitExpression(`document.querySelector('.category-types__edit .field-error')?.textContent.trim() === 'Geben Sie eine Gewichtung an.'`, 'Pflichtfehler an der Gewichtung')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(input)}) && document.querySelector(${JSON.stringify(input)}).value === ''`), 'Fokus oder leere Eingabe verloren')
    await clickText('.category-types__edit button', 'Abbrechen')
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Gewichtungszeile nach Abbrechen')
    return 'Gewichtung 11 und leer zeigen exakten Feldfehler; Feldfokus und Eingabe bleiben'
  })
  await step('US-2.23 Detailseite bei 320 px und Rückweg zur Kategorienliste', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${categoryDetailPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(categoryDetailPath)} && !!document.querySelector('.category-types')`, 'Kategorie-Detail bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kategorie-Detail: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zurück zu den Kategorien')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste als Rückweg')
    return '320 px ohne horizontalen Seitenscroll; Kategorienliste erreichbar'
  })
  const checkElementUnitName = renamedUnitName
  const checkElementDetailPath = `${unitsUnderTestPath}/${encodeURIComponent(checkElementUnitName)}`
  const removalCategoryName = `Löschkategorie ${clientSuffix}`
  const removalTypeName = `Löschtyp ${clientSuffix}`
  const removalUnitName = `Löschraum ${clientSuffix}`
  const removalCategoryPath = `${categoriesPath}/${encodeURIComponent(removalCategoryName)}`
  const removalUnitPath = `${unitsUnderTestPath}/${encodeURIComponent(removalUnitName)}`
  await step('US-2.24 Prüfobjekt über Namenslink öffnen -> Detail und Kategoriezuordnung bereitstellen', async () => {
    await navigateDirect(`${baseUrl}${unitsUnderTestPath}`)
    const nameLink = `a[href=${JSON.stringify(checkElementDetailPath)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && !!document.querySelector(${JSON.stringify(nameLink)})`, 'Prüfobjekt-Namenslink')
    const linkDetails = await evaluate(`(() => { const link=document.querySelector(${JSON.stringify(nameLink)}); return link ? {text:link.textContent.trim(), href:link.getAttribute('href'), absolute:link.href} : null })()`)
    await require(linkDetails?.text.toLowerCase() === checkElementUnitName.toLowerCase(), `Namenslinktext stimmt nicht: ${JSON.stringify(linkDetails)}`)
    await require(linkDetails?.href === checkElementDetailPath, `Namenslinkziel stimmt nicht: ${JSON.stringify(linkDetails)}`)
    await clickFirstLine(`document.querySelector(${JSON.stringify(nameLink)})`, 'Prüfobjekt öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementDetailPath)}`, `Navigation zum Namenslinkziel ${checkElementDetailPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfobjekt ‚${checkElementUnitName}‘`)}`, 'Prüfobjektdetailseite')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfobjekt-h1')
    await require(await evaluate(`document.title === ${JSON.stringify(`Prüfobjekt ${checkElementUnitName} – ${managerClientName} – CheckIt`)}`), 'Dokumenttitel nennt Prüfobjekt und Mandant nicht')

    // Frühere Storyabschnitte dürfen Zuordnungen geändert haben. Stelle den erwarteten Typ hier über die UI sicher.
    await navigateDirect(`${baseUrl}${categoryDetailPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoryDetailPath)} && !!document.querySelector('.category-types h2') && !!document.querySelector('.category-types__list li, .category-types [role=combobox]')`, 'Kategorie mit geladenem Zuordnungsabschnitt')
    const assigned = await evaluate(`[...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))`)
    if (!assigned) {
      await fill('[role=combobox]', checkElementTypeName)
      await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Prüfmerkmaltyp für Kategoriezuordnung')
      await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
      await fill('#category-type-importance', '5')
      await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp zuordnen')
      await waitExpression(`[...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(checkElementTypeName.toLowerCase())}))`, 'Typ der Kategorie zugeordnet')
    }
    await navigateDirect(`${baseUrl}${checkElementDetailPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementDetailPath)} && !!document.querySelector('.check-elements h2') && !!document.querySelector('[role=combobox]')`, 'Detailseite mit Auswahlfeld')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus nach direkter Detailnavigation')
    return 'Namenslink öffnet Detail; Typzuordnung wird im eigenen Abschnitt bereitgestellt'
  })
  await step('US-2.24 Prüfmerkmal anlegen -> Neu-Marker, Zähler und Fokus', async () => {
    const typeInput = '[role=combobox]'
    await fill(typeInput, checkElementTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Zugeordneter Prüfmerkmaltyp verfügbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    const choice = await evaluate(`document.querySelector(${JSON.stringify(typeInput)}).value`)
    await fill('#check-element-default-quantity', '12')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(checkElementTypeName)}) && item.textContent.includes('Neu angelegt'))`, 'Neu angelegtes Prüfmerkmal')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('.check-elements__list li .check-elements__name')].find((item) => item.textContent.includes(${JSON.stringify(checkElementTypeName)}) && item.textContent.includes('Neu angelegt'))`, 'Fokus auf neuem Prüfmerkmal bei letztem Typ')
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`), 'Prüfmerkmalszähler nach Anlegen ist nicht 1')
    await require(await evaluate(`!document.querySelector(${JSON.stringify(typeInput)}) && !document.querySelector('#check-element-default-quantity') && document.body.innerText.includes('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')`), 'Formular oder Hinweis für vollständig verwendete Typen stimmt nicht')
    await require(await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(`${choice} – Standardmenge 12`)}))`), 'Prüfmerkmal mit Standardmenge 12 fehlt')
    const accessibleName = await evaluate(`document.activeElement?.getAttribute('aria-label')`)
    await require(accessibleName?.startsWith(`Prüfmerkmal ‚${checkElementTypeName}‘ (`) && accessibleName.endsWith('), Neu angelegt'), `Der neue Eintrag hat keinen zugänglichen Namen mit Typ und Markierung: ${accessibleName}`)
    return `Neu-Marker; Prüfmerkmale (1); letzter Typ, Formular ausgeblendet und Eintrag fokussiert; ${choice}`
  })
  await step('US-2.24 Standardmenge ändern und leeren -> Fokus zum Auslöser', async () => {
    const accessibleName = `Standardmenge von ‚${checkElementTypeName}‘ ändern`
    const trigger = `button[aria-label=${JSON.stringify(accessibleName)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Standardmenge ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity') && document.activeElement === document.querySelector('#check-element-edit-default-quantity')`, 'Inline-Standardmengenfeld')
    await fill('#check-element-edit-default-quantity', '24')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Fokus zurück auf Standardmengen-Auslöser')
    await require(await evaluate(`[...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(`${checkElementTypeName} (`)}) && item.textContent.includes('Standardmenge 24'))`), 'Standardmenge 24 wird nicht angezeigt')

    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Standardmenge erneut ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')`, 'Inline-Feld zum Leeren')
    await fill('#check-element-edit-default-quantity', '')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`document.activeElement === document.querySelector(${JSON.stringify(trigger)}) && [...document.querySelectorAll('.check-elements__list li')].some((item) => item.textContent.includes(${JSON.stringify(`${checkElementTypeName} (`)}) && item.textContent.includes('ohne Standardmenge'))`, 'Leere Standardmenge und Auslöserfokus')
    return 'Standardmenge 24 gespeichert, dann geleert; Fokus jeweils zum Auslöser'
  })
  await step('US-2.24 Prüfmerkmal entfernen -> Dialogfokus, bestätigte Entfernung und Abschnittsfokus', async () => {
    const removeName = `Prüfmerkmal ‚${checkElementTypeName}‘ entfernen`
    await click(`[...document.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === ${JSON.stringify(removeName)})`, 'Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes(${JSON.stringify(`Prüfmerkmal ‚${checkElementTypeName}‘ von ‚${checkElementUnitName}‘ entfernen?`)})`, 'Prüfmerkmal-Bestätigungsdialog')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus Abbrechen')
    await require(await evaluate(`document.querySelector('dialog[open]').innerText.includes('Das Prüfmerkmal und seine Standardmenge werden endgültig entfernt. Der Prüfmerkmaltyp bleibt der Kategorie zugeordnet.')`), 'Gezielte Löschfolge fehlt im Dialog')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen')
    await waitExpression(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)' && document.activeElement === document.querySelector('.check-elements h2')`, 'Prüfmerkmalszähler und Fokus nach Entfernen')
    await require(await evaluate(`!document.querySelector('.check-elements__list li') && !document.querySelector('[role=alert]')`), 'Prüfmerkmal bleibt stehen oder Erfolgsmeldung wird angezeigt')
    return 'Abbrechen zuerst fokussiert; bestätigt entfernt; Prüfmerkmale (0), Abschnittsüberschrift fokussiert'
  })
  await step('US-2.24 Standardmenge 0 -> Feldfehler, Fokus und Eingabe bleiben', async () => {
    await waitExpression(`!!document.querySelector('#check-element-default-quantity') && !!document.querySelector('[role=combobox]')`, 'Formular nach Entfernen wieder verfügbar')
    // Typ zuerst waehlen: Ohne Typ meldet die Schnittstelle beide Feldfehler und der Fokus geht korrekt auf das Typfeld (AC3).
    await fill('[role=combobox]', checkElementTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${checkElementTypeName} (`)}))`, 'Prüfmerkmaltyp für den Fehlerpfad verfügbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#check-element-default-quantity', '0')
    await click(`document.querySelector('button[type=submit]')`, 'Ungültige Standardmenge anlegen')
    await waitExpression(`document.querySelector('#check-element-default-quantity-error')?.textContent.trim() === 'Die Standardmenge muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.'`, 'Fehler zur Standardmenge am Feld')
    const failureState = await evaluate(`({focused:document.activeElement === document.querySelector('#check-element-default-quantity'), value:document.querySelector('#check-element-default-quantity').value, describedBy:document.querySelector('#check-element-default-quantity').getAttribute('aria-describedby'), error:document.querySelector('#check-element-default-quantity-error').textContent.trim()})`)
    await require(failureState.focused && failureState.value === '0' && failureState.describedBy.includes('check-element-default-quantity-error'), `Fokus, Eingabe oder Fehlerverknüpfung nach Standardmengenfehler falsch: ${JSON.stringify(failureState)}`)
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (0)'`), 'Ungültige Standardmenge hat ein Prüfmerkmal angelegt')
    return 'Exakter Feldfehler; Feld bleibt fokussiert, Wert 0 erhalten und nichts angelegt'
  })
  await step('US-2.24 Detailseite bei 320 px ohne Seitenscroll und Rückweg', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${checkElementDetailPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(checkElementDetailPath)} && !!document.querySelector('.check-elements')`, 'Prüfobjektdetail bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüfobjektdetail: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await clickText('a', 'Zurück zu den Prüfobjekten')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && !!document.querySelector('table')`, 'Prüfobjektliste als Rückweg')
    return '320 px ohne horizontalen Seitenscroll; Prüfobjektliste erreichbar'
  })
  await step('US-2.25 eigene Zuordnung und Prüfobjekt für Löschpfade vorbereiten', async () => {
    await navigateDirect(`${baseUrl}${categoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.25')
    await fill('#category-name', removalCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.25 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(removalCategoryName)}))`, 'Eigene Kategorie für US-2.25')
    await navigateDirect(`${baseUrl}${checkElementTypeCreatePath}`)
    await waitExpression(`!!document.querySelector('#check-element-type-name')`, 'Formular für eigenen Prüfmerkmaltyp')
    await fill('#check-element-type-name', removalTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.25 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(removalTypeName)}))`, 'Eigener Prüfmerkmaltyp für US-2.25')
    await navigateDirect(`${baseUrl}${removalCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(removalCategoryPath)} && !!document.querySelector('[role=combobox]')`, 'Eigene Kategorie-Detailseite')
    await fill('[role=combobox]', removalTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${removalTypeName} (`)}))`, 'Eigener Prüfmerkmaltyp zur Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Eigene Zuordnung anlegen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(removalTypeName)}))`, 'Eigene Zuordnung für US-2.25')
    await navigateDirect(`${baseUrl}${unitUnderTestCreatePath}`)
    await waitExpression(`!!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für US-2.25')
    await fill('#unit-under-test-name', removalUnitName); await fill('[role=combobox]', removalCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(removalCategoryName)})`, 'Eigene Kategorie im Prüfobjektformular')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt für US-2.25 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(removalUnitName)}))`, 'Eigenes Prüfobjekt für US-2.25')
    return 'Eigene Kategorie, Prüfmerkmaltyp, Zuordnung und Prüfobjekt erstellt; Prüfobjekt ohne Prüfmerkmal'
  })
  await step('US-2.25 direkte Detailnavigation auf eigene Kategorie abwarten', async () => {
    await navigateDirect(`${baseUrl}${removalCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(removalCategoryPath)} && !!document.querySelector('.category-types__list li')`, 'Geladene eigene Zuordnung')
    return 'Eigene Kategorie und Zuordnung geladen'
  })
  await step('US-2.25 Zuordnung ohne Abhängigkeit -> Abbrechen und genau ein DELETE', async () => {
    await navigateDirect(`${baseUrl}${removalCategoryPath}`)
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(removalTypeName)}))`, 'Zuordnung für Happy Path')
    const trigger = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${removalTypeName}‘ entfernen`)}]`
    const countBefore = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Zuordnung ‚${removalTypeName}‘ aus Kategorie ‚${removalCategoryName}‘ entfernen?`)}`, 'Bestätigungsdialog für Zuordnung')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus')
    await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify(`Der Prüfmerkmaltyp bleibt erhalten, gehört dann aber nicht mehr zu dieser Kategorie. Die Gewichtung (5) geht verloren. Das lässt sich nicht rückgängig machen.`)}`), 'Dialog benennt Folge und Gewichtungsverlust nicht')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Escape schließt Zuordnungsdialog')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)})`), 'Escape hat Zuordnung verändert')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung erneut öffnen')
    await click(`document.querySelector('dialog[open] button:not(.button--danger)')`, 'Zuordnung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen erhält Zuordnung')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung zum Entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung bestätigen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(removalTypeName)})) && document.activeElement === document.querySelector('.category-types h2')`, 'Zuordnung entfernt, Fokus auf Abschnittsüberschrift')
    await require(categoryTypeDeleteRequests.length === countBefore + 1, `Erwartet genau ein DELETE, erhalten ${categoryTypeDeleteRequests.length - countBefore}`)
    await require(!categoryTypeDeleteRequests.at(-1)?.includes('?'), 'DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (0)' && !document.querySelector('[role=alert]')`), 'Zähler falsch oder Erfolgsmeldung sichtbar')
    return 'Escape/Abbrechen unverändert; eine DELETE-Anfrage; Zeile weg, Zähler 0, Abschnittsüberschrift fokussiert'
  })
  await step('US-2.25 Blockade -> Prüfmerkmal erstellen, Namen/Fokus prüfen, lösen und entfernen', async () => {
    await navigateDirect(`${baseUrl}${removalCategoryPath}`)
    await waitExpression(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Zuordnungsformular nach erfolgreicher Entfernung')
    await fill('[role=combobox]', removalTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${removalTypeName} (`)}))`, 'Prüfmerkmaltyp nach Entfernung erneut zuordenbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Zuordnung für Blockade wiederherstellen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(removalTypeName)}))`, 'Zuordnung für Blockade vorhanden')
    await navigateDirect(`${baseUrl}${removalUnitPath}`)
    await waitExpression(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity')`, 'Prüfmerkmalformular für Blockade')
    await fill('[role=combobox]', removalTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${removalTypeName} (`)}))`, 'Typ für blockierendes Prüfmerkmal auswählen')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Blockierendes Prüfmerkmal anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(removalTypeName)}))`, 'Blockierendes Prüfmerkmal vorhanden')
    await navigateDirect(`${baseUrl}${removalCategoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${removalTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Entfernungsauslöser mit Prüfmerkmal')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade-Dialog öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierte Entfernung bestätigen')
    await waitExpression(`document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(removalUnitName)})`, 'Blockade nennt betroffenen Prüfobjektnamen')
    await waitExpression(`(() => { const button=document.querySelector('dialog[open] button.button--danger'); return Boolean(button && !button.disabled && document.activeElement===button) })()`, 'Hauptaktion im Dialog nach Ende der blockierten Anfrage fokussiert und bedienbar')
    await require(await evaluate(`!!document.querySelector('dialog[open]') && document.activeElement === document.querySelector('dialog[open] button.button--danger')`), `Fokus nach Blockade nicht auf Hauptaktion im Dialog: ${await focusDescription()}`)
    await require(await evaluate(`document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(removalUnitName)} && document.querySelector('.category-types__list li')?.textContent.includes('Gewichtung 5')`), 'Referenzname oder unveränderte Gewichtung fehlt')
    await clickText('dialog[open] button', 'Abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Blockade abbrechen')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Alte Blockademeldung beim erneuten Öffnen gelöscht')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockade erneut bestätigen')
    await waitExpression(`!!document.querySelector('.reference-conflict[role=alert]')`, 'Blockade erneut sichtbar')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Blockadedialog hat horizontalen Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Namensliste oder beide Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Blockade bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }
    await navigateDirect(`${baseUrl}${removalUnitPath}`)
    await waitExpression(`!!document.querySelector('button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${removalTypeName}‘ entfernen`)}]')`, 'Entfernen-Schaltfläche des blockierenden Prüfmerkmals')
    await click(`document.querySelector('button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${removalTypeName}‘ entfernen`)}]')`, 'Blockierendes Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Prüfmerkmal-Löschdialog')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen')
    await waitExpression(`!document.querySelector('.check-elements__list li')`, 'Blockierendes Prüfmerkmal entfernt')
    await navigateDirect(`${baseUrl}${removalCategoryPath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung nach Entfernen des Prüfmerkmals')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Zuordnung abschließend öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung nach Auflösen der Blockade entfernen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(removalTypeName)})) && document.activeElement === document.querySelector('.category-types h2')`, 'Entfernung nach Auflösen gelingt')
    await require(await evaluate(`!document.querySelector('[role=alert]') && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (0)'`), 'Blockademeldung oder falscher Zähler nach erfolgreicher Entfernung')
    return 'Blockade nennt Prüfobjekt, Fokus bleibt auf Hauptaktion; 320 px bedienbar; nach Aufräumen erneuter Versuch erfolgreich'
  })
  const deleteCategoryName = `Löschbereich ${clientSuffix}`
  const deleteTypeName = `Löschmerkmal ${clientSuffix}`
  const deleteUnitName = `Löschobjekt ${clientSuffix}`
  const deleteCategoryPath = `${categoriesPath}/${encodeURIComponent(deleteCategoryName)}`
  const deleteUnitPath = `${unitsUnderTestPath}/${encodeURIComponent(deleteUnitName)}`
  await step('US-2.26 eigene Kategorie, Typ, Zuordnung, Prüfobjekt und Prüfmerkmal anlegen', async () => {
    await navigateDirect(`${baseUrl}${categoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.26')
    await fill('#category-name', deleteCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.26 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(deleteCategoryName)}))`, 'Eigene Kategorie für US-2.26')

    await navigateDirect(`${baseUrl}${checkElementTypeCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypeCreatePath)} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular für US-2.26')
    await fill('#check-element-type-name', deleteTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.26 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deleteTypeName)}))`, 'Eigener Prüfmerkmaltyp für US-2.26')

    await navigateDirect(`${baseUrl}${deleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteCategoryPath)} && !!document.querySelector('[role=combobox]')`, 'Eigene Kategorie-Detailseite für US-2.26')
    await fill('[role=combobox]', deleteTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${deleteTypeName} (`)}))`, 'Eigener Typ zur Zuordnung')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Typ der eigenen Kategorie zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(deleteTypeName)}))`, 'Eigene Typzuordnung angelegt')

    await navigateDirect(`${baseUrl}${unitUnderTestCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestCreatePath)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für US-2.26')
    await fill('#unit-under-test-name', deleteUnitName); await fill('[role=combobox]', deleteCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(deleteCategoryName)})`, 'Eigene Kategorie als Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt für US-2.26 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deleteUnitName)}))`, 'Eigenes Prüfobjekt für US-2.26')

    await navigateDirect(`${baseUrl}${deleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteCategoryPath)} && !!document.querySelector('[role=combobox]')`, 'Kategorie mit Typzuordnung')
    await navigateDirect(`${baseUrl}${deleteUnitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity')`, 'Prüfmerkmalformular des eigenen Prüfobjekts')
    await fill('[role=combobox]', deleteTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${deleteTypeName} (`)}))`, 'Eigener Typ als Prüfmerkmal verfügbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal für US-2.26 anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(deleteTypeName)}))`, 'Eigenes Prüfmerkmal für US-2.26')
    return 'Eigene Kategorie, Typ, Zuordnung und Prüfobjekt mit einem Prüfmerkmal angelegt'
  })
  await step('US-2.26 direkt öffnen -> Zähler, Abbrechen und Escape unverändert', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${deleteUnitName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${deleteUnitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Eigenes Prüfobjekt mit geladenem Zähler')
    const initialDeletes = unitUnderTestDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüfobjekt löschen öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Prüfobjekt ‚${deleteUnitName}‘ löschen?`)}`, 'Bestätigungsdialog benennt Prüfobjekt')
    await waitExpression(`document.querySelector('dialog[open] p')?.textContent.trim() === 'Das Prüfobjekt und sein 1 Prüfmerkmal werden endgültig entfernt. Das lässt sich nicht rückgängig machen.'`, 'Löschfolge und Anzeigestand im Dialog')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--secondary') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Dialog beginnt mit sicherer Aktion Abbrechen')
    await clickText('dialog[open] button', 'Abbrechen', 'Prüfobjektlöschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen schließt Dialog und stellt Fokus wieder her')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)' && !document.querySelector('[role=alert]')`), 'Abbrechen hat Zustand verändert oder Meldung hinterlassen')

    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Prüfobjektlöschung für Escape öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus vor Escape')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus wieder her')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)' && !document.querySelector('[role=alert]')`), 'Escape hat Prüfobjekt verändert')
    await require(unitUnderTestDeleteRequests.length === initialDeletes, `Abbruch hat DELETE gesendet (${unitUnderTestDeleteRequests.length - initialDeletes})`)
    return 'Dialog benennt Prüfobjekt und 1 Prüfmerkmal; Abbrechen/Escape ohne Mutation und mit Rückfokus'
  })
  await step('US-2.26 320 px -> Dialog bedienbar und bestätigtes Löschen führt zur Liste', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${deleteUnitName}‘ löschen`)}]`
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${deleteUnitPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Detailseite mit eigenem Prüfmerkmal bei 320 px')
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] button.button--secondary') && document.activeElement === document.querySelector('dialog[open] button.button--secondary')`, 'Bedienbarer Löschdialog und sicherer Fokus bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog bei 320 px: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await clickText('dialog[open] button', 'Abbrechen', 'Löschdialog bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }

    await navigateDirect(`${baseUrl}${deleteUnitPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deleteUnitPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.check-elements h2')?.textContent.trim() === 'Prüfmerkmale (1)'`, 'Eigenes Prüfobjekt vor bestätigtem Löschen')
    const before = unitUnderTestDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Löschdialog für Bestätigung öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Bestätigungsschaltfläche vor Klick')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Prüfobjektlöschung bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && !!document.querySelector('h1') && !document.querySelector('dialog[open]')`, 'Prüfobjektliste nach Löschen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf h1 nach Navigation zur Liste')
    await waitExpression(`!!document.querySelector('table') && ![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deleteUnitName)}))`, 'Gelöschtes Prüfobjekt fehlt in geladener Liste')
    await require(unitUnderTestDeleteRequests.length === before + 1, `Erwartet genau ein DELETE, erhalten ${unitUnderTestDeleteRequests.length - before}`)
    await require(!unitUnderTestDeleteRequests.at(-1)?.includes('?'), 'DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Unnötige Erfolgsmeldung nach Listenwechsel')
    return '320 px bedienbar; eine DELETE-Anfrage ohne Version; Eintrag entfernt, Listen-h1 fokussiert'
  })
  await step('US-2.26 gelöschten Namen in anderer Schreibweise erneut anlegen', async () => {
    const recreatedName = deleteUnitName.toLocaleUpperCase('de')
    await navigateDirect(`${baseUrl}${unitUnderTestCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestCreatePath)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Formular für wiederverwendeten Namen')
    await fill('#unit-under-test-name', recreatedName); await fill('[role=combobox]', deleteCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(deleteCategoryName)})`, 'Eigene Kategorie für erneutes Anlegen')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt gleichen Namens neu anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLowerCase().includes(${JSON.stringify(recreatedName.toLowerCase())}))`, 'Neu angelegter gleichnamiger Eintrag')
    return 'Gleichnamiges Prüfobjekt mit anderer Schreibweise erneut angelegt'
  })
  const cascadeCategoryName = `Kaskadenkategorie ${clientSuffix}`
  const cascadeTypeName = `Kaskadentyp ${clientSuffix}`
  const cascadeUnitName = `Kaskadenobjekt ${clientSuffix}`
  const cascadeCategoryPath = `${categoriesPath}/${encodeURIComponent(cascadeCategoryName)}`
  const cascadeUnitPath = `${unitsUnderTestPath}/${encodeURIComponent(cascadeUnitName)}`
  await step('US-2.27 eigene Kategorie, Typ, Zuordnung und Prüfobjekt anlegen', async () => {
    await navigateDirect(`${baseUrl}${categoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.27')
    await fill('#category-name', cascadeCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.27 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.includes(${JSON.stringify(cascadeCategoryName)}))`, 'Eigene Kategorie für US-2.27 geladen')

    await navigateDirect(`${baseUrl}${checkElementTypeCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypeCreatePath)} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular für US-2.27')
    await fill('#check-element-type-name', cascadeTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.27 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeTypeName)}))`, 'Eigener Prüfmerkmaltyp für US-2.27 geladen')

    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Eigene Kategorie-Detailseite mit Zuordnungsformular')
    await fill('[role=combobox]', cascadeTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${cascadeTypeName} (`)}))`, 'Eigener Typ auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Typ eigener Kategorie zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(cascadeTypeName)}))`, 'Eigene Zuordnung geladen')

    await navigateDirect(`${baseUrl}${unitUnderTestCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(unitUnderTestCreatePath)} && !!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular für US-2.27')
    await fill('#unit-under-test-name', cascadeUnitName); await fill('[role=combobox]', cascadeCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(cascadeCategoryName)})`, 'Eigene Kategorie als Auswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt für US-2.27 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeUnitName)}))`, 'Eigenes Prüfobjekt für US-2.27 geladen')
    return 'Eigene Kategorie, Typ, Zuordnung und Prüfobjekt unabhängig von früheren Abschnitten angelegt'
  })
  await step('US-2.27 Abbrechen und Escape -> Zuordnungszahl, Rückfokus und kein DELETE', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`, 'Kategorie-Detail mit geladener Zuordnung')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie löschen öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen?`)}`, 'Dialog nennt eigene Kategorie')
    await waitExpression(`document.querySelector('dialog[open] p')?.textContent.trim() === 'Die Kategorie und die Zuordnung ihres 1 Prüfmerkmaltyps werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.'`, 'Dialog nennt Folge und eine Zuordnung')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--secondary') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus wieder her')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie erneut zur Abbrechenprüfung öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'Kategorie löschen abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen lässt Kategorie bestehen')
    await require(categoryDeleteRequests.length === before, 'Abbrechen oder Escape hat DELETE gesendet')
    return 'Dialog nennt Kategorie und 1 Zuordnung; Escape/Abbrechen ohne Mutation und mit Rückfokus'
  })
  await step('US-2.27 Blockade -> Prüfobjektname, Dialogfokus, unveränderte Zuordnung und Wiederholung', async () => {
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && !!document.querySelector('.category-types__list li')`, 'Eigene Kategorie vor blockiertem Löschen')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockierten Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Löschaktion vor Bestätigung bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockiertes Löschen bestätigen')
    await waitExpression(`document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(cascadeUnitName)})`, 'Blockade nennt eigenes Prüfobjekt')
    await waitExpression(`(() => { const button=document.querySelector('dialog[open] button.button--danger'); return Boolean(button && !button.disabled && document.activeElement===button) })()`, 'Fokus nach Blockade bleibt auf Hauptaktion im Dialog')
    await require(await evaluate(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(cascadeUnitName)} && !!document.querySelector('.category-types__list li')`), 'Dialog, Prüfobjektname oder unveränderte Zuordnung fehlt')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Blockadedialog hat horizontalen Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Meldung, Namensliste oder beide Aktionen fehlen bei 320 px')
    } finally { await restoreWindowViewport() }
    await clickText('dialog[open] button', 'Abbrechen', 'Blockade abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Blockadedialog schließen')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Alte Blockademeldung gelöscht')
    await clickText('dialog[open] button', 'Abbrechen', 'Erneuten Versuch abbrechen')
    await require(categoryDeleteRequests.length === before + 1, `Blockade muss genau ein DELETE ergeben, erhielt ${categoryDeleteRequests.length - before}`)
    return 'CATEGORY_IN_USE nennt Prüfobjekt, Zuordnung bleibt; Fokus im Dialog und Meldung wird beim erneuten Öffnen geleert'
  })
  await step('US-2.27 404 im Dialog bleibt offen', async () => {
    const notFoundCategoryName = `404-Kategorie ${clientSuffix}`
    const notFoundCategoryPath = `${categoriesPath}/${encodeURIComponent(notFoundCategoryName)}`
    await navigateDirect(`${baseUrl}${categoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorieformular für 404-Gegenprobe')
    await fill('#category-name', notFoundCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für 404-Gegenprobe anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(notFoundCategoryName)}))`, 'Eigene 404-Kategorie angelegt')
    await navigateDirect(`${baseUrl}${notFoundCategoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${notFoundCategoryName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(notFoundCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie-Detail für 404-Schritt')
    const result = await evaluate(`(async () => { const session = await fetch('/api/auth/session', {cache:'no-store'}); const body = await session.json(); const response = await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(managerClientName)}/categories/${encodeURIComponent(notFoundCategoryName)}`)}, {method:'DELETE',headers:{'X-CSRF-Token':body.csrfToken},cache:'no-store'}); return response.status })()`)
    await require(result === 204, `Vorbereitendes konkurrierendes Löschen ergab ${result}, nicht 204`)
    await click(`document.querySelector(${JSON.stringify(trigger)})`, '404-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Löschaktion vor 404-Anfrage')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Kategorie löschen mit 404')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.textContent.trim() === 'Diese Kategorie existiert nicht mehr.'`, '404-Meldung bleibt im Dialog')
    await require(await evaluate(`!!document.querySelector('dialog[open]')`), '404 hat den Dialog geschlossen')
    await clickText('dialog[open] button', 'Abbrechen', '404-Dialog schließen')
    await waitExpression(`location.pathname === ${JSON.stringify(notFoundCategoryPath)} && document.querySelector('h1')?.textContent.trim() === 'Diese Kategorie existiert nicht mehr.'`, 'Seite nach 404 beim Schließen neu geladen')
    return 'CATEGORY_NOT_FOUND bleibt im Dialog sichtbar; Schließen lädt die Detailseite neu'
  })
  await step('US-2.27 Prüfobjekt löschen und Kategorie erfolgreich löschen -> Liste, h1-Fokus und Nebenbedingungen', async () => {
    await navigateDirect(`${baseUrl}${cascadeUnitPath}`)
    const unitDeleteTrigger = `button[aria-label=${JSON.stringify(`Prüfobjekt ‚${cascadeUnitName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeUnitPath)} && !!document.querySelector(${JSON.stringify(unitDeleteTrigger)})`, 'Eigenes Prüfobjekt-Detail zum Auflösen der Blockade')
    await click(`document.querySelector(${JSON.stringify(unitDeleteTrigger)})`, 'Eigenes Prüfobjekt löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Prüfobjekt-Löschaktion bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Eigenes Prüfobjekt löschen')
    await waitExpression(`location.pathname === ${JSON.stringify(unitsUnderTestPath)} && !!document.querySelector('table') && ![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeUnitName)}))`, 'Eigenes Prüfobjekt entfernt')

    await navigateDirect(`${baseUrl}${cascadeCategoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${cascadeCategoryName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(cascadeCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('.category-types h2')?.textContent.trim() === 'Prüfmerkmaltypen (1)'`, 'Kategorie mit Typzuordnung vor Erfolg')
    const before = categoryDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie endgültig löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Kategorie-Löschaktion vor Klick bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Kategorie endgültig löschen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Kategorienliste nach Löschen geladen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Kategorien-h1 nach Löschen')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeCategoryName)}))`, 'Gelöschte Kategorie fehlt in der geladenen Liste')
    await require(categoryDeleteRequests.length === before + 1, `Erwartet genau ein Kategorie-DELETE, erhalten ${categoryDeleteRequests.length - before}`)
    await require(!categoryDeleteRequests.at(-1)?.includes('?'), 'Kategorie-DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')
    await navigateDirect(`${baseUrl}${checkElementTypesPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !!document.querySelector('table') && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(cascadeTypeName)}))`, 'Prüfmerkmaltyp besteht nach Kategorienlöschung weiter')
    await navigateDirect(`${baseUrl}${categoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Formular für wiederverwendbaren Kategorienamen')
    await fill('#category-name', cascadeCategoryName.toLocaleUpperCase('de'))
    await click(`document.querySelector('button[type=submit]')`, 'Gleichnamige Kategorie in anderer Schreibweise anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(cascadeCategoryName.toLocaleUpperCase('de').toLocaleLowerCase('de'))}))`, 'Gleichnamige Kategorie erneut angelegt')
    return 'Prüfobjekt entfernt; ein Kategorie-DELETE ohne Version; Liste und h1-Fokus; Typ bleibt, Name wieder vergebbar'
  })
  await step('US-2.27 Löschdialog, Konfliktliste und Aktionen bei 320 px', async () => {
    const recreatedCategoryName = cascadeCategoryName.toLocaleUpperCase('de')
    const recreatedCategoryPath = `${categoriesPath}/${encodeURIComponent(recreatedCategoryName)}`
    await navigateDirect(`${baseUrl}${recreatedCategoryPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Kategorie ‚${recreatedCategoryName}‘ löschen`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedCategoryPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Wieder angelegte Kategorie bei schmalem Viewport')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Kategorie-Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && !!document.querySelector('dialog[open] button.button--secondary')`, 'Dialog bei 320 px und sichere Aktion')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await clickText('dialog[open] button', 'Abbrechen', 'Löschdialog bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }
    return '320 px; Dialog und beide Aktionen bedienbar, kein horizontaler Seitenscroll'
  })
  const typeDeleteCategoryName = `Typloeschkategorie ${clientSuffix}`
  const typeDeleteName = `Typloeschung ${clientSuffix}`
  const typeDeleteCategoryPath = `${categoriesPath}/${encodeURIComponent(typeDeleteCategoryName)}`
  await step('US-2.28 eigene Kategorie, Prüfmerkmaltyp und Zuordnung anlegen', async () => {
    await navigateDirect(`${baseUrl}${categoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorieformular für US-2.28')
    await fill('#category-name', typeDeleteCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für US-2.28 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(typeDeleteCategoryName)}))`, 'Eigene Kategorie für US-2.28 geladen')

    await navigateDirect(`${baseUrl}${checkElementTypeCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypeCreatePath)} && !!document.querySelector('#check-element-type-name')`, 'Prüfmerkmaltypformular für US-2.28')
    await fill('#check-element-type-name', typeDeleteName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp für US-2.28 anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Eigener Prüfmerkmaltyp für US-2.28 geladen')

    await navigateDirect(`${baseUrl}${typeDeleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeDeleteCategoryPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Eigene Kategorie für Zuordnung')
    await fill('[role=combobox]', typeDeleteName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${typeDeleteName} (`)}))`, 'Eigener Prüfmerkmaltyp ist zuordenbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp eigener Kategorie zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Eigene Zuordnung für US-2.28 geladen')
    return 'Eigene Kategorie, Prüfmerkmaltyp und Zuordnung aus diesem Abschnitt angelegt'
  })
  const typeEditPath = `${checkElementTypesPath}/${encodeURIComponent(typeDeleteName)}/edit`
  const typeDeleteTrigger = `button[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${typeDeleteName}‘ löschen`)}]`
  await step('US-2.28 Abbrechen und Escape -> Dialog nennt Typ, nichts gelöscht, Fokus zurück', async () => {
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeEditPath)} && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Typ-Pflege für Abbruch/Escape')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Prüfmerkmaltyp löschen öffnen')
    await waitExpression(`document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Prüfmerkmaltyp ‚${typeDeleteName}‘ löschen?`)}`, 'Löschdialog nennt den Prüfmerkmaltyp')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus beim Typ-Löschen')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Escape schließt Dialog und stellt Fokus auf Auslöser wieder her')
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Prüfmerkmaltyp zur Abbrechenprüfung erneut öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'Typ-Löschdialog abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Abbrechen erhält den Prüfmerkmaltyp')
    await require(checkElementTypeDeleteRequests.length === before, 'Abbrechen oder Escape hat DELETE gesendet')
    return 'Dialog benennt den Typ; Abbrechen/Escape ohne Mutation und mit Rückfokus'
  })
  await step('US-2.28 Blockade -> Kategorienamen, Dialogfokus, Wiederholung und Auflösung', async () => {
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeEditPath)} && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Typ-Pflege vor blockiertem Löschen')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Blockierten Typ-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Löschaktion vor Bestätigung bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockiertes Typ-Löschen bestätigen')
    await waitExpression(`document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(typeDeleteCategoryName)})`, 'Blockade nennt eigene Kategorie')
    await waitExpression(`(() => { const button=document.querySelector('dialog[open] button.button--danger'); return Boolean(button && !button.disabled && document.activeElement===button) })()`, 'Fokus nach Blockade bleibt auf Hauptaktion im Dialog')
    await require(await evaluate(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.trim() === ${JSON.stringify(typeDeleteCategoryName)}`), 'Dialog oder Kategoriename in Referenzmeldung fehlt')
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierten Typ-Löschdialog abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Blockade abbrechen erhält Typ')
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Blockade erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('.reference-conflict')`, 'Alte Blockademeldung beim erneuten Öffnen gelöscht')
    await clickText('dialog[open] button', 'Abbrechen', 'Erneuten blockierten Versuch schließen')
    await require(checkElementTypeDeleteRequests.length === before + 1, `Blockade muss genau ein DELETE ergeben, erhielt ${checkElementTypeDeleteRequests.length - before}`)

    await navigateDirect(`${baseUrl}${typeDeleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeDeleteCategoryPath)} && !!document.querySelector('.category-types__list li')`, 'Eigene Zuordnung zum Auflösen der Blockade')
    const assignmentRemove = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${typeDeleteName}‘ entfernen`)}]`
    await click(`document.querySelector(${JSON.stringify(assignmentRemove)})`, 'Blockierende Typzuordnung entfernen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !!document.querySelector('dialog[open] button.button--danger')`, 'Zuordnungsdialog zum Auflösen der Blockade')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Blockierende Typzuordnung entfernen')
    await waitExpression(`![...document.querySelectorAll('.category-types__list li')].some((item) => item.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Blockierende Zuordnung entfernt')
    return 'CHECK_ELEMENT_TYPE_IN_USE nennt Kategorie und fokussiert Dialog; Zuordnung lässt sich gezielt entfernen'
  })
  await step('US-2.28 Typ löschen -> Liste, ein DELETE, h1-Fokus und Name wieder vergebbar', async () => {
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeEditPath)} && !!document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Typ-Pflege nach Auflösen der Blockade')
    const before = checkElementTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(typeDeleteTrigger)})`, 'Prüfmerkmaltyp endgültig löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Typ-Löschaktion vor Klick bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Prüfmerkmaltyp endgültig löschen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Prüfmerkmaltypenliste nach Löschen geladen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfmerkmaltypen-h1 nach Löschen')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(typeDeleteName)}))`, 'Gelöschter Prüfmerkmaltyp fehlt in Liste')
    await require(checkElementTypeDeleteRequests.length === before + 1, `Erwartet genau ein Typ-DELETE, erhalten ${checkElementTypeDeleteRequests.length - before}`)
    await require(!checkElementTypeDeleteRequests.at(-1)?.includes('?'), 'Typ-DELETE enthält unerwartete Version oder Query')
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')

    await navigateDirect(`${baseUrl}${checkElementTypeCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypeCreatePath)} && !!document.querySelector('#check-element-type-name')`, 'Formular für erneut vergebbaren Typnamen')
    await fill('#check-element-type-name', typeDeleteName.toLocaleUpperCase('de'))
    await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Gleichnamigen Prüfmerkmaltyp in anderer Schreibweise anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(checkElementTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(typeDeleteName.toLocaleUpperCase('de').toLocaleLowerCase('de'))}))`, 'Gleichnamiger Prüfmerkmaltyp erneut angelegt')
    return 'Ein DELETE ohne Version; Liste und h1-Fokus; keine Erfolgsmeldung; Typname wieder vergebbar'
  })
  await step('US-2.28 Löschdialog, Blockademeldung, Namensliste und Aktionen bei 320 px', async () => {
    const recreatedTypeName = typeDeleteName.toLocaleUpperCase('de')
    const recreatedTypePath = `${checkElementTypesPath}/${encodeURIComponent(recreatedTypeName)}/edit`
    const recreatedTypeTrigger = `button[aria-label=${JSON.stringify(`Prüfmerkmaltyp ‚${recreatedTypeName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${typeEditPath}`)
    await navigateDirect(`${baseUrl}${recreatedTypePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedTypePath)} && !!document.querySelector(${JSON.stringify(recreatedTypeTrigger)})`, 'Neu angelegter Prüfmerkmaltyp bei schmalem Viewport')
    await navigateDirect(`${baseUrl}${typeDeleteCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(typeDeleteCategoryPath)} && !!document.querySelector('[role=combobox]')`, 'Kategorie für 320-px-Blockade vorbereiten')
    await fill('[role=combobox]', recreatedTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(typeDeleteName.toLocaleLowerCase('de'))}))`, 'Wieder angelegter Typ für erneute Zuordnung')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Typ für 320-px-Blockade zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(typeDeleteName.toLocaleLowerCase('de'))}))`, 'Zuordnung für 320-px-Blockade geladen')
    await navigateDirect(`${baseUrl}${recreatedTypePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedTypePath)} && !!document.querySelector(${JSON.stringify(recreatedTypeTrigger)})`, 'Typ-Pflege für 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await click(`document.querySelector(${JSON.stringify(recreatedTypeTrigger)})`, 'Typ-Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && !!document.querySelector('dialog[open] button.button--secondary')`, 'Typ-Löschdialog bei 320 px und sichere Aktion')
      await click(`document.querySelector('dialog[open] button.button--danger')`, 'Typ-Löschung bei 320 px blockieren')
      await waitExpression(`!!document.querySelector('.reference-conflict ul') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(typeDeleteCategoryName)})`, 'Kategoriename im 320-px-Dialog')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && !!document.querySelector('.reference-conflict ul') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog, Meldung, Namensliste oder beide Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Typ-Löschdialog bei 320 px abbrechen')
    } finally { await restoreWindowViewport() }
    return '320 px; Dialog, Meldung, Kategorie und beide Aktionen bedienbar, kein horizontaler Seitenscroll'
  })
  const deletableEmptyClientName = `Leermandant ${clientSuffix}`
  const deletableBlockedClientName = `Inhaltsmandant ${clientSuffix}`
  const deletableEmptyClientPath = `/clients/${encodeURIComponent(deletableEmptyClientName)}/rename`
  const deletableBlockedClientPath = `/clients/${encodeURIComponent(deletableBlockedClientName)}/rename`
  const deletableCategoryName = `Löschinhalt ${clientSuffix}`
  const recreatedClientName = deletableEmptyClientName.toLocaleUpperCase('de')
  const recreatedClientPath = `/clients/${encodeURIComponent(recreatedClientName)}/rename`
  const deletionTrigger = (name) => `button[aria-label=${JSON.stringify(`Mandant ‚${name}‘ mit allen Daten löschen`)}]`
  await step('US-2.29 eigene Benutzer und zwei eigene Mandanten anlegen', async () => {
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table') || location.pathname === '/login' && !!document.querySelector('#username') || document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Administratorzugriff für eigene Löschtestdaten')
    const needsAdminLogin = await evaluate(`location.pathname !== '/users' || !document.querySelector('table')`)
    if (needsAdminLogin) {
      if (await evaluate(`location.pathname !== '/login'`)) {
        await logout('Für Löschtestdaten als Administrator anmelden')
        await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Löschtestdaten')
      }
      await fill('#username', 'security_admin')
      await fill('#password', newPassword)
      await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für Löschtestdaten anmelden')
      await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste als Administrator für Löschtestdaten')
      loggedIn = true
    }
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('.users-create-link')`, 'Benutzerliste für Löschmanager')
    await click(`document.querySelector('.users-create-link')`, 'Benutzer für Löschmanager anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Benutzerformular für Löschmanager')
    await fill('#new-username', deletionManagerName)
    await fill('#initial-password', deletionManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Löschmanager anlegen')
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(deletionManagerName)}))`, 'Eigener Löschmanager in Benutzerliste')
    deletionManagerCreated = true
    await click(`document.querySelector('.users-create-link')`, 'Zweiten Benutzer für inhaltsreichen Mandanten anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular für zweiten eigenen Benutzer')
    await fill('#new-username', deletionOtherManagerName)
    await fill('#initial-password', deletionOtherManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten eigenen Benutzer anlegen')
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(deletionOtherManagerName)}))`, 'Zweiter eigener Benutzer in Benutzerliste')
    deletionOtherManagerCreated = true

    const createClient = async (name, label) => {
      await navigateDirect(`${baseUrl}/clients/new`)
      await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, `${label}: Mandantenformular`)
      await fill('#client-name', name)
      await click(`document.querySelector('button[type=submit]')`, `${label} anlegen`)
      await waitExpression(`location.pathname === '/clients' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(name)}))`, `${label} in Mandantenliste`)
    }
    await createClient(deletableEmptyClientName, 'Leerer eigener Mandant')
    await createClient(deletableBlockedClientName, 'Eigener Mandant mit Inhalt')

    const emptyManagerPath = `/clients/${encodeURIComponent(deletableEmptyClientName)}/managers`
    await navigateDirect(`${baseUrl}${emptyManagerPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(emptyManagerPath)} && !!document.querySelector('[role=combobox]')`, 'Managerzuordnung für leeren eigenen Mandanten')
    await fill('[role=combobox]', deletionManagerName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(deletionManagerName)})`, 'Eigener Löschmanager als Option')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Löschmanager dem leeren Mandanten zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(deletionManagerName)}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`, 'Löschmanager dem leeren Mandanten zugeordnet')

    const blockedManagerPath = `/clients/${encodeURIComponent(deletableBlockedClientName)}/managers`
    await navigateDirect(`${baseUrl}${blockedManagerPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(blockedManagerPath)} && !!document.querySelector('[role=combobox]')`, 'Managerzuordnung für inhaltsreichen Mandanten')
    await fill('[role=combobox]', deletionOtherManagerName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(deletionOtherManagerName)})`, 'Zweiter eigener Benutzer als Manageroption')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Zweiten Benutzer dem inhaltsreichen Mandanten zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(deletionOtherManagerName)}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`, 'Zweiter Benutzer dem inhaltsreichen Mandanten zugeordnet')
    await logout('Zum Managerwechsel abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Inhaltsmanager')
    loggedIn = false
    await fill('#username', deletionOtherManagerName)
    await fill('#password', deletionOtherManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Inhaltsmanager anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('#current-password')`, 'Inhaltsmanager muss Passwort ändern')
    await fill('#current-password', deletionOtherManagerInitialPassword)
    await fill('#new-password', deletionOtherManagerNewPassword)
    await fill('#repeat-password', deletionOtherManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Inhaltsmanagerpasswort ändern')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(deletionOtherManagerName)})`, 'Inhaltsmanager nach Passwortwechsel angemeldet')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des Inhaltsmanagers')
    const blockedCategoriesPath = `/my-clients/${encodeURIComponent(deletableBlockedClientName)}/categories`
    const blockedCategoriesCreatePath = `${blockedCategoriesPath}/new`
    await navigateDirect(`${baseUrl}${blockedCategoriesCreatePath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(blockedCategoriesCreatePath)} && !!document.querySelector('#category-name')`, 'Kategorieformular zum Füllen des blockierten Mandanten')
    await fill('#category-name', deletableCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie für blockierten Mandanten anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(blockedCategoriesPath)} && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(deletableCategoryName)}))`, 'Kategorie im Manager-Mandanten angelegt')

    await logout('Zum Manager von A wechseln')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Manager von A')
    loggedIn = false
    await fill('#username', deletionManagerName)
    await fill('#password', deletionManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager von A anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('#current-password')`, 'Manager von A muss Initialpasswort ändern')
    await fill('#current-password', deletionManagerInitialPassword)
    await fill('#new-password', deletionManagerNewPassword)
    await fill('#repeat-password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Passwort des Managers von A ändern')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(deletionManagerName)})`, 'Manager von A nach Passwortwechsel angemeldet')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des Managers von A')
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table') && document.querySelectorAll('tbody tr').length === 1`, 'Manager von A sieht genau einen Mandanten')
    await require(await evaluate(`document.querySelector('tbody tr')?.textContent.includes(${JSON.stringify(deletableEmptyClientName)}) && !document.body.innerText.includes(${JSON.stringify(deletableBlockedClientName)})`), 'Anna verwaltet nicht ausschließlich Mandant A')

    await logout('Zur Administratoranmeldung zurückkehren')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Administrator wiederherstellen')
    loggedIn = false
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Mandanten')`, 'Administrator nach Manager-Sitzungswechsel')
    loggedIn = true
    await navigateDirect(`${baseUrl}${deletableBlockedClientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableBlockedClientPath)} && !!document.querySelector(${JSON.stringify(deletionTrigger(deletableBlockedClientName))})`, 'Pflegeansicht des inhaltsreichen eigenen Mandanten')
    return 'Eigener Manager anna und zwei eigene Mandanten; B hat eine Kategorie'
  })
  await step('US-2.29 Abbrechen und Escape -> nichts gelöscht, Auslöser wieder fokussiert', async () => {
    await navigateDirect(`${baseUrl}${deletableEmptyClientPath}`)
    const trigger = deletionTrigger(deletableEmptyClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableEmptyClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Pflegeansicht des leeren Mandanten')
    await waitExpression(`(() => { const button=document.querySelector(${JSON.stringify(trigger)}); return Boolean(button && !button.disabled) })()`, 'Löschschaltfläche vor Dialogklick bedienbar')
    const before = clientDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Leeren Mandanten löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Mandant ‚${deletableEmptyClientName}‘ mit allen Daten löschen?`)}`, 'Dialog nennt Mandant und alle Daten')
    await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus beim Mandantenlöschen')
    await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.trim() === 'Der Mandant wird endgültig entfernt. Das lässt sich nicht rückgängig machen.'`), 'Bestätigungsdialog benennt die Löschfolge nicht vollständig')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt Dialog und stellt Fokus auf Auslöser wieder her')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Mandantenlöschdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !document.querySelector('[role=alert]')`, 'Dialog ohne alte Meldung erneut geöffnet')
    await clickText('dialog[open] button', 'Abbrechen', 'Mandantenlöschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Abbrechen erhält den Mandanten')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(trigger)})`), 'Fokus nach Abbrechen nicht auf dem auslösenden Löschknopf')
    await require(clientDeleteRequests.length === before, `Abbrechen oder Escape hat DELETE gesendet (${clientDeleteRequests.length - before})`)
    return 'Dialog benennt den Mandanten; Escape und Abbrechen unverändert mit Rückfokus'
  })
  await step('US-2.29 Mandant mit Inhalt -> Löschdialog nennt Folge, Abbruch erhält Daten', async () => {
    await navigateDirect(`${baseUrl}${deletableBlockedClientPath}`)
    const trigger = deletionTrigger(deletableBlockedClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableBlockedClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Pflegeansicht vor Blockade')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Löschdialog für Mandant mit Inhalt öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Mandantenlöschaktion bedienbar')
    const description=await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`)
    await require(description.includes('Endgültig entfernt werden: 1 Kategorie'), `Dialog nennt den Mandanteninhalt nicht: ${description}`)
    await clickText('dialog[open] button','Abbrechen','Mandantenlöschung sicher abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(trigger)})`, 'Abbruch erhält inhaltsreichen Mandanten')
    await logout('Zur Zugriffsprüfung des B-Managers abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Manager des inhaltsreichen Mandanten')
    loggedIn = false
    await fill('#username', deletionOtherManagerName)
    await fill('#password', deletionOtherManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager des inhaltsreichen Mandanten anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(deletionOtherManagerName)})`, 'B-Manager nach Anmeldung')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des B-Managers')
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table') && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableBlockedClientName)}))`, 'Meine Mandanten zeigt den weiterhin zugeordneten B-Manager')
    await require(await evaluate(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableEmptyClientName)}))`), 'Liste des B-Managers enthält den Mandanten A')
    await logout('Zur Administratorbereinigung der B-Managerzuordnung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Administrator nach Zugriffsprüfung')
    loggedIn = false
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator zur Bereinigung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator zur Bereinigung angemeldet')
    loggedIn = true
    const blockedManagersPath = `/clients/${encodeURIComponent(deletableBlockedClientName)}/managers`
    await navigateDirect(`${baseUrl}${blockedManagersPath}`)
    const blockedManagerRevoke = `button[aria-label=${JSON.stringify(`Manager entziehen: ${deletionOtherManagerName}`)}]`
    await waitExpression(`location.pathname === ${JSON.stringify(blockedManagersPath)} && !!document.querySelector(${JSON.stringify(blockedManagerRevoke)})`, 'B-Managerzuordnung zum Entfernen geladen')
    await click(`document.querySelector(${JSON.stringify(blockedManagerRevoke)})`, 'B-Managerzuordnung zum Aufräumen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Anfangsfokus beim Aufräumen der B-Zuordnung')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'B-Managerzuordnung aufräumen')
    await waitExpression(`!document.querySelector(${JSON.stringify(blockedManagerRevoke)}) && document.querySelector('.clients-count')?.textContent.trim() === '0 Manager'`, 'B-Managerzuordnung entfernt')
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(deletionOtherManagerName)}))`, 'Inhaltsmanager besteht als Benutzer')
    return 'Inhaltsreicher Mandant zeigt Löschfolgen; Abbruch erhält Inhalt und Zuordnung'
  })
  await step('US-2.29 leeren Mandanten löschen -> Liste, ein DELETE, Fokus und Name wiedervergebbar', async () => {
    await navigateDirect(`${baseUrl}${deletableEmptyClientPath}`)
    const trigger = deletionTrigger(deletableEmptyClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableEmptyClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Eigener leerer Mandant zum Löschen geladen')
    const before = clientDeleteRequests.length
    await waitExpression(`(() => { const button=document.querySelector(${JSON.stringify(trigger)}); return Boolean(button && !button.disabled) })()`, 'Mandantenlöschschaltfläche vor Bestätigung bedienbar')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Leeren Mandanten-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !document.querySelector('dialog[open] button.button--danger').disabled`, 'Bestätigungsaktion vor dem Löschen bedienbar')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Leeren Mandanten endgültig löschen')
    await waitExpression(`location.pathname === '/clients' && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Mandantenliste nach Löschen geladen')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Mandantenlisten-h1 nach Löschen')
    await waitExpression(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableEmptyClientName)}))`, 'Gelöschter Mandant fehlt in geladener Liste')
    await require(clientDeleteRequests.length === before + 1 && clientDeleteRequests.at(-1)?.status === 204, `Erwartet genau ein DELETE mit 204, erhalten ${clientDeleteRequests.length - before} / ${clientDeleteRequests.at(-1)?.status}`)
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')

    await logout('Zum Zugriff des gelöschten Mandantenmanagers wechseln')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Manager nach Löschen von A')
    loggedIn = false
    await fill('#username', deletionManagerName)
    await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Manager des gelöschten Mandanten anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(deletionManagerName)})`, 'A-Manager nach Anmeldung')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite des A-Managers nach Löschung')
    await clickText('nav a', 'Meine Mandanten')
    await waitExpression(`location.pathname === '/my-clients' && (!!document.querySelector('table') || document.body.innerText.includes('Ihnen ist noch kein Mandant zugeordnet.'))`, 'Meine Mandanten nach Löschung von A geladen')
    await require(await evaluate(`![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(deletableEmptyClientName)})) && !document.body.innerText.includes(${JSON.stringify(deletableEmptyClientName)})`), 'Manager anna sieht A nach dessen Löschung weiterhin')
    await logout('Zum gelöschten Manager wechseln')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Administrator nach Manager')
    loggedIn = false
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für alten Link anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administratoranmeldung nach Managerwechsel')
    loggedIn = true
    await navigateDirect(`${baseUrl}${deletableEmptyClientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableEmptyClientPath)} && document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, 'Alte Mandantenadresse zeigt nicht mehr vorhanden')
    await require(await evaluate(`[...document.querySelectorAll('a')].some((link) => link.getAttribute('href') === '/clients' && link.textContent.trim() === 'Zur Mandantenliste')`), 'Listenrückweg bei alter Adresse fehlt')

    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular für wiedervergebbaren Mandantennamen')
    await fill('#client-name', recreatedClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Mandant gleichen Namens in anderer Schreibweise anlegen')
    await waitExpression(`location.pathname === '/clients' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.toLocaleLowerCase('de').includes(${JSON.stringify(deletableEmptyClientName.toLocaleLowerCase('de'))}))`, 'Gleichnamiger Mandant nach Löschung neu angelegt')
    await navigateDirect(`${baseUrl}${recreatedClientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedClientPath)} && !!document.querySelector(${JSON.stringify(deletionTrigger(recreatedClientName))})`, 'Neue Pflegeansicht für gleichnamigen Mandanten')
    const recreatedManagersPath = `/clients/${encodeURIComponent(recreatedClientName)}/managers`
    await navigateDirect(`${baseUrl}${recreatedManagersPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(recreatedManagersPath)} && document.body.innerText.includes('Dieser Mandant hat noch keinen Manager.')`, 'Gleichnamiger neuer Mandant hat keine Manager')
    await clickText('nav a', 'Benutzer')
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(deletionManagerName)}))`, 'Eigener Löschmanager bleibt als Testbenutzer vorhanden')
    return 'Ein DELETE 204; Liste und h1-Fokus ohne Erfolgsmeldung; Manager bleibt, verliert Zugriff; alte Adresse und Neuanlage geprüft'
  })
  await step('US-2.29 Löschdialog und Zahlen bei 320 px', async () => {
    await navigateDirect(`${baseUrl}${deletableBlockedClientPath}`)
    const trigger = deletionTrigger(deletableBlockedClientName)
    await waitExpression(`location.pathname === ${JSON.stringify(deletableBlockedClientPath)} && !!document.querySelector(${JSON.stringify(trigger)})`, 'Inhaltsmandant für 320-px-Dialog geladen')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`(() => { const button=document.querySelector(${JSON.stringify(trigger)}); return Boolean(button && !button.disabled) })()`, 'Löschschaltfläche bei 320 px bedienbar')
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Mandantenlöschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open] button.button--danger') && !!document.querySelector('dialog[open] button.button--secondary')`, 'Löschdialog und sichere Aktion bei 320 px')
      await waitExpression(`document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Sicherer Dialogfokus bei 320 px')
      await waitExpression(`!!document.querySelector('dialog[open] p')?.textContent.includes('Endgültig entfernt werden: 1 Kategorie')`, 'Anzahl der Inhalte bei 320 px')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Löschdialog: horizontaler Seitenscroll ${JSON.stringify(widths)}`)
      await require(await evaluate(`!!document.querySelector('dialog[open]') && [...document.querySelectorAll('dialog[open] button')].filter((button) => !button.disabled).length === 2`), 'Dialog oder Aktionen fehlen bei 320 px')
      await clickText('dialog[open] button', 'Abbrechen', 'Mandantenlöschdialog bei 320 px abbrechen')
      await waitExpression(`!document.querySelector('dialog[open]') && !!document.querySelector(${JSON.stringify(trigger)})`, 'Dialog bei 320 px ohne Löschen geschlossen')
    } finally { await restoreWindowViewport() }
    await logout('Zum bestehenden Managerpfad zurückkehren')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für folgenden Managerabschnitt')
    loggedIn = false
    await fill('#username', userName)
    await fill('#password', managerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Bestehenden Managerpfad anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(userName)})`, 'Bestehender Managerpfad angemeldet')
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Meine Mandanten')`, 'Bestehender Managerpfad nach US-2.29')
    loggedIn = true
    return '320 px; Zahlen und beide Aktionen bedienbar, kein horizontaler Seitenscroll'
  })
  await step('US-2.17 Kategorienseite bei 320 px ohne Seitenscroll', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await navigateDirect(`${baseUrl}${categoriesPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(categoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste bei 320 px')
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Kategorienliste: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
      await require(await evaluate(`[...document.querySelectorAll('tbody td')].some((cell) => cell.textContent.toLowerCase().includes(${JSON.stringify(categoryName.toLowerCase())}))`), 'Kategorie bei 320 px nicht erreichbar')
    } finally { await restoreWindowViewport() }
    return '320 px; Tabelle und Kategorie ohne horizontalen Seitenscroll'
  })
  await step('US-2.17 Rücklink zur Mandantenübersicht', async () => {
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(managerClientName)}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(managerClientName)}`, 'Mandantenübersicht nach Kategorienbereich')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rücklink nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht wieder geöffnet'
  })
  const inspectorsPath = `/my-clients/${encodeURIComponent(managerClientName)}/inspectors`
  await step('US-2.15 Prüferbereich öffnen -> h1-Fokus und Managerrolle', async () => {
    await clickText('a', 'Prüfer', 'Bereich Prüfer')
    await waitExpression(`location.pathname === ${JSON.stringify(inspectorsPath)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfer von ${managerClientName}`)}`, 'Prüferseite und Mandantenüberschrift')
    await waitExpression(`document.activeElement === document.querySelector('h1')`, 'Fokus auf Prüfer-h1')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(userName)})`, 'Manager erscheint in der Prüferliste')
    const managerItem = await evaluate(`[...document.querySelectorAll('.assignment-list li')].find((item) => item.textContent.includes(${JSON.stringify(userName)}))?.innerText ?? ''`)
    await require(managerItem.includes('Manager') && managerItem.includes('Prüfrecht über die Rolle Manager'), `Managerrolle oder Hinweis fehlt: ${managerItem}`)
    await require(await evaluate(`!document.querySelector('.assignment-list li button')`), 'Für Manager wird eine Entziehaktion angeboten')
    await require(await evaluate(`document.title === ${JSON.stringify(`Prüfer von ${managerClientName} – CheckIt`)}`), 'Dokumenttitel nennt nicht Prüfer und Mandant')
    return 'Manager in Liste mit Rolle und Hinweis; keine Entziehaktion'
  })
  await step('US-2.15 leere Auswahl -> Feldfehler und Fokus', async () => {
    await click(`document.querySelector('button[type=submit]')`, 'Prüfer zuordnen ohne Auswahl')
    await waitExpression(`document.querySelector('.field-error')?.textContent.trim() === 'Wählen Sie einen Benutzer aus.'`, 'Pflichtfehler an der Benutzerauswahl')
    await require(await evaluate(`document.activeElement === document.querySelector('[role=combobox]')`), 'Fokus nach Pflichtfehler nicht auf der Auswahl')
    return `Fokus=${await focusDescription()}`
  })
  await step('US-2.15 Manager ordnet sich selbst zu und entzieht nur das ausdrückliche Prüfrecht', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, userName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(userName.toLowerCase())})`, 'Angemeldeter Manager als Prüferkandidat')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Manager als eigenen Prüfer zuordnen')
    const selfItem = `.assignment-list li`
    await waitExpression(`!!document.querySelector(${JSON.stringify(selfItem)}) && [...document.querySelectorAll(${JSON.stringify(selfItem)})].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(userName.toLowerCase())}) && item.textContent.includes('Prüfer und Manager'))`, 'Manager wird als Prüfer und Manager angezeigt')
    const selfRevokeButton = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${userName}`)}]`
    await click(`document.querySelector(${JSON.stringify(selfRevokeButton)})`, 'Eigenes ausdrückliches Prüfrecht entziehen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] p')?.textContent.toLowerCase().includes(${JSON.stringify(userName.toLowerCase())})`, 'Bestätigungsdialog des Manager-Entzugs')
    await click(` [...document.querySelectorAll('dialog[open] button')].find((button) => button.textContent.trim() === 'Prüfer entziehen')`, 'Eigenes Prüferrecht bestätigen')
    await waitExpression(`[...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(userName.toLowerCase())}) && item.textContent.includes('Manager') && !item.textContent.includes('Prüfer und Manager'))`, 'Manager bleibt nach Entzug als Manager sichtbar')
    await require(await evaluate(`![...document.querySelectorAll('.assignment-list li')].some((item) => item.textContent.toLowerCase().includes(${JSON.stringify(userName.toLowerCase())}) && item.querySelector('button'))`), 'Nach dem Prüferrechtsentzug wird für den reinen Manager keine Entziehaktion angeboten')
    return 'Selbstzuordnung zeigt Prüfer und Manager; Entzug lässt Managerrolle bestehen'
  })
  await step('US-2.15 Tastaturzuordnung -> Neu zugeordnet, Zähler und Feldfokus', async () => {
    const inputSelector = '[role=combobox]'
    await fill(inputSelector, secondManagerName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(secondManagerName)})`, 'Zweiter Benutzer als Prüferkandidat')
    const choices = await evaluate(`[...document.querySelectorAll('[role=option]')].map((option) => option.textContent.trim())`)
    await require(choices.includes(secondManagerName), 'Der zweite Benutzer fehlt in der Prüferauswahl')
    await pressKey('ArrowDown', 'ArrowDown', 40)
    await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfer zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes('Neu zugeordnet')`, 'Neu-zugeordnet-Markierung')
    await waitExpression(`document.querySelector(${JSON.stringify(inputSelector)})?.value === '' && document.activeElement === document.querySelector(${JSON.stringify(inputSelector)})`, 'Geleertes Feld behält den Fokus')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '2 Personen mit Prüfrecht'`), 'Zähler nennt nicht 2 Personen mit Prüfrecht')
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unnötige Erfolgsmeldung neben sichtbarer Zuordnung')
    return 'Neu zugeordnet; Feld geleert und fokussiert; 2 Personen mit Prüfrecht'
  })
  await step('US-2.16 Prüfer entziehen -> Abbruch per Escape, Bestätigung und Kandidat', async () => {
    const revokeButton = `button[aria-label=${JSON.stringify(`Prüfer entziehen: ${secondManagerName}`)}]`
    const before = await evaluate(`document.querySelector('.clients-count')?.textContent.trim()`)
    await click(`document.querySelector(${JSON.stringify(revokeButton)})`, 'Prüfer entziehen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Bestätigungsdialog für Prüferentzug')
    await waitExpression(`document.querySelector('dialog[open] p')?.textContent.trim() === ${JSON.stringify(`${secondManagerName} kann ${managerClientName} nicht mehr prüfen.`)}`, 'Folge im Prüferdialog')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button')`, 'Fokus zuerst auf Abbrechen')
    await pressKey('Escape', 'Escape', 27)
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog nach Escape geschlossen')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === ${JSON.stringify(before)}`), 'Abbruch hat die Prüferzahl verändert')
    await require(await evaluate(`document.activeElement === document.querySelector(${JSON.stringify(revokeButton)})`), 'Fokus nach Abbruch nicht auf Entziehknopf')
    await click(`document.querySelector(${JSON.stringify(revokeButton)})`, 'Prüferentzug erneut öffnen')
    await click(` [...document.querySelectorAll('dialog[open] button')].find((button) => button.textContent.trim() === 'Prüfer entziehen')`, 'Entzug bestätigen')
    await waitExpression(`document.querySelector('.clients-count')?.textContent.trim() === '1 Person mit Prüfrecht'`, 'Prüferzahl nach Entzug')
    await waitExpression(`!document.querySelector(${JSON.stringify(revokeButton)})`, 'Prüfer aus Liste entfernt')
    await waitExpression(`document.activeElement === document.querySelector('[role=combobox]')`, 'Fokus nach Entzug auf Benutzerauswahl')
    await fill('[role=combobox]', secondManagerName)
      await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(secondManagerName.toLowerCase())})`, 'Entzogener Benutzer wieder Kandidat')
      await require(await evaluate(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().toLowerCase() === ${JSON.stringify(secondManagerName.toLowerCase())})`), 'Entzogener Prüfer steht nicht wieder in der Auswahl')
    return 'Abbruch/Escape unverändert; bestätigt, 1 Person, Fokus auf Auswahl und Benutzer wieder Kandidat'
  })
  await step('US-2.15 Prüferseite bei 320 px ohne horizontalen Seitenscroll', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Prüferseite: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return '320 px; Prüferseite ohne horizontalen Seitenscroll'
  })
  await step('US-2.15 Rücklink zur Mandantenübersicht', async () => {
    await clickText('a', 'Zur Mandantenübersicht')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(managerClientName)}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(managerClientName)}`, 'Mandantenübersicht nach Rückweg')
    await require(await evaluate(`document.activeElement === document.querySelector('h1')`), 'Fokus nach Rückweg nicht auf der Hauptüberschrift')
    return 'Mandantenübersicht wieder geöffnet'
  })
  await step('US-2.14 fremder Mandant -> gleicher Nichtvorhanden-Text mit Rückweg', async () => {
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(foreignClientName)}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Dieser Mandant existiert nicht mehr.'`, '404-Seite für fremden Mandanten')
    await require(await evaluate(`document.querySelector('a[href="/my-clients"]')?.textContent.trim() === 'Meine Mandanten'`), 'Rückweg zur eigenen Mandantenliste fehlt')
    return 'Fremder Mandant wirkt nicht vorhanden; Rückweg Meine Mandanten'
  })
  await step('US-2.14 Meine Mandanten bei 320 px ohne Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}/my-clients`)
    await waitExpression(`location.pathname === '/my-clients' && !!document.querySelector('table')`, 'Mandantenliste bei 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      const widths = await evaluate(`({client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth})`)
      await require(widths.scroll <= widths.client && widths.client <= 320, `Liste: horizontaler Seitenscroll (${JSON.stringify(widths)})`)
    } finally { await restoreWindowViewport() }
    return '320 px; Liste ohne horizontalen Seitenscroll'
  })
  await step('US-2.12 Managerzugriff auf Zuordnungsseite -> Keine Berechtigung', async () => {
    await navigateDirect(`${baseUrl}${managerPagePath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Verweigerter Managerzugriff auf Zuordnungsseite')
    await require(await evaluate(`location.pathname === ${JSON.stringify(managerPagePath)}`), `Managerroute hat unerwartete Adresse: ${await evaluate('location.pathname')}`)
    await require(await evaluate(`document.body.innerText.includes('Keine Berechtigung')`), 'Berechtigungsfehler wird nicht angezeigt')
    return await pageState()
  })
  await step('US-2.12 zurueck als Administrator -> Benutzerbereich', async () => {
    await logout('Vor der E2-Demo abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer Administrator wiederherstellen', 30000)
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Benutzer')`, 'Administrator nach Managerpruefung angemeldet')
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && document.querySelector('h1')?.textContent.trim() === 'Benutzer' && !!document.querySelector('table')`, 'Benutzerliste nach Managerpruefung')
    loggedIn = true
    return 'Administrator angemeldet; Benutzerliste als Fortsetzung'
  })
  const demoClientPath = `/clients/${encodeURIComponent(demoClientName)}/rename`
  const demoManagerClientPath = `/my-clients/${encodeURIComponent(demoClientName)}`
  const demoCategoriesPath = `${demoManagerClientPath}/categories`
  const demoTypesPath = `${demoManagerClientPath}/check-element-types`
  const demoUnitsPath = `${demoManagerClientPath}/units-under-test`
  const demoCategoryPath = `${demoCategoriesPath}/${encodeURIComponent(demoCategoryName)}`
  const demoUnitPath = `${demoUnitsPath}/${encodeURIComponent(demoUnitName)}`
  const demoProfileName = 'Standard'
  const demoProfileListPath = `${demoManagerClientPath}/profiles`
  const demoProfileApiPath = `/api/clients/${encodeURIComponent(demoClientName)}/profiles/${encodeURIComponent(demoProfileName)}`
  const demoProfilePath = `${demoProfileListPath}/${encodeURIComponent(demoProfileName)}`
  const demoFlurCategoryName = 'Flur'
  const demoGeruchTypeName = 'Geruch'
  const demoFensterTypeName = 'Fenster'
  const demoVisibleQualityName = 'sichtbar sauber'
  const demoSmellQualityName = 'geruchsfrei'
  const demoManagerAssignmentPath = `/clients/${encodeURIComponent(demoClientName)}/managers`
  const demoInspectorPath = `${demoManagerClientPath}/inspectors`
  const demoClientDeleteTrigger = `button[aria-label=${JSON.stringify(`Mandant ‚${demoClientName}‘ mit allen Daten löschen`)}]`
  await step('Mandant und Manager anlegen', async () => {
    await logout('Bestehende Manager-Sitzung für E2-Demo beenden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für E2-Demo')
    loggedIn = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für E2-Demo anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin') && [...document.querySelectorAll('nav a')].some((link) => link.textContent.trim() === 'Mandanten')`, 'Administrator für E2-Demo angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`location.pathname === '/clients/new' && !!document.querySelector('#client-name')`, 'Formular für Klinik Nord')
    await fill('#client-name', demoClientName)
    await click(`document.querySelector('button[type=submit]')`, 'Klinik Nord anlegen')
    await waitExpression(`location.pathname === '/clients' && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoClientName)}))`, 'Klinik Nord in Mandantenliste')
    demoClientCreated = true
    await navigateDirect(`${baseUrl}${demoManagerAssignmentPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(demoManagerAssignmentPath)} && !!document.querySelector('[role=combobox]')`, 'Managerzuordnung für Klinik Nord')
    await fill('[role=combobox]', demoManagerName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(demoManagerName)})`, 'anna als Managerkandidatin')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'anna als Manager zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(demoManagerName)}) && document.querySelector('.clients-count')?.textContent.trim() === '1 Manager'`, 'anna als Manager angezeigt')
    return 'Klinik Nord angelegt; anna als Manager zugeordnet'
  })
  await step('Schema anlegen', async () => {
    await logout('Administrator für die Managertour abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Anmeldung für anna')
    loggedIn = false
    await fill('#username', demoManagerName); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`, 'anna ist angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}/`)
    await waitExpression(`location.pathname === '/' && !!document.querySelector('h1')`, 'Startseite für anna')
    await navigateDirect(`${baseUrl}${demoCategoriesPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${demoCategoriesPath}/new`)} && !!document.querySelector('#category-name')`, 'Kategorieformular')
    await fill('#category-name', demoCategoryName)
    await click(`document.querySelector('button[type=submit]')`, 'Kategorie Sanitär anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(demoCategoriesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoCategoryName)}))`, 'Kategorie Sanitär gespeichert')
    await navigateDirect(`${baseUrl}${demoTypesPath}/new`)
    await waitExpression(`!!document.querySelector('#check-element-type-name') && !!document.querySelector('#check-element-type-unit')`, 'Prüfmerkmaltypformular')
    await fill('#check-element-type-name', demoTypeName); await fill('#check-element-type-unit', 'Stück')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmaltyp Sauberkeit anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(demoTypesPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoTypeName)}) && row.textContent.includes('Stück'))`, 'Sauberkeit mit Einheit Stück gespeichert')
    await navigateDirect(`${baseUrl}${demoUnitsPath}/new`)
    await waitExpression(`!!document.querySelector('#unit-under-test-name') && !!document.querySelector('[role=combobox]')`, 'Prüfobjektformular')
    await fill('#unit-under-test-name', demoUnitName); await fill('[role=combobox]', demoCategoryName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(demoCategoryName)})`, 'Sanitär als Prüfobjektkategorie')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfobjekt WC anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(demoUnitsPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoUnitName)}) && row.textContent.includes(${JSON.stringify(demoCategoryName)}))`, 'WC in Kategorie Sanitär gespeichert')
    return 'Sanitär, Sauberkeit (Stück) und WC angelegt'
  })
  await step('Gewichtung und Prüfmerkmal', async () => {
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(demoCategoryPath)} && !!document.querySelector('[role=combobox]') && !!document.querySelector('#category-type-importance')`, 'Zuordnungsformular für Sauberkeit')
    await fill('[role=combobox]', demoTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${demoTypeName} (`)}))`, 'Sauberkeit auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#category-type-importance', '5')
    await click(`document.querySelector('button[type=submit]')`, 'Sauberkeit mit Gewichtung 5 zuordnen')
    await waitExpression(`!![...document.querySelectorAll('.category-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(demoTypeName)}) && item.textContent.includes('Gewichtung 5'))`, 'Gewichtung 5 gespeichert')
    await navigateDirect(`${baseUrl}${demoUnitPath}`)
    await waitExpression(`!!document.querySelector('[role=combobox]') && !!document.querySelector('#check-element-default-quantity')`, 'Prüfmerkmalformular für WC')
    await fill('[role=combobox]', demoTypeName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim().startsWith(${JSON.stringify(`${demoTypeName} (`)}))`, 'Sauberkeit für WC auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await fill('#check-element-default-quantity', '3')
    await click(`document.querySelector('button[type=submit]')`, 'Prüfmerkmal mit Standardmenge 3 anlegen')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find((item) => item.textContent.includes(${JSON.stringify(demoTypeName)}) && item.textContent.includes('Standardmenge 3'))`, 'Prüfmerkmal Sauberkeit mit Standardmenge 3')
    return 'Gewichtung 5; Prüfmerkmal Sauberkeit mit Standardmenge 3'
  })
  await step('Zuordnung entfernen: blockiert', async () => {
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    const removeAssignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${demoTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung von Sauberkeit mit Prüfmerkmal')
    const before = categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(removeAssignment)})`, 'Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Zuordnung trotz Prüfmerkmal entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict ul')?.innerText.includes(${JSON.stringify(demoUnitName)})`, 'Dialog bleibt bei CATEGORY_TYPE_IN_USE offen und nennt WC')
    await waitExpression(`document.activeElement === document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt im Dialog bei der Hauptaktion')
    await require(categoryTypeDeleteRequests.length === before + 1, `Blockierung muss genau ein DELETE ergeben, erhielt ${categoryTypeDeleteRequests.length - before}`)
    await clickText('dialog[open] button', 'Abbrechen', 'Blockierte Zuordnungsentfernung schließen')
    return 'CATEGORY_TYPE_IN_USE nennt WC; Dialog und Fokus bleiben erhalten'
  })
  async function runProfileSmokeSteps() {
  // US-3.1/3.2/3.3 enden als anna auf der Detailseite der Demo-Kategorie Sanitär in Klinik Nord.
  // Profile liegen in einem eigenen, absichtlich nicht bereinigten Hilfsmandanten, da V11
  // Profile das Löschen des Mandanten blockieren und US-3.9 Profile erst löschbar macht.
  await step('US-3.1 Hilfsmandant für Prüfprofile vorbereiten', async () => {
    await logout('anna vor Hilfsmandant abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für Prüfprofil-Hilfsmandant')
    loggedIn = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Administrator für Prüfprofil-Hilfsmandant anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Hilfsmandant angemeldet')
    loggedIn = true
    const result = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const headers = {'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const client = await fetch('/api/clients', {method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(profileHelperClientName)}}),cache:'no-store'})
      const clientBody = await client.json().catch(() => ({}))
      if (client.status !== 201) return {status:client.status,code:clientBody.code}
      const assignment = await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(profileHelperClientName)})+'/managers', {method:'POST',headers,body:JSON.stringify({username:'anna'}),cache:'no-store'})
      const assignmentBody = await assignment.json().catch(() => ({}))
      return {status:assignment.status,code:assignmentBody.code}
    })()`)
    await require(result.status === 201, `Hilfsmandant konnte nicht angelegt werden: ${result.status} ${result.code ?? ''}`)
    profileHelperClientCreated = true
    await logout('Administrator vor Prüfprofilbereich abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'anna für Prüfprofile anmelden')
    loggedIn = false
    await fill('#username', 'anna'); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna für Prüfprofile anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna für Prüfprofile angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(profileHelperClientName)}`)
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.textContent.trim() === 'Prüfprofile' && link.getAttribute('href') === ${JSON.stringify(`/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`)})`, 'Managerbereich Prüfprofile im Hilfsmandanten')
    await click(`document.querySelector('a[href=${JSON.stringify(`/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`)}]')`, 'Bereich Prüfprofile öffnen')
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Prüfprofile' && document.activeElement === document.querySelector('h1') && document.querySelector('[role=status]')?.textContent.includes('Noch keine Prüfprofile.')`, 'Prüfprofile-Leerzustand und h1-Fokus')
    await require(await evaluate(`document.querySelectorAll('a').length > 0 && [...document.querySelectorAll('a')].filter((link) => link.textContent.trim() === 'Prüfprofil anlegen').length === 1`), 'Leerzustand muss genau einen Link Prüfprofil anlegen enthalten')
    return 'Eigener Hilfsmandant angelegt und anna zugeordnet; Bereichslink, Leerzustand, genau eine Anlegeaktion und h1-Fokus geprüft'
  })
  await step('US-3.1 Prüfprofil mit Umlaut und & anlegen', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.activeElement === document.querySelector('#profile-name')`, 'Prüfprofilformular und Eingabefokus')
    await require(await evaluate(`document.title === ${JSON.stringify(`Prüfprofil anlegen – ${profileHelperClientName} – CheckIt`)}`), 'Dokumenttitel nennt nicht Aufgabe und Mandant')
    await fill('#profile-name', profileName)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil mit Umlaut und & anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !![...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(profileName)}) && cell.textContent.includes('Neu angelegt'))`, 'Neu angelegtes Profil in der Liste')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(profileName)}))`, 'Fokus auf neu angelegtem Profileintrag')
    await require(await evaluate(`document.querySelector('.clients-count')?.textContent.trim() === '1 Prüfprofil'`), 'Profilzähler weicht vom erwarteten Wert ab')
    await require(!await evaluate(`document.querySelector('[role=alert]')`), 'Ergebnis ist sichtbar; eine Erfolgsmeldung wird nicht erwartet')
    return 'Profil gespeichert, Textmarker, Fokus, Zählung und fehlende Erfolgsmeldung geprüft'
  })
  await step('US-3.1 Standard als Duplikatvergleich anlegen', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Formular für Standardprofil')
    await fill('#profile-name', 'Standard')
    await click(`document.querySelector('button[type=submit]')`, 'Standardprofil anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.trim().startsWith('Standard'))`, 'Standardprofil in der Liste')
    return 'Standardprofil als verlässlicher Duplikatvergleich angelegt'
  })
  await step('US-3.2 Hilfsmandant aus Abzug finden', async () => {
    const clients = await evaluate(`fetch('/api/my/clients', {cache:'no-store'}).then((response) => response.json())`)
    const helper = clients.clients?.find((client) => client.name.startsWith('Prüfprofile '))
    await require(Boolean(helper), 'Der Abzug enthaelt keinen dem Manager zugeordneten Prüfprofil-Hilfsmandanten')
    profileHelperClientName = helper.name
    return 'Prüfprofil-Hilfsmandant aus dem Snapshot ermittelt'
  })
  await step('US-3.2 Schreibweise ändern -> Marker und Fokus', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const oldName = `Standard-${profileSuffix}`
    const newName = `STANDARD-${profileSuffix}`
    const renameLabel = `Prüfprofil ‚${oldName}‘ umbenennen`
    const createPath = `/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const created = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const headers = {'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      return fetch(${JSON.stringify(createPath)}, {method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(oldName)}}),cache:'no-store'}).then((response) => response.status)
    })()`)
    await require(created === 201, `Profil fuer Umbenennung konnte nicht angelegt werden: ${created}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(renameLabel)})`, 'Umbenennen-Link des eigenen Prüfprofils')
    await click(`document.querySelector('a[aria-label='+CSS.escape(${JSON.stringify(renameLabel)})+']')`, 'Eigenes Prüfprofil umbenennen öffnen')
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name').value === ${JSON.stringify(oldName)} && document.activeElement === document.querySelector('h1')`, 'Umbenennenformular vorbelegt und Seitenfokus')
    await fill('#profile-name', newName)
    const before = profileRenameRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil umbenennen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !![...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(newName)}) && cell.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker an neuer Sortierposition')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('tbody td')].find((cell) => cell.textContent.includes(${JSON.stringify(newName)}))`, 'Fokus auf umbenanntem Prüfprofileintrag')
    await require(profileRenameRequests.length === before + 1, `Umbenennen muss genau ein PUT ergeben, erhielt ${profileRenameRequests.length - before}`)
    await require(!await evaluate(`document.querySelector('[role=alert]')`), 'Sichtbares Ergebnis darf keine zusaetzliche Erfolgsmeldung erhalten')
    await require(await evaluate(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(`Prüfprofil ‚${newName}‘ umbenennen`)})`), 'Neue Schreibweise ist nicht in der Liste verfuegbar')
    return 'Schreibweise geändert, Marker „Umbenannt“, Eintragsfokus und genau ein PUT geprüft'
  })
  await step('US-3.2 Abbrechen', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const currentName = `STANDARD-${profileSuffix}`
    await navigateDirect(`${baseUrl}${listPath}/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Prüfprofil-Umbenennenformular')
    await fill('#profile-name', `Abbruch ${profileSuffix}`)
    await clickText('a', 'Abbrechen', 'Prüfprofilumbenennung abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')`, 'Rückfrage für geänderte Prüfprofileingabe')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Änderungen verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !![...document.querySelectorAll('tbody tr')].find((row) => row.textContent.includes(${JSON.stringify(currentName)}))`, 'Unverändertes Prüfprofil in der Liste')
    return 'Abbruch-Rückfrage bestätigt; ursprünglicher Profilname bleibt bestehen'
  })
  await step('US-3.2 Duplikat', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const currentName = `STANDARD-${profileSuffix}`
    const duplicateName = `Duplikat-${profileSuffix}`
    const createPath = `/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const created = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const headers = {'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      return fetch(${JSON.stringify(createPath)}, {method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(duplicateName)}}),cache:'no-store'}).then((response) => response.status)
    })()`)
    await require(created === 201, `Vergleichsprofil fuer Duplikat konnte nicht angelegt werden: ${created}`)
    await navigateDirect(`${baseUrl}${listPath}/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Formular fuer doppelten Profilnamen')
    await fill('#profile-name', duplicateName)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Prüfprofilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#profile-name')`, 'NAME_TAKEN am Profilnamen und Feldfokus')
    await require(await evaluate(`document.querySelector('#profile-name').value === ${JSON.stringify(duplicateName)}`), 'Eingabe beim Feldfehler nicht erhalten')
    await require(await evaluate(`location.pathname === ${JSON.stringify(`${listPath}/${encodeURIComponent(currentName)}/rename`)}`), 'Konflikt darf Adresse nicht ändern')
    await clickText('a', 'Abbrechen', 'Fehlerformular nach Duplikat verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsrückfrage nach Duplikat')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Fehlgeschlagene Eingabe verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !!document.querySelector('table')`, 'Prüfprofilliste nach Fehlerpfad')
    return 'NAME_TAKEN, Eingabe, Feldfokus und unveränderte Adresse geprüft'
  })
  await step('US-3.1 Duplikat standard gegen Standard', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Formular für doppelten Profilnamen')
    await fill('#profile-name', ' standard ')
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#profile-name')`, 'Exakter Duplikatfehler und Feldfokus')
    await require(await evaluate(`document.querySelector('#profile-name').value === ' standard '`), 'Eingabe beim Feldfehler nicht erhalten')
    return 'NAME_TAKEN am Feld, exakter Text, Eingabe und Fokus erhalten'
  })
  await step('US-3.1 leerer Name und Doppelklick', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    await fill('#profile-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Profilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim() === 'Namen eingeben.' && document.activeElement === document.querySelector('#profile-name')`, 'Pflichtfehler und Feldfokus')
    await fill('#profile-name', `Doppelklick ${profileSuffix}`)
    const createBefore = profileCreateRequests.length
    await send('Network.emulateNetworkConditions', {offline:false,latency:700,downloadThroughput:500000,uploadThroughput:500000,connectionType:'wifi'})
    try { await doubleClick(`document.querySelector('button[type=submit]')`, 'Doppelklick auf Prüfprofil anlegen') }
    finally { await send('Network.emulateNetworkConditions', {offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,connectionType:'wifi'}).catch(() => undefined) }
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].filter((row) => row.textContent.includes(${JSON.stringify(`Doppelklick ${profileSuffix}`)})).length === 1`, 'Genau ein Profil nach Doppelklick')
    await require(profileCreateRequests.length === createBefore + 1, `Doppelklick muss genau einen POST ergeben, erhielt ${profileCreateRequests.length - createBefore}`)
    return 'Pflichtfehler fokussiert; Doppelklick hat genau ein Profil angelegt'
  })
  await step('US-3.1 Verwerfen-Dialog und 320 px', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Formular vor Verwerfen')
    await fill('#profile-name', `Verwerfen ${profileSuffix}`)
    await clickText('a', 'Abbrechen', 'Formularabbruch anfordern')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?') && document.activeElement?.textContent.trim() === 'Weiter bearbeiten'`, 'Verwerfungsdialog und sicherer Fokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === document.querySelector('a.button--secondary') && document.querySelector('#profile-name')?.value === ${JSON.stringify(`Verwerfen ${profileSuffix}`)}`, 'Escape schließt Dialog, Fokus und Eingabe bleiben erhalten')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth === 320 && document.documentElement.scrollWidth <= 320`, 'Profilformular bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await clickText('a', 'Abbrechen', 'Profilformular erneut verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsdialog erneut öffnen')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Eingaben verwerfen bestätigen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && !!document.querySelector('table')`, 'Profiliste nach Verwerfen')
    await clickText('a', 'Zur Mandantenübersicht', 'Zur Mandantenübersicht zurückkehren')
    await waitExpression(`location.pathname === ${JSON.stringify(`/my-clients/${encodeURIComponent(profileHelperClientName)}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(profileHelperClientName)}`, 'Mandantenübersicht des Hilfsmandanten')
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(demoClientName)}/categories/${encodeURIComponent(demoCategoryName)}`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Rückweg zum Zustand nach Löschen mit Abhängigkeit')
    return 'Dialog/Escape, Eingabe und Fokus geprüft; 320 px ohne Seitenscroll; anna zurück auf Kategorie Sanitär in Klinik Nord'
  })
  await step('US-3.1 Administrator ohne Prüfprofile', async () => {
    await logout('anna vor Administratorprüfung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung ohne Prüfprofilrecht')
    loggedIn = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Administrator ohne Fachrecht anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung' && ![...document.querySelectorAll('a')].some((link) => link.textContent.trim() === 'Prüfprofile') && ![...document.querySelectorAll('button,a')].some((item) => item.textContent.trim() === 'Prüfprofil anlegen')`, 'Administrator sieht weder Bereich noch Anlegeaktion')
    await logout('Administrator vor Wiederherstellung des Managerzustands abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'anna zur Wiederherstellung anmelden')
    loggedIn = false
    await fill('#username', 'anna'); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna nach Administratorprüfung anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna wieder angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Abschnittszustand anna auf Sanitärdetail')
    return 'Administrator erhält Keine Berechtigung; Abschnitt endet wieder als anna auf Sanitärdetail in Klinik Nord'
  })
  }
  await step('Doppelter Name', async () => {
    await navigateDirect(`${baseUrl}${demoCategoriesPath}/new`)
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
    await waitExpression(`location.pathname === ${JSON.stringify(demoCategoriesPath)} && !!document.querySelector('table')`, 'Kategorienliste nach Verwerfen')
    await navigateDirect(`${baseUrl}${demoUnitPath}`)
    const removeCheckElement = `button[aria-label=${JSON.stringify(`Prüfmerkmal ‚${demoTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Prüfmerkmal zum Auflösen der Abhängigkeit')
    await click(`document.querySelector(${JSON.stringify(removeCheckElement)})`, 'Prüfmerkmal entfernen öffnen')
    await clickText('dialog[open] button', 'Prüfmerkmal entfernen', 'Prüfmerkmal entfernen bestätigen')
    await waitExpression(`!document.querySelector('.check-elements__list li')`, 'Prüfmerkmal entfernt')
    const removeAssignment = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${demoTypeName}‘ entfernen`)}]`
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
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
  await runProfileSmokeSteps()
  await step('US-3.3 Profil im Hilfsmandanten vorbereiten', async () => {
    const clients = await evaluate(`fetch('/api/my/clients', {cache:'no-store'}).then((response) => response.json())`)
    const helper = clients.clients?.find((client) => client.name.startsWith('Prüfprofile '))
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Prüfprofil-Hilfsmandanten')
    profileHelperClientName = helper.name
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const profilePath = `/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const created = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const response = await fetch(${JSON.stringify(profilePath)}, {method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(profileName)}}),cache:'no-store'})
      const body = await response.json().catch(() => ({}))
      return {status:response.status,code:body.code}
    })()`)
    // Im Volllauf legt runProfileSmokeSteps (US-3.1) das Profil schon an (409), im Teillauf vom Abzug nicht (201): beides gilt als vorhanden.
    await require(created.status === 201 || (created.status === 409 && created.code === 'PROFILE_ALREADY_EXISTS'), `Prüfprofil für US-3.3 konnte nicht angelegt werden: ${created.status} ${created.code ?? ''}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`[...document.querySelectorAll('tbody a')].some((link) => link.textContent.trim() === ${JSON.stringify(profileName)})`, 'Konkreter Prüfprofil-Link nach Vorbereitung')
    return 'Eigenes Prüfprofil im Snapshot-Hilfsmandanten angelegt; manager anna auf der Profilliste'
  })
  // US-3.3 endet wie der Folgeschritt: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  await step('US-3.3 Detailseite über Namenslink', async () => {
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const detailProfileName = profileName
    await navigateDirect(`${baseUrl}${listPath}`)
    const profileLink = `[...document.querySelectorAll('tbody a')].find((link) => link.textContent.trim() === ${JSON.stringify(detailProfileName)})`
    await waitExpression(`!!${profileLink}`, 'Namenslink zum Prüfprofil')
    const detailHref = await evaluate(`${profileLink}?.getAttribute('href')`)
    await clickFirstLine(profileLink, 'Prüfprofildetail über Namenslink öffnen')
    await waitExpression(`location.pathname === ${JSON.stringify(`${listPath}/${encodeURIComponent(detailProfileName)}`)} && document.querySelector('h1')?.textContent.trim() === ${JSON.stringify(`Prüfprofil ‚${detailProfileName}‘`)} && document.activeElement === document.querySelector('h1') && !![...document.querySelectorAll('a')].find((link) => link.textContent.trim() === 'Umbenennen')`, 'Detailüberschrift, konkrete Umbenennen-Aktion und Fokus')
    return 'Namenslink, URL-kodierte Adresse, Detail-h1 und h1-Fokus geprüft'
  })
  await step('US-3.3 Qualitätsmerkmaltyp anlegen', async () => {
    const name = `Krümelfrei ${profileSuffix}`
    await waitExpression(`!!document.querySelector('#quality-element-type-name')`, 'Formular für Qualitätsmerkmaltyp')
    await fill('#quality-element-type-name', name)
    const before = qualityElementTypeCreateRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Qualitätsmerkmaltyp anlegen')
    await waitExpression(`!![...document.querySelectorAll('.quality-element-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(name)}) && item.textContent.includes('Neu angelegt')) && document.activeElement === document.querySelector('#quality-element-type-name') && document.querySelector('#quality-element-type-name').value === ''`, 'Neu angelegter Typ, Marker, leeres Formular und Feldfokus')
    // Seit US-3.5 steht der Zähler im Tab (kein eigener Abschnittstitel mehr, AC1).
    await require(await evaluate(`document.querySelector('#profile-tab-types')?.textContent.trim() === 'Qualitätsmerkmaltypen (1)'`), 'Zähler nennt nicht einen Qualitätsmerkmaltyp')
    await require(qualityElementTypeCreateRequests.length === before + 1, `Anlegen muss genau einen POST ergeben, erhielt ${qualityElementTypeCreateRequests.length - before}`)
    return 'POST einmal; Ergebnis, Neu-Marker, Zähler und leeres fokussiertes Feld geprüft'
  })
  await step('US-3.3 Doppelter Name', async () => {
    const currentPath = await evaluate('location.pathname')
    const name = `KRÜMELFREI ${profileSuffix}`
    await fill('#quality-element-type-name', name)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-name-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#quality-element-type-name')`, 'NAME_TAKEN am Feld und Feldfokus')
    await require(await evaluate(`document.querySelector('#quality-element-type-name').value === ${JSON.stringify(name)}`), 'Eingabe beim Duplikatfehler nicht erhalten')
    await require(await evaluate(`location.pathname === ${JSON.stringify(currentPath)}`), 'Duplikatfehler darf Adresse nicht ändern')
    return '409 NAME_TAKEN am Feld; Eingabe und Fokus erhalten'
  })
  await step('US-3.3 leerer Name', async () => {
    await fill('#quality-element-type-name', '')
    await click(`document.querySelector('button[type=submit]')`, 'Leeren Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-name-error')?.textContent.trim() === 'Namen eingeben.' && document.activeElement === document.querySelector('#quality-element-type-name')`, 'NAME_REQUIRED am Feld und Feldfokus')
    return 'Pflichtfehler am Feld mit Fokus'
  })
  await step('US-3.3 Detailseite bei 320 px', async () => {
    await fill('#quality-element-type-name', '')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth === 320 && document.documentElement.scrollWidth <= 320 && document.querySelector('#quality-element-type-name') && document.querySelector('.quality-element-types__list')`, 'Alle Funktionen bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: Detailseite der Demo-Kategorie')
    return 'Detailformular und Liste bei 320 px ohne Seitenscroll; anna zurück auf Kategorie Sanitär in Klinik Nord'
  })
  // US-3.4 folgt auf US-3.3: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  await step('US-3.4 Typ im Hilfsmandanten vorbereiten', async () => {
    const helper = await evaluate(`fetch('/api/my/clients', {cache:'no-store'}).then((response) => response.json()).then((body) => body.clients?.find((client) => client.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen Hilfsmandanten für US-3.4')
    profileHelperClientName = helper.name
    const profilePath = `/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    const profileReady = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()); const response=await fetch(${JSON.stringify(profilePath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(profileName)}}),cache:'no-store'}); const body=await response.json().catch(()=>({})); return {status:response.status,code:body.code} })()`)
    // US-3.1/3.3 können im Volllauf das Profil bereits angelegt haben.
    await require(profileReady.status === 201 || (profileReady.status === 409 && profileReady.code === 'PROFILE_ALREADY_EXISTS'), `Profil für US-3.4 nicht verfügbar: ${profileReady.status} ${profileReady.code ?? ''}`)
    const typeName = `Krümelfrei ${profileSuffix}`
    const typesPath = `/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}/quality-element-types`
    const typeReady = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()); const response=await fetch(${JSON.stringify(typesPath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(typeName)}}),cache:'no-store'}); const body=await response.json().catch(()=>({})); return {status:response.status,code:body.code} })()`)
    await require(typeReady.status === 201 || (typeReady.status === 409 && typeReady.code === 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'), `Qualitätsmerkmaltyp für US-3.4 nicht verfügbar: ${typeReady.status} ${typeReady.code ?? ''}`)
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}`)
    const renameLabel = `Qualitätsmerkmaltyp ‚${typeName}‘ umbenennen`
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(renameLabel)})`, 'Konkrete Umbenennen-Aktion des Qualitätsmerkmaltyps')
    return 'Hilfsmandant-Profil und eigener Typ vorhanden; anna auf dessen Detailseite'
  })
  await step('US-3.4 Schreibweise ändern -> Marker und Fokus', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}`
    const oldName = `Krümelfrei ${profileSuffix}`
    const newName = `KRÜMELFREI ${profileSuffix}`
    const renameLabel = `Qualitätsmerkmaltyp ‚${oldName}‘ umbenennen`
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`!![...document.querySelectorAll('a')].find((link) => link.getAttribute('aria-label') === ${JSON.stringify(renameLabel)})`, 'Typaktion nach direkter Navigation')
    await click(`document.querySelector('a[aria-label='+CSS.escape(${JSON.stringify(renameLabel)})+']')`, 'Qualitätsmerkmaltyp umbenennen öffnen')
    await waitExpression(`!!document.querySelector('#quality-element-type-rename-name') && document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(oldName)} && document.querySelectorAll('h1').length === 1`, 'Vorausgefülltes Typformular mit einzelner h1')
    await fill('#quality-element-type-rename-name', newName)
    const before = qualityElementTypeRenameRequests.length
    await click(`document.querySelector('button[type=submit]')`, 'Qualitätsmerkmaltyp umbenennen speichern')
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !![...document.querySelectorAll('.quality-element-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(newName)}) && item.textContent.includes('Umbenannt'))`, 'Umbenannt-Marker an Typ in Detailseite')
    await waitExpression(`document.activeElement === [...document.querySelectorAll('.quality-element-types__name')].find((item) => item.textContent.includes(${JSON.stringify(newName)}))`, 'Fokus auf dem umbenannten Typ')
    await require(qualityElementTypeRenameRequests.length === before + 1, `Umbenennen muss genau ein PUT ergeben, erhielt ${qualityElementTypeRenameRequests.length - before}`)
    return 'Schreibweise geändert, Textmarker, Elementfokus und genau ein PUT geprüft'
  })
  await step('US-3.4 Abbrechen', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}`
    const currentName = `KRÜMELFREI ${profileSuffix}`
    await navigateDirect(`${baseUrl}${detailPath}/quality-element-types/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#quality-element-type-rename-name') && document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Typ-Umbenennenformular')
    await fill('#quality-element-type-rename-name', `Abbruch ${profileSuffix}`)
    await clickText('a', 'Abbrechen', 'Qualitätsmerkmaltypumbenennung abbrechen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open]').innerText.includes('Eingaben verwerfen?')`, 'Verwerfungsrückfrage für geänderten Typnamen')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Typänderung verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !![...document.querySelectorAll('.quality-element-types__list li')].find((item) => item.textContent.includes(${JSON.stringify(currentName)}))`, 'Unveränderter Typ auf Detailseite')
    return 'Abbruch bestätigt; vorhandener Name bleibt erhalten'
  })
  await step('US-3.4 Duplikat', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}`
    const currentName = `KRÜMELFREI ${profileSuffix}`
    const duplicateName = `Doppelt ${profileSuffix}`
    const typesPath = `/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}/quality-element-types`
    const created = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()); const response=await fetch(${JSON.stringify(typesPath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(duplicateName)}}),cache:'no-store'}); const body=await response.json().catch(()=>({})); return {status:response.status,code:body.code} })()`)
    await require(created.status === 201 || (created.status === 409 && created.code === 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'), `Duplikatvergleich für US-3.4 nicht verfügbar: ${created.status} ${created.code ?? ''}`)
    await navigateDirect(`${baseUrl}${detailPath}/quality-element-types/${encodeURIComponent(currentName)}/rename`)
    await waitExpression(`!!document.querySelector('#quality-element-type-rename-name') && document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(currentName)}`, 'Konkretes Umbenennenformular für Duplikat')
    await fill('#quality-element-type-rename-name', duplicateName)
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Qualitätsmerkmaltyp absenden')
    await waitExpression(`document.querySelector('#quality-element-type-rename-error')?.textContent.trim() === 'Dieser Name ist bereits vergeben.' && document.activeElement === document.querySelector('#quality-element-type-rename-name')`, 'NAME_TAKEN am Feld und Eingabefokus')
    await require(await evaluate(`document.querySelector('#quality-element-type-rename-name').value === ${JSON.stringify(duplicateName)}`), 'Name beim Duplikatfehler nicht erhalten')
    await clickText('a', 'Abbrechen', 'Fehlerformular schließen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Verwerfungsrückfrage nach Duplikat')
    await clickText('dialog[open] button', 'Eingaben verwerfen', 'Fehlgeschlagene Eingabe verwerfen')
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath)} && !!document.querySelector('.quality-element-types__list')`, 'Rückweg zur Profildetailseite')
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return '409 NAME_TAKEN, Eingabe und Fokus geprüft; anna endet auf Kategorie Sanitär in Klinik Nord'
  })
  // US-3.5 folgt auf US-3.4 und endet wie dessen Folgeschritt: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  await step('US-3.5 Matrix im Hilfsmandanten vorbereiten', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen Hilfsmandanten für US-3.5')
    profileHelperClientName = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const category = `Matrix ${suffix}`
    const checkType = `Sauberkeit ${suffix}`
    const qualityType = `Krümelfrei ${suffix}`
    matrixCategoryName = category
    matrixCheckTypeName = checkType
    matrixQualityTypeName = qualityType
    const base = `/api/clients/${encodeURIComponent(profileHelperClientName)}`
    const profileListPath = `${base}/profiles`
    const profilePath = `${base}/profiles/${encodeURIComponent(profileName)}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const send=async(path,body)=>{const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const value=await response.json().catch(()=>({}));return {status:response.status,code:value.code}}
      const profile=await send(${JSON.stringify(profileListPath)},{name:${JSON.stringify(profileName)}})
      const category=await send(${JSON.stringify(`${base}/categories`)},{name:${JSON.stringify(category)}})
      const type=await send(${JSON.stringify(`${base}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'Stück'})
      const assignment=await send(${JSON.stringify(`${base}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const quality=await send(${JSON.stringify(`${profilePath}/quality-element-types`)},{name:${JSON.stringify(qualityType)}})
      return {profile,category,type,assignment,quality}
    })()`)
    await require(result.profile.status === 201 || (result.profile.status === 409 && result.profile.code === 'PROFILE_ALREADY_EXISTS'), `Prüfprofil für US-3.5 konnte nicht angelegt werden: ${result.profile.status} ${result.profile.code ?? ''}`)
    await require(result.category.status === 201, `Kategorie für Matrix konnte nicht angelegt werden: ${result.category.status} ${result.category.code ?? ''}`)
    await require(result.type.status === 201, `Prüfmerkmaltyp für Matrix konnte nicht angelegt werden: ${result.type.status} ${result.type.code ?? ''}`)
    await require(result.assignment.status === 201, `Zuordnung für Matrix konnte nicht angelegt werden: ${result.assignment.status} ${result.assignment.code ?? ''}`)
    await require(result.quality.status === 201 || (result.quality.status === 409 && result.quality.code === 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'), `Qualitätsmerkmaltyp für Matrix ist nicht verfügbar: ${result.quality.status} ${result.quality.code ?? ''}`)
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}?tab=quality-elements`)
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(`${category}, ${checkType}, ${qualityType}`)})`, 'Konkretes Matrix-Kontrollkästchen nach direkter Navigation')
    return 'Eigene Kategorie, Prüfmerkmaltyp, Zuordnung und Qualitätsmerkmaltyp vorhanden; anna auf Matrix-Tab'
  })
  await step('US-3.5 Tabs und Zähler', async () => {
    await require(await evaluate(`new URLSearchParams(location.search).get('tab')==='quality-elements'`), 'Matrix-Tab steht nicht in der Adresse')
    await require(await evaluate(`document.querySelector('[role=tab][aria-selected=true]')?.textContent.trim().startsWith('Qualitätsmerkmale (')`), 'Matrix-Tab ist nicht ausgewählt oder trägt keinen Zähler')
    await require(await evaluate(`!!document.querySelector('[role=tabpanel][aria-labelledby="profile-tab-elements"]') && ![...document.querySelectorAll('[role=tabpanel][aria-labelledby="profile-tab-elements"] h1,[role=tabpanel][aria-labelledby="profile-tab-elements"] h2')].some(h=>h.textContent.trim()==='Qualitätsmerkmale')`), 'Matrix-Panel ist nicht benannt oder wiederholt den Tabnamen')
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}?tab=quality-elements`)
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')?.startsWith('Matrix '))`, 'Matrix-Tab nach erneutem Laden konkret sichtbar')
    return 'URL stellt den Tab wieder her; Panel ist über aria-labelledby benannt'
  })
  await step('US-3.5 Qualitätsmerkmal setzen: Fokus und POST', async () => {
    const label = `${matrixCategoryName}, ${matrixCheckTypeName}, ${matrixQualityTypeName}`
    const expression = `document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(label)})+']')`
    const before = qualityElementCreateRequests.length
    const countBefore = await evaluate(`fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}/quality-elements`)},{cache:'no-store'}).then(r=>r.json()).then(m=>m.categories.reduce((n,c)=>n+c.rows.reduce((sum,row)=>sum+row.selected.length,0),0))`)
    await click(expression, 'Qualitätsmerkmal setzen')
    await waitExpression(`${expression}?.checked && document.activeElement===${expression} && [...document.querySelectorAll('[role=tab]')].find(t=>t.textContent.startsWith('Qualitätsmerkmale'))?.textContent.trim().endsWith(${JSON.stringify(`(${countBefore + 1})`)})`, 'Gesetzte Zelle, Fokus und aktualisierter Zähler')
    await require(qualityElementCreateRequests.length === before + 1, `Setzen muss genau einen POST ergeben, erhielt ${qualityElementCreateRequests.length - before}`)
    return 'Ein POST; fokussierte Checkbox gesetzt und Zähler aktualisiert'
  })
  await step('US-3.5 Qualitätsmerkmal persistiert nach Neuladen', async () => {
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}?tab=quality-elements`
    const label = `${matrixCategoryName}, ${matrixCheckTypeName}, ${matrixQualityTypeName}`
    await navigateDirect(`${baseUrl}${detailPath}`)
    const expression = `document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(label)})+']')`
    await waitExpression(`${expression}?.checked`, 'Gesetzte Zelle nach Neuladen')
    await evaluate(`${expression}.focus()`)
    await pressKey(' ', 'Space', 32)
    await waitExpression(`!${expression}?.checked && document.activeElement===${expression}`, 'Leertaste entfernt Zelle und Fokus bleibt')
    return 'Neuladen zeigt Persistenz; Leertaste entfernt die Zelle mit Fokus'
  })
  await step('US-3.5 Konflikt 409 aktualisiert Matrix', async () => {
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const qualityType = `Konflikt ${suffix}`
    const category = matrixCategoryName
    const row = matrixCheckTypeName
    const base = `/api/clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}`
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}?tab=quality-elements`
    await navigateDirect(`${baseUrl}${detailPath}`)
    const sessionToken = await evaluate(`fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json()).then(s=>s.csrfToken)`)
    const typePath = `${base}/quality-element-types`
    const typeCreated = await evaluate(`(async()=>{const response=await fetch(${JSON.stringify(typePath)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':${JSON.stringify(sessionToken)}},body:JSON.stringify({name:${JSON.stringify(qualityType)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));return {status:response.status,code:body.code}})()`)
    await require(typeCreated.status === 201, `Konflikt-Typ konnte nicht angelegt werden: ${typeCreated.status} ${typeCreated.code ?? ''}`)
    const label = `${category}, ${row}, ${qualityType}`
    const expression = `document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(label)})+']')`
    await waitExpression(`!!${expression} && !${expression}.checked`, 'Konfliktzelle mit veraltetem UI-Zustand')
    const created = await evaluate(`(async()=>{const response=await fetch(${JSON.stringify(`${base}/quality-elements`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':${JSON.stringify(sessionToken)}},body:JSON.stringify({category:${JSON.stringify(category)},checkElementType:${JSON.stringify(row)},qualityElementType:${JSON.stringify(qualityType)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));return {status:response.status,code:body.code}})()`)
    await require(created.status === 201, `Zelle für Konflikt konnte nicht zwischenzeitlich gesetzt werden: ${created.status} ${created.code ?? ''}`)
    await click(expression, 'Zelle mit zwischenzeitlich gesetztem Eintrag aktivieren')
    await waitExpression(`document.querySelector('[role=alert]')?.textContent.trim()==='Dieses Qualitätsmerkmal war bereits gesetzt. Die Matrix wurde aktualisiert.' && ${expression}?.checked && document.activeElement===${expression}`, '409-Hinweis, Matrix-Neuladen und Fokus')
    return '409 vorab über API erzeugt; UI meldet Konflikt, lädt gesetzt neu und behält Fokus'
  })
  await step('US-3.5 Matrix bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320 && document.documentElement.scrollWidth<=320 && document.querySelectorAll('.quality-matrix__table input[type=checkbox]').length>0 && [...document.querySelectorAll('.quality-matrix__table tbody td')].every(td=>getComputedStyle(td.querySelector('.quality-matrix__mobile-name')).display!=='none')`, 'Matrix-Zeilen als Gruppen bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Sichtbare Zelllabels und Funktionen bei 320 px ohne Seitenscroll; anna zurück auf Kategorie Sanitär'
  })
  // US-3.6 nutzt ausschließlich den E3-Hilfsmandanten. Die angelegten Inhalte bleiben dort bewusst bestehen;
  // bestehende US-3.x-Aufräumschritte am Demo-Mandanten bleiben dadurch unverändert. Endzustand: anna auf Sanitärdetail.
  await step('US-3.6 Löschblockaden durch Prüfprofile', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.6')
    profileHelperClientName = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profile = `Blockade ${suffix}`
    const category = `Löschprobe ${suffix}`
    const checkType = `Merkmal ${suffix}`
    const qualityType = `Sauber ${suffix}`
    const api = `/api/clients/${encodeURIComponent(profileHelperClientName)}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const b=await r.json().catch(()=>({}));return {status:r.status,code:b.code}}
      const ready=(r,code)=>r.status===201||(r.status===409&&r.code===code)
      const profileResult=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profile)}})
      const categoryResult=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(category)}})
      const typeResult=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'Stück'})
      const assignmentResult=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const qualityTypeResult=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(qualityType)}})
      const cellResult=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-elements`)},{category:${JSON.stringify(category)},checkElementType:${JSON.stringify(checkType)},qualityElementType:${JSON.stringify(qualityType)}})
      return {profile:ready(profileResult,'PROFILE_ALREADY_EXISTS'),category:ready(categoryResult,'CATEGORY_ALREADY_EXISTS'),type:ready(typeResult,'CHECK_ELEMENT_TYPE_ALREADY_EXISTS'),assignment:ready(assignmentResult,'CATEGORY_TYPE_ALREADY_EXISTS'),qualityType:ready(qualityTypeResult,'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS'),cell:cellResult.status===201||(cellResult.status===409&&cellResult.code==='QUALITY_ELEMENT_ALREADY_EXISTS'),profileStatus:profileResult,categoryStatus:categoryResult,typeStatus:typeResult,assignmentStatus:assignmentResult,qualityTypeStatus:qualityTypeResult,cellStatus:cellResult}
    })()`)
    await require(result.profile && result.category && result.type && result.assignment && result.qualityType && result.cell,
      `US-3.6-Daten konnten nicht angelegt werden: ${JSON.stringify(result)}`)

    const categoryPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/categories/${encodeURIComponent(category)}`
    const assignmentButton = `button[aria-label=${JSON.stringify(`Zuordnung von ‚${checkType}‘ entfernen`)}]`
    await navigateDirect(`${baseUrl}${categoryPath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(assignmentButton)})`, 'Konkrete Zuordnung für US-3.6')
    await click(`document.querySelector(${JSON.stringify(assignmentButton)})`, 'US-3.6 Zuordnung entfernen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.6 Profilblockade auslösen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(profile)})`, 'Zuordnungsdialog nennt das Prüfprofil')
    await waitExpression(`document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt auf der Zuordnungsaktion')
    const assignmentAlertText = await evaluate(`document.querySelector('.reference-conflict[role=alert]')?.innerText ?? 'kein Alert'`)
    await require(assignmentAlertText.includes('Betroffenes Prüfprofil (1):') && assignmentAlertText.includes('Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.'), `Zuordnungsblockade hat keine lesbare Einleitung oder Handlung: ${assignmentAlertText}`)
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(assignmentButton)})`), 'Zuordnung wurde trotz Prüfprofil gelöscht')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320 && document.documentElement.scrollWidth<=320 && !!document.querySelector('dialog[open] .reference-conflict[role=alert]') && !!document.querySelector('dialog[open] button')`, 'Zuordnungsblockade bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.6 Zuordnungsdialog schließen')

    const categoryButton = `button[aria-label=${JSON.stringify(`Kategorie ‚${category}‘ löschen`)}]`
    await click(`document.querySelector(${JSON.stringify(categoryButton)})`, 'US-3.6 Kategorie löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.6 Kategorieblockade auslösen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('.reference-conflict[role=alert]')?.innerText.includes(${JSON.stringify(profile)})`, 'Kategorie bleibt offen und nennt Prüfprofil')
    await waitExpression(`document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Fokus bleibt auf der Kategorieaktion')
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.6 Kategoriedialog schließen')

    const profileOnlyClientName = `Profilblockade ${suffix}`
    await logout('anna vor US-3.6 Profilmandant abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für Profilmandant')
    loggedIn = false
    await fill('#username','security_admin'); await fill('#password',newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-3.6 Profilmandant als Administrator anlegen')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Profilmandant angemeldet')
    loggedIn = true
    const clientCreated = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};const client=await fetch('/api/clients',{method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(profileOnlyClientName)}}),cache:'no-store'});const body=await client.json().catch(()=>({}));if(client.status!==201)return {status:client.status,code:body.code};const assigned=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(profileOnlyClientName)})+'/managers',{method:'POST',headers,body:JSON.stringify({username:'anna'}),cache:'no-store'});const assignedBody=await assigned.json().catch(()=>({}));return {status:assigned.status,code:assignedBody.code}})()`)
    await require(clientCreated.status === 201, `Profilmandant konnte nicht erstellt/zugeordnet werden: ${clientCreated.status} ${clientCreated.code ?? ''}`)
    await logout('Administrator vor Profilanlage im Profilmandanten abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'anna für Profilanlage anmelden')
    loggedIn = false
    await fill('#username','anna'); await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'anna für Profilanlage anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna für Profilanlage angemeldet')
    loggedIn = true
    const profileOnlyResult = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(profileOnlyClientName)}/profiles`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(`Einzelprofil ${suffix}`)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));return {status:response.status,code:body.code}})()`)
    await require(profileOnlyResult.status === 201, `Profil für Profilmandant konnte nicht angelegt werden: ${profileOnlyResult.status} ${profileOnlyResult.code ?? ''}`)

    await logout('anna vor US-3.6 Mandantenlöschprüfung abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für US-3.6')
    loggedIn = false
    await fill('#username','security_admin'); await fill('#password',newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-3.6 als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für US-3.6 angemeldet')
    loggedIn = true
    const clientPath = `/clients/${encodeURIComponent(profileOnlyClientName)}/rename`
    const clientDelete = `button[aria-label=${JSON.stringify(`Mandant ‚${profileOnlyClientName}‘ mit allen Daten löschen`)}]`
    await navigateDirect(`${baseUrl}${clientPath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(clientDelete)})`, 'Konkrete Mandantenlöschaktion nach Direktnavigation')
    await click(`document.querySelector(${JSON.stringify(clientDelete)})`, 'US-3.6 Mandantenlöschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open] p')?.textContent.includes('Endgültig entfernt werden: 1 Prüfprofil')`, 'US-3.6 Zählung des freigegebenen Hilfsprofils')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.6 Mandant mit Prüfprofil bestätigen')
    await waitExpression(`location.pathname==='/clients'&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(profileOnlyClientName)}))`, 'US-3.6 Hilfsmandant mitsamt Profil entfernt')
    await logout('Administrator nach US-3.6 abmelden')
    await waitExpression(`location.pathname==='/login' && !!document.querySelector('#username')`, 'anna nach US-3.6 anmelden')
    loggedIn = false
    await fill('#username','anna'); await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'anna nach US-3.6 anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna nach US-3.6 angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`!!document.querySelector('h1') && document.querySelector('h1').textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Sanitärdetail')
    return 'Zuordnung und Kategorie durch Profil blockiert; separater Mandant mit Profil in einem Schritt entfernt; anna endet auf Sanitärdetail'
  })
  // US-3.7 folgt auf US-3.6, anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  // Endzustand: anna ist wieder auf der Detailseite Sanitär; Profil, Kategorie, Typen, Zuordnung und Prüfobjekt
  // mit Zufallssuffix bleiben ausschließlich im Hilfsmandanten (sie blockieren dessen Löschung bewusst).
  await step('US-3.7 Notwendige Bewertungen vorbereiten', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.7')
    profileHelperClientName = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profile = `Vorschau ${suffix}`
    const category = `Vorschau ${suffix}`
    const checkType = `Sauberkeit ${suffix}`
    const firstQualityType = `sichtbar sauber ${suffix}`
    const secondQualityType = `geruchsfrei ${suffix}`
    const unit = `WC ${suffix}`
    const secondUnit = `Waschbecken ${suffix}`
    const api = `/api/clients/${encodeURIComponent(profileHelperClientName)}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const value=await response.json().catch(()=>({}));return {status:response.status,code:value.code}}
      const profile=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profile)}})
      const category=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(category)}})
      const type=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'m²'})
      const assignment=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const first=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(firstQualityType)}})
      const second=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(secondQualityType)}})
      const unit=await post(${JSON.stringify(`${api}/units-under-test`)},{name:${JSON.stringify(unit)},category:${JSON.stringify(category)}})
      const secondUnit=await post(${JSON.stringify(`${api}/units-under-test`)},{name:${JSON.stringify(secondUnit)},category:${JSON.stringify(category)}})
      return {profile,category,type,assignment,first,second,unit,secondUnit}
    })()`)
    await require(result.profile.status === 201, `Prüfprofil für US-3.7 konnte nicht angelegt werden: ${result.profile.status} ${result.profile.code ?? ''}`)
    await require(result.category.status === 201 && result.type.status === 201 && result.assignment.status === 201 && result.first.status === 201 && result.second.status === 201 && result.unit.status === 201 && result.secondUnit.status === 201,
      `Eigene Daten für US-3.7 konnten nicht vollständig angelegt werden: ${JSON.stringify(result)}`)
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profile)}`
    await navigateDirect(`${baseUrl}${detailPath}?tab=required-ratings`)
    await waitExpression(`!!document.querySelector('[role=tab][aria-selected=true]') && document.querySelector('[role=tab][aria-selected=true]').textContent.trim()==='Notwendige Bewertungen' && document.querySelector('.required-ratings')?.innerText.includes('Dieses Prüfprofil verlangt noch keine Bewertungen.')`, 'Konkreter Leerzustand des eigenen Prüfprofils')
    await require(await evaluate(`new URLSearchParams(location.search).get('tab')==='required-ratings'`), 'Notwendige Bewertungen stehen nicht in der Adresse')
    await require(await evaluate(`document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(unit)}) && document.querySelector('.required-ratings__uncovered')?.innerText.includes(${JSON.stringify(secondUnit)})`), 'Beide Prüfobjekte ohne Qualitätsmerkmal werden nicht als abgedeckt angezeigt')
    await navigateDirect(`${baseUrl}${detailPath}?tab=quality-elements`)
    const firstLabel = `${category}, ${checkType}, ${firstQualityType}`
    const secondLabel = `${category}, ${checkType}, ${secondQualityType}`
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(firstLabel)}) && !![...document.querySelectorAll('input[type=checkbox]')].find(e=>e.getAttribute('aria-label')===${JSON.stringify(secondLabel)})`, 'Konkrete Zellen der eigenen Matrix nach Direktnavigation')
    await click(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(firstLabel)})+']')`, 'US-3.7 erste Zelle in der Matrix setzen')
    await waitExpression(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(firstLabel)})+']')?.checked`, 'Erste Matrixzelle gesetzt')
    await click(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(secondLabel)})+']')`, 'US-3.7 zweite Zelle in der Matrix setzen')
    await waitExpression(`document.querySelector('input[type=checkbox][aria-label='+CSS.escape(${JSON.stringify(secondLabel)})+']')?.checked`, 'Zweite Matrixzelle gesetzt')
    await click('document.querySelector("#profile-tab-required-ratings")', 'US-3.7 Tab Notwendige Bewertungen öffnen')
    await waitExpression(`new URLSearchParams(location.search).get('tab')==='required-ratings' && document.querySelector('.required-ratings__summary')?.textContent.trim()==='4 notwendige Bewertungen für 2 Prüfobjekte' && document.querySelector('.required-ratings__covered')?.textContent.trim()==='Alle Prüfobjekte sind abgedeckt.'`, 'Tabwechsel lädt alle vier Bewertungen für beide Prüfobjekte und bestätigt Abdeckung')
    await require(await evaluate(`!document.documentElement.scrollWidth || document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Vorschau erzeugt horizontales Seitenscrollen')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320 && document.documentElement.scrollWidth<=320 && document.querySelector('.required-ratings__summary')?.textContent.includes('4 notwendige Bewertungen') && document.querySelectorAll('.required-ratings__group').length===2 && document.querySelector('.required-ratings__group li')?.textContent.includes(${JSON.stringify(secondQualityType)})`, 'Vorschau bei 320 px vollständig und ohne horizontales Scrollen')
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Eigene Vorschau erst leer, danach 4 Bewertungen für zwei Prüfobjekte nach Matrixänderung; URL und 320 px geprüft; eigene Daten bleiben im Hilfsmandanten'
  })
  // US-3.8 folgt auf US-3.7; Ergebniszustand bleibt anna angemeldet auf der Detailseite Sanitär.
  // Eigene Profile und Matrixdaten bleiben im Hilfsmandanten; die zwei Typen erlauben Blockade und Happy Path.
  await step('US-3.8 Qualitätsmerkmaltyp löschen', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.8')
    profileHelperClientName = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profile = `Löschtest ${suffix}`
    const category = `Löschtest ${suffix}`
    const checkType = `Prüfmerkmal ${suffix}`
    const blockedType = `Blockiert ${suffix}`
    const removableType = `Frei ${suffix}`
    const api = `/api/clients/${encodeURIComponent(profileHelperClientName)}`
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const response=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const value=await response.json().catch(()=>({}));return {status:response.status,code:value.code}}
      const profile=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profile)}})
      const category=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(category)}})
      const type=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'m²'})
      const assignment=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5})
      const blocked=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(blockedType)}})
      const removable=await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(removableType)}})
      const matrix=await fetch(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-elements`)},{cache:'no-store'}).then(r=>r.json())
      const sessionAfter=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const cell=await fetch(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-elements`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':sessionAfter.csrfToken},body:JSON.stringify({category:${JSON.stringify(category)},checkElementType:${JSON.stringify(checkType)},qualityElementType:${JSON.stringify(blockedType)}}),cache:'no-store'})
      const body=await cell.json().catch(()=>({}))
      return {profile,category,type,assignment,blocked,removable,cell:{status:cell.status,code:body.code},matrix}
    })()`)
    await require(result.profile.status === 201, `Prüfprofil für US-3.8 konnte nicht angelegt werden: ${result.profile.status} ${result.profile.code ?? ''}`)
    await require(result.category.status === 201 && result.type.status === 201 && result.assignment.status === 201 && result.blocked.status === 201 && result.removable.status === 201 && result.cell.status === 201,
      `Eigene Daten für US-3.8 konnten nicht vollständig angelegt werden: ${JSON.stringify(result)}`)
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profile)}`
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`document.querySelectorAll('.quality-element-types__list li').length===2`, 'Beide eigenen Qualitätsmerkmaltypen nach Direktnavigation')
    const initialTypeCount = await evaluate(`Number(document.querySelector('[role=tab][aria-selected=true]')?.textContent.match(/[0-9]+/)?.[0])`)
    const blockedAction = `button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${blockedType}‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(blockedAction)})`, 'Konkrete Blockadeaktion nach Direktnavigation')
    await click(`document.querySelector(${JSON.stringify(blockedAction)})`, 'US-3.8 Blockadedialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement===document.querySelector('dialog[open] button:not(.button--danger)')`, 'Sicherer Dialogfokus auf Abbrechen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.8 blockiertes Löschen bestätigen')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.innerText.includes(${JSON.stringify(`${category} / ${checkType}`)}) && document.activeElement===document.querySelector('dialog[open] button.button--danger')`, 'Blockade nennt Kategorie / Prüfmerkmaltyp und fokussiert die Aktion')
    await require(await evaluate(`!!document.querySelector(${JSON.stringify(blockedAction)})`), 'Blockiertes Löschen hat den Typ aus der Liste entfernt')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    await require(await evaluate(`innerWidth===320 && document.documentElement.scrollWidth<=320 && !!document.querySelector('dialog[open] [role=alert]')`), 'US-3.8 Blockadedialog bei 320 px vollständig und ohne horizontales Scrollen')
    await restoreWindowViewport()
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.8 Blockadedialog schließen')
    const freeAction = `button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${removableType}‘ löschen`)}]`
    await click(`document.querySelector(${JSON.stringify(freeAction)})`, 'US-3.8 Dialog für unbenutzten Typ öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.8 unbenutzten Typ löschen')
    await waitExpression(`!document.querySelector(${JSON.stringify(freeAction)}) && Number(document.querySelector('[role=tab][aria-selected=true]')?.textContent.match(/[0-9]+/)?.[0])===${initialTypeCount - 1}`, 'Erfolgreiches Löschen aktualisiert den Zähler')
    await require(await evaluate(`document.activeElement===document.querySelector('.profile-detail h1')`), `Fokus nach erfolgreichem Löschen liegt auf ${await evaluate(`document.activeElement?.tagName+' '+document.activeElement?.className+' '+document.activeElement?.textContent`)}, erwartet wird die h1`)
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Blockade durch gesetztes Qualitätsmerkmal belegt; unbenutzter Typ gelöscht, Zähler und h1-Fokus geprüft; anna endet auf Sanitärdetail; Hilfsdaten bleiben im Hilfsmandanten'
  })
  // US-3.9 endet wie der Folgeschritt: anna ist auf der Detailseite Sanitär in Klinik Nord angemeldet.
  // Alle US-3.9-Profile und die eigens angelegte Kategorie/Prüfmerkmaltyp-Zuordnung werden entfernt.
  await step('US-3.9 Prüfprofil löschen', async () => {
    const helper = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.find(c=>c.name.startsWith('Prüfprofile ')))`)
    await require(Boolean(helper), 'Der Snapshot enthält keinen zugeordneten Hilfsmandanten für US-3.9')
    profileHelperClientName = helper.name
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const profileName = `Kaskade ${suffix}`
    const categoryName = `Löschprofil ${suffix}`
    const checkTypeName = `Oberfläche ${suffix}`
    const qualityTypeName = `Sauber ${suffix}`
    const api = `/api/clients/${encodeURIComponent(profileHelperClientName)}`
    const profilePath = `${api}/profiles/${encodeURIComponent(profileName)}`
    const detailPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(profileName)}`
    const created = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const b=await r.json().catch(()=>({}));return {status:r.status,code:b.code}}
      const profile=await post(${JSON.stringify(`${api}/profiles`)},{name:${JSON.stringify(profileName)}})
      const category=await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(categoryName)}})
      const type=await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkTypeName)},unit:'Stück'})
      const assignment=await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(categoryName)}/check-element-types`)},{checkElementType:${JSON.stringify(checkTypeName)},importance:5})
      const qualityType=await post(${JSON.stringify(`${profilePath}/quality-element-types`)},{name:${JSON.stringify(qualityTypeName)}})
      const cell=await post(${JSON.stringify(`${profilePath}/quality-elements`)},{category:${JSON.stringify(categoryName)},checkElementType:${JSON.stringify(checkTypeName)},qualityElementType:${JSON.stringify(qualityTypeName)}})
      return {profile,category,type,assignment,qualityType,cell}
    })()`)
    await require(created.profile.status === 201 && created.category.status === 201 && created.type.status === 201
      && created.assignment.status === 201 && created.qualityType.status === 201 && created.cell.status === 201,
      `Eigene Löschdaten konnten nicht vollständig angelegt werden: ${JSON.stringify(created)}`)

    await navigateDirect(`${baseUrl}${detailPath}`)
    const trigger = `button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)}) && document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (1)' && document.querySelector('#profile-tab-elements')?.textContent.trim()==='Qualitätsmerkmale (1)'`, 'Konkrete Detailaktion und geladene Anzahlen nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride', {width:320,height:800,deviceScaleFactor:1,mobile:true})
    try {
      await click(`document.querySelector(${JSON.stringify(trigger)})`, 'US-3.9 Löschdialog bei 320 px öffnen')
      await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim()===${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen?`)} && document.activeElement?.textContent.trim()==='Abbrechen'`, 'Dialog benennt das eigene Profil und startet sicher bei Abbrechen')
      await require(await evaluate(`document.querySelector('dialog[open] p')?.textContent.includes('sein 1 Qualitätsmerkmal') && document.querySelector('dialog[open] p')?.textContent.includes('sein 1 Qualitätsmerkmaltyp')`), 'Dialog benennt die geladenen Anzahlen nicht singular')
      await require(await evaluate(`innerWidth===320 && document.documentElement.scrollWidth<=320 && [...document.querySelectorAll('dialog[open] button')].filter(b=>!b.disabled).length===2`), 'Dialog oder Aktionen bei 320 px nicht erreichbar')
      const beforeCancel = profileDeleteRequests.length
      await pressEscape()
      await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement===document.querySelector(${JSON.stringify(trigger)})`, 'Escape schließt und gibt Fokus an Auslöser zurück')
      await require(profileDeleteRequests.length === beforeCancel, 'Abbrechen oder Escape hat DELETE gesendet')
    } finally { await restoreWindowViewport() }

    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'US-3.9 Bestätigungsdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim()==='Abbrechen'`, 'Dialog sicher erneut geöffnet')
    const beforeDelete = profileDeleteRequests.length
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.9 Prüfprofil löschen (Doppelklick)')
    const listPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles`
    await waitExpression(`location.pathname===${JSON.stringify(listPath)} && !!document.querySelector('table') && !document.querySelector('dialog[open]')`, 'Prüfprofilliste nach ersetzendem Löschen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Profillöschung auf Listen-h1')
    await waitExpression(`![...document.querySelectorAll('tbody a')].some(a=>a.textContent.trim()===${JSON.stringify(profileName)})`, 'Gelöschtes Profil fehlt in aktualisierter Liste')
    await require(profileDeleteRequests.length === beforeDelete + 1 && profileDeleteRequests.at(-1)?.status === 204,
      `Erwartet genau ein Profil-DELETE mit 204, erhielt ${profileDeleteRequests.length - beforeDelete} / ${profileDeleteRequests.at(-1)?.status}`)
    await require(await evaluate(`!document.querySelector('[role=alert]') && !document.body.innerText.includes('gelöscht')`), 'Erfolgsmeldung nach Listenwechsel')

    const recreated = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};const response=await fetch(${JSON.stringify(`${api}/profiles`)},{method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(profileName)}}),cache:'no-store'});const body=await response.json().catch(()=>({}));const types=await fetch(${JSON.stringify(`${profilePath}/quality-element-types`)},{cache:'no-store'});const typeBody=await types.json().catch(()=>({}));return {status:response.status,code:body.code,typeCount:typeBody.qualityElementTypes?.length}})()`)
    await require(recreated.status === 201 && recreated.typeCount === 0,
      `Gleichnamiges neues Profil nicht ohne Qualitätsmerkmaltypen angelegt: ${JSON.stringify(recreated)}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`!![...document.querySelectorAll('tbody a')].find(a=>a.textContent.trim()===${JSON.stringify(profileName)})`, 'Neuer Profilname erscheint wieder in der Profilliste')
    const recreatedCleanup = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());return fetch(${JSON.stringify(profilePath)},{method:'DELETE',headers:{'X-CSRF-Token':session.csrfToken},cache:'no-store'}).then(r=>r.status)})()`)
    await require(recreatedCleanup === 204, `Gleichnamiges Profil zur Bereinigung konnte nicht gelöscht werden: ${recreatedCleanup}`)
    const cleanup = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'X-CSRF-Token':session.csrfToken};const category=await fetch(${JSON.stringify(`${api}/categories/${encodeURIComponent(categoryName)}`)},{method:'DELETE',headers,cache:'no-store'});const type=await fetch(${JSON.stringify(`${api}/check-element-types/${encodeURIComponent(checkTypeName)}`)},{method:'DELETE',headers,cache:'no-store'});return {category:category.status,type:type.status}})()`)
    await require(cleanup.category === 204 && cleanup.type === 204, `Eigene Hilfsdaten nicht vollständig bereinigt: ${JSON.stringify(cleanup)}`)

    const staleProfile = `Nichtmehr ${suffix}`
    const stalePath = `${api}/profiles/${encodeURIComponent(staleProfile)}`
    const staleCreated = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${api}/profiles`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(staleProfile)}}),cache:'no-store'});return response.status})()`)
    await require(staleCreated === 201, `Profil für 404-Gegenprobe konnte nicht angelegt werden: ${staleCreated}`)
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(profileHelperClientName)}/profiles/${encodeURIComponent(staleProfile)}`)
    const staleTrigger = `button[aria-label=${JSON.stringify(`Prüfprofil ‚${staleProfile}‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(staleTrigger)})`, 'Konkrete Profilaktion für zwischenzeitliches Löschen')
    const removedElsewhere = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());return fetch(${JSON.stringify(stalePath)},{method:'DELETE',headers:{'X-CSRF-Token':session.csrfToken},cache:'no-store'}).then(r=>r.status)})()`)
    await require(removedElsewhere === 204, `Profil für 404-Fall wurde nicht vorab gelöscht: ${removedElsewhere}`)
    await click(`document.querySelector(${JSON.stringify(staleTrigger)})`, 'US-3.9 zwischenzeitlich gelöschtes Profil öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-3.9 404 im Löschdialog auslösen')
    await waitExpression(`!!document.querySelector('dialog[open] [role=alert]') && document.querySelector('dialog[open] [role=alert]').textContent.trim()==='Dieses Prüfprofil existiert nicht mehr.' && !!document.querySelector('dialog[open]')`, '404 hält den Dialog mit verständlicher Meldung offen')
    await clickText('dialog[open] button', 'Abbrechen', 'US-3.9 404-Dialog schließen')
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Dieses Prüfprofil existiert nicht mehr.' && !![...document.querySelectorAll('a')].find(a=>a.textContent.trim()==='Zurück zu den Prüfprofilen')`, 'Schließen des 404-Dialogs lädt den Zustand mit Listenrückweg')
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.includes(${JSON.stringify(demoCategoryName)})`, 'Folgezustand: anna auf Detailseite Sanitär in Klinik Nord')
    return 'Ein DELETE 204 bei Doppelklick; Zahlen, Abbruch/Escape, h1-Fokus und 404-Neuladen geprüft; Name wiederverwendbar, Hilfsdaten bereinigt; anna zurück auf Sanitärdetail'
  })
  // US-3.10 ist eine zusammenhängende Reise in Klinik Nord. Die E2-Daten Sanitär,
  // Sauberkeit, WC und anna werden erweitert statt dupliziert. Seed-Teilläufe laufen
  // ab dem Abzug mit --only "US-3.10" und --login anna; sie brauchen keine E2-Schritte.
  await step('US-3.10 Prüfprofil und Qualitätsmerkmaltypen anlegen', async () => {
    const reset = await evaluate(`(async()=>{
      const base='/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)});const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'X-CSRF-Token':s.csrfToken}
      const get=async(path)=>fetch(path,{cache:'no-store'}).then(async r=>({ok:r.ok,body:await r.json().catch(()=>({}))}))
      const del=async(path)=>fetch(path,{method:'DELETE',headers,cache:'no-store'}).then(r=>r.status)
      const profiles=await get(base+'/profiles');for(const p of profiles.body.profiles??[])await del(base+'/profiles/'+encodeURIComponent(p.name))
      const units=await get(base+'/units-under-test');for(const u of units.body.unitsUnderTest??[]){const d=await get(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements');for(const e of d.body.checkElements??[])await del(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements/'+encodeURIComponent(e.checkElementType));await del(base+'/units-under-test/'+encodeURIComponent(u.name))}
      const categories=await get(base+'/categories');for(const c of categories.body.categories??[]){const d=await get(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types');for(const t of d.body.checkElementTypes??[])await del(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types/'+encodeURIComponent(t.name));if(c.name!=='Sanitär')await del(base+'/categories/'+encodeURIComponent(c.name))}
      const types=await get(base+'/check-element-types');for(const t of types.body.checkElementTypes??[])if(t.name!=='Sauberkeit')await del(base+'/check-element-types/'+encodeURIComponent(t.name))
      return true
    })()`)
    await require(reset, 'Vorherige US-3.10-Demodaten konnten nicht zurückgesetzt werden')
    await navigateDirect(`${baseUrl}${demoProfileListPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name') && document.querySelector('#profile-name-hint')?.textContent.includes('Prüfschema von ‚Klinik Nord‘')`, 'Profilformular zeigt den Prüfschemahinweis')
    await require(await evaluate(`!document.querySelector('select') && ![...document.querySelectorAll('input')].some((input)=>input.name.toLowerCase().includes('schema'))`), 'Prüfprofilformular darf kein Schemafeld enthalten')
    await fill('#profile-name', demoProfileName)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfprofil Standard anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(demoProfileListPath)} && [...document.querySelectorAll('tbody a')].some((link)=>link.textContent.trim()===${JSON.stringify(demoProfileName)})`, 'Standard erscheint in der Prüfprofilliste')
    await click(` [...document.querySelectorAll('tbody a')].find((link)=>link.textContent.trim()===${JSON.stringify(demoProfileName)})`, 'Prüfprofil Standard öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(demoProfilePath)} && !!document.querySelector('#quality-element-type-name')`, 'Qualitätsmerkmaltypenformular von Standard')
    for (const name of [demoVisibleQualityName, demoSmellQualityName]) {
      const exists = await evaluate(`[...document.querySelectorAll('.quality-element-types__list li')].some((item)=>item.textContent.includes(${JSON.stringify(name)}))`)
      if (!exists) {
        await fill('#quality-element-type-name', name)
        await click(`document.querySelector('#profile-panel-types button[type=submit]')`, `${name} anlegen`)
        await waitExpression(`[...document.querySelectorAll('.quality-element-types__list li')].some((item)=>item.textContent.includes(${JSON.stringify(name)}))`, `${name} ist im Profil sichtbar`)
      }
    }
    return 'Standard und beide Qualitätsmerkmaltypen in Klinik Nord angelegt; E2-Schema wird wiederverwendet'
  })
  await step('US-3.10 Qualitätsmerkmaltypen im Standardprofil', async () => {
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`document.querySelector('#profile-tab-types')?.textContent.trim()==='Qualitätsmerkmaltypen (2)' && document.querySelectorAll('.quality-element-types__list li').length===2`, 'Standard zeigt beide Qualitätsmerkmaltypen')
    await require(await evaluate(`['sichtbar sauber','geruchsfrei'].every(name=>[...document.querySelectorAll('.quality-element-types__list li')].some(item=>item.textContent.includes(name)))`), 'Im Standardprofil fehlt ein erwarteter Qualitätsmerkmaltyp')
    return 'Standarddetail zeigt sichtbar sauber und geruchsfrei; Zähler 2'
  })
  await step('US-3.10 Kategorien, Zuordnungen und Prüfobjekte anlegen', async () => {
    const result = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const b=await r.json().catch(()=>({}));return {status:r.status,code:b.code}}
      const base='/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})
      const ensure=async(path,body,code)=>{const r=await post(path,body);return r.status===201||(r.status===409&&r.code===code)}
      const flur=await ensure(base+'/categories',{name:${JSON.stringify(demoFlurCategoryName)}},'CATEGORY_ALREADY_EXISTS')
      const geruch=await ensure(base+'/check-element-types',{name:${JSON.stringify(demoGeruchTypeName)},unit:'Stück'},'CHECK_ELEMENT_TYPE_ALREADY_EXISTS')
      const fenster=await ensure(base+'/check-element-types',{name:${JSON.stringify(demoFensterTypeName)},unit:'m²'},'CHECK_ELEMENT_TYPE_ALREADY_EXISTS')
      const sanitaryGeruch=await ensure(base+'/categories/${encodeURIComponent(demoCategoryName)}/check-element-types',{checkElementType:${JSON.stringify(demoGeruchTypeName)},importance:3},'CATEGORY_TYPE_ALREADY_EXISTS')
      const sanitaryClean=await ensure(base+'/categories/${encodeURIComponent(demoCategoryName)}/check-element-types',{checkElementType:${JSON.stringify(demoTypeName)},importance:5},'CATEGORY_TYPE_ALREADY_EXISTS')
      const flurClean=await ensure(base+'/categories/${encodeURIComponent(demoFlurCategoryName)}/check-element-types',{checkElementType:${JSON.stringify(demoTypeName)},importance:5},'CATEGORY_TYPE_ALREADY_EXISTS')
      const units=[]
      for(const [name,category] of [['WC 1','Sanitär'],['WC 2','Sanitär'],['Flur EG','Flur']]) {
        units.push(await ensure(base+'/units-under-test',{name,category},'UNIT_UNDER_TEST_ALREADY_EXISTS'))
      }
      const checkElement=await ensure(base+'/units-under-test/'+encodeURIComponent('WC 1')+'/check-elements',{checkElementType:'Sauberkeit',defaultQuantity:5},'CHECK_ELEMENT_ALREADY_EXISTS')
      const qualityA=await ensure(${JSON.stringify(demoProfileApiPath)}+'/quality-element-types',{name:${JSON.stringify(demoVisibleQualityName)}},'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS')
      const qualityB=await ensure(${JSON.stringify(demoProfileApiPath)}+'/quality-element-types',{name:${JSON.stringify(demoSmellQualityName)}},'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS')
      return {flur,geruch,fenster,sanitaryGeruch,sanitaryClean,flurClean,units,checkElement,qualityA,qualityB}
    })()`)
    await require(result.flur&&result.geruch&&result.fenster&&result.sanitaryGeruch&&result.sanitaryClean&&result.flurClean&&result.units.every(Boolean)&&result.checkElement&&result.qualityA&&result.qualityB, `Schemaerweiterung fehlgeschlagen: ${JSON.stringify(result)}`)
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand: Prüfprofildetail')
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=quality-elements`)
    const firstCell = `${demoCategoryName}, ${demoTypeName}, ${demoVisibleQualityName}`
    await waitExpression(`!![...document.querySelectorAll('input[type=checkbox]')].find((input)=>input.getAttribute('aria-label')===${JSON.stringify(firstCell)})`, 'Konkrete Zelle der Profilmatrix sichtbar')
    await require(await evaluate(`!!document.querySelector('#profile-tab-required-ratings') && document.querySelectorAll('.quality-matrix__category').length>=2`), 'Matrix muss die Kategorien als Gruppen zeigen')
    return 'Sanitär, Flur, Prüfobjekte, Zuordnungen und Prüfmerkmal Standardmenge 5 angelegt'
  })
  await step('US-3.10 Haken setzen und Vorschau: 5', async () => {
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=quality-elements`)
    const cells = [
      `${demoCategoryName}, ${demoTypeName}, ${demoVisibleQualityName}`,
      `${demoCategoryName}, ${demoGeruchTypeName}, ${demoSmellQualityName}`,
      `${demoFlurCategoryName}, ${demoTypeName}, ${demoVisibleQualityName}`,
    ]
    for (const label of cells) {
      const selector = `input[type=checkbox][aria-label=${JSON.stringify(label)}]`
      await waitExpression(`!!document.querySelector(${JSON.stringify(selector)})`, `Matrixzelle ${label}`)
      if (!await evaluate(`document.querySelector(${JSON.stringify(selector)}).checked`)) await click(`document.querySelector(${JSON.stringify(selector)})`, `Matrixhaken ${label} setzen`)
      await waitExpression(`document.querySelector(${JSON.stringify(selector)}).checked`, `Matrixhaken ${label} gespeichert`)
    }
    await click(`document.querySelector('#profile-tab-required-ratings')`, 'Notwendige Bewertungen anzeigen')
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='5 notwendige Bewertungen für 3 Prüfobjekte'`, 'Vorschau enthält fünf notwendige Bewertungen')
    await require(await evaluate(`JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map(e=>e.textContent.trim()))===JSON.stringify(['Flur EG','WC 1','WC 2'])`), 'Prüfobjektgruppen sind nicht alphabetisch sortiert')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelector('.required-ratings__summary')?.textContent.includes('5 notwendige Bewertungen')`, 'Vorschau bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    return 'Drei Matrixhaken persistent; Vorschau 5, alphabetische Gruppen und 320-px-Layout geprüft'
  })
  await step('US-3.10 Matrixhaken bleiben nach Neuladen erhalten', async () => {
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=quality-elements`)
    const labels = [
      `${demoCategoryName}, ${demoTypeName}, ${demoVisibleQualityName}`,
      `${demoCategoryName}, ${demoGeruchTypeName}, ${demoSmellQualityName}`,
      `${demoFlurCategoryName}, ${demoTypeName}, ${demoVisibleQualityName}`,
    ]
    await waitExpression(`(${JSON.stringify(labels)}).every(label=>[...document.querySelectorAll('input[type=checkbox]')].some(input=>input.getAttribute('aria-label')===label&&input.checked))`, 'Alle drei Matrixhaken nach erneutem Laden sind gesetzt')
    return 'Alle drei Zuordnungen bleiben nach erneuter Navigation ausgewählt'
  })
  await step('US-3.10 Abnahmefall 5, 7, 10', async () => {
    const created = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/units-under-test',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:'WC 3',category:'Sanitär'}),cache:'no-store'});return r.status})()`)
    await require(created===201, `WC 3 konnte nicht angelegt werden: ${created}`)
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=required-ratings`)
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='7 notwendige Bewertungen für 4 Prüfobjekte'`, 'WC 3 erhöht die Vorschau auf sieben Bewertungen')
    const assigned = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/categories/${encodeURIComponent(demoCategoryName)}/check-element-types',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({checkElementType:${JSON.stringify(demoFensterTypeName)},importance:2}),cache:'no-store'});return r.status})()`)
    await require(assigned===201, `Zuordnung Fenster konnte nicht angelegt werden: ${assigned}`)
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=required-ratings`)
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='7 notwendige Bewertungen für 4 Prüfobjekte'`, 'Unmarkierte Fensterzuordnung lässt die Vorschau bei sieben')
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=quality-elements`)
    const fensterCell = `${demoCategoryName}, ${demoFensterTypeName}, ${demoSmellQualityName}`
    const fensterSelector = `input[type=checkbox][aria-label=${JSON.stringify(fensterCell)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(fensterSelector)})`, 'Fenster-Matrixzelle sichtbar')
    await click(`document.querySelector(${JSON.stringify(fensterSelector)})`, 'Fenster / geruchsfrei auswählen')
    await waitExpression(`document.querySelector(${JSON.stringify(fensterSelector)}).checked`, 'Fenster-Qualitätsmerkmal gespeichert')
    await click(`document.querySelector('#profile-tab-required-ratings')`, 'Vorschau nach Fensterzuordnung öffnen')
    await waitExpression(`document.querySelector('.required-ratings__summary')?.textContent.trim()==='10 notwendige Bewertungen für 4 Prüfobjekte'`, 'Fenster erhöht die Vorschau auf zehn Bewertungen')
    await require(await evaluate(`JSON.stringify([...document.querySelectorAll('.required-ratings__group h2')].map(e=>e.textContent.trim()))===JSON.stringify(['Flur EG','WC 1','WC 2','WC 3'])`), 'Abnahmefallgruppen sind nicht alphabetisch sortiert')
    return 'WC 3: 7; Fensterzuordnung ohne Haken: 7; nach Haken: 10'
  })
  await step('US-3.10 Nicht abgedeckte Prüfobjekte', async () => {
    const created = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const category=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/categories',{method:'POST',headers,body:JSON.stringify({name:'Büro'}),cache:'no-store'});const c=category.status===201||(category.status===409);if(!c)return false;const unit=await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(demoClientName)})+'/units-under-test',{method:'POST',headers,body:JSON.stringify({name:'Büro 1',category:'Büro'}),cache:'no-store'});return unit.status===201||(unit.status===409)})()`)
    await require(created, 'Kategorie Büro oder Prüfobjekt Büro 1 konnte nicht angelegt werden')
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=required-ratings`)
    await waitExpression(`document.querySelector('.required-ratings__uncovered')?.innerText.includes('Büro 1') && document.querySelector('.required-ratings__uncovered')?.innerText.includes('Kategorie: Büro')`, 'Büro 1 ohne Qualitätsmerkmal bleibt als nicht abgedeckt sichtbar')
    await navigateDirect(`${baseUrl}${demoManagerClientPath}/units-under-test/${encodeURIComponent('WC 1')}`)
    await waitExpression(`location.pathname===${JSON.stringify(`${demoUnitsPath}/${encodeURIComponent('WC 1')}`)}&&!![...document.querySelectorAll('.check-elements__list li')].find(item=>item.textContent.includes('Standardmenge 5')&&item.textContent.includes('Stück'))`, 'Standardmenge und Einheit erscheinen am Prüfmerkmal')
    return 'Büro 1 nicht abgedeckt; Prüfmerkmal zeigt Standardmenge 5 und Einheit Stück'
  })
  await step('US-3.10 Doppelter Name', async () => {
    await navigateDirect(`${baseUrl}${demoProfileListPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'Prüfprofilformular für Duplikat')
    await fill('#profile-name','standard')
    await click(`document.querySelector('button[type=submit]')`, 'Doppelten Prüfprofilnamen absenden')
    await waitExpression(`document.querySelector('#profile-name-error')?.textContent.trim()==='Dieser Name ist bereits vergeben.'&&document.activeElement===document.querySelector('#profile-name')`, 'Prüfprofil NAME_TAKEN am Feld mit Fokus')
    await require(await evaluate(`document.querySelector('#profile-name').value==='standard'`), 'Doppelter Profilname blieb nicht im Eingabefeld')
    return 'Feldfehler, Feldfokus und Eingabe „standard“ bleiben erhalten'
  })
  await step('US-3.10 Zuordnung entfernen: blockiert', async () => {
    await clickText('a','Abbrechen','Duplikatformular verlassen')
    await waitExpression(`!!document.querySelector('dialog[open]')`,'Verwerfungsdialog für doppeltes Profil')
    await clickText('dialog[open] button','Eingaben verwerfen','Doppelten Profilnamen verwerfen')
    await waitExpression(`location.pathname===${JSON.stringify(demoProfileListPath)}&&!!document.querySelector('table')`,'Prüfprofilliste nach Duplikat')
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    const trigger=`button[aria-label=${JSON.stringify(`Zuordnung von ‚${demoTypeName}‘ entfernen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`,'Sauberkeit-Zuordnung für Profilblockade')
    const before=categoryTypeDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'Sauberkeit-Zuordnung entfernen öffnen')
    await doubleClick(`document.querySelector('dialog[open] button.button--danger')`,'Zuordnung trotz Standard-Profil entfernen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('.reference-conflict[role=alert]')?.innerText.includes('Standard')`,'Blockadedialog bleibt offen und nennt Standard')
    await waitExpression(`document.activeElement===document.querySelector('dialog[open] button.button--danger')`,'Fokus bleibt im Blockadedialog')
    await require(categoryTypeDeleteRequests.length===before+1,`Doppelklick muss ein DELETE ergeben, erhielt ${categoryTypeDeleteRequests.length-before}`)
    await clickText('dialog[open] button','Abbrechen','Blockierte Zuordnung schließen')
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand nach Zuordnungsblockade')
    return 'Standard genannt, Dialog/Fokus erhalten; Doppelklick ergab genau ein DELETE'
  })
  await step('US-3.10 Kategorie löschen: blockiert', async () => {
    const trigger=`button[aria-label=${JSON.stringify(`Kategorie ‚${demoCategoryName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${demoCategoryPath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`,'Sanitär-Löschaktion auf der Detailseite')
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'Sanitär löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`,'Sanitär mit Standard-Profil löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('.reference-conflict[role=alert]')?.innerText.includes('Standard')`,'Kategoriedialog bleibt offen und nennt Standard')
    await clickText('dialog[open] button','Abbrechen','Blockiertes Sanitär-Löschen schließen')
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand nach Kategorieblockade')
    return 'Sanitär kann wegen Standard nicht gelöscht werden; Meldung bleibt im Dialog'
  })
  await step('US-3.10 Sanitär bleibt nach Löschblockade bestehen', async () => {
    await navigateDirect(`${baseUrl}${demoCategoriesPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(demoCategoriesPath)} && [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes('Sanitär'))`, 'Sanitär steht nach abgebrochenem Löschversuch weiter in der Liste')
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`, 'Folgezustand: anna auf Standarddetail')
    return 'Sanitär bleibt nach der gelöschten Blockademeldung erhalten'
  })
  await step('US-3.10 Qualitätsmerkmaltyp löschen: blockiert', async () => {
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    const trigger=`button[aria-label=${JSON.stringify(`Qualitätsmerkmaltyp ‚${demoVisibleQualityName}‘ löschen`)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`,'Löschaktion für sichtbar sauber')
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'sichtbar sauber löschen öffnen')
    await click(`document.querySelector('dialog[open] button.button--danger')`,'Verwendeten Qualitätsmerkmaltyp löschen')
    await waitExpression(`document.querySelector('dialog[open] [role=alert]')?.innerText.includes('Sanitär / Sauberkeit')&&document.querySelector('dialog[open] [role=alert]')?.innerText.includes('Flur / Sauberkeit')`,'Typblockade nennt beide Kategorie-Prüfmerkmal-Beziehungen')
    await clickText('dialog[open] button','Abbrechen','Blockiertes Qualitätsmerkmaltyp-Löschen schließen')
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand nach Typblockade')
    return 'Blockade nennt Sanitär / Sauberkeit und Flur / Sauberkeit'
  })
  await step('US-3.10 Haken per Tastatur', async () => {
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=quality-elements`)
    const label=`${demoCategoryName}, ${demoFensterTypeName}, ${demoSmellQualityName}`
    const selector=`input[type=checkbox][aria-label=${JSON.stringify(label)}]`
    await waitExpression(`!!document.querySelector(${JSON.stringify(selector)})&&document.querySelector(${JSON.stringify(selector)}).checked`,'Fensterhaken nach Neuladen erhalten')
    await evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`)
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(selector)})`,'Tastaturfokus auf Fenster-Matrixzelle')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`!document.querySelector(${JSON.stringify(selector)}).checked`,'Leertaste entfernt Matrixhaken')
    await waitExpression(`document.activeElement===document.querySelector(${JSON.stringify(selector)})`,'Fokus nach Haken entfernen bleibt auf Kästchen')
    await pressKey(' ', 'Space', 32)
    await waitExpression(`document.querySelector(${JSON.stringify(selector)}).checked`,'Leertaste setzt Matrixhaken erneut')
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=quality-elements`)
    await waitExpression(`document.querySelector(${JSON.stringify(selector)})?.checked`,'Tastaturhaken bleibt nach Neuladen erhalten')
    return 'Fokus, Leertaste aus/an und Persistenz nach Neuladen geprüft'
  })
  await step('US-3.10 Prüfprofile bei 320 px', async () => {
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')&&!!document.querySelector('.profile-detail h1')`,'Profil-Detailseite nach Direktnavigation')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:800,deviceScaleFactor:1,mobile:true})
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('.profile-detail h1')`,'Profildetail bei 320 px ohne Seitenscroll')
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=quality-elements`)
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&document.querySelectorAll('.quality-matrix__category').length>=2&&[...document.querySelectorAll('.quality-matrix__table tbody td')].every(td=>getComputedStyle(td.querySelector('.quality-matrix__mobile-name')).display!=='none')`,'Matrixgruppen bei 320 px ohne Seitenscroll')
    await navigateDirect(`${baseUrl}${demoProfilePath}?tab=required-ratings`)
    await waitExpression(`innerWidth===320&&document.documentElement.scrollWidth<=320&&!!document.querySelector('.required-ratings__summary')&&document.querySelector('.required-ratings__uncovered')?.innerText.includes('Büro 1')`,'Vorschau und nicht abgedecktes Prüfobjekt bei 320 px ohne Seitenscroll')
    await restoreWindowViewport()
    return 'Detailseite, Matrixgruppen und Vorschau bei 320 px ohne horizontalen Seitenscroll'
  })
  await step('US-3.10 Prüfer und Administrator ohne Prüfprofile', async () => {
    if (onlyPrefix) {
      await logout('anna vor Prüferprüfung aus Snapshot abmelden')
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'ben aus Snapshot anmelden')
      loggedIn=false
      await fill('#username',demoInspectorName);await fill('#password',demoBenNewPassword)
      await click(`document.querySelector('button[type=submit]')`,'Als ben aus Snapshot anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoInspectorName)})`,'ben aus Snapshot angemeldet')
      loggedIn=true
      await navigateDirect(`${baseUrl}${demoProfileListPath}`)
      await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&! [...document.querySelectorAll('nav a')].some(link=>link.textContent.trim()==='Prüfprofile')`,'Prüfer sieht keine Prüfprofile')
      await logout('ben vor Administratorprüfung abmelden')
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator aus Snapshot anmelden')
      loggedIn=false
      await fill('#username','security_admin');await fill('#password',seed.admin.password)
      await click(`document.querySelector('button[type=submit]')`,'Als Administrator aus Snapshot anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator aus Snapshot angemeldet')
      loggedIn=true
      await navigateDirect(`${baseUrl}${demoProfileListPath}`)
      await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&! [...document.querySelectorAll('nav a')].some(link=>link.textContent.trim()==='Prüfprofile')`,'Administrator sieht keine Prüfprofile')
      await logout('Administrator vor Klinik-Nord-Prüfung abmelden')
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für Klinik Nord anmelden')
      loggedIn=false
      await fill('#username',demoManagerName);await fill('#password',seed.anna.password)
      await click(`document.querySelector('button[type=submit]')`,'Als anna aus Snapshot anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna aus Snapshot angemeldet')
      loggedIn=true
      await navigateDirect(`${baseUrl}${demoProfilePath}`)
      await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Fester Folgezustand: anna auf Standard')
      return 'Seed-Teillauf: ben und Administrator sehen keine Prüfprofile; anna endet auf Standard'
    }
    await logout('anna für Benutzeranlage abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung für ben')
    loggedIn = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator für Benutzeranlage anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für Benutzeranlage angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}/users/new`)
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Benutzerformular für ben')
    await fill('#new-username', demoInspectorName); await fill('#initial-password', demoBenInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Prüfer ben anlegen')
    await waitExpression(`location.pathname === '/users' && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoInspectorName)}))`, 'ben in Benutzerliste')
    demoBenCreated = true
    // Die Pruefer-Zuordnung ist eine Manager-Funktion: anna ordnet ben zu, nicht der Administrator.
    await logout('Administrator vor Prüferzuordnung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für anna zur Prüferzuordnung')
    loggedIn = false
    await fill('#username', demoManagerName); await fill('#password', deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna zur Prüferzuordnung anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`, 'anna zur Prüferzuordnung angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${demoInspectorPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(demoInspectorPath)} && !!document.querySelector('[role=combobox]')`, 'Prüferzuordnung für Klinik Nord')
    await fill('[role=combobox]', demoInspectorName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some((option) => option.textContent.trim() === ${JSON.stringify(demoInspectorName)})`, 'ben als Prüfer auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'ben zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(demoInspectorName)})`, 'ben als Prüfer zugeordnet')
    await logout('anna für Prüferanmeldung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für ben')
    loggedIn = false
    await fill('#username', demoInspectorName); await fill('#password', demoBenInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als ben anmelden')
    await waitExpression(`location.pathname === '/password' && !!document.querySelector('#current-password')`, 'ben muss Passwort wechseln')
    await fill('#current-password', demoBenInitialPassword); await fill('#new-password', demoBenNewPassword); await fill('#repeat-password', demoBenNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Passwort für ben wechseln')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoInspectorName)})`, 'ben nach Passwortwechsel angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${demoProfileListPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung' && document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'Prüfer hat keine Pflegeberechtigung')
    await require(await evaluate(`![...document.querySelectorAll('nav a')].some((link)=>link.textContent.trim()==='Prüfprofile')`), 'Prüfer darf den Navigationspunkt Prüfprofile nicht sehen')
    await logout('ben vor Administratorprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator zur Prüfprofilprüfung anmelden')
    loggedIn=false
    await fill('#username','security_admin');await fill('#password',newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als Administrator für die Prüfprofilprüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${demoProfileListPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&![...document.querySelectorAll('nav a')].some(link=>link.textContent.trim()==='Prüfprofile')`,'Administrator sieht keine Prüfprofile')
    await logout('Administrator nach Prüfprofilprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für die Prüfprofil-Reise anmelden')
    loggedIn=false
    await fill('#username',demoManagerName);await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna für die Prüfprofil-Reise anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna für die Prüfprofil-Reise angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Folgezustand: anna auf Standard')
    return 'Prüfer und Administrator ohne Prüfprofile; anna endet auf dem Prüfprofil Standard'
  })
  await step('US-3.10 Administrator ohne Prüfprofile', async () => {
    if (onlyPrefix) return 'Seed-Teillauf: Administratorprüfung im vorherigen AC5-Schritt enthalten'
    await logout('anna vor Administratorprüfung abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administratoranmeldung')
    loggedIn = false
    await fill('#username', 'security_admin'); await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${demoProfileListPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung' && document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'Administrator hat keinen Fachdatenzugriff')
    await require(await evaluate(`![...document.querySelectorAll('nav a')].some((link)=>link.textContent.trim()==='Prüfprofile')`), 'Administrator darf den Navigationspunkt Prüfprofile nicht sehen')
    return 'Prüfprofile-Navigation fehlt und Direktaufruf zeigt Keine Berechtigung'
  })
  await step('US-3.10 Manager ernennt keinen Manager', async () => {
    await logout('Administrator für Managergrenze abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login für Managergrenze')
    loggedIn = false
    await fill('#username', demoManagerName); await fill('#password', onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna für Managergrenze anmelden')
    await waitExpression(`location.pathname !== '/login' && !!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`, 'anna für Managergrenze angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${demoManagerAssignmentPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(demoManagerAssignmentPath)} && document.querySelector('h1')?.textContent.trim() === 'Keine Berechtigung'`, 'Managerzuordnung ist für anna nicht verfügbar')
    const response = await evaluate(`(async () => { const session=await fetch('/api/auth/session',{cache:'no-store'}).then((r)=>r.json()); const result=await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(demoClientName)}/managers`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({username:${JSON.stringify(demoInspectorName)}}),cache:'no-store'}); return {status:result.status,body:await result.json().catch(()=>({}))} })()`)
    await require(response.status === 403 && response.body.code === 'FORBIDDEN', `Manager-POST soll 403 FORBIDDEN liefern, erhielt ${response.status} ${response.body.code ?? ''}`)
    await navigateDirect(`${baseUrl}${demoProfilePath}`)
    await waitExpression(`!!document.querySelector('#profile-tab-types')`,'Folgezustand: anna auf Prüfprofil Standard')
    return 'Manageraktion nicht angeboten; direkter POST liefert 403 FORBIDDEN'
  })
  // Abzug vor US-3.11-Testdaten: Er bleibt ein reproduzierbarer Stand für die E3-Storyschritte.
  if (snapshotDir) {
    await step('Abzug erzeugen: vor Aufräumen und Mandant löschen', async () => createSnapshot())
  }
  // Das US-3.11-Teilszenario endet als anna auf dem eigenen Prüfobjekt im Hilfsmandanten.
  const decimalCategoryName = `Dezimalkategorie ${clientSuffix}`
  const decimalTypeName = `Dezimaltyp ${clientSuffix}`
  const decimalSecondTypeName = `Dezimaltyp B ${clientSuffix}`
  const decimalUnitName = `Dezimalraum ${clientSuffix}`
  await step('US-3.11 Dezimal-Standardmenge', async () => {
    const helpers = await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(response=>response.json())`)
    const helper = helpers.clients?.find(client=>client.name.startsWith('Prüfprofile '))
    await require(Boolean(helper), 'Der Abzug enthält keinen dem Manager zugeordneten Prüfprofil-Hilfsmandanten')
    profileHelperClientName = helper.name
    const targetUnitPath = `/my-clients/${encodeURIComponent(profileHelperClientName)}/units-under-test/${encodeURIComponent(decimalUnitName)}`
    const setup = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};const base='/api/clients/'+encodeURIComponent(${JSON.stringify(profileHelperClientName)})
      const post=async(path,body)=>{const response=await fetch(base+path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});return {status:response.status,body:await response.json().catch(()=>({}))}}
      const category=await post('/categories',{name:${JSON.stringify(decimalCategoryName)}});if(category.status!==201)return {where:'category',...category}
      const first=await post('/check-element-types',{name:${JSON.stringify(decimalTypeName)},unit:'m²'});if(first.status!==201)return {where:'first type',...first}
      const second=await post('/check-element-types',{name:${JSON.stringify(decimalSecondTypeName)},unit:'Stück'});if(second.status!==201)return {where:'second type',...second}
      for(const type of [${JSON.stringify(decimalTypeName)},${JSON.stringify(decimalSecondTypeName)}]){const assigned=await post('/categories/'+encodeURIComponent(${JSON.stringify(decimalCategoryName)})+'/check-element-types',{checkElementType:type,importance:5});if(assigned.status!==201)return {where:'assignment',...assigned}}
      const unit=await post('/units-under-test',{name:${JSON.stringify(decimalUnitName)},category:${JSON.stringify(decimalCategoryName)}});if(unit.status!==201)return {where:'unit',...unit}
      return {ok:true}
    })()`)
    await require(setup.ok, `Eigene Dezimal-Testdaten konnten nicht angelegt werden: ${JSON.stringify(setup)}`)
    await navigateDirect(`${baseUrl}${targetUnitPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(targetUnitPath)}&&!!document.querySelector('.check-elements h2')&&!!document.querySelector('[role=combobox]')`, 'Konkretes Prüfmerkmalformular für Dezimalwert')
    const selectType = async (name, description) => {
      await fill('[role=combobox]', name)
      await waitExpression(`[...document.querySelectorAll('[role=option]')].some(option=>option.textContent.trim().startsWith(${JSON.stringify(`${name} (`)}))`, `${description}: Auswahloption`)
      await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    }
    await selectType(decimalTypeName, 'Dezimaltyp auswählen')
    const beforeCreate = checkElementCreateRequests.length
    await fill('#check-element-default-quantity', '12,5')
    await click(`document.querySelector('button[type=submit]')`, 'Dezimalwert anlegen')
    await waitExpression(`[...document.querySelectorAll('.check-elements__list li')].some(item=>item.textContent.includes(${JSON.stringify(decimalTypeName)})&&item.textContent.includes('Standardmenge 12,5'))`, 'Anzeige der angelegten Standardmenge')
    await require(checkElementCreateRequests.length===beforeCreate+1, `Anlegen muss genau eine Anfrage erzeugen, erhalten ${checkElementCreateRequests.length-beforeCreate}`)
    const request = checkElementCreateRequests.at(-1)
    await require(request?.postData && JSON.parse(request.postData).defaultQuantity===12.5, `Anfrage enthält nicht den JSON-Dezimalwert 12.5: ${request?.postData}`)

    await navigateDirect(`${baseUrl}${targetUnitPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(targetUnitPath)}&&!![...document.querySelectorAll('.check-elements__list li')].find(item=>item.textContent.includes(${JSON.stringify(decimalTypeName)})&&item.textContent.includes('Standardmenge 12,5'))`, 'Neugeladene Standardmenge')
    await selectType(decimalSecondTypeName, 'Zweiter Dezimaltyp auswählen')
    const beforeInvalid = checkElementCreateRequests.length
    await fill('#check-element-default-quantity', '12.5')
    await click(`document.querySelector('button[type=submit]')`, 'Punkt als Dezimaltrennzeichen ablehnen')
    await waitExpression(`document.querySelector('#check-element-default-quantity-error')?.textContent.trim()==='Geben Sie die Standardmenge als Zahl mit Komma an, zum Beispiel 12,5.'&&document.activeElement===document.querySelector('#check-element-default-quantity')`, 'Formatfehler und Fokus am Standardmengenfeld')
    await require(await evaluate(`document.querySelector('#check-element-default-quantity').value==='12.5'`), 'Ungültige Eingabe blieb nicht erhalten')
    await require(checkElementCreateRequests.length===beforeInvalid, 'Formatfehler hat eine Anfrage gesendet')

    const trigger = `button[aria-label=${JSON.stringify(`Standardmenge von ‚${decimalTypeName}‘ ändern`)}]`
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'Dezimalwert ändern')
    await waitExpression(`!!document.querySelector('#check-element-edit-default-quantity')&&document.querySelector('#check-element-edit-default-quantity').value==='12,5'`, 'Vorbelegtes Komma im Ändern-Formular')
    await fill('#check-element-edit-default-quantity', '7,125')
    await clickText('.check-elements__edit button', 'Standardmenge speichern')
    await waitExpression(`!![...document.querySelectorAll('.check-elements__list li')].find(item=>item.textContent.includes(${JSON.stringify(decimalTypeName)})&&item.textContent.includes('Standardmenge 7,125'))`, 'Geänderte Standardmenge 7,125')
    await require(await evaluate(`document.querySelector('.check-elements h2')?.textContent.trim()==='Prüfmerkmale (1)'`), 'Anzahl der Prüfmerkmale nach Fehlerpfad stimmt nicht')
    // Zustand am Abschnittsende: anna ist auf dem eigenen Prüfobjekt im Prüfprofil-Hilfsmandanten angemeldet.
    return '12,5 als JSON-Zahl gespeichert und nach Neuladen angezeigt; Punkt ohne Request abgelehnt; Änderung auf 7,125 angezeigt'
  })
  // Der Abzug enthält den Hilfsmandanten vor der Bereinigung und ohne US-3.11-Testdaten.
  if (!onlyPrefix) await step('US-3.10 Prüfprofilmandant bereinigt', async () => {
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(profileHelperClientName)}`)
    await waitExpression(`location.pathname===${JSON.stringify(`/my-clients/${encodeURIComponent(profileHelperClientName)}`)}&&!!document.querySelector('h1')`,'Prüfprofil-Hilfsmandant vor Bereinigung')
    const removed = await evaluate(`(async()=>{
      const base='/api/clients/'+encodeURIComponent(${JSON.stringify(profileHelperClientName)});const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'X-CSRF-Token':session.csrfToken}
      const get=async(path)=>fetch(path,{cache:'no-store'}).then(async r=>({ok:r.ok,body:await r.json().catch(()=>({}))}))
      const del=async(path)=>fetch(path,{method:'DELETE',headers,cache:'no-store'}).then(r=>r.status)
      const profiles=await get(base+'/profiles');for(const p of profiles.body.profiles??[])await del(base+'/profiles/'+encodeURIComponent(p.name))
      const units=await get(base+'/units-under-test');for(const u of units.body.unitsUnderTest??[]){const d=await get(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements');for(const e of d.body.checkElements??[])await del(base+'/units-under-test/'+encodeURIComponent(u.name)+'/check-elements/'+encodeURIComponent(e.checkElementType));await del(base+'/units-under-test/'+encodeURIComponent(u.name))}
      const categories=await get(base+'/categories');for(const c of categories.body.categories??[]){const d=await get(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types');for(const t of d.body.checkElementTypes??[])await del(base+'/categories/'+encodeURIComponent(c.name)+'/check-element-types/'+encodeURIComponent(t.name));await del(base+'/categories/'+encodeURIComponent(c.name))}
      const types=await get(base+'/check-element-types');for(const t of types.body.checkElementTypes??[])await del(base+'/check-element-types/'+encodeURIComponent(t.name))
      await fetch('/api/auth/logout',{method:'POST',headers,cache:'no-store'})
      const loginSession=await fetch('/api/auth/session',{cache:'no-store'});const csrf=await loginSession.json();const cookie=loginSession.headers.getSetCookie().map(c=>c.split(';',1)[0]).join('; ')
      const login=await fetch('/api/auth/login',{method:'POST',headers:{Cookie:cookie,'Content-Type':'application/json','X-CSRF-Token':csrf.csrfToken},body:JSON.stringify({username:'security_admin',password:${JSON.stringify(newPassword)}}),cache:'no-store'})
      if(!login.ok)return {status:login.status}
      const current=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json())
      const deleted=await fetch(base,{method:'DELETE',headers:{'X-CSRF-Token':current.csrfToken},cache:'no-store'})
      return {status:deleted.status,username:current.user?.username}
    })()`)
    await require(removed.status===204&&removed.username==='security_admin',`Hilfsmandant nicht bereinigt: ${JSON.stringify(removed)}`)
    profileHelperClientCreated=false
    await logout('Administrator nach Hilfsmandantbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für die Klinik-Nord-Reise anmelden')
    loggedIn=false
    await fill('#username',demoManagerName);await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna zur Klinik-Nord-Reise anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna für die Klinik-Nord-Reise angemeldet')
    loggedIn=true
    return 'US-3.x-Hilfsmandant vollständig entfernt; anna bleibt für die Klinik-Nord-Reise angemeldet'
  })
  await step('US-3.10 Mandantengrenze Prüfprofile', async () => {
    await logout('Vor Mandantengrenze als Administrator anmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator für Mandantengrenze anmelden')
    loggedIn=false
    await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als Administrator für Mandantengrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator für Mandantengrenze angemeldet')
    loggedIn=true
    const boundaryClientName=`Prüfprofil fremd ${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const created=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const r=await fetch('/api/clients',{method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(boundaryClientName)}}),cache:'no-store'});return r.status})()`)
    await require(created===201,`Zweiter Mandant konnte nicht erstellt werden: ${created}`)
    await logout('Administrator vor Mandantengrenze abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für Mandantengrenze anmelden')
    loggedIn=false
    await fill('#username',demoManagerName);await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna zur Mandantengrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna zur Mandantengrenze angemeldet')
    loggedIn=true
    const path=`/my-clients/${encodeURIComponent(boundaryClientName)}/profiles`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`,'Prüfprofiladresse des fremden Mandanten zeigt Nichtvorhanden')
    await logout('anna vor temporärer Mandantenbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator zur temporären Mandantenbereinigung anmelden')
    loggedIn=false
    await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Administrator zur temporären Mandantenbereinigung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator zur temporären Mandantenbereinigung angemeldet')
    loggedIn=true
    const removed=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());return fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(boundaryClientName)}),{method:'DELETE',headers:{'X-CSRF-Token':s.csrfToken},cache:'no-store'}).then(r=>r.status)})()`)
    await require(removed===204,`Temporärer Mandant konnte nicht entfernt werden: ${removed}`)
    await logout('Administrator nach temporärer Mandantenbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für Klinik Nord anmelden')
    loggedIn=false
    await fill('#username',demoManagerName);await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna nach Mandantengrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna nach Mandantengrenze angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${demoManagerClientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(demoManagerClientPath)}&&document.querySelector('h1')?.textContent.trim()==='Klinik Nord'`,'Folgezustand: anna auf Klinik Nord')
    return 'Administrator erstellt und löscht den Fremdmandanten; anna sieht dessen Profiladresse nicht und endet auf Klinik Nord'
  })
  // E2-Rollenprüfungen bleiben als eigene Schritte neben den neuen Prüfprofil-Prüfungen.
  // Folgezustand: Anna ist auf dem Detail des Prüfprofils Standard angemeldet.
  await step('Prüfer ohne Pflegefunktionen', async () => {
    await logout('anna vor E2-Prüferprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'ben für E2-Prüferprüfung anmelden')
    loggedIn=false
    await fill('#username',demoInspectorName);await fill('#password',onlyPrefix ? seed.ben.password : demoBenNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als ben für E2-Prüferprüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoInspectorName)})`,'ben für E2-Prüferprüfung angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${demoCategoriesPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`,'Prüfer hat keinen Kategoriezugriff')
    return 'ben kann die E2-Pflegefunktionen nicht öffnen'
  })
  await step('Administrator ohne Fachdaten', async () => {
    await logout('ben vor E2-Administratorprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator für E2-Prüfung anmelden')
    loggedIn=false
    await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als Administrator für E2-Prüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator für E2-Prüfung angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${demoCategoriesPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`,'Administrator hat keinen Kategoriezugriff')
    return 'Administrator kann die E2-Fachdaten nicht öffnen'
  })
  await step('Manager ernennt keinen Manager', async () => {
    await logout('Administrator vor E2-Managergrenze abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für E2-Managergrenze anmelden')
    loggedIn=false
    await fill('#username',demoManagerName);await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna für E2-Managergrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna für E2-Managergrenze angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${demoManagerAssignmentPath}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`,'Manager darf Managerzuordnung nicht öffnen')
    const response=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(demoClientName)}/managers`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({username:${JSON.stringify(demoInspectorName)}}),cache:'no-store'});return {status:r.status,body:await r.json().catch(()=>({}))}})()`)
    await require(response.status===403&&response.body.code==='FORBIDDEN',`E2-Manager-POST erwartete 403 FORBIDDEN, erhielt ${response.status} ${response.body.code??''}`)
    return 'Managerzuordnung nicht angeboten; POST bleibt mit 403 FORBIDDEN geschützt'
  })
  await step('Mandant mit Inhalt -> Löschfolgen sichtbar, Abbruch ohne Wirkung', async () => {
    await logout('anna vor Mandantenlöschprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator vor Mandantenlöschprüfung anmelden')
    loggedIn=false
      await fill('#username','security_admin');await fill('#password',onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Administrator vor Mandantenlöschprüfung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator für Mandantenlöschprüfung angemeldet')
    loggedIn=true
    const expectedCounts=await readDemoClientContentCountsAsAdministrator(demoClientName)
    await require(expectedCounts.status===200&&Object.values(expectedCounts.counts??{}).every(Number.isInteger),`Fachdaten des Mandanten konnten vor dem Öffnen des Dialogs nicht gelesen werden: ${JSON.stringify(expectedCounts)}`)
    await navigateDirect(`${baseUrl}${demoClientPath}`)
    await waitExpression(`!!document.querySelector(${JSON.stringify(demoClientDeleteTrigger)})`,'Mandantenlöschaktion nach Direkturnavigation')
    await click(`document.querySelector(${JSON.stringify(demoClientDeleteTrigger)})`,'Klinik-Nord-Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`,'Mandantenlöschdialog mit Inhalt geöffnet')
    const text=await evaluate(`document.querySelector('dialog[open]')?.innerText??''`)
    await require(text.includes(`Mandant ‚${demoClientName}‘ mit allen Daten löschen?`),`Mandantenlöschdialog nennt nicht den erwarteten Mandanten: ${text}`)
    assertClientDeleteCounts(text,expectedCounts.counts,'Mandantenlöschdialog')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')`,'Escape schließt Mandantenlöschdialog')
    return `Fachdaten und Dialog stimmen überein (${JSON.stringify(expectedCounts.counts)}); Escape bricht ab`
  })
  await runProfileReleaseStep()
  // US-4.2 nutzt einen eigenen Mandanten, damit Schemaänderungen und Versionen
  // weder Klinik Nord noch den US-4.1-Konfliktfall beeinflussen. Folgezustand:
  // Administrator angemeldet auf /users; der Testmandant wird vollständig entfernt.
  await step('US-4.2 Änderungen erkennen und erneut freigeben', async () => {
    if (!loggedIn || !await evaluate(`document.querySelector('.app-account')?.innerText.includes('security_admin')`)) {
      if (loggedIn) {
        await logout('US-4.2 vor Administratoranmeldung abmelden')
        await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.2 Administrator-Login')
        loggedIn=false
      } else {
        await navigateDirect(`${baseUrl}/login`)
        await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.2 Administrator-Login')
      }
      await fill('#username', 'security_admin'); await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
      await click(`document.querySelector('button[type=submit]')`, 'US-4.2 als Administrator anmelden')
      await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'US-4.2 Administrator angemeldet')
      loggedIn=true
    }
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const clientName = `Erneut freigeben ${suffix}`
    const profileName = `Standard ${suffix}`
    const categoryName = `Sanitär ${suffix}`
    const checkTypeName = `Sauberkeit ${suffix}`
    const qualityTypeName = `Sichtbar sauber ${suffix}`
    const nextQualityTypeName = `Geruchsfrei ${suffix}`
    const clientPath = `/my-clients/${encodeURIComponent(clientName)}`
    const listPath = `${clientPath}/profiles`
    const detailPath = `${listPath}/${encodeURIComponent(profileName)}`
    const clientApi = `/api/clients/${encodeURIComponent(clientName)}`
    const profileApi = `${clientApi}/profiles/${encodeURIComponent(profileName)}`
    const colleagueName = `rauchtest-us42-${randomBytes(4).toString('hex')}`
    const colleagueInitialPassword = `M42-${randomBytes(24).toString('base64url')}!`
    const colleagueNewPassword = `M42-${randomBytes(24).toString('base64url')}!`

    await navigateDirect(`${baseUrl}/users/new`)
    await waitExpression(`location.pathname==='/users/new'&&!!document.querySelector('#new-username')`, 'US-4.2 eigenes Managerkonto anlegen')
    await fill('#new-username', colleagueName)
    await fill('#initial-password', colleagueInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.2 Kollegenkonto anlegen')
    await waitExpression(`location.pathname==='/users'&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(colleagueName)}))`, 'US-4.2 Kollegenkonto in Benutzerliste')

    const setup = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const create=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});return {status:r.status,body:await r.json().catch(()=>({}))}}
      const client=await create('/api/clients',{name:${JSON.stringify(clientName)}});if(client.status!==201)return {where:'Mandant',...client}
      const own=await create(${JSON.stringify(`${clientApi}/managers`)},{username:'anna'});if(own.status!==201)return {where:'eigener Manager',...own}
      const colleague=await create(${JSON.stringify(`${clientApi}/managers`)},{username:${JSON.stringify(colleagueName)}})
      return {where:'Kollege',...colleague}
    })()`)
    await require(setup.status===201, `US-4.2 Mandant/Managerzuordnung fehlgeschlagen: ${setup.where} ${setup.status} ${setup.body?.code??''}`)

    await logout('US-4.2 Administrator vor Managerpasswortwechsel abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.2 Kollegen anmelden')
    loggedIn=false
    await fill('#username', colleagueName); await fill('#password', colleagueInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.2 als Kollege anmelden')
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('#current-password')`, 'US-4.2 Passwortwechsel für Kollegen')
    await fill('#current-password', colleagueInitialPassword); await fill('#new-password', colleagueNewPassword); await fill('#repeat-password', colleagueNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.2 Kollegenpasswort wechseln')
    await waitExpression(`location.pathname!=='/login'&&document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(colleagueName)})`, 'US-4.2 Kollege nach Passwortwechsel angemeldet')
    loggedIn=true

    await logout('US-4.2 Kollege vor Manageranmeldung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.2 anna anmelden')
    loggedIn=false
    await fill('#username', 'anna'); await fill('#password', onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.2 als Mandantenmanager anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'US-4.2 anna angemeldet')
    loggedIn=true

    const colleagueSession = await (async () => {
      let response = await fetch(`${baseUrl}/api/auth/session`, { cache: 'no-store' })
      let cookies = new Map(response.headers.getSetCookie().map((cookie) => [cookie.split(';', 1)[0].split('=', 1)[0], cookie.split(';', 1)[0]]))
      const initial = await response.json()
      response = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST', headers: { Cookie: [...cookies.values()].join('; '), Origin: baseUrl, 'Content-Type': 'application/json', 'X-CSRF-Token': initial.csrfToken },
        body: JSON.stringify({ username: colleagueName, password: colleagueNewPassword }), cache: 'no-store',
      })
      for (const cookie of response.headers.getSetCookie()) cookies.set(cookie.split(';', 1)[0].split('=', 1)[0], cookie.split(';', 1)[0])
      const body = await response.json().catch(() => ({}))
      await require(response.ok && body.user?.username === colleagueName && typeof body.csrfToken === 'string', `US-4.2 getrennte Kollegenanmeldung fehlgeschlagen: ${response.status}`)
      return { cookies: [...cookies.values()].join('; '), csrfToken: body.csrfToken }
    })()
    const colleagueRequest = async (path, method, body) => {
      const response = await fetch(`${baseUrl}${path}`, {
        method, headers: { Cookie: colleagueSession.cookies, Origin: baseUrl, 'X-CSRF-Token': colleagueSession.csrfToken, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}), cache: 'no-store',
      })
      return { status: response.status, body: await response.json().catch(() => ({})) }
    }

    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`location.pathname===${JSON.stringify(`${listPath}/new`)}&&!!document.querySelector('#profile-name')`, 'US-4.2 eigenes Profilformular')
    await fill('#profile-name', profileName)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.2 Prüfprofil anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&[...document.querySelectorAll('tbody a')].some(a=>a.textContent.trim()===${JSON.stringify(profileName)})`, 'US-4.2 Prüfprofil in Liste')
    const draft = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'});const b=await r.json().catch(()=>({}));return {status:r.status,code:b.code}}
      const category=await post(${JSON.stringify(`${clientApi}/categories`)},{name:${JSON.stringify(categoryName)}})
      const type=await post(${JSON.stringify(`${clientApi}/check-element-types`)},{name:${JSON.stringify(checkTypeName)},unit:'Stück'})
      const assignment=await post(${JSON.stringify(`${clientApi}/categories/${encodeURIComponent(categoryName)}/check-element-types`)},{checkElementType:${JSON.stringify(checkTypeName)},importance:5})
      const unit=await post(${JSON.stringify(`${clientApi}/units-under-test`)},{name:'WC 1',category:${JSON.stringify(categoryName)}})
      const quality=await post(${JSON.stringify(`${profileApi}/quality-element-types`)},{name:${JSON.stringify(qualityTypeName)}})
      return {category,type,assignment,unit,quality}
    })()`)
    await require(Object.values(draft).every(result=>result.status===201), `US-4.2 Prüfprofilinhalt konnte nicht angelegt werden: ${JSON.stringify(draft)}`)

    await navigateDirect(`${baseUrl}${detailPath}`)
    const heading = `document.querySelector('.profile-release h2')`
    const releaseAction = ` [...document.querySelectorAll('.profile-release button')].find(button=>!button.closest('dialog')&&button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&${heading}?.textContent.trim()==='Freigabe'&&document.querySelector('.profile-release [role=status]')?.textContent.trim()==='Noch nicht freigegeben'&&!!${releaseAction}`, 'US-4.2 Freigabeaktion und eigener Entwurf')
    await click(releaseAction, 'US-4.2 erste Freigabe öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Version 1')`, 'US-4.2 erste Freigabe nennt Version 1')
    await clickText('dialog[open] button', 'Prüfprofil freigeben', 'US-4.2 Version 1 freigeben')
    await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')`, 'US-4.2 Version 1 freigegeben')
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 1'))&&![...document.querySelectorAll('.profile-release button')].some(button=>!button.closest('dialog')&&button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.2 Version 1 ohne Änderungen zeigt keine Aktion')

    const changedSchema = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(`${clientApi}/units-under-test`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:'WC 2',category:${JSON.stringify(categoryName)}}),cache:'no-store'});return r.status})()`)
    await require(changedSchema===201, `US-4.2 Schemaänderung fehlgeschlagen: ${changedSchema}`)
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema'))&&document.querySelector('.profile-release')?.innerText.includes('Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.')&&!!${releaseAction}`, 'US-4.2 Schemaänderung und mandantenweiter Hinweis')

    const changedProfile = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(`${profileApi}/quality-element-types`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:${JSON.stringify(nextQualityTypeName)}}),cache:'no-store'});return r.status})()`)
    await require(changedProfile===201, `US-4.2 Profiländerung fehlgeschlagen: ${changedProfile}`)
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema, Prüfprofil'))&&document.querySelector('.profile-release')?.innerText.includes('Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.')`, 'US-4.2 Status nennt Prüfschema und Prüfprofil')

    const beforeVersionTwo = profileReleaseRequests.length
    await click(releaseAction, 'US-4.2 Freigabe Version 2 öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Version 2')`, 'US-4.2 Dialog nennt Version 2')
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.2 Version 2 bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]')&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Aktuell freigegeben: Version 2'))&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 2'))`, 'US-4.2 Version 2 und keine offenen Änderungen')
    await waitExpression(`document.activeElement===${heading}`, 'US-4.2 Fokus nach Freigabe auf Überschrift')
    await require(profileReleaseRequests.length===beforeVersionTwo+1, `US-4.2 Version 2 muss genau einen POST ergeben, erhielt ${profileReleaseRequests.length-beforeVersionTwo}`)
    await until(() => Promise.resolve(profileReleaseResponses.length > beforeVersionTwo && profileReleaseResponses[beforeVersionTwo]?.status !== undefined), 'US-4.2 Version-2-HTTP-Antwort empfangen')
    await require(profileReleaseResponses[beforeVersionTwo]?.status===201, `US-4.2 Version 2 POST muss 201 ergeben, erhielt ${profileReleaseResponses[beforeVersionTwo]?.status}`)
    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(profileName)})&&row.textContent.includes('Version 2'))`, 'US-4.2 Prüfprofilliste zeigt Version 2')

    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`!!${heading}&&!!document.querySelector('.profile-release [role=status]')`, 'US-4.2 Freigabeabschnitt nach Version-2-Liste')
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 2'))`, 'US-4.2 Version 2 für Konfliktpfad geladen')
    const beforeDraftChange = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(`${profileApi}/quality-element-types`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({name:'Glänzend ${suffix}'}),cache:'no-store'});return r.status})()`)
    await require(beforeDraftChange===201, `US-4.2 Profiländerung vor Konflikt fehlgeschlagen: ${beforeDraftChange}`)
    await navigateDirect(`${baseUrl}${detailPath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 2 geändert: Prüfprofil'))&&!!${releaseAction}`, 'US-4.2 Änderung für Freigabedialog sichtbar')
    const beforeConflict = profileReleaseRequests.length
    await click(releaseAction, 'US-4.2 Konfliktdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Version 3')`, 'US-4.2 Konfliktdialog nennt Version 3')
    const colleagueChange = await colleagueRequest(`${clientApi}/units-under-test`, 'POST', { name: 'WC 3', category: categoryName })
    await require(colleagueChange.status===201, `US-4.2 Kollege konnte Entwurf nicht ändern: ${colleagueChange.status} ${colleagueChange.body?.code??''}`)
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.2 veraltete Bestätigung auslösen')
    await waitExpression(`!!document.querySelector('dialog[open] [role=alert]')`, 'US-4.2 DRAFT_CHANGED-Meldung im Dialog')
    const draftChanged = await evaluate(`({message:document.querySelector('dialog[open] [role=alert]')?.textContent.trim(),description:document.querySelector('dialog[open] p')?.textContent.trim(),focus:document.activeElement?.textContent.trim()})`)
    await require(draftChanged.message==='Das Prüfprofil wurde inzwischen geändert. Prüfen Sie den aktuellen Stand und bestätigen Sie erneut.', `US-4.2 unerwartete DRAFT_CHANGED-Meldung: ${draftChanged.message}`)
    await require(draftChanged.description.includes('Version 3')&&draftChanged.description.includes('Prüfschema, Prüfprofil'), `US-4.2 Dialogstatus nach Kollegenänderung nicht aktualisiert: ${draftChanged.description}`)
    await require(draftChanged.focus==='Prüfprofil freigeben', `US-4.2 Fokus nach DRAFT_CHANGED nicht auf Hauptaktion: ${draftChanged.focus}`)
    await until(() => Promise.resolve(profileReleaseResponses.length >= beforeConflict + 1 && profileReleaseResponses.at(-1)?.status !== undefined), 'US-4.2 DRAFT_CHANGED-HTTP-Antwort empfangen')
    await require(profileReleaseResponses.at(-1)?.status===409, `US-4.2 DRAFT_CHANGED muss HTTP 409 ergeben, erhielt ${profileReleaseResponses.at(-1)?.status}`)
    await click(` [...document.querySelectorAll('dialog[open] button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`, 'US-4.2 aktualisierten Stand erneut bestätigen')
    await waitExpression(`!document.querySelector('dialog[open]')&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Aktuell freigegeben: Version 3'))&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 3'))`, 'US-4.2 erneute Bestätigung gibt Version 3 frei')
    await require(profileReleaseRequests.length===beforeConflict+2, `US-4.2 Konflikt und erneute Freigabe müssen genau zwei POSTs ergeben, erhielten ${profileReleaseRequests.length-beforeConflict}`)
    await until(() => Promise.resolve(profileReleaseResponses.length >= beforeConflict + 2 && profileReleaseResponses.at(-1)?.status !== undefined), 'US-4.2 erneute Freigabe-HTTP-Antwort empfangen')
    await require(profileReleaseResponses.slice(beforeConflict, beforeConflict + 2).map(response=>response.status).join(',')==='409,201', `US-4.2 erwartete DRAFT_CHANGED 409 und erneuten Freigabe-POST 201, erhielt ${JSON.stringify(profileReleaseResponses.slice(beforeConflict, beforeConflict + 2))}`)

    await step('US-4.2 Freigegebenes Profil nicht einzeln löschen', async () => {
      const deleteTrigger=`button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`
      await navigateDirect(`${baseUrl}${detailPath}`)
      await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 3')&&!document.querySelector(${JSON.stringify(deleteTrigger)})`, 'US-4.2 freigegebenes Profil ohne Löschaktion')
      await require(await evaluate(`document.querySelector('.profile-detail__delete-hint')?.textContent.trim()==='Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.'`), 'US-4.2 Freigabehinweis fehlt')
      return 'Freigegebenes Profil ohne Löschaktion und mit Hinweis'
    })

    await send('Emulation.setDeviceMetricsOverride', {width:320,height:900,deviceScaleFactor:1,mobile:false})
    try {
      await navigateDirect(`${baseUrl}${detailPath}`)
      await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&${heading}?.textContent.trim()==='Freigabe'&&innerWidth===320`, 'US-4.2 Freigabe bei 320 px geladen')
      const widths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll<=widths.client, `US-4.2 Freigabe hat bei 320 px horizontalen Scroll: ${JSON.stringify(widths)}`)
    } finally { await restoreWindowViewport() }
    await ensureAdministrator('US-4.2 Mandant bereinigen')
    const removedClient = await deleteClientAsAdministrator(clientName, 'US-4.2 Mandant bereinigen')
    await require(removedClient===204, `US-4.2 Mandant konnte nicht bereinigt werden: ${removedClient}`)
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/users'&&!![...document.querySelectorAll('tbody a')].find(a=>a.textContent.trim()===${JSON.stringify(colleagueName)})`, 'US-4.2 Kollegenkonto zur Bereinigung')
    await click(` [...document.querySelectorAll('tbody a')].find(a=>a.textContent.trim()===${JSON.stringify(colleagueName)})`, 'US-4.2 Kollegenkonto öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(`/users/${colleagueName}`)}&&[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Benutzer löschen')`, 'US-4.2 Kollegenkonto löschen')
    await clickText('button', 'Benutzer löschen', 'US-4.2 Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'US-4.2 Benutzerlöschdialog')
    await clickText('dialog[open] button', 'Benutzer löschen', 'US-4.2 Kollegen entfernen')
    await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(colleagueName)}))`, 'US-4.2 Kollegenkonto entfernt')
    return 'Version 1 unverändert; Schema-/Profiländerung erkannt; Version 2 genau einmal; DRAFT_CHANGED durch getrennte Kollegen-Session, erneute Freigabe Version 3; 320 px ohne Scroll; Mandant und Kollegenkonto bereinigt; Administrator auf /users'
  })
  // US-4.1 laesst einen versionierten Mandanten ohne Manager zurueck. Dieser Abschnitt
  // verwendet eigene Testdaten und endet als Administrator auf der Mandantenliste.
  // Position: nach US-4.2, vor US-4.4; Zustand am Ende: Administrator auf /clients.
  await step('US-4.3 Prüfprofil und Mandant mit Versionen löschen', async () => {
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const clientName = `Versionen löschen ${suffix}`
    const initialProfileName = `Standard ${suffix}`
    const recreatedProfileName = initialProfileName
    const draftProfileName = `Entwurf ${suffix}`
    const clientPath = `/clients/${encodeURIComponent(clientName)}/rename`
    const clientDeleteTrigger = `button[aria-label=${JSON.stringify(`Mandant ‚${clientName}‘ mit allen Daten löschen`)}]`
    us43ManagerName = `rauchtest-us43-${randomBytes(4).toString('hex')}`
    const managerInitialPassword = `M43-${randomBytes(24).toString('base64url')}!`
    const managerNewPassword = `M43-${randomBytes(24).toString('base64url')}!`

    await logout('US-4.3 vor eigener Datenanlage abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.3 Administrator anmelden')
    loggedIn=false
    await fill('#username', 'security_admin'); await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'US-4.3 Administrator für eigene Daten angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}/users/new`)
    await waitExpression(`location.pathname==='/users/new'&&!!document.querySelector('#new-username')`, 'US-4.3 Managerformular')
    await fill('#new-username', us43ManagerName)
    await fill('#initial-password', managerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 eigenen Manager anlegen')
    await waitExpression(`location.pathname==='/users'&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(us43ManagerName)}))`, 'US-4.3 Manager in Benutzerliste')
    us43ManagerCreated = true

    await navigateDirect(`${baseUrl}/clients/new`)
    await waitExpression(`location.pathname==='/clients/new'&&!!document.querySelector('#client-name')`, 'US-4.3 eigenes Mandantenformular')
    await fill('#client-name', clientName)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 eigenen Mandanten anlegen')
    await waitExpression(`location.pathname==='/clients'&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(clientName)}))`, 'US-4.3 Mandant in der Liste')
    const assignment = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());return fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(clientName)})+'/managers',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({username:${JSON.stringify(us43ManagerName)}}),cache:'no-store'}).then(r=>r.status)})()`)
    await require(assignment===201, `US-4.3 Managerzuordnung fehlgeschlagen: ${assignment}`)

    await logout('US-4.3 vor Manageranmeldung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.3 Manager anmelden')
    loggedIn=false
    await fill('#username', us43ManagerName); await fill('#password', managerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 als eigener Manager anmelden')
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('#current-password')`, 'US-4.3 Passwortwechsel fuer Manager')
    await fill('#current-password', managerInitialPassword); await fill('#new-password', managerNewPassword); await fill('#repeat-password', managerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 Managerpasswort wechseln')
    await waitExpression(`location.pathname!=='/login'&&document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(us43ManagerName)})`, 'US-4.3 Manager nach Passwortwechsel angemeldet')
    loggedIn=true

    const managerClientPath = `/my-clients/${encodeURIComponent(clientName)}`
    const listPath = `${managerClientPath}/profiles`
    const profilePath = (name) => `${listPath}/${encodeURIComponent(name)}`
    const profileTrigger = (name) => `button[aria-label=${JSON.stringify(`Prüfprofil ‚${name}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`location.pathname===${JSON.stringify(`${listPath}/new`)}&&!!document.querySelector('#profile-name')`, 'US-4.3 Profilformular')
    await fill('#profile-name', initialProfileName)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 Profil anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(initialProfileName)}))`, 'US-4.3 Profil in Liste')
    await navigateDirect(`${baseUrl}${profilePath(initialProfileName)}`)
    const trigger = profileTrigger(initialProfileName)
    await waitExpression(`!!document.querySelector(${JSON.stringify(trigger)})`, 'US-4.3 konkrete Profil-Löschaktion')
    const beforeCancel = profileDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'US-4.3 Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] h2')?.textContent.trim()===${JSON.stringify(`Prüfprofil ‚${initialProfileName}‘ löschen?`)}&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 Dialog benennt Profil und startet sicher')
    const deleteDescription = await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`)
    await require(!deleteDescription.includes('Version'), `US-4.3 Dialog nennt unerwartet Versionen: ${deleteDescription}`)
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===document.querySelector(${JSON.stringify(trigger)})`, 'US-4.3 Escape schließt Dialog und stellt Fokus wieder her')
    await require(profileDeleteRequests.length===beforeCancel, 'US-4.3 Escape darf kein DELETE senden')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'US-4.3 Dialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 sicherer Fokus nach erneutem Öffnen')
    await clickText('dialog[open] button', 'Abbrechen', 'US-4.3 Löschung abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(trigger)})&&document.activeElement===document.querySelector(${JSON.stringify(trigger)})`, 'US-4.3 Abbrechen erhält Profil und Auslöserfokus')
    await require(profileDeleteRequests.length===beforeCancel, 'US-4.3 Abbrechen darf kein DELETE senden')
    await click(`document.querySelector(${JSON.stringify(trigger)})`, 'US-4.3 Bestätigungsdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 Löschdialog vor Bestätigung')
    const beforeDelete = profileDeleteRequests.length
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-4.3 bestätigtes Profil löschen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&document.querySelector('h1')?.textContent.trim()==='Prüfprofile'&&!document.querySelector('dialog[open]')`, 'US-4.3 Rückkehr zur Profilliste')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'US-4.3 Fokus nach Löschen auf Listen-h1')
    await waitExpression(`![...document.querySelectorAll('tbody a')].some(a=>a.textContent.trim()===${JSON.stringify(initialProfileName)})`, 'US-4.3 gelöschtes Profil fehlt in Liste')
    await require(profileDeleteRequests.length===beforeDelete+1&&profileDeleteRequests.at(-1)?.status===204, `US-4.3 erwartet genau ein Profil-DELETE 204, erhielt ${profileDeleteRequests.length-beforeDelete}/${profileDeleteRequests.at(-1)?.status}`)

    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'US-4.3 Formular für gleichen Profilnamen')
    await fill('#profile-name', recreatedProfileName)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 gleichnamiges Profil neu anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(recreatedProfileName)}))`, 'US-4.3 gleichnamiges Profil in der Liste')
    await navigateDirect(`${baseUrl}${profilePath(recreatedProfileName)}`)
    const recreatedReleaseTrigger = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`document.querySelector('.profile-release [role=status]')?.textContent.trim()==='Noch nicht freigegeben'&&!!${recreatedReleaseTrigger}`, 'US-4.3 neues Profil zeigt Nicht freigegeben')

    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`!!document.querySelector('#profile-name')`, 'US-4.3 Formular für weiteres Prüfprofil')
    await fill('#profile-name', draftProfileName)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 weiteres Prüfprofil anlegen')
    await waitExpression(`location.pathname===${JSON.stringify(listPath)}&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(draftProfileName)}))`, 'US-4.3 weiteres Prüfprofil in Liste')

    await logout('US-4.3 Manager vor Administratorlöschung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.3 Administrator anmelden')
    loggedIn=false
    await fill('#username', 'security_admin'); await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.3 als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'US-4.3 Administrator angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${clientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(clientPath)}&&!!document.querySelector(${JSON.stringify(clientDeleteTrigger)})`, 'US-4.3 eigene Mandanten-Löschaktion')
    await click(`document.querySelector(${JSON.stringify(clientDeleteTrigger)})`, 'US-4.3 Mandantenlöschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 Mandantenlöschdialog mit sicherem Fokus')
    const beforeClientDelete = clientDeleteRequests.length
    await require(await evaluate(`document.querySelector('dialog[open] h2')?.textContent.includes('mit allen Daten löschen?')`), 'US-4.3 Löschdialog benennt sämtliche Mandantendaten')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(clientDeleteTrigger)})`, 'US-4.3 Escape schließt Dialog und erhält Mandant')
    await click(`document.querySelector(${JSON.stringify(clientDeleteTrigger)})`, 'US-4.3 Mandantenlöschung erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.3 Dialog vor Löschung mit sicherem Fokus')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'US-4.3 Mandant samt Entwürfen und freigegebenen Profilen löschen')
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(clientName)}))&&document.activeElement===document.querySelector('h1')`, 'US-4.3 Mandant entfernt, Mandantenliste und h1-Fokus')
    await require(clientDeleteRequests.length===beforeClientDelete+1&&clientDeleteRequests.at(-1)?.status===204, `US-4.3 erwartete genau ein Mandanten-DELETE 204, erhielt ${clientDeleteRequests.length-beforeClientDelete}/${clientDeleteRequests.at(-1)?.status}`)
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/users'&&!![...document.querySelectorAll('tbody a')].find(link=>link.textContent.trim()===${JSON.stringify(us43ManagerName)})`, 'US-4.3 eigenen Manager zum Aufräumen finden')
    await click(` [...document.querySelectorAll('tbody a')].find(link=>link.textContent.trim()===${JSON.stringify(us43ManagerName)})`, 'US-4.3 eigenen Manager zum Aufräumen öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(`/users/${us43ManagerName}`)}&&[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Benutzer löschen')`, 'US-4.3 Managerlöschaktion nach Mandantenbereinigung')
    await clickText('button', 'Benutzer löschen', 'US-4.3 Managerlöschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'US-4.3 Managerlöschdialog')
    await clickText('dialog[open] button', 'Benutzer löschen', 'US-4.3 Manager entfernen')
    await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(us43ManagerName)}))`, 'US-4.3 Manager aus Benutzerliste entfernt')
    us43ManagerCreated=false
    return 'Nie freigegebenes Profil mit 204 löschbar; Mandant mit Entwürfen und freigegebenem Profil in einem DELETE 204 entfernt; Administrator auf /clients'
  })
  // US-4.4 steht nach dem bestehenden US-4.3-Test und vor der Klinik-Nord-Bereinigung.
  // Der Abschnitt erzeugt einen eigenen Mandanten, Manager und Prüfer mit Zufallssuffix;
  // der Gesamtlauf endet wie zuvor als Administrator auf /users und die folgenden
  // Klinik-Nord-Aufräumschritte bleiben unverändert.
  const us44Suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  const us44ClientName = `Freigabe ${us44Suffix}`
  us44ManagerName = `rauchtest-us44-m-${randomBytes(4).toString('hex')}`
  us44InspectorName = `rauchtest-us44-p-${randomBytes(4).toString('hex')}`
  const us44ManagerInitialPassword = `M44-${randomBytes(24).toString('base64url')}!`
  const us44ManagerPassword = `M44-${randomBytes(24).toString('base64url')}!`
  const us44InspectorInitialPassword = `P44-${randomBytes(24).toString('base64url')}!`
  const us44InspectorPassword = `P44-${randomBytes(24).toString('base64url')}!`
  const us44CategoryName = `Kategorie ${us44Suffix}`
  const us44CheckTypeName = `Prüfmerkmal ${us44Suffix}`
  const us44UnitName = `Prüfobjekt ${us44Suffix}`
  const us44StandardQualityType = `Standardmerkmal ${us44Suffix}`
  const us44ReserveQualityType = `Reservemerkmal ${us44Suffix}`
  const us44ClientPath = `/my-clients/${encodeURIComponent(us44ClientName)}`
  const us44ProfileListPath = `${us44ClientPath}/profiles`
  const us44ProfilePath = (name) => `${us44ProfileListPath}/${encodeURIComponent(name)}`
  const us44ClientApi = `/api/clients/${encodeURIComponent(us44ClientName)}`
  await step('US-4.4 Eigenen Mandanten, Manager und Prüfer anlegen', async () => {
    if (loggedIn) {
      await logout('US-4.4 vor eigener Datenanlage abmelden')
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.4 Administrator anmelden')
      loggedIn = false
    } else {
      await navigateDirect(`${baseUrl}/login`)
      await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.4 Administrator anmelden')
    }
    await fill('#username', 'security_admin'); await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'US-4.4 Administrator angemeldet')
    loggedIn = true

    const createUser = async (username, password, label) => {
      await navigateDirect(`${baseUrl}/users/new`)
      await waitExpression(`location.pathname==='/users/new'&&!!document.querySelector('#new-username')`, `${label}: Benutzerformular`)
      await fill('#new-username', username); await fill('#initial-password', password)
      await click(`document.querySelector('button[type=submit]')`, `${label}: Benutzer anlegen`)
      await waitExpression(`location.pathname==='/users'&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(username)}))`, `${label}: Benutzer in Liste`)
    }
    await createUser(us44ManagerName, us44ManagerInitialPassword, 'US-4.4 eigener Manager')
    us44ManagerCreated = true
    await createUser(us44InspectorName, us44InspectorInitialPassword, 'US-4.4 eigener Prüfer')
    us44InspectorCreated = true
    const created = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const client=await fetch('/api/clients',{method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(us44ClientName)}}),cache:'no-store'});if(client.status!==201)return {where:'Mandant',status:client.status}
      const manager=await fetch(${JSON.stringify(`${us44ClientApi}/managers`)},{method:'POST',headers,body:JSON.stringify({username:${JSON.stringify(us44ManagerName)}}),cache:'no-store'});if(manager.status!==201)return {where:'Manager',status:manager.status}
      return {where:'Prüfer wird später vom Manager zugeordnet',status:201}
    })()`)
    await require(created.status===201, `US-4.4 Mandant/Managerzuordnung fehlgeschlagen: ${created.where} ${created.status}`)

    await logout('US-4.4 Administrator vor Manageranmeldung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.4 eigenen Manager anmelden')
    loggedIn = false
    await fill('#username', us44ManagerName); await fill('#password', us44ManagerInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 eigenen Manager anmelden')
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('#current-password')`, 'US-4.4 Manager muss Passwort wechseln')
    await fill('#current-password', us44ManagerInitialPassword); await fill('#new-password', us44ManagerPassword); await fill('#repeat-password', us44ManagerPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 Managerpasswort wechseln')
    await waitExpression(`location.pathname!=='/login'&&document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(us44ManagerName)})`, 'US-4.4 Manager nach Passwortwechsel angemeldet')
    loggedIn = true

    await navigateDirect(`${baseUrl}${us44ClientPath}/inspectors`)
    await waitExpression(`!!document.querySelector('[role=combobox]')`, 'US-4.4 Prüferzuordnung für eigenen Mandanten')
    await fill('[role=combobox]', us44InspectorName)
    await waitExpression(`[...document.querySelectorAll('[role=option]')].some(option=>option.textContent.trim()===${JSON.stringify(us44InspectorName)})`, 'US-4.4 eigener Prüfer auswählbar')
    await pressKey('ArrowDown', 'ArrowDown', 40); await pressKey('Enter', 'Enter', 13)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 eigenen Prüfer zuordnen')
    await waitExpression(`document.querySelector('.assignment-list')?.innerText.includes(${JSON.stringify(us44InspectorName)})`, 'US-4.4 Prüfer dem eigenen Mandanten zugeordnet')
    return 'Eigener Mandant mit zufälligem Manager und zugeordnetem Prüfer; Manager angemeldet'
  })
  await step('US-4.4 Zwei Profile mit Inhalt freigeben', async () => {
    const draft = await evaluate(`(async()=>{
      const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const headers={'Content-Type':'application/json','X-CSRF-Token':session.csrfToken};const post=async(path,body)=>fetch(path,{method:'POST',headers,body:JSON.stringify(body),cache:'no-store'}).then(r=>r.status)
      const category=await post(${JSON.stringify(`${us44ClientApi}/categories`)},{name:${JSON.stringify(us44CategoryName)}})
      const type=await post(${JSON.stringify(`${us44ClientApi}/check-element-types`)},{name:${JSON.stringify(us44CheckTypeName)},unit:'Stück'})
      const assignment=await post(${JSON.stringify(`${us44ClientApi}/categories/${encodeURIComponent(us44CategoryName)}/check-element-types`)},{checkElementType:${JSON.stringify(us44CheckTypeName)},importance:5})
      const unit=await post(${JSON.stringify(`${us44ClientApi}/units-under-test`)},{name:${JSON.stringify(us44UnitName)},category:${JSON.stringify(us44CategoryName)}})
      const standard=await post(${JSON.stringify(`${us44ClientApi}/profiles`)},{name:'Standard'})
      const reserve=await post(${JSON.stringify(`${us44ClientApi}/profiles`)},{name:'Reserve'})
      const standardType=await post(${JSON.stringify(`${us44ClientApi}/profiles/Standard/quality-element-types`)},{name:${JSON.stringify(us44StandardQualityType)}})
      const reserveType=await post(${JSON.stringify(`${us44ClientApi}/profiles/Reserve/quality-element-types`)},{name:${JSON.stringify(us44ReserveQualityType)}})
      return {category,type,assignment,unit,standard,reserve,standardType,reserveType}
    })()`)
    await require(Object.values(draft).every(status=>status===201), `US-4.4 Prüfschema/Profile konnten nicht angelegt werden: ${JSON.stringify(draft)}`)
    for (const profileName of ['Standard', 'Reserve']) {
      const detailPath = us44ProfilePath(profileName)
      await navigateDirect(`${baseUrl}${detailPath}`)
      const releaseAction = ` [...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
      await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&document.querySelector('.profile-release [role=status]')?.textContent.trim()==='Noch nicht freigegeben'&&!!${releaseAction}`, `US-4.4 ${profileName} mit Inhalt und Freigabeaktion`)
      await click(releaseAction, `US-4.4 ${profileName} Freigabedialog öffnen`)
      await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Version 1')`, `US-4.4 ${profileName} Freigabedialog nennt Version 1`)
      await clickText('dialog[open] button', 'Prüfprofil freigeben', `US-4.4 ${profileName} Version 1 freigeben`)
      const deleteAction = `button[aria-label=${JSON.stringify(`Prüfprofil ‚${profileName}‘ löschen`)}]`
      await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')&&[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Keine Änderungen seit Version 1'))&&!document.querySelector(${JSON.stringify(deleteAction)})`, `US-4.4 ${profileName} ist freigegeben und nicht löschbar`)
    }
    return 'Standard und Reserve enthalten je einen Qualitätsmerkmaltyp und sind unverändert als Version 1 freigegeben'
  })
  await step('US-4.4 Gemeinsames Prüfschema und profilbezogene Änderung', async () => {
    const schemaChange = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${us44ClientApi}/units-under-test`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({name:${JSON.stringify(`${us44UnitName} 2`)},category:${JSON.stringify(us44CategoryName)}}),cache:'no-store'});return response.status})()`)
    await require(schemaChange===201, `US-4.4 gemeinsame Schemaänderung fehlgeschlagen: ${schemaChange}`)
    for (const profileName of ['Standard', 'Reserve']) {
      const detailPath = us44ProfilePath(profileName)
      await navigateDirect(`${baseUrl}${detailPath}`)
      await waitExpression(`location.pathname===${JSON.stringify(detailPath)}&&!!document.querySelector('.profile-release [role=status]')`, `US-4.4 Freigabe für ${profileName} nach Schemaänderung`)
      await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema'))&&[...document.querySelectorAll('.profile-release button')].some(button=>button.textContent.trim()==='Prüfprofil freigeben')`, `US-4.4 ${profileName} erkennt gemeinsames Prüfschema`)
    }
    const profileChange = await evaluate(`(async()=>{const session=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const response=await fetch(${JSON.stringify(`${us44ClientApi}/profiles/Standard/quality-elements`)},{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({category:${JSON.stringify(us44CategoryName)},checkElementType:${JSON.stringify(us44CheckTypeName)},qualityElementType:${JSON.stringify(us44StandardQualityType)}}),cache:'no-store'});return response.status})()`)
    await require(profileChange===201, `US-4.4 Qualitätsmerkmaländerung an Standard fehlgeschlagen: ${profileChange}`)
    const standardPath = us44ProfilePath('Standard')
    await navigateDirect(`${baseUrl}${standardPath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema, Prüfprofil'))`, 'US-4.4 Standard nennt Prüfschema und Prüfprofil')
    const reservePath = us44ProfilePath('Reserve')
    await navigateDirect(`${baseUrl}${reservePath}`)
    await waitExpression(`[...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Seit Version 1 geändert: Prüfschema'))&&! [...document.querySelectorAll('.profile-release [role=status]')].some(status=>status.textContent.includes('Prüfprofil'))`, 'US-4.4 Reserve nennt nur das Prüfschema, nicht Prüfprofil')
    return 'Beide Version-1-Profile erkennen die Schemaänderung; nur Standard nennt zusätzlich „Prüfprofil“'
  })
  await step('US-4.4 Prüfer und Administrator ohne Freigabe', async () => {
    const profilePath = us44ProfilePath('Standard')
    await logout('US-4.4 Manager vor Prüferprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.4 eigenen Prüfer anmelden')
    loggedIn = false
    await fill('#username', us44InspectorName); await fill('#password', us44InspectorInitialPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 eigenen Prüfer anmelden')
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('#current-password')`, 'US-4.4 Prüfer muss Passwort wechseln')
    await fill('#current-password', us44InspectorInitialPassword); await fill('#new-password', us44InspectorPassword); await fill('#repeat-password', us44InspectorPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 Prüferpasswort wechseln')
    await waitExpression(`location.pathname!=='/login'&&document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(us44InspectorName)})`, 'US-4.4 Prüfer nach Passwortwechsel angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${profilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'US-4.4 Prüfer erhält Keine Berechtigung am Profil')
    await require(await evaluate(`!document.querySelector('.profile-release')&&!document.body.innerText.includes('Freigabe')`), 'US-4.4 Prüfer sieht keinen Freigabeabschnitt')

    await logout('US-4.4 Prüfer vor Administratorprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.4 Administrator anmelden')
    loggedIn = false
    await fill('#username', 'security_admin'); await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 als Administrator anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'US-4.4 Administrator angemeldet')
    loggedIn = true
    await navigateDirect(`${baseUrl}${profilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(profilePath)}&&document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'&&document.body.innerText.includes('Sie dürfen diese Seite nicht aufrufen.')`, 'US-4.4 Administrator erhält Keine Berechtigung am Profil')
    await require(await evaluate(`!document.querySelector('.profile-release')&&!document.body.innerText.includes('Freigabe')`), 'US-4.4 Administrator sieht keinen Freigabeabschnitt')
    return 'Prüfer und Administrator erhalten am Profil Keine Berechtigung; der Freigabeabschnitt fehlt in beiden Ansichten'
  })
  await step('US-4.4 Mandantengrenze Freigabe', async () => {
    await logout('US-4.4 Administrator vor eigener Managerprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.4 eigenen Manager anmelden')
    loggedIn = false
    await fill('#username', us44ManagerName); await fill('#password', us44ManagerPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 eigenen Manager anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(us44ManagerName)})`, 'US-4.4 eigener Manager angemeldet')
    loggedIn = true
    const foreignProfilePath = `${demoProfilePath}`
    await navigateDirect(`${baseUrl}${foreignProfilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(foreignProfilePath)}&&document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`, 'US-4.4 fremde Profiladresse zeigt Nicht-gefunden-Meldung')
    await require(await evaluate(`!document.querySelector('.profile-release')&&! [...document.querySelectorAll('button,a')].some(control=>control.textContent.includes('Prüfprofil freigeben'))`), 'US-4.4 fremde Profiladresse bietet keine Freigabeaktion')
    return 'Eigener Manager sieht unter Klinik Nords Profiladresse „Dieser Mandant existiert nicht mehr.“; keine Freigabeaktion'
  })
  await step('US-4.4 Eigenen Mandanten und Benutzer aufräumen', async () => {
    await logout('US-4.4 Manager vor Mandantenbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.4 Administrator zur Mandantenbereinigung anmelden')
    loggedIn = false
    await fill('#username', 'security_admin'); await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.4 Administrator zur Mandantenbereinigung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'US-4.4 Administrator für Mandantenbereinigung angemeldet')
    loggedIn = true
    const clientRemoved = await deleteClientAsAdministrator(us44ClientName, 'US-4.4 eigenen Mandanten bereinigen')
    await require(clientRemoved===204, `US-4.4 eigener Mandant konnte nicht entfernt werden: ${clientRemoved}`)
    for (const username of [us44InspectorName, us44ManagerName]) {
      await navigateDirect(`${baseUrl}/users`)
      await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')`, `US-4.4 Benutzerliste zum Aufräumen: ${username}`)
      await clickText('table a', username, `US-4.4 ${username} zum Löschen öffnen`)
      await waitExpression(`location.pathname===${JSON.stringify(`/users/${username}`)}&&[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Benutzer löschen')`, `US-4.4 Löschaktion für ${username}`)
      await clickText('button', 'Benutzer löschen', `US-4.4 ${username} Löschdialog öffnen`)
      await waitExpression(`!!document.querySelector('dialog[open]')`, `US-4.4 ${username} Löschdialog`)
      await clickText('dialog[open] button', 'Benutzer löschen', `US-4.4 ${username} entfernen`)
      await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(username)}))`, `US-4.4 ${username} entfernt`)
      if (username === us44InspectorName) us44InspectorCreated = false
      if (username === us44ManagerName) us44ManagerCreated = false
    }
    return 'Mandant mit beiden freigegebenen Profilen in einem Zug entfernt; Zusatzkonten bereinigt; Administrator auf /users'
  })
  // Position: nach US-4.4 und vor Demo-Aufräumen. Beide Stories erstellen eigene
  // Manager/Mandanten mit Zufallssuffix; Folgezustand jeweils Administrator auf /users.
  const us45Suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  us45ManagerName = `rauchtest-us45-${randomBytes(4).toString('hex')}`
  us45ClientName = `Profil schützen ${us45Suffix}`
  const us45ManagerPassword = `M45-${randomBytes(24).toString('base64url')}!`
  const us45ManagerNewPassword = `M45-${randomBytes(24).toString('base64url')}!`
  const us45DraftName = `Entwurf ${us45Suffix}`
  const us45ReleasedName = `Freigegeben ${us45Suffix}`
  const us45ClientApi = `/api/clients/${encodeURIComponent(us45ClientName)}`
  const us45ListPath = `/my-clients/${encodeURIComponent(us45ClientName)}/profiles`
  const us45ProfilePath = (name) => `${us45ListPath}/${encodeURIComponent(name)}`
  await step('US-4.5 eigenen Manager und Mandanten anlegen', async () => {
    await ensureAdministrator('US-4.5 Vorbereitung')
    await navigateDirect(`${baseUrl}/users/new`)
    await waitExpression(`location.pathname==='/users/new'&&!!document.querySelector('#new-username')`, 'US-4.5 Managerformular')
    await fill('#new-username', us45ManagerName); await fill('#initial-password', us45ManagerPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.5 Manager anlegen')
    await waitExpression(`location.pathname==='/users'&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(us45ManagerName)}))`, 'US-4.5 Manager in Benutzerliste')
    us45ManagerCreated = true
    const setup = await evaluate(`(async()=>{
      const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken}
      const c=await fetch('/api/clients',{method:'POST',headers:h,body:JSON.stringify({name:${JSON.stringify(us45ClientName)}}),cache:'no-store'});if(c.status!==201)return c.status
      return fetch(${JSON.stringify(`${us45ClientApi}/managers`)},{method:'POST',headers:h,body:JSON.stringify({username:${JSON.stringify(us45ManagerName)}}),cache:'no-store'}).then(r=>r.status)
    })()`)
    await require(setup===201, `US-4.5 Mandant/Managerzuordnung: ${setup}`)
    us45ClientCreated = true
    await logout('US-4.5 Administrator abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.5 Manager anmelden')
    loggedIn=false
    await fill('#username',us45ManagerName);await fill('#password',us45ManagerPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.5 als Manager anmelden')
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('#current-password')`, 'US-4.5 Passwortwechsel')
    await fill('#current-password',us45ManagerPassword);await fill('#new-password',us45ManagerNewPassword);await fill('#repeat-password',us45ManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.5 Managerpasswort wechseln')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(us45ManagerName)})`, 'US-4.5 Manager angemeldet')
    loggedIn=true
    const created = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const post=async(path,name)=>fetch(path,{method:'POST',headers:h,body:JSON.stringify({name}),cache:'no-store'}).then(r=>r.status);return [await post(${JSON.stringify(`${us45ClientApi}/profiles`)},${JSON.stringify(us45DraftName)}),await post(${JSON.stringify(`${us45ClientApi}/profiles`)},${JSON.stringify(us45ReleasedName)})]})()`)
    await require(created.every(status=>status===201), `US-4.5 Prüfprofile konnten nicht angelegt werden: ${created}`)
    return 'Eigener Mandant, Manager und zwei unveröffentlichte Prüfprofile; Manager bleibt angemeldet'
  })
  await step('US-4.5 nie freigegebenes Profil löschen -> Dialog ohne Versionen, 204', async () => {
    const path=us45ProfilePath(us45DraftName)
    const trigger=`button[aria-label=${JSON.stringify(`Prüfprofil ‚${us45DraftName}‘ löschen`)}]`
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector(${JSON.stringify(trigger)})`, 'US-4.5 Löschaktion des Entwurfs')
    const before=profileDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'US-4.5 Entwurf löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.5 sicherer Anfangsfokus')
    const description=await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`)
    await require(!description.includes('Version'), `US-4.5 Entwurfsdialog nennt unerwartet Versionen: ${description}`)
    await clickText('dialog[open] button','Prüfprofil löschen','US-4.5 Entwurf bestätigen')
    await waitExpression(`location.pathname===${JSON.stringify(us45ListPath)}&&! [...document.querySelectorAll('tbody a')].some(a=>a.textContent.trim()===${JSON.stringify(us45DraftName)})&&document.activeElement===document.querySelector('h1')`, 'US-4.5 Entwurf entfernt, Liste fokussiert')
    await require(profileDeleteRequests.length===before+1&&profileDeleteRequests.at(-1)?.status===204, `US-4.5 Profil-DELETE erwartet genau 204: ${profileDeleteRequests.length-before}/${profileDeleteRequests.at(-1)?.status}`)
    return 'Dialog ohne Versionskaskade; genau ein DELETE 204; Fokus auf h1'
  })
  await step('US-4.5 freigegebenes Profil bleibt auf derselben Seite unlöschbar', async () => {
    const path=us45ProfilePath(us45ReleasedName)
    await navigateDirect(`${baseUrl}${path}`)
    const releaseAction=`[...document.querySelectorAll('.profile-release button')].find(button=>button.textContent.trim()==='Prüfprofil freigeben')`
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!${releaseAction}`, 'US-4.5 Freigabeaktion des Profils')
    await click(releaseAction,'US-4.5 Freigabedialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.5 Freigabe sicher abbrechen/bestätigen')
    await clickText('dialog[open] button','Prüfprofil freigeben','US-4.5 Profil freigeben')
    await waitExpression(`!document.querySelector('dialog[open]')&&document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')&&!document.querySelector(${JSON.stringify(`button[aria-label="Prüfprofil ‚${us45ReleasedName}‘ löschen"]`)})`, 'US-4.5 Profil nach Freigabe ohne Löschaktion')
    const hint=await evaluate(`document.querySelector('.profile-detail__delete-hint')?.textContent.trim()??''`)
    await require(hint==='Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.', `US-4.5 Hinweis weicht ab: ${hint}`)
    return 'Auf derselben Seite verschwindet die Löschaktion; Hinweis vollständig sichtbar'
  })
  await step('US-4.5 bereinigten Mandanten und Manager entfernen', async () => {
    const status=await deleteClientAsAdministrator(us45ClientName,'US-4.5 Mandant bereinigen')
    await require(status===204, `US-4.5 Mandant konnte nicht entfernt werden: ${status}`)
    us45ClientCreated=false
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')`, 'US-4.5 Benutzerliste für Managerbereinigung')
    await clickText('table a',us45ManagerName,'US-4.5 eigenen Manager öffnen')
    await waitExpression(`location.pathname===${JSON.stringify(`/users/${us45ManagerName}`)}&&[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Benutzer löschen')`, 'US-4.5 Managerdetail und Löschaktion')
    await clickText('button','Benutzer löschen','US-4.5 Manager löschen öffnen')
    await clickText('dialog[open] button','Benutzer löschen','US-4.5 Manager löschen')
    await waitExpression(`location.pathname==='/users'&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(us45ManagerName)}))`, 'US-4.5 Manager entfernt')
    us45ManagerCreated=false
    return 'Mandant inklusive Freigabe entfernt; Manager bereinigt; Administrator auf /users'
  })
  const us46Suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  us46ClientName = `Alles löschen ${us46Suffix}`
  const us46ClientApi = `/api/clients/${encodeURIComponent(us46ClientName)}`
  const us46ClientPath = `/clients/${encodeURIComponent(us46ClientName)}/rename`
  const us46DeleteTrigger = `button[aria-label=${JSON.stringify(`Mandant ‚${us46ClientName}‘ mit allen Daten löschen`)}]`
  await step('US-4.6 eigenen Manager und Mandant mit allen Datentypen anlegen', async () => {
    await ensureAdministrator('US-4.6 Vorbereitung')
    const assigned=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const c=await fetch('/api/clients',{method:'POST',headers:h,body:JSON.stringify({name:${JSON.stringify(us46ClientName)}}),cache:'no-store'});if(c.status!==201)return c.status;return fetch(${JSON.stringify(`${us46ClientApi}/managers`)},{method:'POST',headers:h,body:JSON.stringify({username:'anna'}),cache:'no-store'}).then(r=>r.status)})()`)
    await require(assigned===201, `US-4.6 Mandant/Managerzuordnung: ${assigned}`)
    us46ClientCreated=true
    await logout('US-4.6 Administrator abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.6 Manager anmelden')
    loggedIn=false
    await fill('#username','anna');await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'US-4.6 als Manager anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'US-4.6 Manager angemeldet')
    loggedIn=true
    const setup=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const post=async(path,body)=>fetch(path,{method:'POST',headers:h,body:JSON.stringify(body),cache:'no-store'});const profile=await post(${JSON.stringify(`${us46ClientApi}/profiles`)},{name:'Entwurf'});const released=await post(${JSON.stringify(`${us46ClientApi}/profiles`)},{name:'Freigegeben'});const category=await post(${JSON.stringify(`${us46ClientApi}/categories`)},{name:'Kategorie'});const type=await post(${JSON.stringify(`${us46ClientApi}/check-element-types`)},{name:'Prüfmerkmal',unit:'Stück'});const unit=await post(${JSON.stringify(`${us46ClientApi}/units-under-test`)},{name:'Prüfobjekt',category:'Kategorie'});const releaseStatus=await fetch(${JSON.stringify(`${us46ClientApi}/profiles/Freigegeben/release`)},{cache:'no-store'}).then(r=>r.json());const release=await post(${JSON.stringify(`${us46ClientApi}/profiles/Freigegeben/releases`)},{changeToken:releaseStatus.changeToken});return [profile.status,released.status,category.status,type.status,unit.status,release.status]})()`)
    await require(setup.length===6&&setup.every(status=>status===201), `US-4.6 Datenanlage fehlgeschlagen: ${setup}`)
    return 'Mandant mit zwei Profilen (eines freigegeben), Kategorie, Prüfmerkmaltyp und Prüfobjekt angelegt'
  })
  await step('US-4.6 Dialog nennt Inhalt und Abbruch stellt Fokus wieder her', async () => {
    await ensureAdministrator('US-4.6 Löschdialog öffnen')
    await navigateDirect(`${baseUrl}${us46ClientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(us46ClientPath)}&&!!document.querySelector(${JSON.stringify(us46DeleteTrigger)})`, 'US-4.6 Löschaktion für befüllten Mandanten')
    await click(`document.querySelector(${JSON.stringify(us46DeleteTrigger)})`,'US-4.6 Löschdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.6 sicherer Anfangsfokus')
    const dialog=await evaluate(`({title:document.querySelector('dialog[open] h2')?.textContent.trim(),description:document.querySelector('dialog[open] p')?.textContent.trim()})`)
    await require(dialog.title===`Mandant ‚${us46ClientName}‘ mit allen Daten löschen?`, `US-4.6 Dialogtitel falsch: ${dialog.title}`)
    for (const phrase of ['Endgültig entfernt werden:','2 Prüfprofile','davon 1 freigegebenes Prüfprofil','1 Kategorie','1 Prüfmerkmaltyp','1 Prüfobjekt','Das lässt sich nicht rückgängig machen.']) {
      await require(dialog.description.includes(phrase), `US-4.6 Dialog nennt '${phrase}' nicht: ${dialog.description}`)
    }
    const before=clientDeleteRequests.length
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]')&&document.activeElement===document.querySelector(${JSON.stringify(us46DeleteTrigger)})`, 'US-4.6 Escape schließt Dialog und stellt Fokus wieder her')
    await require(clientDeleteRequests.length===before, 'US-4.6 Abbrechen per Escape darf kein DELETE senden')
    return '2 Prüfprofile (1 freigegeben), 1 Kategorie, 1 Prüfmerkmaltyp und 1 Prüfobjekt; Escape ohne DELETE und Rückfokus'
  })
  await step('US-4.6 Dialog bei 320 px ohne horizontalen Seitenscroll', async () => {
    await click(`document.querySelector(${JSON.stringify(us46DeleteTrigger)})`,'US-4.6 Dialog bei 320 px öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'US-4.6 Dialog sichtbar')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try {
      const widths=await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(widths.scroll<=widths.client&&widths.client<=320, `US-4.6 Dialog erzeugt horizontalen Seitenscroll: ${JSON.stringify(widths)}`)
      await require(await evaluate(`document.querySelector('dialog[open]')?.getBoundingClientRect().width<=320`), 'US-4.6 Dialog ist breiter als der Viewport')
    } finally { await restoreWindowViewport() }
    await clickText('dialog[open] button','Abbrechen','US-4.6 responsiven Dialog abbrechen')
    await waitExpression(`!document.querySelector('dialog[open]')`, 'US-4.6 responsiver Abbruch')
    return '320 px ohne horizontalen Seitenscroll; Dialog bleibt bedienbar'
  })
  await step('US-4.6 Mandant mit sämtlichen Daten in einem DELETE löschen', async () => {
    await click(`document.querySelector(${JSON.stringify(us46DeleteTrigger)})`,'US-4.6 Löschdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`, 'US-4.6 sicherer Fokus vor Bestätigung')
    const before=clientDeleteRequests.length
    await click(`document.querySelector('dialog[open] button.button--danger')`,'US-4.6 Mandant endgültig löschen')
    await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(us46ClientName)}))&&document.activeElement===document.querySelector('h1')`, 'US-4.6 Mandant entfernt, Liste und h1-Fokus')
    await require(clientDeleteRequests.length===before+1&&clientDeleteRequests.at(-1)?.status===204, `US-4.6 erwartet genau ein DELETE 204, erhielt ${clientDeleteRequests.length-before}/${clientDeleteRequests.at(-1)?.status}`)
    us46ClientCreated=false
    return 'Genau ein DELETE 204; Mandant aus Liste entfernt; h1-Fokus'
  })
  await step('US-4.6 gelöschten Mandanten im Managerzugang nicht mehr zeigen', async () => {
    await logout('US-4.6 Administrator vor Managerprüfung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'US-4.6 anna anmelden')
    loggedIn=false
    await fill('#username','anna');await fill('#password',onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'US-4.6 als anna anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'US-4.6 anna angemeldet')
    loggedIn=true
    const clients=await evaluate(`fetch('/api/my/clients',{cache:'no-store'}).then(r=>r.json()).then(b=>b.clients?.map(c=>c.name)??[])`)
    await require(!clients.includes(us46ClientName), 'US-4.6 gelöschter Mandant bleibt im Managerzugang sichtbar')
    await ensureAdministrator('US-4.6 Managerbereinigung')
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')`, 'US-4.6 Benutzerliste')
    return 'Gelöschter Mandant im Managerzugang nicht sichtbar; Administrator auf /users'
  })
  // US-4.9/4.10 legen weiterhin ihre eigenen Daten an; US-4.8/4.11 lesen die Datenbasis weiter unten.
  async function prepareCheckStory(prefix, options = {}) {
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const client = `Prüfungen ${suffix}`
    const manager = `rauchtest-${prefix.replaceAll('.', '').replaceAll('-', '').toLowerCase()}-${randomBytes(4).toString('hex')}`
    const inspector = `rauchtest-i-${randomBytes(4).toString('hex')}`
    const secondInspector = `rauchtest-j-${randomBytes(4).toString('hex')}`
    const initialPassword = `T-${randomBytes(24).toString('base64url')}!`
    const managerPassword = `T-${randomBytes(24).toString('base64url')}!`
    const inspectorPassword = `T-${randomBytes(24).toString('base64url')}!`
    const secondPassword = `T-${randomBytes(24).toString('base64url')}!`
    const api = `/api/clients/${encodeURIComponent(client)}`
    const category = `Sanitär ${suffix}`
    const checkType = `Sauberkeit ${suffix}`
    const qualityType = `Sichtbar ${suffix}`
    const profile = `Standard ${suffix}`
    const draft = `Entwurf ${suffix}`
    const adminPassword = onlyPrefix ? seed.admin.password : newPassword
    await ensureAdministrator(`${prefix} Einrichtung`)
    const createUser = async (username, password) => {
      await navigateDirect(`${baseUrl}/users/new`)
      await waitExpression(`location.pathname==='/users/new'&&!!document.querySelector('#new-username')`, `${prefix} Benutzerformular`)
      await fill('#new-username', username); await fill('#initial-password', password)
      await click(`document.querySelector('button[type=submit]')`, `${prefix} Benutzer anlegen`)
      waveCheckUsers.push(username)
      await waitExpression(`location.pathname==='/users'&&[...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(username)}))`, `${prefix} Benutzer angelegt`)
    }
    await createUser(manager, initialPassword)
    await createUser(inspector, inspectorPassword)
    if (options.secondInspector) await createUser(secondInspector, secondPassword)
    const created = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:h,body:JSON.stringify(body),cache:'no-store'});return {status:r.status,body:await r.json().catch(()=>({}))}};const c=await post('/api/clients',{name:${JSON.stringify(client)}});if(c.status!==201)return {where:'Mandant',status:c.status};const m=await post(${JSON.stringify(`${api}/managers`)},{username:${JSON.stringify(manager)}});return {where:'Manager',status:m.status}})()`)
    await require(created.status===201, `${prefix} Mandant/Managerzuordnung: ${created.where} ${created.status}`)
    us45ClientCreated = true; us45ClientName = client; us45ManagerCreated = true; us45ManagerName = manager
    await logout(`${prefix} Administrator abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${prefix} Manager anmelden`)
    loggedIn=false
    await fill('#username',manager); await fill('#password',initialPassword)
    await click(`document.querySelector('button[type=submit]')`, `${prefix} Manager anmelden`)
    await waitExpression(`location.pathname==='/password'&&!!document.querySelector('#current-password')`, `${prefix} Manager Passwortwechsel`)
    await fill('#current-password',initialPassword); await fill('#new-password',managerPassword); await fill('#repeat-password',managerPassword)
    await click(`document.querySelector('button[type=submit]')`, `${prefix} Manager Passwort speichern`)
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(manager)})`, `${prefix} Manager angemeldet`)
    loggedIn=true
    const fixture = await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:h,body:JSON.stringify(body),cache:'no-store'});return r.status};const get=async(path)=>fetch(path,{cache:'no-store'}).then(r=>r.json());const result=[];for(const name of [${JSON.stringify(inspector)},${options.secondInspector ? JSON.stringify(secondInspector) : 'null'}])if(name)result.push(await post(${JSON.stringify(`${api}/inspectors`)},{username:name}));result.push(await post(${JSON.stringify(`${api}/categories`)},{name:${JSON.stringify(category)}}));result.push(await post(${JSON.stringify(`${api}/check-element-types`)},{name:${JSON.stringify(checkType)},unit:'Stück'}));result.push(await post(${JSON.stringify(`${api}/categories/${encodeURIComponent(category)}/check-element-types`)},{checkElementType:${JSON.stringify(checkType)},importance:5}));for(const unit of ['WC 10','WC 2']){result.push(await post(${JSON.stringify(`${api}/units-under-test`)},{name:unit,category:${JSON.stringify(category)}}));result.push(await post(${JSON.stringify(`${api}/units-under-test/`)}+encodeURIComponent(unit)+'/check-elements',{checkElementType:${JSON.stringify(checkType)},defaultQuantity:1}))}for(const name of [${JSON.stringify(profile)},${JSON.stringify(draft)}])result.push(await post(${JSON.stringify(`${api}/profiles`)},{name}));result.push(await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-element-types`)},{name:${JSON.stringify(qualityType)}}));result.push(await post(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/quality-elements`)},{category:${JSON.stringify(category)},checkElementType:${JSON.stringify(checkType)},qualityElementType:${JSON.stringify(qualityType)}}));const state=await get(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/release`)});if(!state.changeToken)return {result,state,release:0};const release=await fetch(${JSON.stringify(`${api}/profiles/${encodeURIComponent(profile)}/releases`)},{method:'POST',headers:h,body:JSON.stringify({changeToken:state.changeToken}),cache:'no-store'});result.push(release.status);return {result,state,release:release.status}})()`)
    await require(fixture.result.every((status)=>status===201)&&fixture.release===201, `${prefix} Prüfschema/Profilanlage fehlgeschlagen: ${JSON.stringify(fixture)}`)
    return { suffix, client, manager, inspector, secondInspector:options.secondInspector?secondInspector:undefined, managerPassword, inspectorPassword, secondPassword, api, profile, draft, category, checkType, qualityType, clientPath:`/my-clients/${encodeURIComponent(client)}`, listPath:`/my-clients/${encodeURIComponent(client)}/checks`, profilePath:`/my-clients/${encodeURIComponent(client)}/checks/new`, adminPassword }
  }
  async function removeCheckStoryUsers(data, label) {
    await deleteClientAsAdministrator(data.client, `${label} Mandant bereinigen`)
    us45ClientCreated=false; us45ManagerCreated=false
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')`, `${label} Benutzerliste`)
    for (const username of [data.manager, data.inspector, ...(data.secondInspector ? [data.secondInspector] : [])]) {
      await waitExpression(`!![...document.querySelectorAll('tbody a')].find(link=>link.textContent.trim()===${JSON.stringify(username)})`, `${label} ${username} vorhanden`)
      await click(` [...document.querySelectorAll('tbody a')].find(link=>link.textContent.trim()===${JSON.stringify(username)})`, `${label} ${username} öffnen`)
      await waitExpression(`location.pathname===${JSON.stringify(`/users/${username}`)}&&!![...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Benutzer löschen')`, `${label} Benutzerlöschaktion`)
      await clickText('button','Benutzer löschen',`${label} Löschen bestätigen`)
      await waitExpression(`!!document.querySelector('dialog[open]')`,`${label} Löschdialog`)
      await clickText('dialog[open] button','Benutzer löschen',`${label} Benutzer löschen`)
      await waitExpression(`location.pathname==='/users'&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(username)}))`,`${label} Benutzer entfernt`)
      const index=waveCheckUsers.indexOf(username); if(index>=0) waveCheckUsers.splice(index,1)
      if(username===data.manager) us45ManagerCreated=false
    }
  }
  async function loginCheckInspector(data, usernameKey, passwordKey, label) {
    if (await evaluate(`location.pathname!=='/login'`)) await logout(`${label} vorher abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,`${label} Login`)
    loggedIn=false
    await fill('#username',data[usernameKey]); await fill('#password',data[passwordKey])
    await click(`document.querySelector('button[type=submit]')`,`${label} anmelden`)
    await waitExpression(`location.pathname==='/password'||(location.pathname!=='/login'&&document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(data[usernameKey])}))`,`${label} Anmeldung abgeschlossen`)
    if (await evaluate(`location.pathname==='/password'&&!!document.querySelector('#current-password')`)) {
      const nextPassword=`T-${randomBytes(24).toString('base64url')}!`
      await fill('#current-password',data[passwordKey]); await fill('#new-password',nextPassword); await fill('#repeat-password',nextPassword)
      await click(`document.querySelector('button[type=submit]')`,`${label} Passwort wechseln`)
      data[passwordKey]=nextPassword
    }
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(data[usernameKey])})`,`${label} angemeldet`)
    loggedIn=true
  }
  async function prepareCaptureStory(prefix) {
    const data = await prepareCheckStory(prefix, { secondInspector: true })
    data.captureProfile = `Erfassung ${data.suffix}`
    data.captureCheckType = `Erfassung ${data.suffix}`
    data.captureQualityTypes = [`Sichtbar ${data.suffix}`, `Geruch ${data.suffix}`, `Vollständig ${data.suffix}`]
    const setup = await evaluate(`(async()=>{
      const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());
      const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};
      const post=async(path,body)=>{const r=await fetch(path,{method:'POST',headers:h,body:JSON.stringify(body),cache:'no-store'});return r.status};
      const get=async(path)=>fetch(path,{cache:'no-store'}).then(r=>r.json());
      const type=${JSON.stringify(data.captureCheckType)}, profile=${JSON.stringify(data.captureProfile)};
      const results=[];
      results.push(await post(${JSON.stringify(`${data.api}/check-element-types`)},{name:type,unit:'Stück'}));
      results.push(await post(${JSON.stringify(`${data.api}/categories/${encodeURIComponent(data.category)}/check-element-types`)},{checkElementType:type,importance:4}));
      results.push(await post(${JSON.stringify(`${data.api}/units-under-test/`)}+encodeURIComponent('WC 2')+'/check-elements',{checkElementType:type,defaultQuantity:3}));
      results.push(await post(${JSON.stringify(`${data.api}/units-under-test/`)}+encodeURIComponent('WC 10')+'/check-elements',{checkElementType:type,defaultQuantity:null}));
      results.push(await post(${JSON.stringify(`${data.api}/profiles`)},{name:profile}));
      for(const name of ${JSON.stringify(data.captureQualityTypes)}) results.push(await post(${JSON.stringify(`${data.api}/profiles/`) }+encodeURIComponent(profile)+'/quality-element-types',{name}));
      for(const item of [type]) for(const quality of ${JSON.stringify(data.captureQualityTypes)})
        results.push(await post(${JSON.stringify(`${data.api}/profiles/`) }+encodeURIComponent(profile)+'/quality-elements',{category:${JSON.stringify(data.category)},checkElementType:item,qualityElementType:quality}));
      const releasePath=${JSON.stringify(`${data.api}/profiles/`)}+encodeURIComponent(profile)+'/release';
      const release=await get(releasePath);
      const released=await post(${JSON.stringify(`${data.api}/profiles/`) }+encodeURIComponent(profile)+'/releases',{changeToken:release.changeToken});
      return {results,release:released,releaseNumber:release.releaseNumber};
    })()`)
    await require(setup.results.every((status)=>status===201)&&setup.release===201, `${prefix} Erfassungsprofilanlage fehlgeschlagen: ${JSON.stringify(setup)}`)
    data.captureProfilePath=`${data.clientPath}/checks/new`
    data.captureCheckPath=`${data.listPath}`
    return data
  }
  async function startCaptureStory(data, label) {
    await loginCheckInspector(data,'inspector','inspectorPassword',`${label} Prüfer`)
    await navigateDirect(`${baseUrl}${data.captureProfilePath}`)
    const begin=`[...document.querySelectorAll('.check-profile-card button')].find(button=>button.textContent.trim()===${JSON.stringify(`Mit ${data.captureProfile} beginnen`)})`
    await waitExpression(`location.pathname===${JSON.stringify(data.captureProfilePath)}&&!!${begin}`,`${label} Profilstart`)
    const before=checkCreateRequests.length
    await click(begin,`${label} Prüfung beginnen`)
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(`${data.clientPath}/checks/`)})&&!!document.querySelector('.check-overview__units')`,`${label} Prüfungsübersicht mit Struktur`)
    const route=await evaluate(`location.pathname`)
    data.checkId=route.split('/').at(-1)
    await require(checkCreateRequests.length===before+1&&checkCreateRequests.at(-1)?.status===201,`${label} Prüfung nicht genau einmal angelegt`)
    data.capturePath=(unit,item)=>`${data.clientPath}/checks/${encodeURIComponent(data.checkId)}/units/${encodeURIComponent(unit)}/items/${encodeURIComponent(item)}`
    const structure=await evaluate(`fetch(${JSON.stringify(`${data.api}/checks/`)}+${JSON.stringify(data.checkId)},{cache:'no-store'}).then(r=>r.json())`)
    await require(structure.units.length===2&&structure.units.every((unit)=>unit.items.length===1&&unit.items[0].ratings.length===3),`${label} erwartete zwei Prüfobjekte mit je drei Bewertungen: ${JSON.stringify(structure.units.map((unit)=>({name:unit.name,items:unit.items.map((item)=>({name:item.checkElementType,ratings:item.ratings.length}))})))}`)
    const apiUnitOrder=structure.units.map((unit)=>unit.name)
    const browserUnitOrder=await evaluate(`[...document.querySelectorAll('.check-overview__unit h2')].map(heading=>heading.textContent.trim())`)
    const naturalUnitOrder=['WC 2','WC 10']
    await require(JSON.stringify(apiUnitOrder)===JSON.stringify(naturalUnitOrder)&&JSON.stringify(browserUnitOrder)===JSON.stringify(naturalUnitOrder),`${label} Prüfobjekte nicht natürlich sortiert: API=${JSON.stringify(apiUnitOrder)}, Browser=${JSON.stringify(browserUnitOrder)}`)
    data.captureUnits=apiUnitOrder
    data.captureBrowserUnits=browserUnitOrder
    return data
  }
  async function cleanCaptureStory(data, label) {
    await ensureAdministrator(`${label} bereinigen`)
    await removeCheckStoryUsers(data,label)
  }
  let us49Data
  await step('US-4.9 eigenen Mandanten, Manager, Prüfer und zweites Prüfkonto anlegen',async()=>{ us49Data=await prepareCheckStory('US-4.9',{secondInspector:true}); return 'Eigener Mandant, zwei zugeordnete Prüfer und freigegebenes Profil Version 1' })
  let us49CheckId
  await step('US-4.9 Prüfung beginnen: Doppelklick ergibt genau ein PUT',async()=>{
    await loginCheckInspector(us49Data,'inspector','inspectorPassword','US-4.9 Prüfer')
    await navigateDirect(`${baseUrl}${us49Data.profilePath}`)
    const begin=`[...document.querySelectorAll('.check-profile-card button')].find(button=>button.textContent.trim()===${JSON.stringify(`Mit ${us49Data.profile} beginnen`)})`
    await waitExpression(`location.pathname===${JSON.stringify(us49Data.profilePath)}&&!!${begin}`,'Konkrete Beginnen-Aktion der freigegebenen Karte')
    us49CheckId=await evaluate(`crypto.randomUUID()`); const before=checkCreateRequests.length
    await send('Network.emulateNetworkConditions',{offline:false,latency:700,downloadThroughput:500000,uploadThroughput:500000,connectionType:'wifi'})
    try { await doubleClick(begin,'US-4.9 Prüfung beginnen (Doppelklick)') } finally { await send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,connectionType:'wifi'}).catch(()=>undefined) }
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(`${us49Data.clientPath}/checks/`)})&&!!document.querySelector('.check-overview__units')&&document.querySelector('h1')?.textContent.includes(${JSON.stringify(us49Data.profile)})`,'US-4.9 konkrete Prüfungsübersicht mit geladener Struktur')
    const overview=await evaluate(`({path:location.pathname,heading:document.querySelector('h1')?.textContent.trim(),focus:document.activeElement===document.querySelector('h1')})`)
    await require(overview.path.includes('/checks/')&&overview.heading.includes('Version 1')&&overview.focus,`US-4.9 Zieladresse, Profilüberschrift oder Fokus unerwartet: ${JSON.stringify(overview)}`)
    us49CheckId=overview.path.split('/').at(-1)
    await waitExpression(`document.activeElement===document.querySelector('h1')`,'US-4.9 Fokus nach Navigation auf h1')
    await require(checkCreateRequests.length===before+1&&checkCreateRequests.at(-1)?.status===201,`Doppelklick erwartet genau ein PUT 201, erhielt ${checkCreateRequests.length-before}/${checkCreateRequests.at(-1)?.status}`)
    const record=await evaluate(`fetch(${JSON.stringify(`${us49Data.api}/checks`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.checks.find(c=>c.check===${JSON.stringify(us49CheckId)}))`)
    await require(record?.state==='OPEN'&&record.releaseNumber===1,`Prüfung hat unerwarteten Zustand oder Versionsstand: ${JSON.stringify(record)}`)
    return 'Genau ein PUT 201; Prüfung Version 1/offen mit Ersteller; Übersicht und h1-Fokus'
  })
  await step('US-4.9 Listenumfang für Prüfer, Manager und fremden Prüfer prüfen',async()=>{
    const mine=await evaluate(`fetch(${JSON.stringify(`${us49Data.api}/checks`)},{cache:'no-store'}).then(r=>r.json())`)
    await require(mine.checks.length===1&&!('createdBy' in mine.checks[0]),`Prüferliste zeigt nicht ausschließlich eigene Prüfung: ${JSON.stringify(mine)}`)
    await navigateDirect(`${baseUrl}${us49Data.listPath}`); await waitExpression(`location.pathname===${JSON.stringify(us49Data.listPath)}&&document.querySelector('.checks-list')?.innerText.includes('Offen')&&document.querySelector('.checks-list')?.innerText.includes('Version 1')`,'US-4.9 sichtbare Prüferliste mit Offen und Version 1')
    await logout('US-4.9 ersten Prüfer abmelden'); await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'US-4.9 zweiten Prüfer anmelden'); loggedIn=false
    await loginCheckInspector(us49Data,'secondInspector','secondPassword','US-4.9 zweiter Prüfer')
    const other=await evaluate(`fetch(${JSON.stringify(`${us49Data.api}/checks`)},{cache:'no-store'}).then(r=>r.json())`)
    await require(other.checks.length===0,`Zweiter Prüfer sieht fremde Prüfung in Liste: ${JSON.stringify(other)}`)
    const foreignPath=`${us49Data.clientPath}/checks/${us49CheckId}`
    await navigateDirect(`${baseUrl}${foreignPath}`); await waitExpression(`location.pathname===${JSON.stringify(foreignPath)}&&document.querySelector('[role=alert]')?.textContent.includes('Diese Prüfung existiert nicht oder ist nicht zugänglich.')`,'Fremde Prüfungsadresse zeigt nicht zugänglich')
    await logout('US-4.9 zweiter Prüfer abmelden'); await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'US-4.9 Manager anmelden'); loggedIn=false
    await fill('#username',us49Data.manager); await fill('#password',us49Data.managerPassword); await click(`document.querySelector('button[type=submit]')`,'US-4.9 Manager anmelden'); await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(us49Data.manager)})`,'US-4.9 Manager angemeldet'); loggedIn=true
    const managerList=await evaluate(`fetch(${JSON.stringify(`${us49Data.api}/checks`)},{cache:'no-store'}).then(r=>r.json())`)
    await require(managerList.checks.length===1&&managerList.checks[0].createdBy===us49Data.inspector&&managerList.checks[0].state==='OPEN'&&managerList.checks[0].releaseNumber===1,`Managerliste hat nicht Prüfung und Ersteller: ${JSON.stringify(managerList)}`)
    await navigateDirect(`${baseUrl}${us49Data.listPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(us49Data.listPath)}&&!!document.querySelector('.checks-list')`,'US-4.9 Managerliste für 320 px')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try {
      await waitExpression(`innerWidth===320&&document.querySelector('.checks-list')?.innerText.includes(${JSON.stringify(us49Data.inspector)})&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`,'US-4.9 Liste mit Ersteller bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`),'Prüfungsliste erzeugt bei 320 px Seitenscroll')
    } finally { await restoreWindowViewport() }
    await ensureAdministrator('US-4.9 Konten bereinigen'); await removeCheckStoryUsers(us49Data,'US-4.9')
    return 'Prüfer sieht nur eigene; zweiter Prüfer weder Liste noch Adresse; Manager sieht Ersteller/Zustand/Version; Daten entfernt'
  })
  let us410Data
  await step('US-4.10 eigenen Mandanten mit Manager, Prüfer und Prüfung anlegen',async()=>{ us410Data=await prepareCheckStory('US-4.10'); return 'Eigener Mandant mit freigegebenem Prüfprofil Version 1 und zugeordnetem Prüfer' })
  await step('US-4.10 Mandant mit Prüfung: Abbrechen und Escape ohne Wirkung',async()=>{
    await loginCheckInspector(us410Data,'inspector','inspectorPassword','US-4.10 Prüfer')
    await navigateDirect(`${baseUrl}${us410Data.profilePath}`); const begin=`[...document.querySelectorAll('.check-profile-card button')].find(button=>button.textContent.trim()===${JSON.stringify(`Mit ${us410Data.profile} beginnen`)})`; await waitExpression(`!!${begin}`,'US-4.10 Profilstart')
    await click(begin,'US-4.10 Prüfung beginnen'); await waitExpression(`location.pathname.startsWith(${JSON.stringify(`${us410Data.clientPath}/checks/`)})&&!!document.querySelector('h1')`,'US-4.10 Prüfung angelegt');
    await ensureAdministrator('US-4.10 Dialog öffnen'); await navigateDirect(`${baseUrl}/clients/${encodeURIComponent(us410Data.client)}/rename`)
    const trigger=`button[aria-label=${JSON.stringify(`Mandant ‚${us410Data.client}‘ mit allen Daten löschen`)}]`; await waitExpression(`location.pathname===${JSON.stringify(`/clients/${encodeURIComponent(us410Data.client)}/rename`)}&&!!document.querySelector(${JSON.stringify(trigger)})`,'US-4.10 konkrete Mandantenlöschaktion'); await click(`document.querySelector(${JSON.stringify(trigger)})`,'US-4.10 Löschdialog öffnen'); await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`,'US-4.10 sicherer Dialogfokus')
    const description=await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`); await require(description.includes('1 Prüfung'),`Dialog nennt nicht exakt „1 Prüfung“: ${description}`)
    const before=clientDeleteRequests.length; await clickText('dialog[open] button','Abbrechen','US-4.10 Löschen abbrechen'); await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(trigger)})`,'US-4.10 Abbruch erhält Mandant'); await require(clientDeleteRequests.length===before,'Abbrechen sendete Mandanten-DELETE')
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'US-4.10 Dialog für Escape erneut öffnen'); await waitExpression(`!!document.querySelector('dialog[open]')`,'US-4.10 Escape-Dialog geöffnet'); await pressEscape(); await waitExpression(`!document.querySelector('dialog[open]')&&!!document.querySelector(${JSON.stringify(trigger)})`,'US-4.10 Escape erhält Mandant'); await require(clientDeleteRequests.length===before,'Escape sendete Mandanten-DELETE')
    return 'Mandantendialog nennt 1 Prüfung; Abbrechen und Escape ohne DELETE'
  })
  await step('US-4.10 Mandant mit Prüfung löschen -> 204',async()=>{
    const trigger=`button[aria-label=${JSON.stringify(`Mandant ‚${us410Data.client}‘ mit allen Daten löschen`)}]`
    await waitExpression(`location.pathname===${JSON.stringify(`/clients/${encodeURIComponent(us410Data.client)}/rename`)}&&!!document.querySelector(${JSON.stringify(trigger)})`,'US-4.10 Löschaktion nach Escape')
    await click(`document.querySelector(${JSON.stringify(trigger)})`,'US-4.10 Löschdialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.activeElement?.textContent.trim()==='Abbrechen'`,'US-4.10 Dialog vor Bestätigung'); const before=clientDeleteRequests.length; await click(`document.querySelector('dialog[open] button.button--danger')`,'US-4.10 Mandant endgültig löschen'); await waitExpression(`location.pathname==='/clients'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some(row=>row.textContent.includes(${JSON.stringify(us410Data.client)}))&&document.activeElement===document.querySelector('h1')`,'US-4.10 Mandant entfernt, Liste und h1-Fokus'); await require(clientDeleteRequests.length===before+1&&clientDeleteRequests.at(-1)?.status===204,`US-4.10 erwartet ein DELETE 204, erhielt ${clientDeleteRequests.length-before}/${clientDeleteRequests.at(-1)?.status}`); us45ClientCreated=false
    await removeCheckStoryUsers(us410Data,'US-4.10'); return 'Ein Mandanten-DELETE 204; Mandant mit Prüfung entfernt, Konten bereinigt; Administrator auf /users'
  })
  // US-4.17 benutzt ausschliesslich die feste Datenbasis basis (scripts/smoke/dataset.mjs), nicht Klinik Nord.
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf: --only "US-4.17" --login ben.
  // Pruefungen: luecken (320-px-Schritt liest sie vor dem Abschliessen, dann schliesst "Luecken abschliessen" sie ab),
  // komplett (nur lesen), leer (anna schliesst ab), abgeschlossen (nur lesen), doppelklick (schliesst ab),
  // parallel (hintergruendig anna-Abschluss). Folgezustand: luecken, leer, doppelklick und parallel abgeschlossen;
  // danach Datenbasis mit db-up.ps1 -Fresh -Name basis neu einspielen und Backend neu starten.
  // Ohne --only werden die Schritte in step() uebersprungen; der Volllauf hat diese Datenbasis nicht.
  const checkBase = `/my-clients/Abschluss/checks`
  const checkUrl = (key, suffix = '/summary') => `${checkBase}/${CHECK_IDS[key]}${suffix}`
  const completionPath = (key) => `/api/clients/Abschluss/checks/${CHECK_IDS[key]}/completion`
  const inspectLogin = async (account, label) => {
    await logout(`${label}: abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${label}: Login`)
    loggedIn = false
    await fill('#username', accounts[account].username)
    await fill('#password', accounts[account].password)
    await click(`document.querySelector('button[type=submit]')`, `${label}: anmelden`)
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(accounts[account].username)})`, `${label}: angemeldet`)
    loggedIn = true
  }

  await step('US-4.17 Lücken: Zusammenfassung und Link zur Erfassung', async () => {
    await navigateDirect(`${baseUrl}${checkUrl('luecken')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('luecken'))}&&!!document.querySelector('.check-summary__units a')`, 'Konkreter Link der vollständigen Lückenliste')
    const text = await evaluate(`document.querySelector('.check-summary__content')?.innerText ?? ''`)
    await require(text.includes('3 Bewertungen fehlen.') && text.includes('1 Prüfmerkmal wurde begründet nicht bewertet.') && text.includes('1 Prüfmerkmal mit Menge 0.'), `Lückenzusammenfassung unvollständig: ${text}`)
    const links = await evaluate(`([...document.querySelectorAll('.check-summary__units a')]).map((link)=>({text:link.textContent.trim(),href:link.getAttribute('href')}))`)
    await require(links.length===3&&links.some((link)=>link.text==='WC 2: Sauberkeit, Vollständig')&&links.some((link)=>link.text==='WC 10: Tür, Geruch')&&links.every((link)=>link.href?.includes('/units/')), `Erwartet alle drei verständlichen fehlenden Bewertungen als Links: ${JSON.stringify(links)}`)
    await require(await evaluate(`!![...document.querySelectorAll('a')].find((link)=>link.textContent.trim()==='Fehlende ausfüllen')&&!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Mit 3 fehlenden Bewertungen abschließen')`), 'Primär- oder Sekundäraktion fehlt')
    await clickFirstLine(`document.querySelector('.check-summary__units a')`, 'Linkzeile zur fehlenden Bewertung')
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('luecken','/units/WC%202/items/Sauberkeit'))}&&!!document.querySelector('#capture-quantity')`, 'Konkretes Erfassungsfeld nach Linknavigation')
    return `3 fehlende Bewertungen verlinkt; Begründung und Menge 0 genannt; ${await pageState()}`
  })

  await step('US-4.17 320 px: vollständige Zusammenfassung ohne Seitenscroll', async () => {
    await navigateDirect(`${baseUrl}${checkUrl('luecken')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('luecken'))}&&document.querySelectorAll('.check-summary__units a').length===3`, 'Lückenzusammenfassung vor 320 px')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelectorAll('.check-summary__units a').length===3&&document.querySelector('.check-summary__fill')&&document.querySelector('.check-summary__content button')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Liste und beide Aktionen bei 320 px ohne Seitenscroll')
      await require(await evaluate(`document.querySelector('.check-summary__units')?.innerText.includes('WC 10: Tür, Geruch')&&document.querySelector('.check-summary__content')?.innerText.includes('1 Prüfmerkmal wurde begründet nicht bewertet.')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Zusammenfassung unvollständig oder horizontaler Seitenscroll bei 320 px')
    } finally { await restoreWindowViewport() }
    return '3 Links, Hinweise und Aktionen bei 320 px vorhanden; kein horizontaler Seitenscroll'
  })

  await step('US-4.17 Lücken abschließen: Hinweis und h1-Fokus', async () => {
    await navigateDirect(`${baseUrl}${checkUrl('luecken')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('luecken'))}&&!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Mit 3 fehlenden Bewertungen abschließen')`, 'Abschlussaktion mit drei Lücken')
    const before = checkCompletionRequests.length
    await clickText('button', 'Mit 3 fehlenden Bewertungen abschließen')
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('luecken',''))}&&document.querySelector('.check-overview__completed-at')?.textContent.includes('Abgeschlossen am')`, 'Abgeschlossene Ansicht mit Zeitpunkt')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Abschluss auf h1')
    await require(checkCompletionRequests.length===before+1&&checkCompletionRequests.at(-1)?.path===completionPath('luecken')&&checkCompletionRequests.at(-1)?.status===200, `Erwartet genau einen erfolgreichen POST ${completionPath('luecken')}, erhalten ${JSON.stringify(checkCompletionRequests.slice(before))}`)
    await require(await evaluate(`!document.querySelector('[role=alert]')`), 'Unerwartete Erfolgsmeldung nach Zustandswechsel')
    return `Ein POST /completion (200); Abgeschlossen am sichtbar, h1 fokussiert; ${await pageState()}`
  })

  await step('US-4.17 Abgeschlossen: nur lesbar und Erfassung leitet um', async () => {
    await navigateDirect(`${baseUrl}${checkUrl('abgeschlossen','')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('abgeschlossen',''))}&&!!document.querySelector('.check-overview__disclosure')`, 'Konkreter aufklappbarer Prüfmerkmal-Schalter')
    await require(await evaluate(`!document.querySelector('#capture-quantity,#capture-rating-0,textarea.check-capture__reason')&&!document.querySelector('.check-overview__continue')&&!document.querySelector('.check-overview__progress')&&!document.body.innerText.includes('Fortsetzen')`), 'Abgeschlossene Ansicht enthält Erfassungsfelder oder Fortsetzen/Fortschritt')
    const doorDisclosure = `[...document.querySelectorAll('.check-overview__disclosure')].find((button)=>button.textContent.trim()==='Tür')`
    await click(doorDisclosure, 'Begründetes Prüfmerkmal Tür aufklappen')
    await waitExpression(`(${doorDisclosure})?.getAttribute('aria-expanded')==='true'&&!!document.querySelector('.check-overview__ratings')`, 'Textzeilen des begründeten Prüfmerkmals')
    const zeroQuantityDisclosure = `[...document.querySelectorAll('.check-overview__disclosure')].filter((button)=>button.textContent.trim()==='Sauberkeit').at(-1)`
    await click(zeroQuantityDisclosure, 'Prüfmerkmal mit Menge 0 aufklappen')
    await waitExpression(`(${zeroQuantityDisclosure})?.getAttribute('aria-expanded')==='true'&&[...document.querySelectorAll('.check-overview__ratings')].length>=2`, 'Textzeilen des Prüfmerkmals mit Menge 0')
    const lines = await evaluate(`[...document.querySelectorAll('.check-overview__ratings')].map((list)=>list.innerText).join(' | ')`)
    await require(lines.includes('Nicht bewertet: Tür verschlossen')&&lines.includes('Menge 0'), `Lesbare begründete/mengenlose Werte fehlen: ${lines}`)
    await navigateDirect(`${baseUrl}${checkUrl('abgeschlossen','/units/WC%202/items/Sauberkeit')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('abgeschlossen',''))}&&!!document.querySelector('.check-overview__disclosure')`, 'Erfassungsaufruf leitet zur konkreten Ansicht um')
    await require(await evaluate(`!document.querySelector('#capture-quantity')`), 'Erfassungsfeld nach Redirect sichtbar')
    await navigateDirect(`${baseUrl}${checkUrl('abgeschlossen')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('abgeschlossen',''))}&&!!document.querySelector('.check-overview__disclosure')`, 'Zusammenfassungsaufruf leitet zur konkreten Ansicht um')
    return 'Abgeschlossene Ansicht textbasiert und ohne Eingaben; Erfassungsdirektaufruf umgeleitet'
  })

  await step('US-4.17 Komplett: Zusammenfassung ohne Lücken', async () => {
    await navigateDirect(`${baseUrl}${checkUrl('komplett')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('komplett'))}&&document.querySelector('.check-summary__missing')?.textContent.trim()==='Es fehlen keine Bewertungen.'`, 'Zusammenfassung ohne fehlende Bewertungen')
    await require(await evaluate(`!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`), 'Primäraktion zum Abschließen fehlt')
    return 'Es fehlen keine Bewertungen; Prüfung abschließen ist verfügbar, blieb unangetastet'
  })

  await step('US-4.17 Leer als Manager: zwölf Lücken und Abschluss', async () => {
    await inspectLogin('anna', 'US-4.17 Managerin anna')
    await navigateDirect(`${baseUrl}${checkUrl('leer')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('leer'))}&&!!document.querySelector('.check-summary__units a')`, 'Konkrete Lückenliste der leeren Prüfung')
    const summary = await evaluate(`document.querySelector('.check-summary__content')?.innerText??''`)
    const missingLinks = await evaluate(`document.querySelectorAll('.check-summary__units a').length`)
    await require(summary.includes('12 Bewertungen fehlen.')&&missingLinks===12&&summary.includes('Sie können sie wieder öffnen.'), `Leere Prüfung/Managerhinweis unerwartet: links=${missingLinks}; ${summary}`)
    await clickText('button', 'Mit 12 fehlenden Bewertungen abschließen')
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('leer',''))}&&!!document.querySelector('.check-overview__completed-at')`, 'Leere Prüfung abgeschlossen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Managerabschluss auf h1')
    return '12 Bewertungen vollständig verlinkt; Managerhinweis; Abschluss ohne Bewertungen erfolgreich'
  })

  await step('US-4.17 Doppelklick: genau ein Abschluss, Wiederaufruf lesend', async () => {
    await inspectLogin('ben', 'US-4.17 Prüfer ben für Doppelklick')
    await navigateDirect(`${baseUrl}${checkUrl('doppelklick')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('doppelklick'))}&&!![...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`, 'Zusammenfassung vor Doppelklick')
    const before = checkCompletionRequests.length
    await doubleClick(` [...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`, 'Prüfung abschließen doppelklicken')
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('doppelklick',''))}&&!!document.querySelector('.check-overview__completed-at')`, 'Doppelklick-Abschlussansicht')
    await until(() => checkCompletionRequests.length >= before + 1, 'Abschlussanfrage im Netzwerkmitschnitt')
    await pause(500)
    const requests = checkCompletionRequests.slice(before).filter((request)=>request.path===completionPath('doppelklick'))
    await require(requests.length===1&&requests[0]?.status===200, `Doppelklick muss genau einen POST mit 200 senden: ${JSON.stringify(requests)}`)
    await navigateDirect(`${baseUrl}${checkUrl('doppelklick')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('doppelklick',''))}&&!!document.querySelector('.check-overview__completed-at')`, 'Veraltete Zusammenfassung leitet zur Ansicht um')
    return 'Doppelklick genau ein POST /completion; Zusammenfassungsdirektaufruf leitet um'
  })

  await step('US-4.17 Parallel: Abschluss während Eingabe verwirft Speichern sichtbar', async () => {
    await navigateDirect(`${baseUrl}${checkUrl('parallel','/units/WC%202/items/Sauberkeit')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('parallel','/units/WC%202/items/Sauberkeit'))}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, 'Menge und Bewertung im parallelen Erfassungsbildschirm')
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
    const missingPath = `${checkBase}/${unknownCheck}/summary`
    await navigateDirect(`${baseUrl}${missingPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(missingPath)}&&document.querySelector('[role=alert]')?.textContent.trim()==='Diese Prüfung existiert nicht mehr.'&&[...document.querySelectorAll('a')].some((link)=>link.textContent.trim()==='Zur Prüfungsliste')`, '404 Nicht-mehr-vorhanden-Seite mit Link zur Prüfungsliste')
    return 'CHECK_NOT_FOUND zeigt „Diese Prüfung existiert nicht mehr.“ und Link zur Prüfungsliste'
  })

  // US-4.18 verwendet ausschliesslich Datenbasis basis (Mandant Abschluss, Konten anna/ben).
  // Voraussetzung: Datenbasis basis frisch eingespielt; Aufruf: --only "US-4.18" --login anna.
  // Pruefungen: abgeschlossen (nur lesen), wiederoeffnen (Manager-Doppelklick, danach ben), bereitsOffen (zweites Fenster).
  // Folgezustand: wiederoeffnen und bereitsOffen offen, alle anderen unveraendert; fuer einen weiteren Lauf basis neu einspielen.
  // Der 404-Pfad ist durch US-4.17 abgedeckt. Ohne --only ueberspringt step() die Schritte, weil der Volllauf basis nicht hat.
  const reopenPath = (key) => completionPath(key)

  await step('US-4.18 Prüfer ohne Aktion und API-Rechtsschutz', async () => {
    await inspectLogin('ben', 'US-4.18 Prüfer ben')
    await navigateDirect(`${baseUrl}${checkUrl('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('abgeschlossen', ''))}&&!!document.querySelector('.check-overview__disclosure')`, 'Konkrete abgeschlossene Prüfungsansicht')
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
    await inspectLogin('anna', 'US-4.18 Managerin anna')
    await navigateDirect(`${baseUrl}${checkUrl('abgeschlossen', '')}`)
    const reopenButton = `[...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Wieder öffnen')`
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('abgeschlossen', ''))}&&!!${reopenButton}`, 'Wiederöffnen-Aktion der Managerin')
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!!${reopenButton}&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'Manageraktion bei 320 px ohne Seitenscroll')
      await require(await evaluate(`(()=>{const e=${reopenButton};const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.left>=0&&r.right<=document.documentElement.clientWidth})()`), 'Wiederöffnen-Aktion ist bei 320 px nicht sichtbar')
    } finally { await restoreWindowViewport() }
    return 'Wieder öffnen sichtbar und nicht betätigt; 320 px ohne horizontalen Seitenscroll'
  })

  await step('US-4.18 Manager öffnet wieder mit Doppelklick-Schutz', async () => {
    await navigateDirect(`${baseUrl}${checkUrl('wiederoeffnen', '')}`)
    const reopenButton = `[...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Wieder öffnen')`
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('wiederoeffnen', ''))}&&!!${reopenButton}`, 'Wiederöffnen-Schaltfläche vor Doppelklick')
    const api = new ApiClient(baseUrl, 'anna')
    await api.login(accounts.anna.username, accounts.anna.password)
    const beforeDetail = await api.get(`/api/clients/Abschluss/checks/${CHECK_IDS.wiederoeffnen}`)
    const before = checkReopenRequests.length
    await doubleClick(reopenButton, 'Wieder öffnen doppelklicken')
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('wiederoeffnen', ''))}&&!!document.querySelector('.check-overview__progress')&&!!document.querySelector('.check-overview__continue')`, 'Bearbeitbare Übersicht nach Wiederöffnen')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Wiederöffnen auf Hauptüberschrift')
    await until(() => checkReopenRequests.length >= before + 1, 'Wiederöffnungsanfrage im Netzwerkmitschnitt')
    await pause(500)
    const requests = checkReopenRequests.slice(before).filter((request) => request.path === reopenPath('wiederoeffnen'))
    await require(requests.length === 1 && requests[0]?.status === 200, `Doppelklick muss genau ein DELETE mit 200 senden: ${JSON.stringify(requests)}`)
    await require(await evaluate(`!!document.querySelector('.check-overview__progress')&&!!document.querySelector('.check-overview__continue')&&!document.querySelector('.check-overview__completed-at')&&!document.querySelector('[role=alert]')`), 'Offener Zustand, Erfassungsaktionen oder unerwartete Erfolgsmeldung nicht korrekt')
    const detail = await api.get(`/api/clients/Abschluss/checks/${CHECK_IDS.wiederoeffnen}`)
    await require(detail.state === 'OPEN' && detail.summary.missing === 3 && !detail.completedAt, `Wiederöffnen änderte Daten oder Abschlusszeitpunkt unerwartet: ${JSON.stringify({ state: detail.state, missing: detail.summary.missing, completedAt: detail.completedAt })}`)
    const values = (value) => value.units.map((unit) => ({ name: unit.name, items: unit.items.map((item) => ({ checkElementType: item.checkElementType, quantity: item.quantity, reason: item.reason, ratings: item.ratings.map((rating) => ({ qualityElementType: rating.qualityElementType, value: rating.value, state: rating.state })) })) }))
    await require(JSON.stringify(values(detail)) === JSON.stringify(values(beforeDetail)), 'Menge, Bewertungen oder Begründungen wurden beim Wiederöffnen verändert')
    return 'Genau ein DELETE (200); offen/bearbeitbar mit 3 Lücken, Mengen/Bewertungen/Begründungen erhalten, completedAt fehlt; h1 fokussiert, keine Erfolgsmeldung'
  })

  await step('US-4.18 Prüfer arbeitet an wieder geöffneter Prüfung weiter', async () => {
    await inspectLogin('ben', 'US-4.18 Prüfer ben setzt Arbeit fort')
    await navigateDirect(`${baseUrl}${checkBase}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkBase)}&&!![...document.querySelectorAll('.checks-list a')].find((link)=>link.getAttribute('href')?.endsWith(${JSON.stringify(CHECK_IDS.wiederoeffnen)}))`, 'Prüfung in Prüferliste')
    const row = await evaluate(`(()=>{const link=[...document.querySelectorAll('.checks-list a')].find((entry)=>entry.getAttribute('href')?.endsWith(${JSON.stringify(CHECK_IDS.wiederoeffnen)}));return link?.innerText??''})()`)
    await require(row.includes('Offen'), `Prüfung in der Liste nicht offen: ${row}`)
    const capture = `${checkUrl('wiederoeffnen', '')}/units/WC%202/items/Sauberkeit`
    await navigateDirect(`${baseUrl}${capture}`)
    await waitExpression(`location.pathname===${JSON.stringify(capture)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, 'Erfassungsfelder der wieder geöffneten Prüfung')
    await require(await evaluate(`!document.querySelector('#capture-quantity').readOnly&&!document.querySelector('#capture-rating-0').readOnly`), 'Erfassungsfelder sind nicht bearbeitbar')
    return 'Ben sieht „Offen“ in der Liste und bearbeitbare Menge/Bewertung'
  })

  await step('US-4.18 zweites Fenster meldet bereits offen und aktualisiert', async () => {
    await inspectLogin('anna', 'US-4.18 Managerin anna zweites Fenster')
    await navigateDirect(`${baseUrl}${checkUrl('bereitsOffen', '')}`)
    const reopenButton = `[...document.querySelectorAll('button')].find((button)=>button.textContent.trim()==='Wieder öffnen')`
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('bereitsOffen', ''))}&&!!${reopenButton}`, 'Abgeschlossene Ansicht im zweiten Fenster')
    const otherWindow = new ApiClient(baseUrl, 'anna')
    await otherWindow.login(accounts.anna.username, accounts.anna.password)
    await otherWindow.delete(reopenPath('bereitsOffen'), [200])
    const before = checkReopenRequests.length
    await click(reopenButton, 'Wieder öffnen nach Änderung im zweiten Fenster')
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('bereitsOffen', ''))}&&!!document.querySelector('.check-overview__progress')&&!!document.querySelector('.check-overview__continue')`, 'Nach Konflikt neu geladene bearbeitbare Ansicht')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Konflikt auf das tatsächlich fokussierte Element h1')
    await require(await evaluate(`document.body.innerText.includes('Diese Prüfung ist bereits offen.')&&!document.querySelector('.check-overview__completed-at')`), 'CHECK_NOT_COMPLETED-Meldung oder geladener offener Zustand fehlt')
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
    await navigateDirect(`${baseUrl}${checkUrl(key, '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl(key, ''))}&&!!${deleteAction}`, `${label}: konkrete Prüfungsansicht und Löschaktion`)
    await click(deleteAction, `${label}: Prüfung löschen öffnen`)
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open]')?.innerText.includes('12 erfassten Bewertungen')`, `${label}: Dialog mit 12 Bewertungen`)
  }

  await step('US-4.19 Prüfer ohne Aktion und API-Rechtsschutz', async () => {
    await inspectLogin('ben', 'US-4.19 Prüfer ben')
    await navigateDirect(`${baseUrl}${checkUrl('abgeschlossen', '')}`)
    await waitExpression(`location.pathname===${JSON.stringify(checkUrl('abgeschlossen', ''))}&&!!document.querySelector('.check-overview__disclosure')`, 'Konkrete abgeschlossene Prüfungsansicht')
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
    await inspectLogin('ben', 'US-4.19 Prüfer ben für Abbruch')
    await openDeleteDialog('loeschenPruefer', 'Prüfer')
    const dialog = `document.querySelector('dialog[open]')`
    await require(await evaluate(`${dialog}.innerText.includes('Die Prüfung')&&${dialog}.innerText.includes('Standard')&&${dialog}.innerText.includes('12 erfassten Bewertungen')&&!${dialog}.innerText.includes(${JSON.stringify(CHECK_IDS.loeschenPruefer)})`), 'Dialog nennt Profil, Datum/Bewertungszahl nicht oder zeigt technische ID')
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
    await waitExpression(`location.pathname===${JSON.stringify(checkBase)}&&!!document.querySelector('.checks-list')`, 'Prüfungsliste nach Löschen')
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
    await inspectLogin('anna', 'US-4.19 Managerin anna')
    await openDeleteDialog('loeschenManager', 'Managerin')
    const dialog = `document.querySelector('dialog[open]')`
    await require(await evaluate(`${dialog}.innerText.includes('12 erfassten Bewertungen')`), 'Managerdialog nennt nicht 12 Bewertungen')
    await clickText('dialog[open] button', 'Prüfung löschen')
    await waitExpression(`location.pathname===${JSON.stringify(checkBase)}&&!!document.querySelector('.checks-list')`, 'Prüfungsliste nach Managerlöschung')
    await waitExpression(`!!document.querySelector('[role=status]')&&/^Prüfung vom \\d{2}\\.\\d{2}\\.\\d{4} gelöscht$/.test(document.querySelector('[role=status]').textContent.trim())`, 'Manager-Löschhinweis mit Datum')
    await waitExpression(`document.activeElement===document.querySelector('h1')`, 'Fokus nach Managerlöschung auf Listenüberschrift')
    const api = new ApiClient(baseUrl, 'anna')
    await api.login(accounts.anna.username, accounts.anna.password)
    const missing = await api.request('GET', checkDeletePath('loeschenManager'), undefined, [404])
    await require(missing?.code === 'CHECK_NOT_FOUND', `Managerlöschung muss GET 404 CHECK_NOT_FOUND ergeben: ${JSON.stringify(missing)}`)
    return 'Manager bestätigt Löschung der abgeschlossenen Prüfung; Liste mit Hinweis und h1-Fokus, GET 404'
  })

  await step('US-4.19 zweites Fenster: Prüfung bereits gelöscht', async () => {
    await inspectLogin('ben', 'US-4.19 Prüfer ben im ersten Fenster')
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
  const captureUrl = (key, unit = 'WC 2', item = 'Sauberkeit') => `${checkUrl(key, '')}/units/${encodeURIComponent(unit)}/items/${encodeURIComponent(item)}`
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
    await inspectLogin('ben', 'US-4.20 Prüfer ben: Netzausfall')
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
      await click(`document.querySelector('.check-capture__actions .button:not(.button--secondary)')`, 'Offline zum nächsten Erfassungsbildschirm wechseln')
      const nextPath = captureUrl('netzAus', 'WC 2', 'Tür')
      await waitExpression(`location.pathname===${JSON.stringify(nextPath)}&&!!document.querySelector('#capture-quantity')&&!!document.querySelector('#capture-rating-0')`, 'Anderen Erfassungsbildschirm mit geladener Struktur anzeigen')
      const offlineNextState = await evaluate(`({quantity:document.querySelector('#capture-quantity')?.value,count:document.querySelector('.check-capture__pending-count')?.textContent.trim(),alert:[...document.querySelectorAll('[role=alert]')].map((element)=>element.textContent.trim()).filter(Boolean)})`)
      await require(offlineNextState.quantity==='1'&&/\d+ Änderungen? noch nicht gesendet/.test(offlineNextState.count??'')&&!offlineNextState.alert.length, `Gecachte Struktur oder lokaler Zähler fehlt: ${JSON.stringify(offlineNextState)}`)
      return `2 lokale Einträge; anderer Erfassungsbildschirm offline mit gecachter Struktur/Zähler; kein Fehlerbanner; 320 px ohne Seitenscroll; ${currentStatus}`
    } finally { await setNetworkOffline(false) }
  })

  await step('US-4.20 Netz zurück: genau ein Sendedurchlauf und bestätigte Werte', async () => {
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(captureUrl('netzAus', 'WC 2', 'Tür').split('/items/')[0])})&&!!document.querySelector('#capture-quantity')`, 'Erfassung vor Jetzt senden')
    const before = checkEntryWriteRequests.length
    if (await evaluate(`!!document.querySelector('.check-capture__status .button')`))
      await click(`document.querySelector('.check-capture__status .button')`, 'Ungesendete Eingaben jetzt senden')
    else await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')`, 'Automatisches Senden nach Netzrückkehr')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')`, 'Bestätigter Status und entfernter Zähler')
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
    const item = detail.units.find((unit)=>unit.name==='WC 2').items.find((entry)=>entry.checkElementType==='Sauberkeit')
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
      await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-quantity')?.value==='2'&&document.querySelector('.check-capture__local-hint')?.textContent.trim()==='nur auf diesem Gerät gespeichert'`, 'Wiederhergestellter Wert 2 mit Gerätehinweis "nur auf diesem Gerät gespeichert"', timeoutMs * 2)
    } finally { await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: slowSend.identifier }).catch(() => undefined) }
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')`, 'Automatisches Senden nach Neuladen')
    const api = new ApiClient(baseUrl, 'ben'); await api.login(accounts.ben.username, accounts.ben.password)
    const detail = await api.get(captureApi('neuladen'))
    const item = detail.units.find((unit)=>unit.name==='WC 2').items.find((entry)=>entry.checkElementType==='Sauberkeit')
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
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&!document.querySelector('.check-capture__pending-count')&&!(document.querySelector('[role=alert]')?.textContent.trim())`, 'Automatisches Senden nach Anmeldung ohne Erfolgsbanner und mit entferntem Zähler', timeoutMs * 2)
    await require(!(await indexedDrafts()).some((entry)=>entry.check===CHECK_IDS.sitzung), 'Nach Anmeldung gesendeter Eintrag wurde nicht entfernt')
    const api = new ApiClient(baseUrl, 'ben'); await api.login(accounts.ben.username, accounts.ben.password)
    const detail = await api.get(captureApi('sitzung'))
    await require(detail.units.find((unit)=>unit.name==='WC 2').items.find((entry)=>entry.checkElementType==='Sauberkeit').quantity===2, 'Sitzungsänderung fehlt am Server')
    await logout('US-4.20 für Sichtbarkeit unter anna abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, 'Anna anmelden nach Ben')
    await fill('#username', accounts.anna.username); await fill('#password', accounts.anna.password); await click(`document.querySelector('button[type=submit]')`, 'Anna anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('anna')`, 'Anna angemeldet')
    await navigateDirect(`${baseUrl}${path}`); await waitCapture('sitzung', 'Erfassungsfelder unter anna')
    await require(await evaluate(`document.querySelector('#capture-quantity')?.value==='2'&&!document.querySelector('.check-capture__local-hint')&&!document.querySelector('.check-capture__pending-count')`), 'Anna sieht oder sendet Bens lokalen Eintrag statt des gespeicherten Serverwerts')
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
    await waitExpression(`document.querySelector('#capture-quantity-error')?.textContent.includes('Menge')&&document.querySelector('#capture-quantity')?.getAttribute('aria-invalid')==='true'`, 'QUANTITY_BELOW_VALUES als verständlicher Feldfehler')
    const writes = checkEntryWriteRequests.slice(before).filter((entry)=>entry.path.includes(CHECK_IDS.abgelehnt))
    await until(()=>writes.length>=2&&writes.every((entry)=>entry.status!==undefined),'422 und erfolgreiche Bewertungsantwort')
    await require(writes.length===2&&writes[0].path.endsWith('/quantity')&&writes[0].status===422&&writes[1].path.includes('/ratings/')&&writes[1].status===200,`Erwartet Mengen-422 gefolgt von Wert-200: ${JSON.stringify(writes)}`)
    const drafts = await indexedDrafts()
    await require(drafts.some((entry)=>entry.check===CHECK_IDS.abgelehnt&&entry.kind==='quantity'&&entry.value===1)&&!drafts.some((entry)=>entry.check===CHECK_IDS.abgelehnt&&entry.kind==='rating'),`Abgelehnter Eintrag/erfolgreicher Rest unerwartet: ${JSON.stringify(drafts)}`)
    return 'Menge 422 QUANTITY_BELOW_VALUES bleibt als lokaler Eintrag mit Feldfehler; Bewertungs-PUT 200 entfernt den übrigen Eintrag'
  })

  await step('US-4.20 Kein IndexedDB: Warnung und kein falscher Gespeichert-Status', async () => {
    const path = captureUrl('ohneSpeicher')
    const injected = await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window,'indexedDB',{configurable:true,value:undefined})` })
    try {
      await navigateDirect(`${baseUrl}${path}`); await waitCapture('ohneSpeicher', 'Erfassungsfelder ohne IndexedDB')
      await waitExpression(`document.querySelector('.check-capture__storage-warning')?.textContent.includes('Dieses Gerät kann Eingaben nicht lokal sichern. Bei Netzausfall gehen ungesendete Eingaben verloren.')`, 'Persistenter Hinweis zu fehlendem lokalem Speicher')
      try {
        await setNetworkOffline(true)
        await fill('#capture-quantity', '2'); await click(`document.querySelector('#capture-rating-0')`, 'Offline-Eingabe ohne lokalen Speicher')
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
    await waitExpression(`location.pathname==='/my-clients/Abschluss/checks/new'&&!![...document.querySelectorAll('.check-profile-card button')].find((button)=>button.textContent.trim()==='Mit Standard beginnen')`, 'US-4.21 Profilstart auf der Seite Neue Prüfung')
    await trackedClick(`[...document.querySelectorAll('.check-profile-card button')].find((button)=>button.textContent.trim()==='Mit Standard beginnen')`, 'US-4.21 Mit Standard beginnen')
    const overviewPrefix = `${checkBase}/`
    await waitExpression(`location.pathname.startsWith(${JSON.stringify(overviewPrefix)})&&!!document.querySelector('.check-overview__continue')&&!!document.querySelector('.check-overview__units')`, 'US-4.21 Übersicht mit Fortsetzen-Aktion')
    const overviewPath = await evaluate('location.pathname')
    us421CheckId = decodeURIComponent(overviewPath.slice(overviewPrefix.length))
    await require(Boolean(us421CheckId) && !us421CheckId.includes('/'), `Prüfungsadresse enthält keine eindeutige ID: ${overviewPath}`)
    const checkPath = `/api/clients/Abschluss/checks/${encodeURIComponent(us421CheckId)}`
    const initial = await api.get(checkPath)
    const items = initial.units.flatMap((unit) => unit.items.map((item) => ({ unit: unit.name, ...item })))
    await require(initial.state === 'OPEN' && initial.profile === 'Standard' && items.length === 4,
      `Erwartet offene Prüfung Standard mit vier Prüfmerkmalen: ${JSON.stringify({ state: initial.state, profile: initial.profile, items: items.map(({ unit, checkElementType }) => `${unit}/${checkElementType}`) })}`)
    await trackedClick('document.querySelector(".check-overview__continue")', 'US-4.21 zum ersten Erfassungsbildschirm fortsetzen')
    const itemPath = (item) => `${overviewPrefix}${encodeURIComponent(us421CheckId)}/units/${encodeURIComponent(item.unit)}/items/${encodeURIComponent(item.checkElementType)}`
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
      await waitExpression(`!!document.querySelector('#capture-quantity')&&document.querySelector('h1')?.textContent.trim().includes(${JSON.stringify(item.checkElementType)})`, `US-4.21 Erfassungsbildschirm ${index + 1} von ${items.length}`)
      const controls = await evaluate(`({quantity:document.querySelector('#capture-quantity')?.value,ratings:[...document.querySelectorAll('.check-capture__rating input')].map((input)=>input.value)})`)
      await require(String(controls.quantity) === String(item.defaultQuantity) && controls.ratings.length === 3 && controls.ratings.every((value) => value === ''),
        `Standardwerte nicht unverändert oder Bewertung schon ausgefüllt bei ${item.unit}/${item.checkElementType}: ${JSON.stringify(controls)}`)
      if (index < items.length - 1) {
        const label = `Alle ${item.defaultQuantity} erfüllt, weiter`
        await trackedClick(`[...document.querySelectorAll('button')].find((button)=>button.textContent.trim().startsWith('Alle ')&&button.textContent.trim().endsWith(', weiter'))`, `US-4.21 ${item.unit}/${item.checkElementType}: ${label}`)
        await waitExpression(`document.querySelector('h1')?.textContent.trim().includes(${JSON.stringify(items[index + 1].checkElementType)})&&!!document.querySelector('#capture-quantity')`, `US-4.21 nächstes Prüfmerkmal ${index + 2}`)
      } else {
        await trackedClick(`[...document.querySelectorAll('.check-capture__actions a')].find((link)=>link.textContent.trim()==='Weiter zur Zusammenfassung')`, 'US-4.21 letztes Prüfmerkmal zur Zusammenfassung')
        await waitExpression(`location.pathname===${JSON.stringify(`${overviewPrefix}${encodeURIComponent(us421CheckId)}/summary`)}&&!!document.querySelector('.check-summary__content')`, 'US-4.21 Zusammenfassung')
      }
    }

    const beforeCompletion = await api.get(checkPath)
    await require(beforeCompletion.state === 'OPEN' && beforeCompletion.summary.missing === 0,
      `Zusammenfassung muss vor Abschluss ohne fehlende Bewertungen sein: ${JSON.stringify({ state: beforeCompletion.state, missing: beforeCompletion.summary.missing })}`)
    await trackedClick(`[...document.querySelectorAll('.check-summary__content button')].find((button)=>button.textContent.trim()==='Prüfung abschließen')`, 'US-4.21 Prüfung abschließen')
    await waitExpression(`location.pathname===${JSON.stringify(`${overviewPrefix}${encodeURIComponent(us421CheckId)}`)}&&!!document.querySelector('.check-overview__completed-at')`, 'US-4.21 abgeschlossene Prüfung')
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
    if (!us421CheckId) {
      const path = await evaluate('location.pathname').catch(() => '')
      const match = path.match(/^\/my-clients\/Abschluss\/checks\/([^/]+)/)
      if (match) us421CheckId = decodeURIComponent(match[1])
    }
    if (!us421CheckId) return 'Keine US-4.21-Prüfung angelegt; nichts aufzuräumen'
    const anna = new ApiClient(baseUrl, 'anna')
    await anna.login(accounts.anna.username, accounts.anna.password)
    await anna.delete(`/api/clients/Abschluss/checks/${encodeURIComponent(us421CheckId)}`, [204])
    return 'Prüfung als anna per API mit 204 gelöscht; Browser-Sitzung von ben unverändert'
  })


  // US-4.8/4.11 liegen nach US-4.21 in Phase 3, direkt vor den US-4.12-Erfassungsabschnitten.
  // Voraussetzung: frisch eingespielte Datenbasis basis; Aufruf: --only "US-4.8 " --login ben bzw. --only "US-4.11 " --login ben.
  // Beide Abschnitte lesen Mandant/Prüfung Pruefung Anzeige und verändern nichts; US-4.8 endet als admin auf /checks,
  // US-4.11 endet als ben auf der Prüfungsübersicht. Beide sind als Gruppe checks-ben registriert;
  // nach dem Rollenwechsel meldet sich der zweite Abschnitt wieder als ben an.
  const inspectionClientPath = '/my-clients/Pruefung%20Anzeige'
  const inspectionProfilePath = `${inspectionClientPath}/checks/new`
  const structureCheckPath = `${inspectionClientPath}/checks/${encodeURIComponent(INSPECTION_IDS.struktur)}`
  const hasNavigationLink = (name) => `[...document.querySelectorAll('nav a')].some(a=>a.textContent.trim()===${JSON.stringify(name)})`
  await step('US-4.8 Prüfer sieht Prüfungen und nur das freigegebene Profil', async () => {
    await navigateDirect(`${baseUrl}${inspectionClientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(inspectionClientPath)}&&${hasNavigationLink('Prüfungen')}`, 'US-4.8 Prüfernavigation im Mandanten')
    await navigateDirect(`${baseUrl}${inspectionProfilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(inspectionProfilePath)}&&document.querySelector('h1')?.textContent.trim()==='Neue Prüfung'&&!![...document.querySelectorAll('.check-profile-card')].find(card=>card.textContent.includes('Standard')&&card.textContent.includes('Version 1'))`, 'US-4.8 freigegebene Profilkarte')
    await require(await evaluate(`![...document.querySelectorAll('.check-profile-card')].some(card=>card.textContent.includes('Entwurf'))`), 'Nicht freigegebener Entwurf erscheint als Karte')
    return 'Prüfernavigation sichtbar; Standard Version 1 vorhanden; Entwurf nicht sichtbar'
  })
  await step('US-4.8 Profilkarte bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&!![...document.querySelectorAll('.check-profile-card')].find(card=>card.textContent.includes('Standard')&&card.textContent.includes('Version 1'))&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.8 Profilkarte bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Neue Prüfung hat bei 320 px Seitenscroll')
    } finally { await restoreWindowViewport() }
    return 'Freigegebenes Profil bei 320 px ohne Seitenscroll'
  })
  await step('US-4.8 Manager sieht Prüfungen, Administrator erhält keine Berechtigung', async () => {
    await loginAs('anna', 'US-4.8 Manager')
    await navigateDirect(`${baseUrl}${inspectionClientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(inspectionClientPath)}&&${hasNavigationLink('Prüfungen')}`, 'US-4.8 Managernavigation im Mandanten')
    await navigateDirect(`${baseUrl}${inspectionProfilePath}`)
    await waitExpression(`location.pathname===${JSON.stringify(inspectionProfilePath)}&&!![...document.querySelectorAll('.check-profile-card')].find(card=>card.textContent.includes('Standard')&&card.textContent.includes('Version 1'))`, 'US-4.8 Manager sieht freigegebenes Profil')
    await loginAs('admin', 'US-4.8 Administrator')
    await require(!(await evaluate(hasNavigationLink('Prüfungen'))), 'Administrator sieht keinen Navigationspunkt Prüfungen')
    const forbiddenPath = `${inspectionClientPath}/checks`
    await navigateDirect(`${baseUrl}${forbiddenPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(forbiddenPath)}&&document.querySelector('h1')?.textContent.trim()==='Keine Berechtigung'`, 'US-4.8 Administrator erhält Keine Berechtigung')
    return 'Manager sieht Navigation und Profil; Administrator ohne Navigationspunkt und ohne Berechtigung'
  })

  await step('US-4.11 Prüfungsübersicht zeigt natürliche Reihenfolge und Zählwerte', async () => {
    await navigateDirect(`${baseUrl}${structureCheckPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(structureCheckPath)}&&document.querySelectorAll('.check-overview__unit').length===2`, 'US-4.11 konkrete Prüfungsübersicht mit Prüfobjekten')
    const names = await evaluate(`[...document.querySelectorAll('.check-overview__unit h2')].map(element=>element.textContent.trim())`)
    await require(JSON.stringify(names) === JSON.stringify(['WC 2', 'WC 10']), `Prüfobjekte nicht natürlich sortiert: ${JSON.stringify(names)}`)
    await require(await evaluate(`document.querySelector('.check-overview__counts')?.textContent.includes('2 Prüfobjekte')&&document.querySelector('.check-overview__counts')?.textContent.includes('4 Prüfmerkmale')&&document.querySelector('.check-overview__counts')?.textContent.includes('12 Bewertungen')&&document.querySelector('.check-overview__progress')?.textContent.includes('0 von 12 bewertet')`), 'Zählzeile/Fortschritt nennt nicht 2 Prüfobjekte, 4 Prüfmerkmale, 12 Bewertungen und 0 von 12 bewertet')
    return 'WC 2 vor WC 10; 2 Prüfobjekte, 4 Prüfmerkmale, 12 Bewertungen; 0 von 12 bewertet'
  })
  await step('US-4.11 Prüfungsübersicht bei 320 px', async () => {
    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 900, deviceScaleFactor: 1, mobile: false })
    try {
      await waitExpression(`innerWidth===320&&document.querySelectorAll('.check-overview__unit').length===2&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`, 'US-4.11 Übersicht bei 320 px')
      await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`), 'Prüfungsübersicht hat bei 320 px Seitenscroll')
    } finally { await restoreWindowViewport() }
    return 'Zwei Prüfobjekte bei 320 px ohne Seitenscroll'
  })

  // US-4.12 bis US-4.16 stehen nach den lesenden US-4.8/4.11-Schritten und vor „Aufräumen und Mandant löschen".
  // Jeder Abschnitt erzeugt eigenen Mandanten, Manager, zwei Prüfer und Version 1 mit Zufallssuffix.
  // Jeder Abschnitt bereinigt seine Daten selbst und endet als Administrator auf /users.
  // Der Folgeschritt findet daher denselben Abzugszustand wie im Teillauf vor.
  let us412Data
  await step('US-4.12 eigenen Mandanten, Prüfer und Erfassungsstruktur anlegen',async()=>{ us412Data=await startCaptureStory(await prepareCaptureStory('US-4.12'),'US-4.12'); return `Eigene offene Prüfung; Reihenfolge im Browser: ${us412Data.captureBrowserUnits.join(' → ')}` })
  await step('US-4.12 Menge und x per Browser-API speichern und zurücklesen',async()=>{
    const unit=us412Data.captureUnits[0], quality=us412Data.captureQualityTypes[0]
    const result=await evaluate(`(async()=>{
      const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());
      const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};
      const base=${JSON.stringify(`${us412Data.api}/checks/${us412Data.checkId}/units/${encodeURIComponent(unit)}/items/${encodeURIComponent(us412Data.captureCheckType)}`)};
      const quantity=await fetch(base+'/quantity',{method:'PUT',headers:h,body:JSON.stringify({quantity:3}),cache:'no-store'});
      const rating=await fetch(base+'/ratings/'+encodeURIComponent(${JSON.stringify(quality)}),{method:'PUT',headers:h,body:JSON.stringify({value:1.5}),cache:'no-store'});
      const stored=await fetch(${JSON.stringify(`${us412Data.api}/checks/${us412Data.checkId}`)},{cache:'no-store'}).then(r=>r.json());
      const item=stored.units.find(u=>u.name===${JSON.stringify(unit)}).items.find(i=>i.checkElementType===${JSON.stringify(us412Data.captureCheckType)});
      return {quantity:quantity.status,rating:rating.status,storedQuantity:item.quantity,value:item.ratings.find(r=>r.qualityElementType===${JSON.stringify(quality)}).value,state:stored.state};
    })()`)
    await require(result.quantity===200&&result.rating===200&&result.storedQuantity===3&&result.value===1.5&&result.state==='OPEN',`US-4.12 Browser-API-Werte stimmen nicht: ${JSON.stringify(result)}`)
    return 'Browser-API PUT Menge 3 und x 1,5, GET bestätigt persistierte Werte; abgeschlossene Prüfung hier nicht testbar, weil US-4.17 erst den Abschluss einführt'
  })
  await step('US-4.12 Testmandant und Konten entfernen',async()=>{ await cleanCaptureStory(us412Data,'US-4.12'); return 'Eigener Mandant und Konten entfernt; Administrator auf /users' })
  let us413Data
  await step('US-4.13 eigenen Mandanten, Prüfer und Erfassungsstruktur anlegen',async()=>{
    us413Data=await startCaptureStory(await prepareCaptureStory('US-4.13'),'US-4.13')
    return `Eigene freigegebene Version 1; Reihenfolge im Browser: ${us413Data.captureBrowserUnits.join(' → ')}`
  })
  await step('US-4.13 Dezimalkomma speichern und nach Neuladen behalten',async()=>{
    const firstUnit=us413Data.captureUnits[0]
    const path=us413Data.capturePath(firstUnit,us413Data.captureCheckType)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-quantity')?.value==='3'&&!!document.querySelector('#capture-rating-0')`,'US-4.13 konkrete Erfassungsfelder')
    await require(await evaluate(`document.body.innerText.includes('Standardmenge 3')&&document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`),'Standardmenge oder Speicherstatus fehlt')
    await fill('#capture-rating-0','1,5')
    await click(`document.querySelector('#capture-quantity')`,'US-4.13 Feld verlassen und speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&document.querySelector('#capture-rating-0')?.value==='1,5'`,'US-4.13 Bewertung gespeichert')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('#capture-rating-0')?.value==='1,5'`,'US-4.13 gespeicherter Wert nach Neuladen')
    const value=await evaluate(`({quantity:document.querySelector('#capture-quantity')?.value,rating:document.querySelector('#capture-rating-0')?.value,status:document.querySelector('.check-capture__status')?.textContent.trim()})`)
    await require(value.quantity==='3'&&value.rating==='1,5'&&value.status==='Gespeichert',`Erfassungswerte nach Neuladen falsch: ${JSON.stringify(value)}`)
    return 'Menge 3 sichtbar; 1,5 gespeichert und nach Neuladen sichtbar; Status Gespeichert'
  })
  await step('US-4.13 Wert über Menge: Wortlaut und tatsächlicher Feldfokus',async()=>{
    const firstUnit=us413Data.captureUnits[0]
    await fill('#capture-rating-0','4')
    await click(`document.querySelector('#capture-quantity')`,'US-4.13 Wertfehler auslösen')
    await waitExpression(`document.querySelector('#capture-rating-error-0')?.textContent.trim()==='Höchstens 3 möglich, die Menge ist 3.'&&document.activeElement===document.querySelector('#capture-rating-0')`,'US-4.13 exakter Mengenfehler und Fokus auf Bewertungsfeld')
    await require(await evaluate(`document.querySelector('#capture-rating-0').getAttribute('aria-invalid')==='true'&&document.querySelector('#capture-rating-0').getAttribute('aria-describedby').includes('capture-rating-error-0')`),'Fehler ist nicht mit dem Bewertungsfeld verbunden')
    await fill('#capture-rating-0','')
    await click(`document.querySelector('#capture-quantity')`,'US-4.13 leeren und Rücknahme speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`,'US-4.13 Leeren gespeichert')
    await navigateDirect(`${baseUrl}${us413Data.capturePath(firstUnit,us413Data.captureCheckType)}`)
    const stored=await evaluate(`fetch(${JSON.stringify(`${us413Data.api}/checks/${us413Data.checkId}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name===${JSON.stringify(firstUnit)}).items.find(i=>i.checkElementType===${JSON.stringify(us413Data.captureCheckType)}))`)
    await require(stored?.quantity===3&&stored.ratings[0]?.value===null,'Leeren hat die Bewertung nicht zurückgenommen oder die Menge verändert')
    return 'Exakter Inline-Fehler, Fokus am Feld; Leeren entfernt Wert, Menge bleibt 3'
  })
  await step('US-4.13 Erfassungsbildschirm bei 320 px ohne Seitenscroll',async()=>{
    const path=us413Data.capturePath(us413Data.captureUnits[0],us413Data.captureCheckType)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-rating-0')`,'US-4.13 konkrete Erfassungsseite bei 320 px')
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try { await waitExpression(`innerWidth===320&&document.querySelector('#capture-rating-0')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`,'US-4.13 Erfassung bei 320 px'); await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`),'Erfassung hat bei 320 px horizontalen Seitenscroll') }
    finally { await restoreWindowViewport() }
    await cleanCaptureStory(us413Data,'US-4.13')
    return '320 px ohne horizontalen Seitenscroll; eigener Mandant und Konten entfernt; Administrator auf /users'
  })
  let us414Data
  await step('US-4.14 eigenen Mandanten, Prüfer und Erfassungsstruktur anlegen',async()=>{ us414Data=await startCaptureStory(await prepareCaptureStory('US-4.14'),'US-4.14'); return `Eigene Prüfung; Reihenfolge im Browser: ${us414Data.captureBrowserUnits.join(' → ')}` })
  await step('US-4.14 bestehender Wert bleibt, übrige zwei mit einem PUT erfassen',async()=>{
    const firstUnit=us414Data.captureUnits[0], secondUnit=us414Data.captureUnits[1]
    const setup=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const h={'Content-Type':'application/json','X-CSRF-Token':s.csrfToken};const base=${JSON.stringify(`${us414Data.api}/checks/${us414Data.checkId}/units/${encodeURIComponent(firstUnit)}/items/${encodeURIComponent(us414Data.captureCheckType)}`)};const q=await fetch(base+'/quantity',{method:'PUT',headers:h,body:JSON.stringify({quantity:3}),cache:'no-store'});const v=await fetch(base+'/ratings/'+encodeURIComponent(${JSON.stringify(us414Data.captureQualityTypes[0])}),{method:'PUT',headers:h,body:JSON.stringify({value:1}),cache:'no-store'});return [q.status,v.status]})()`)
    await require(setup[0]===200&&setup[1]===200,`US-4.14 vorhandenen Wert einrichten: ${JSON.stringify(setup)}`)
    const path=us414Data.capturePath(firstUnit,us414Data.captureCheckType)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&[...document.querySelectorAll('button')].some(b=>b.textContent.trim().startsWith('Übrige 2 erfüllt,'))`,'US-4.14 bestehender Wert zeigt Übrige 2 erfüllt')
    const before=checkEntryWriteRequests.length
    await click(` [...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('Übrige 2 erfüllt,'))`,'US-4.14 übrige Werte per Sammelklick')
    await waitExpression(`location.pathname===${JSON.stringify(us414Data.capturePath(secondUnit,us414Data.captureCheckType))}&&!!document.querySelector('#capture-quantity')`,'US-4.14 vom ersten Prüfmerkmal zum zweiten')
    await require(checkEntryWriteRequests.length===before+1&&checkEntryWriteRequests.at(-1)?.path.endsWith('/ratings'),`Erwartet genau ein Sammel-PUT, erhalten ${checkEntryWriteRequests.length-before}`)
    const stored=await evaluate(`fetch(${JSON.stringify(`${us414Data.api}/checks/${us414Data.checkId}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>b.units.find(u=>u.name===${JSON.stringify(firstUnit)}).items.find(i=>i.checkElementType===${JSON.stringify(us414Data.captureCheckType)}))`)
    const savedValues=Object.fromEntries(stored.ratings.map((rating)=>[rating.qualityElementType,rating.value]))
    await require(savedValues[us414Data.captureQualityTypes[0]]===1&&us414Data.captureQualityTypes.slice(1).every((name)=>savedValues[name]===3),`Sammelklick überschrieb Bestand oder ließ Felder offen: ${JSON.stringify(savedValues)}`)
    return 'Übrige 2; ein Sammel-PUT; vorhandener 1 bleibt, übrige Werte 3'
  })
  await step('US-4.14 typischer Fall: genau ein Klick pro Prüfmerkmal',async()=>{
    const firstUnit=us414Data.captureUnits[0], secondUnit=us414Data.captureUnits[1]
    const path=us414Data.capturePath(secondUnit,us414Data.captureCheckType)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')`,'US-4.14 typischer Fall auf zweitem Prüfmerkmal')
    await fill('#capture-quantity','3')
    await click(`document.querySelector('#capture-rating-0')`,'US-4.14 Menge ohne Standard speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'&&document.querySelector('#capture-quantity')?.value==='3'`,'US-4.14 Menge ohne Standard gespeichert')
    // Zweites Prüfmerkmal ist das letzte: seit US-4.17 steht dort der Link „Weiter zur Zusammenfassung“ statt der Schaltfläche mit Zahl.
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&[...document.querySelectorAll('.check-capture__actions a')].some(a=>a.textContent.trim()==='Weiter zur Zusammenfassung')`,'US-4.14 typischer Sammelklick verfügbar')
    await settle()
    const before=checkEntryWriteRequests.filter((request)=>request.path.endsWith('/ratings')).length
    await click(` [...document.querySelectorAll('.check-capture__actions a')].find(a=>a.textContent.trim()==='Weiter zur Zusammenfassung')`,'US-4.14 ein typischer Sammelklick')
    await waitExpression(`location.pathname.endsWith(${JSON.stringify(`${us414Data.checkId}/summary`)})`,'US-4.14 nach letztem Prüfmerkmal zur Zusammenfassung')
    await settle()
    const bulkCount=checkEntryWriteRequests.filter((request)=>request.path.endsWith('/ratings')).length
    await require(bulkCount===before+1,`Typischer Fall braucht nicht genau einen Sammel-PUT: ${bulkCount-before}`)
    await cleanCaptureStory(us414Data,'US-4.14')
    return 'Ein Klick auf „Weiter zur Zusammenfassung“ am letzten Prüfmerkmal und genau ein Sammel-PUT; eigener Mandant entfernt'
  })
  let us415Data
  await step('US-4.15 eigenen Mandanten und Prüfungsstruktur anlegen',async()=>{ us415Data=await startCaptureStory(await prepareCaptureStory('US-4.15'),'US-4.15'); return `Eigene offene Prüfung; Reihenfolge im Browser: ${us415Data.captureBrowserUnits.join(' → ')}` })
  await step('US-4.15 Nicht bewertet ohne Begründung ablehnen, mit Begründung speichern',async()=>{
    const firstUnit=us415Data.captureUnits[0]
    const path=us415Data.capturePath(firstUnit,us415Data.captureCheckType)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('.check-capture__reason input[type=checkbox]')`,'US-4.15 Kontrollfeld Nicht bewertet')
    await click(`document.querySelector('.check-capture__reason input[type=checkbox]')`,'US-4.15 Nicht bewertet auswählen')
    await waitExpression(`!!document.querySelector('#capture-reason')`,'US-4.15 Begründungsfeld eingeblendet')
    await fill('#capture-reason','   ')
    await click(`document.querySelector('.check-capture__reason input[type=checkbox]')`,'US-4.15 leere Begründung abwählen')
    await click(`document.querySelector('.check-capture__reason input[type=checkbox]')`,'US-4.15 Begründung erneut auswählen')
    await clickText('button','Weiter','US-4.15 leere Begründung absenden')
    await waitExpression(`document.querySelector('#capture-reason-error')?.textContent.trim()==='Begründung eintragen.'&&document.activeElement===document.querySelector('#capture-reason')`,'US-4.15 Pflichtmeldung und Fokus auf Begründung')
    await fill('#capture-reason','Tür verschlossen')
    await pressKey('Tab','Tab',9)
    await waitExpression(`document.body.innerText.includes('Begründet nicht bewertet: Tür verschlossen')&&document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`,'US-4.15 begründeter Zustand gespeichert')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.body.innerText.includes('Begründet nicht bewertet: Tür verschlossen')`,'US-4.15 Begründung nach Neuladen')
    await navigateDirect(`${baseUrl}${path}`)
    const summary=await evaluate(`fetch(${JSON.stringify(`${us415Data.api}/checks/${us415Data.checkId}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>({item:b.units.find(u=>u.name===${JSON.stringify(us415Data.captureUnits[0])}).items.find(i=>i.checkElementType===${JSON.stringify(us415Data.captureCheckType)}),summary:b.summary}))`)
    await require(summary.item.reason==='Tür verschlossen'&&summary.item.ratings.every(r=>r.state==='REASONED')&&summary.summary.reasonedItems===1,`Begründung fehlt in der Übersichtsdatenstruktur: ${JSON.stringify(summary)}`)
    return 'Pflichtfehler mit Feldfokus; Begründung gespeichert und alle drei Merkmale begründet unbewertet'
  })
  await step('US-4.15 Menge 0: Hinweis und automatisch begründet unbewertet',async()=>{
    const path=us415Data.capturePath(us415Data.captureUnits[1],us415Data.captureCheckType)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('#capture-quantity')`,'US-4.15 konkretes Mengenfeld ohne Standard')
    await fill('#capture-quantity','0')
    await click(`document.querySelector('#capture-rating-0')`,'US-4.15 Menge 0 speichern')
    await waitExpression(`document.body.innerText.includes('Menge 0: Die Merkmale gelten als begründet nicht bewertet. Eine Begründung ist nicht nötig.')&&document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`,'US-4.15 Menge-0-Hinweis und gespeicherter Status')
    await require(await evaluate(`!document.querySelector('.check-capture__reason input[type=checkbox]')&&[...document.querySelectorAll('.check-capture__actions a')].some(a=>a.textContent.trim()==='Weiter zur Zusammenfassung')`),'Menge 0 zeigt Kontrollfeld oder falsche Aktion')
    const summary=await evaluate(`fetch(${JSON.stringify(`${us415Data.api}/checks/${us415Data.checkId}`)},{cache:'no-store'}).then(r=>r.json()).then(b=>({item:b.units.find(u=>u.name===${JSON.stringify(us415Data.captureUnits[1])}).items.find(i=>i.checkElementType===${JSON.stringify(us415Data.captureCheckType)}),summary:b.summary}))`)
    await require(summary.item.quantity===0&&summary.item.ratings.every(r=>r.state==='QUANTITY_ZERO')&&summary.summary.zeroQuantityItems===1,`Menge 0 nicht als begründet unbewertet gelesen: ${JSON.stringify(summary)}`)
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:900,deviceScaleFactor:1,mobile:false})
    try { await waitExpression(`innerWidth===320&&document.querySelector('#capture-quantity')&&document.documentElement.scrollWidth<=document.documentElement.clientWidth`,'US-4.15 Bildschirm bei 320 px'); await require(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth`),'US-4.15 hat bei 320 px Seitenscroll') }
    finally { await restoreWindowViewport() }
    await cleanCaptureStory(us415Data,'US-4.15')
    return 'Menge 0 automatisch begründet unbewertet, genauer Hinweis; 320 px ohne Seitenscroll; Daten entfernt'
  })
  let us416Data
  await step('US-4.16 eigenen Mandanten, Prüfer und offene Prüfung anlegen',async()=>{ us416Data=await startCaptureStory(await prepareCaptureStory('US-4.16'),'US-4.16'); return `Eigene Prüfungsstruktur; Reihenfolge im Browser: ${us416Data.captureBrowserUnits.join(' → ')}` })
  await step('US-4.16 Fortschritt aktualisiert, nächste offene Bewertung und Abschlusszustand',async()=>{
    const firstUnit=us416Data.captureUnits[0], secondUnit=us416Data.captureUnits[1]
    const path=us416Data.capturePath(firstUnit,us416Data.captureCheckType)
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&document.querySelector('.check-capture__progress')?.textContent.includes('0 von 6 bewertet')`,'US-4.16 anfänglicher Fortschritt')
    await fill('#capture-rating-0','1')
    await click(`document.querySelector('#capture-quantity')`,'US-4.16 einzelne Bewertung speichern')
    await waitExpression(`document.querySelector('.check-capture__progress')?.textContent.includes('1 von 6 bewertet')`,'US-4.16 Fortschritt ohne Neuladen aktualisiert')
    await click(` [...document.querySelectorAll('button')].find(b=>b.textContent.trim().startsWith('Übrige 2 erfüllt,'))`,'US-4.16 WC 2 übrige Bewertungen erfassen')
    await waitExpression(`location.pathname===${JSON.stringify(us416Data.capturePath(secondUnit,us416Data.captureCheckType))}&&!!document.querySelector('#capture-quantity')`,'US-4.16 nach WC 2 zum nächsten Prüfobjekt WC 10')
    await require(await evaluate(`document.querySelector('.check-capture__progress')?.textContent.includes('3 von 6 bewertet')`),'Fortschritt nach vollständigem ersten Prüfmerkmal ist nicht 3 von 6')
    await navigateDirect(`${baseUrl}${path}`)
    await waitExpression(`location.pathname===${JSON.stringify(path)}&&!!document.querySelector('button.check-capture__next-missing')`,'US-4.16 nächste offene Aktion auf erledigtem Prüfmerkmal')
    await clickText('button','Nächste offene Bewertung','US-4.16 zur nächsten fehlenden Bewertung springen')
    const nextPath=us416Data.capturePath(secondUnit,us416Data.captureCheckType)
    await waitExpression(`location.pathname===${JSON.stringify(nextPath)}&&document.activeElement===document.querySelector('h1')`,'US-4.16 Sprung fokussiert tatsächliche h1')
    await require(await evaluate(`document.querySelector('.check-capture__progress')?.textContent.includes('3 von 6 bewertet')`),'Sprung hat den Fortschritt verändert')
    await fill('#capture-quantity','3')
    await click(`document.querySelector('#capture-rating-0')`,'US-4.16 Menge ohne Standard speichern')
    await waitExpression(`document.querySelector('.check-capture__status')?.textContent.trim()==='Gespeichert'`,'US-4.16 Standardlose Menge gespeichert')
    await click(` [...document.querySelectorAll('.check-capture__actions a')].find(a=>a.textContent.trim()==='Weiter zur Zusammenfassung')`,'US-4.16 WC 10 voll bewerten')
    await waitExpression(`location.pathname.endsWith(${JSON.stringify(`${us416Data.checkId}/summary`)})`,'US-4.16 letztes Prüfmerkmal führt zur Zusammenfassung')
    await navigateDirect(`${baseUrl}${us416Data.clientPath}/checks/${encodeURIComponent(us416Data.checkId)}`)
    await waitExpression(`location.pathname.endsWith(${JSON.stringify(us416Data.checkId)})&&document.querySelector('.check-overview__progress')?.textContent.includes('6 von 6 bewertet')`,'US-4.16 Fortschritt 6 von 6 in Übersicht')
    await waitExpression(`document.querySelector('.check-overview__all-done')?.textContent.includes('Alles bewertet')`,'US-4.16 Alles bewertet')
    return 'Fortschritt ohne Neuladen aktualisiert; Sprung zur offenen Bewertung mit h1-Fokus; 6/6 und Alles bewertet in Übersicht'
  })
  await step('US-4.16 fremder Prüfer darf Einträge nicht schreiben',async()=>{
    await loginCheckInspector(us416Data,'secondInspector','secondPassword','US-4.16 zweiter Prüfer')
    const result=await evaluate(`(async()=>{const s=await fetch('/api/auth/session',{cache:'no-store'}).then(r=>r.json());const r=await fetch(${JSON.stringify(`${us416Data.api}/checks/${us416Data.checkId}/units/${encodeURIComponent(us416Data.captureUnits[0])}/items/${encodeURIComponent(us416Data.captureCheckType)}/quantity`)},{method:'PUT',headers:{'Content-Type':'application/json','X-CSRF-Token':s.csrfToken},body:JSON.stringify({quantity:2}),cache:'no-store'});return {status:r.status,body:await r.json().catch(()=>({}))}})()`)
    await require(result.status===404&&result.body.code==='CHECK_NOT_FOUND',`Fremder Prüfer erhielt nicht 404 CHECK_NOT_FOUND: ${JSON.stringify(result)}`)
    await cleanCaptureStory(us416Data,'US-4.16')
    return 'Direkter PUT mit Session des zweiten Prüfers: 404 CHECK_NOT_FOUND; Mandant und Konten entfernt'
  })
  await step('Aufräumen und Mandant löschen', async () => {
    await ensureAdministrator('Demo-Mandant aufräumen')
    await navigateDirect(`${baseUrl}${demoClientPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(demoClientPath)} && !!document.querySelector(${JSON.stringify(demoClientDeleteTrigger)})`, 'Loeschaktion fuer inhaltsreichen Mandanten sichtbar')
    const before = clientDeleteRequests.length
    await click(`document.querySelector(${JSON.stringify(demoClientDeleteTrigger)})`, 'Klinik Nord mit allen Daten löschen öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]')&&document.querySelector('dialog[open] p')?.textContent.includes('Endgültig entfernt werden:')`, 'Zählung vor dem Löschen')
    const cleanupCounts=await evaluate(`document.querySelector('dialog[open] p')?.textContent??''`)
    const expectedCleanupCounts=await readDemoClientContentCountsAsAdministrator(demoClientName)
    await require(expectedCleanupCounts.status===200&&Object.values(expectedCleanupCounts.counts??{}).every(Number.isInteger),`Fachdaten für die Mandantenbereinigung konnten nicht gelesen werden: ${JSON.stringify(expectedCleanupCounts)}`)
    assertClientDeleteCounts(cleanupCounts,expectedCleanupCounts.counts,'Mandantenbereinigung')
    await click(`document.querySelector('dialog[open] button.button--danger')`, 'Klinik Nord mit allen Daten endgültig löschen')
    await waitExpression(`location.pathname === '/clients' && document.activeElement === document.querySelector('h1') && ![...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(demoClientName)}))`, 'Mandant gelöscht, Liste geladen und h1 fokussiert')
    await require(clientDeleteRequests.length === before + 1 && clientDeleteRequests.at(-1)?.status === 204, `Erwartet genau ein Mandanten-DELETE mit 204, erhalten ${clientDeleteRequests.length - before}/${clientDeleteRequests.at(-1)?.status}`)
    demoClientCreated = false
    return `Fachdaten und Bereinigungsdialog stimmen überein (${JSON.stringify(expectedCleanupCounts.counts)}); Mandant gelöscht`
  })
  await step('Mandantengrenze', async () => {
    await logout('Vor E2-Mandantengrenze abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna für E2-Mandantengrenze anmelden')
    loggedIn=false
    await fill('#username',demoManagerName);await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna für E2-Mandantengrenze anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna für E2-Mandantengrenze angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}/my-clients/${encodeURIComponent(foreignClientName)}`)
    await waitExpression(`document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`,'Fremder E2-Mandant wird nicht offengelegt')
    return 'anna kann den fremden E2-Mandanten weder sehen noch öffnen'
  })
  // Zustand nach Aufräumen: Administrator auf der Mandantenliste, Klinik Nord gelöscht.
  await step('Mandant nicht mehr vorhanden', async () => {
    await logout('Administrator vor Prüfung des gelöschten Mandanten abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'anna zur Prüfung des gelöschten Mandanten anmelden')
    loggedIn=false
    await fill('#username',demoManagerName);await fill('#password',deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`,'Als anna zur Prüfung des gelöschten Mandanten anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(demoManagerName)})`,'anna zur Prüfung des gelöschten Mandanten angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}${demoManagerClientPath}`)
    await waitExpression(`location.pathname===${JSON.stringify(demoManagerClientPath)}&&document.querySelector('h1')?.textContent.trim()==='Dieser Mandant existiert nicht mehr.'`,'Gelöschter Klinik-Nord-Mandant für anna')
    await logout('anna vor Demo-Benutzerbereinigung abmelden')
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`,'Administrator zur Demo-Benutzerbereinigung anmelden')
    loggedIn=false
    await fill('#username','security_admin');await fill('#password',newPassword)
    await click(`document.querySelector('button[type=submit]')`,'Administrator zur Demo-Benutzerbereinigung anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`,'Administrator zur Demo-Benutzerbereinigung angemeldet')
    loggedIn=true
    await navigateDirect(`${baseUrl}/users`)
    for (const username of [demoInspectorName,demoManagerName]) {
      await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')`,'Benutzerliste zur Demo-Benutzerbereinigung')
      if (!await evaluate(`[...document.querySelectorAll('tbody tr')].some((row)=>row.textContent.includes(${JSON.stringify(username)}))`)) continue
      await clickText('table a',username,`${username} zum Löschen öffnen`)
      await waitExpression(`location.pathname===${JSON.stringify(`/users/${username}`)}&&!!document.querySelector('h1')`,`${username}-Detail zum Aufräumen`)
      await waitExpression(`[...document.querySelectorAll('button')].some((button)=>button.textContent.trim()==='Benutzer löschen')`,`Löschaktion für ${username} sichtbar`)
      await clickText('button','Benutzer löschen',`${username} löschen öffnen`)
      await clickText('dialog[open] button','Benutzer löschen',`${username} löschen bestätigen`)
      await waitExpression(`location.pathname==='/users'&&!!document.querySelector('table')&&! [...document.querySelectorAll('tbody tr')].some((row)=>row.textContent.includes(${JSON.stringify(username)}))`,`${username} entfernt`)
      if (username===demoInspectorName) demoBenCreated=false
      if (username===demoManagerName) deletionManagerCreated=false
    }
    return 'Gelöschter Mandant ist für anna nicht vorhanden; anna und ben entfernt'
  })
  await step('Doppelter Name -> verstaendliche Meldung', async () => {
    await clickText('a,button', 'Benutzer anlegen')
    await waitExpression(`location.pathname === '/users/new' && !!document.querySelector('#new-username')`, 'Formular fuer doppelten Namen')
    await fill('#new-username', userName)
    await fill('#initial-password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Benutzer anlegen')
    await waitExpression(`!!document.querySelector('#username-error')`, 'Meldung fuer doppelten Namen')
    const text = await evaluate(`document.querySelector('#username-error').textContent.trim()`)
    await require(/bereits vergeben/i.test(text), `Meldung erklaert den doppelten Namen nicht: ${text}`)
    await require(await evaluate(`document.activeElement === document.querySelector('#new-username')`), 'Fokus nicht auf fehlerhaftem Anmeldenamen')
    return text
  })
  await step('Detail und Passwort-Reset -> Statusmeldung, Fokus bleibt ausserhalb body', async () => {
    await leaveUnsavedCreateForm()
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste fuer Detail')
    await clickText('table a', userName, 'Testbenutzer-Detail')
    await waitExpression(`location.pathname === ${JSON.stringify(`/users/${userName}`)} && !!document.querySelector('h1')`, 'Benutzerdetail')
    await waitExpression(`!!document.querySelector('#reset-initial-password')`, 'Reset-Formular')
    await fill('#reset-initial-password', newPassword)
    await click(`document.querySelector('form button[type=submit]')`, 'Passwort zuruecksetzen')
    await waitExpression(`!!document.querySelector('.password-success')?.textContent.trim()`, 'Reset-Statusmeldung')
    const focus = await focusDescription()
    await require(focus !== 'body', 'Fokus nach Reset auf body verloren')
    return `Status=${await evaluate(`document.querySelector('.password-success').textContent.trim()`) }; Fokus=${focus}`
  })
  await step('Loeschdialog: sicherer Anfangsfokus, Escape schliesst, Bestaetigung loescht', async () => {
    await clickText('button', 'Benutzer löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Loeschdialog geoeffnet')
    const focus = await focusDescription()
    await require(focus.startsWith('button'), `Kein Button-Fokus im Dialog: ${focus}`)
    await require(await evaluate(`document.activeElement.textContent.trim() === 'Abbrechen'`), `Anfangsfokus nicht auf Abbrechen: ${focus}`)
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
    await waitExpression(`!document.querySelector('dialog[open]')`, 'Dialog schliesst mit Escape')
    await clickText('button', 'Benutzer löschen')
    await waitExpression(`!!document.querySelector('dialog[open]')`, 'Loeschdialog erneut geoeffnet')
    await clickText('dialog[open] button', 'Benutzer löschen', 'Loeschung bestaetigen')
    await waitExpression(`location.pathname === '/users' && !document.body.innerText.includes(${JSON.stringify(userName)})`, 'Testbenutzer geloescht')
    userCreated = false
    return `Fokus vor Escape=${focus}; Escape und Bestaetigen OK`
  })
  await step('Eigenes Konto kann nicht geloescht werden', async () => {
    await clickText('nav a', 'Benutzer')
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste zum eigenen Konto')
    await clickText('table a', 'security_admin', 'eigenes Benutzerdetail')
    await waitExpression(`location.pathname === '/users/security_admin' && !!document.querySelector('h1')`, 'eigenes Benutzerdetail')
    const hasDelete = await evaluate(`[...document.querySelectorAll('button')].some((button) => button.textContent.includes('Benutzer löschen'))`)
    await require(!hasDelete, 'Loeschaktion fuer eigenes Konto wird angeboten')
    return 'Loeschaktion nicht angeboten'
  })
  await step('Abmelden -> Login; direkter Aufruf /users bleibt geschuetzt', async () => {
    await logout('Abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('input[type=password]')`, 'Login nach Abmelden')
    loggedIn = false
    await send('Page.navigate', { url: `${baseUrl}/users` })
    await waitExpression(`location.pathname === '/login'`, 'geschuetzte Benutzerliste nach Abmelden')
    return await pageState()
  })
  await step('Anmeldung bewahrt geschuetzten Rueckkehrpfad mit Query und Fragment', async () => {
    const returnAddress = `${baseUrl}/users?x=1#y`
    await navigateDirect(returnAddress)
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Login fuer geschuetztes Rueckkehrziel')
    await fill('#username', 'security_admin')
    await fill('#password', newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Erneut anmelden')
    await waitExpression(`location.pathname === '/users' && location.search === '?x=1' && location.hash === '#y' && !!document.querySelector('h1')`, 'Rueckkehr zu Pfad, Query und Fragment')
    const actualAddress = await evaluate(`location.pathname + location.search + location.hash`)
    await require(actualAddress === '/users?x=1#y', `Rueckkehradresse weicht ab: ${actualAddress}`)
    loggedIn = true
    return actualAddress
  })
  // Vor dem Demo-Aufräumen ausführen, solange die Seed-Managerin anna noch vorhanden ist.
  // Der eigene Mandant bleibt als Versionstest bestehen; Zuordnung wird nach den Assertions entfernt.
  async function runProfileReleaseStep() {
  await step('US-4.1 Prüfprofil erstmals freigeben', async () => {
    const suffix = `${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const clientName = `Freigabe ${suffix}`
    const profileName = `Versionstest ${suffix}`
    const conflictProfileName = `Konflikttest ${suffix}`
    const clientPath = `/my-clients/${encodeURIComponent(clientName)}`
    const listPath = `${clientPath}/profiles`
    const detailPath = (name) => `${listPath}/${encodeURIComponent(name)}`

    await logout('anna vor US-4.1-Mandant abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administrator für US-4.1 anmelden')
    loggedIn = false
    await fill('#username', 'security_admin')
    await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Administrator für US-4.1 anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator für US-4.1 angemeldet')
    loggedIn = true
    const setup = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const headers = {'Content-Type':'application/json','X-CSRF-Token':session.csrfToken}
      const client = await fetch('/api/clients', {method:'POST',headers,body:JSON.stringify({name:${JSON.stringify(clientName)}}),cache:'no-store'})
      if (client.status !== 201) return {where:'client',status:client.status}
      const assignment = await fetch('/api/clients/'+encodeURIComponent(${JSON.stringify(clientName)})+'/managers', {method:'POST',headers,body:JSON.stringify({username:'anna'}),cache:'no-store'})
      return {where:'manager assignment',status:assignment.status}
    })()`)
    await require(setup.status === 201, `Eigener US-4.1-Mandant konnte nicht vorbereitet werden: ${setup.where} ${setup.status}`)

    await logout('Administrator vor US-4.1 abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'anna für US-4.1 anmelden')
    loggedIn = false
    await fill('#username', 'anna')
    await fill('#password', onlyPrefix ? seed.anna.password : deletionManagerNewPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Als anna für US-4.1 anmelden')
    await waitExpression(`location.pathname !== '/login' && document.querySelector('.app-account')?.innerText.includes('anna')`, 'anna für US-4.1 angemeldet')
    loggedIn = true

    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${listPath}/new`)} && !!document.querySelector('#profile-name')`, 'Eigenes Prüfprofilformular für US-4.1')
    await fill('#profile-name', profileName)
    await click(`document.querySelector('button[type=submit]')`, 'US-4.1-Prüfprofil anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(profileName)}))`, 'Eigenes Prüfprofil in der Liste')
    await navigateDirect(`${baseUrl}${detailPath(profileName)}`)
    const heading = `document.querySelector('.profile-release h2')`
    const trigger = ` [...document.querySelectorAll('.profile-release button')].find((button) => button.textContent.trim() === 'Prüfprofil freigeben')`
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath(profileName))} && ${heading}?.textContent.trim() === 'Freigabe' && !!${trigger}`, 'Freigabeabschnitt und konkrete Aktion')
    await waitExpression(`document.querySelector('.profile-release [role=status]')?.textContent.trim() === 'Noch nicht freigegeben'`, 'Status vor der Freigabe')
    await require(await evaluate(`${trigger}.disabled === false`), 'Freigabeaktion ist vor der Freigabe deaktiviert')

    const beforeCancel = profileReleaseRequests.length
    await click(trigger, 'US-4.1-Freigabedialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.querySelector('dialog[open] h2')?.textContent.trim() === ${JSON.stringify(`Prüfprofil „${profileName}“ freigeben?`)} && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Freigabedialog mit sicherem Anfangsfokus')
    await pressEscape()
    await waitExpression(`!document.querySelector('dialog[open]') && document.activeElement === ${trigger}`, 'Escape schließt Dialog und stellt Fokus auf Auslöser wieder her')
    await require(profileReleaseRequests.length === beforeCancel, 'Abbruch mit Escape darf keine Freigabe-Anfrage senden')
    const beforeRelease = profileReleaseRequests.length
    await click(trigger, 'US-4.1-Freigabedialog erneut öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Freigabedialog erneut mit sicherem Fokus')
    await send('Network.emulateNetworkConditions', {offline:false,latency:700,downloadThroughput:500000,uploadThroughput:500000,connectionType:'wifi'})
    try {
      await doubleClick(` [...document.querySelectorAll('dialog[open] button')].find((button) => button.textContent.trim() === 'Prüfprofil freigeben')`, 'US-4.1-Freigabe bestätigen (Doppelklick)')
    } finally {
      await send('Network.emulateNetworkConditions', {offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1,connectionType:'wifi'}).catch(() => undefined)
    }
    await waitExpression(`!document.querySelector('dialog[open]') && document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')`, 'Freigabe zeigt Version 1 und Dialog ist geschlossen')
    await until(() => evaluate(`document.activeElement === ${heading}`), 'Fokus nach Freigabe auf Überschrift').catch(async () => {
      throw new Error(`Fokus nach Freigabe nicht auf Überschrift: ${await focusDescription()}`)
    })
    await require(profileReleaseRequests.length === beforeRelease + 1, `Doppelklick muss genau einen Freigabe-POST ergeben, erhielt ${profileReleaseRequests.length - beforeRelease}`)
    await require(await evaluate(`!document.querySelector('.profile-release > button')`), 'Freigabeaktion wird nach Freigabe weiterhin angeboten')
    const status = await evaluate(`document.querySelector('.profile-release [role=status]')?.textContent.trim()`)
    await require(status && /Aktuell freigegeben: Version 1 \(am \d{2}\.\d{2}\.\d{4}, von anna\)/.test(status), `Unerwarteter Freigabestatus: ${status}`)

    await navigateDirect(`${baseUrl}${listPath}`)
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(profileName)}) && row.textContent.includes('Version 1'))`, 'Prüfprofilliste zeigt Version 1')

    await send('Emulation.setDeviceMetricsOverride', {width:320,height:900,deviceScaleFactor:1,mobile:false})
    try {
      await navigateDirect(`${baseUrl}${detailPath(profileName)}`)
      await waitExpression(`location.pathname === ${JSON.stringify(detailPath(profileName))} && ${heading}?.textContent.trim() === 'Freigabe' && document.documentElement.clientWidth <= 320`, 'Freigabeabschnitt bei 320 px')
      const detailWidths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(detailWidths.scroll <= detailWidths.client, `Freigabeabschnitt hat bei 320 px horizontalen Seitenscroll: ${JSON.stringify(detailWidths)}`)
      await navigateDirect(`${baseUrl}${listPath}`)
      await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(profileName)}) && row.textContent.includes('Version 1'))`, 'Prüfprofilliste mit Version bei 320 px')
      const listWidths = await evaluate(`({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth})`)
      await require(listWidths.scroll <= listWidths.client, `Prüfprofilliste hat bei 320 px horizontalen Seitenscroll: ${JSON.stringify(listWidths)}`)
    } finally {
      await restoreWindowViewport()
    }

    await navigateDirect(`${baseUrl}${listPath}/new`)
    await waitExpression(`location.pathname === ${JSON.stringify(`${listPath}/new`)} && !!document.querySelector('#profile-name')`, 'Zweites Prüfprofil für Konfliktpfad')
    await fill('#profile-name', conflictProfileName)
    await click(`document.querySelector('button[type=submit]')`, 'Konflikt-Prüfprofil anlegen')
    await waitExpression(`location.pathname === ${JSON.stringify(listPath)} && [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(${JSON.stringify(conflictProfileName)}))`, 'Konflikt-Prüfprofil in der Liste')
    await navigateDirect(`${baseUrl}${detailPath(conflictProfileName)}`)
    const conflictTrigger = ` [...document.querySelectorAll('.profile-release button')].find((button) => button.textContent.trim() === 'Prüfprofil freigeben')`
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath(conflictProfileName))} && !!${conflictTrigger} && document.querySelector('.profile-release [role=status]')?.textContent.trim() === 'Noch nicht freigegeben'`, 'Konfliktprofil ist noch nicht freigegeben')
    await click(conflictTrigger, 'Konfliktdialog öffnen')
    await waitExpression(`!!document.querySelector('dialog[open]') && document.activeElement?.textContent.trim() === 'Abbrechen'`, 'Konfliktdialog mit sicherem Fokus')
    await evaluate(`(() => {
      window.__smokeReleaseResponses = []
      window.__smokeOriginalFetch = window.fetch
      window.fetch = async (...args) => {
        const response = await window.__smokeOriginalFetch(...args)
        const request = args[0] instanceof Request ? args[0] : null
        const url = new URL(request?.url ?? args[0], location.href)
        const method = (args[1]?.method ?? request?.method ?? 'GET').toUpperCase()
        if (method === 'POST' && /\\/profiles\\/[^/]+\\/releases$/.test(url.pathname)) {
          const body = await response.clone().json().catch(() => ({}))
          window.__smokeReleaseResponses.push({status:response.status,code:body.code})
        }
        return response
      }
    })()`)
    const competitor = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const path = '/api/clients/' + encodeURIComponent(${JSON.stringify(clientName)}) + '/profiles/' + encodeURIComponent(${JSON.stringify(conflictProfileName)}) + '/releases'
      const currentStatus = await fetch(path.slice(0, path.lastIndexOf('/releases')) + '/release', {cache:'no-store'}).then((response) => response.json())
      const response = await fetch(path, {method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.csrfToken},body:JSON.stringify({changeToken:currentStatus.changeToken}),cache:'no-store'})
      return {status:response.status,body:await response.json().catch(() => ({}))}
    })()`)
    await require(competitor.status === 201 && competitor.body.releaseNumber === 1, `Konkurrierende Erstfreigabe fehlgeschlagen: ${competitor.status} ${competitor.body.code ?? ''}`)
    const beforeConflict = profileReleaseRequests.length
    await click(` [...document.querySelectorAll('dialog[open] button')].find((button) => button.textContent.trim() === 'Prüfprofil freigeben')`, 'Veralteten Freigabedialog bestätigen')
    await waitExpression(`!!document.querySelector('dialog[open]') && !!document.querySelector('dialog[open] [role=alert]')`, 'Konfliktmeldung im geöffneten Freigabedialog')
    const conflictMessage = await evaluate(`document.querySelector('dialog[open] [role=alert]')?.textContent.trim()`)
    await require(conflictMessage === 'Seit Version 1 gibt es keine Änderungen.', `Unerwartete Konfliktmeldung: ${conflictMessage}`)
    await require(await evaluate(`document.activeElement?.textContent.trim() === 'Prüfprofil freigeben'`), 'Fokus nach Freigabekonflikt liegt nicht auf der Hauptaktion')
    await require(profileReleaseRequests.length === beforeConflict + 1, `Veraltete Bestätigung muss genau einen Konflikt-POST ergeben, erhielt ${profileReleaseRequests.length - beforeConflict}`)
    const releaseResponses = await evaluate(`window.__smokeReleaseResponses`)
    await require(releaseResponses.length === 2 && releaseResponses[0].status === 201
      && releaseResponses[1].status === 409 && releaseResponses[1].code === 'NOTHING_TO_RELEASE',
    `Erwartet 201 und danach NOTHING_TO_RELEASE ohne changeToken bei unverändertem Entwurf, erhielt ${JSON.stringify(releaseResponses)}`)
    await evaluate(`(() => { window.fetch=window.__smokeOriginalFetch; delete window.__smokeOriginalFetch; delete window.__smokeReleaseResponses })()`)
    await clickText('dialog[open] button', 'Abbrechen', 'Konfliktdialog schließen')
    await waitExpression(`!document.querySelector('dialog[open]') && document.querySelector('.profile-release [role=status]')?.textContent.includes('Aktuell freigegeben: Version 1')`, 'Schließen lädt den aktuellen Stand Version 1')
    await require(await evaluate(`document.querySelector('.profile-release [role=status]')?.textContent.includes('von anna')`), 'Neugeladene Version nennt anna als Freigebende')

    await navigateDirect(`${baseUrl}${detailPath(conflictProfileName)}`)
    await waitExpression(`location.pathname === ${JSON.stringify(detailPath(conflictProfileName))} && ${heading}?.textContent.trim() === 'Freigabe'`, 'Abschnittszustand am Ende von US-4.1')
    await logout('anna nach US-4.1 abmelden')
    await waitExpression(`location.pathname === '/login' && !!document.querySelector('#username')`, 'Administrator nach US-4.1 anmelden')
    loggedIn = false
    await fill('#username', 'security_admin')
    await fill('#password', onlyPrefix ? seed.admin.password : newPassword)
    await click(`document.querySelector('button[type=submit]')`, 'Administrator nach US-4.1 anmelden')
    await waitExpression(`document.querySelector('.app-account')?.innerText.includes('security_admin')`, 'Administrator nach US-4.1 angemeldet')
    loggedIn = true
    const cleanupAssignment = await evaluate(`(async () => {
      const session = await fetch('/api/auth/session', {cache:'no-store'}).then((response) => response.json())
      const assignment = await fetch(${JSON.stringify(`/api/clients/${encodeURIComponent(clientName)}/managers/anna`)}, {method:'DELETE',headers:{'X-CSRF-Token':session.csrfToken},cache:'no-store'})
      return assignment.status
    })()`)
    await require(cleanupAssignment === 204, `US-4.1-Managerzuordnung nicht entfernt: ${cleanupAssignment}`)
    await navigateDirect(`${baseUrl}/users`)
    await waitExpression(`location.pathname === '/users' && !!document.querySelector('table')`, 'Benutzerliste als Folgezustand')
    return `Eigenständiger Versionstest-Mandant ${suffix} bleibt ohne Manager bestehen; Version 1, Doppelklick, Konflikt und Neuladen geprüft; security_admin auf /users`
  })
  }

  // ---- Phase 2: Datenbasis einspielen oder bei ungueltigem Abzug per API erzeugen ----
  if (dataOnly && basisRestored) {
    await step('Datenbasis: eingespielten Abzug verifizieren', async () => {
      try {
        const output = execFileSync('node', [join(dirname(fileURLToPath(import.meta.url)), 'verify-dataset.mjs')], { encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
        dataPhase = true
        return output.trim().split(/\r?\n/).at(-1)
      } catch (error) {
        const tail = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split(/\r?\n/).slice(-5).join(' | ')
        throw new Error(`verify-dataset.mjs fehlgeschlagen: ${tail}`)
      }
    })
  } else {
    await step('Datenbasis: Abzug einspielen oder per Backend-API anlegen (seed.mjs)', async () => {
      const dir = join(dirname(fileURLToPath(import.meta.url)), 'snapshots')
      const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
      const snapshot = dataOnly ? { valid: false, reason: 'Dev-Modus verwendet den Seedweg' } : validateSnapshot({ dir, name: basisName, repoRoot: root })
      if (snapshot.valid) {
        const detail = restoreBasisSnapshot(basisName)
        dataPhase = true
        return detail
      }
      const seedArgs = [join(dirname(fileURLToPath(import.meta.url)), 'seed.mjs'), '--api', baseUrl, '--dump', basisName, '--container', dataOnly ? 'checkitdev-db-1' : `${composeProject}-db-1`]
      if (!dataOnly || adminChanged) seedArgs.push('--admin-changed')
      try {
        const output = execFileSync('node', seedArgs, { encoding: 'utf8', timeout: 300000, stdio: ['ignore', 'pipe', 'pipe'], env: process.env })
        dataPhase = true
        return output.trim().split(/\r?\n/).at(-1)
      } catch (error) {
        const tail = `${error.stdout ?? ''}${error.stderr ?? ''}`.trim().split(/\r?\n/).slice(-6).join(' | ')
        throw new Error(`seed.mjs fehlgeschlagen (Snapshot ${snapshot.reason}): ${tail}`.slice(0, 600))
      }
    })
  }
  prepareDataSection = async (section, reuseLogin = false) => {
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => undefined)
    await restoreWindowViewport()
    await navigateDirect(`${baseUrl}/`)
    // Auth-Zustand abwarten: sonst ist .app-account noch nicht gerendert und /login leitet spaeter auf / um (Beleg: Probelauf 2026-12-11)
    await waitExpression(`!!document.querySelector('.app-account')||(location.pathname==='/login'&&!!document.querySelector('#username'))`, `${section.prefix.trim()}: Startzustand Authentifizierung`)
    const alreadyLoggedIn = await evaluate(`!!document.querySelector('.app-account')?.innerText.includes(${JSON.stringify(seed[section.login].username)})`)
    if (reuseLogin && alreadyLoggedIn) {
      loggedIn = true
      return
    }
    if (await evaluate(`!!document.querySelector('.app-account')`)) await logout(`${section.prefix.trim()}: Startzustand abmelden`)
    await waitExpression(`location.pathname==='/login'&&!!document.querySelector('#username')`, `${section.prefix.trim()}: Startzustand Login`)
    loggedIn = false
    await loginForPartialRun(section.login)
  }
  // Ist die Datenbasis nicht bereit (Schritt "Datenbasis" rot), duerfen die Datenschritte sich nicht erneut zurueckstellen:
  // step() haengt sie sonst wieder an diese Liste an und die Schleife laeuft endlos (Beleg 2026-12-11: Node-Prozess mit 3,4 GB).
  for (const runDataStep of deferredDataSteps.splice(0)) {
    if (!dataPhase) { completed.push({ name: 'Datenabschnitte uebersprungen: Datenbasis nicht bereit', ok: false, ms: 0 }); console.log('FAIL Datenabschnitte uebersprungen: Datenbasis nicht bereit'); break }
    await runDataStep()
  }
} catch (error) {
  if (error instanceof BrowserDeadError) {
    console.error(`ABBRUCH: ${error.message}; die restlichen Schritte wurden nicht ausgefuehrt (Lauf zaehlt als fehlgeschlagen).`)
    completed.push({ name: 'Abbruch: Browser antwortet nicht mehr', ok: false, ms: 0 })
  } else if (error instanceof LoginPretestError) {
    console.error('ABBRUCH: Vortest Erstanmeldung fehlgeschlagen; Altlauf und Datenbasis wurden nicht ausgefuehrt.')
  } else {
    console.error(`FAIL Start/Verbindung - ${String(error?.message ?? error).replace(/[\r\n]+/g, ' ').slice(0, 240)}`)
    completed.push({ name: 'Start/Verbindung', ok: false, ms: 0 })
  }
} finally {
  await attemptCleanup()
  try { socket?.close() } catch { /* Prozess wird ohnehin beendet */ }
  if (chrome && chrome.exitCode === null) {
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/PID', String(chrome.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
      await new Promise((resolve) => { killer.once('exit', resolve); setTimeout(resolve, 3000) })
    } else {
      try { process.kill(-chrome.pid, 'SIGTERM') } catch { try { chrome.kill('SIGTERM') } catch { /* beendet */ } }
      await Promise.race([new Promise((resolve) => chrome.once('exit', resolve)), pause(3000)])
      try { process.kill(-chrome.pid, 'SIGKILL') } catch { /* Prozessgruppe bereits beendet */ }
    }
  }
  if (profile) await rm(profile, { recursive: true, force: true }).catch(() => {})
}

const phaseOf = (name) => PRETEST_STEPS.includes(name) ? 'Vortest'
  : name.startsWith('Datenbasis') ? 'Datenbasis'
    : DATA_PREFIXES.some((prefix) => name.startsWith(prefix)) ? 'Datenabschnitte' : 'Altlauf'
for (const label of ['Vortest', 'Altlauf', 'Datenbasis', 'Datenabschnitte']) {
  const phase = completed.filter((entry) => phaseOf(entry.name) === label)
  if (phase.length && !onlyPrefix) console.log(`PHASE ${label}: ${phase.filter((entry) => entry.ok).length}/${phase.length} OK, ${Math.round(phase.reduce((sum, entry) => sum + entry.ms, 0) / 1000)} s`)
}
const failed = completed.filter((entry) => !entry.ok)
console.log(`Ergebnis: ${completed.length - failed.length}/${completed.length} Schritte OK; Laufzeit ${completed.reduce((sum, entry) => sum + entry.ms, 0)} ms.`)
if (failed.length) process.exitCode = 1

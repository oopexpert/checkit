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
import { accounts, CAPTURE_IDS, CHECK_IDS, FREIGABE, INSPECTION_IDS } from './dataset.mjs'
import { run as runA } from './sections/einleitung-e2-mandanten.mjs'
import { run as runB } from './sections/e2-benutzer-manager.mjs'
import { run as runC } from './sections/e2-schema.mjs'
import { run as runD } from './sections/e2-loeschen.mjs'
import { run as runE } from './sections/e2-pruefer-demo.mjs'
import { run as runF } from './sections/e3-profile-1-5.mjs'
import { run as runG } from './sections/e3-rest-nachlauf.mjs'
import { run as runG2 } from './sections/e3-matrix-nachlauf.mjs'
import { run as runH } from './sections/e4-versionierung.mjs'
import { run as runI } from './sections/e4-abschluss.mjs'
import { run as runJ } from './sections/e4-pruefung.mjs'
import { run as runK } from './sections/aufraeumen-datenbasis.mjs'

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
const DATA_SECTIONS = [{ prefix: 'US-4.6 ', login: 'admin' }, { prefix: 'US-4.5 ', login: 'anna' }, { prefix: 'US-4.1 ', login: 'anna' }, { prefix: 'US-4.3 ', login: 'anna' }, { prefix: 'US-4.2 ', login: 'anna' }, { prefix: 'US-4.4 ', login: 'anna' }, { prefix: 'US-4.17 ', login: 'ben' }, { prefix: 'US-4.18 ', login: 'anna' }, { prefix: 'US-4.19 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.20 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.21 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.8 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.11 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.9 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.10 ', login: 'admin' }, { prefix: 'US-4.12 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.13 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.14 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.15 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.16 ', login: 'ben', group: 'checks-ben' }]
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
      if (++S.consecutiveCdpTimeouts  >= maxConsecutiveCdpTimeouts) S.browserDead  = true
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
    S.socket .addEventListener('open', () => { clearTimeout(timer); resolve() }, { once: true })
    S.socket .addEventListener('error', () => { clearTimeout(timer); reject(new Error('DevTools-WebSocket-Verbindung fehlgeschlagen')) }, { once: true })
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
    S.consecutiveCdpTimeouts  = 0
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
      if (page.id !== S.pageTargetId ) await connectToPage()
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
async function step(name, action, releaseDataStep = false) {
  if (name.startsWith('US-4.5 ') || name.startsWith('US-4.6 ')) {
    if (!releaseDataStep) return
  }
  const dataStep = DATA_PREFIXES.some((prefix) => name.startsWith(prefix))
  if (onlyPrefix && !name.startsWith(onlyPrefix)) return
  if (!onlyPrefix) {
    if (legacyOnly && (dataStep || name.startsWith('Datenbasis'))) return
    if (dataOnly && !dataStep && !name.startsWith('Datenbasis')) return
    if (dataStep && !dataPhase) {
      deferredDataSteps.push(() => step(name, action, releaseDataStep))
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
    catch { if (S.chrome .exitCode !== null) throw new Error('Chrome konnte nicht gestartet werden'); return false }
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
        const removed = await deleteClientAsAdministrator(S.profileHelperClientName, 'Prüfprofil-Hilfsmandant bereinigen')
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
  const cleanupUsers = [
      ...(userCreated && userName ? [{ username: userName, markDeleted: () => { S.userCreated  = false } }] : []),
      ...(secondManagerCreated && secondManagerName ? [{ username: secondManagerName, markDeleted: () => { S.secondManagerCreated  = false } }] : []),
      ...(deletionManagerCreated && deletionManagerName ? [{ username: deletionManagerName, markDeleted: () => { S.deletionManagerCreated  = false } }] : []),
      ...(deletionOtherManagerCreated && deletionOtherManagerName ? [{ username: deletionOtherManagerName, markDeleted: () => { S.deletionOtherManagerCreated  = false } }] : []),
      ...(demoBenCreated ? [{ username: demoInspectorName, markDeleted: () => { S.demoBenCreated  = false } }] : []),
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


// Gemeinsamer Zustand der Abschnitte: Zugriffsfunktionen auf die Variablen des Kopfes (eine Wahrheit, kein Abbild).
const S = {
  get nextId() { return nextId }, set nextId(v) { nextId = v },
  get consecutiveCdpTimeouts() { return consecutiveCdpTimeouts }, set consecutiveCdpTimeouts(v) { consecutiveCdpTimeouts = v },
  get browserDead() { return browserDead }, set browserDead(v) { browserDead = v },
  get pageTargetId() { return pageTargetId }, set pageTargetId(v) { pageTargetId = v },
  get socket() { return socket }, set socket(v) { socket = v },
  get lastNetworkActivity() { return lastNetworkActivity }, set lastNetworkActivity(v) { lastNetworkActivity = v },
  get loggedIn() { return loggedIn }, set loggedIn(v) { loggedIn = v },
  get activeDataSection() { return activeDataSection }, set activeDataSection(v) { activeDataSection = v },
  get activeDataGroup() { return activeDataGroup }, set activeDataGroup(v) { activeDataGroup = v },
  get inLoginPretest() { return inLoginPretest }, set inLoginPretest(v) { inLoginPretest = v },
  get profile() { return profile }, set profile(v) { profile = v },
  get chrome() { return chrome }, set chrome(v) { chrome = v },
  get demoClientCreated() { return demoClientCreated }, set demoClientCreated(v) { demoClientCreated = v },
  get profileHelperClientCreated() { return profileHelperClientCreated }, set profileHelperClientCreated(v) { profileHelperClientCreated = v },
  get userCreated() { return userCreated }, set userCreated(v) { userCreated = v },
  get secondManagerCreated() { return secondManagerCreated }, set secondManagerCreated(v) { secondManagerCreated = v },
  get deletionManagerCreated() { return deletionManagerCreated }, set deletionManagerCreated(v) { deletionManagerCreated = v },
  get deletionOtherManagerCreated() { return deletionOtherManagerCreated }, set deletionOtherManagerCreated(v) { deletionOtherManagerCreated = v },
  get demoBenCreated() { return demoBenCreated }, set demoBenCreated(v) { demoBenCreated = v },
  get userName() { return userName }, set userName(v) { userName = v },
  get secondManagerName() { return secondManagerName }, set secondManagerName(v) { secondManagerName = v },
  get deletionManagerName() { return deletionManagerName }, set deletionManagerName(v) { deletionManagerName = v },
  get deletionOtherManagerName() { return deletionOtherManagerName }, set deletionOtherManagerName(v) { deletionOtherManagerName = v },
  get matrixCategoryName() { return matrixCategoryName }, set matrixCategoryName(v) { matrixCategoryName = v },
  get matrixCheckTypeName() { return matrixCheckTypeName }, set matrixCheckTypeName(v) { matrixCheckTypeName = v },
  get matrixQualityTypeName() { return matrixQualityTypeName }, set matrixQualityTypeName(v) { matrixQualityTypeName = v },
  get dataPhase() { return dataPhase }, set dataPhase(v) { dataPhase = v },
  get prepareDataSection() { return prepareDataSection }, set prepareDataSection(v) { prepareDataSection = v },
  profileHelperClientName: undefined,
  us421CheckId: undefined,
  startedCheckId: undefined,
}
const K = { clientSuffix: undefined, managerClientName: undefined, foreignClientName: undefined, profileSuffix: undefined, profileName: undefined, managerPagePath: undefined, categoriesPath: undefined, categoriesCreatePath: undefined, categoryName: undefined, checkElementTypesPath: undefined, checkElementTypeCreatePath: undefined, unitsUnderTestPath: undefined, unitUnderTestCreatePath: undefined, removalCategoryName: undefined, removalTypeName: undefined, removalUnitName: undefined, removalCategoryPath: undefined, removalUnitPath: undefined, demoClientPath: undefined, demoManagerClientPath: undefined, demoCategoriesPath: undefined, demoUnitsPath: undefined, demoCategoryPath: undefined, demoUnitPath: undefined, demoProfileName: undefined, demoProfileListPath: undefined, demoProfileApiPath: undefined, demoProfilePath: undefined, demoFlurCategoryName: undefined, demoGeruchTypeName: undefined, demoFensterTypeName: undefined, demoVisibleQualityName: undefined, demoSmellQualityName: undefined, demoManagerAssignmentPath: undefined, demoInspectorPath: undefined, demoClientDeleteTrigger: undefined, checkBase: undefined, checkUrl: undefined, completionPath: undefined, releaseProfileListPath: undefined, releaseProfilePath: undefined, profileDeleteTrigger: undefined, inspectLogin: undefined, allDeleteName: undefined, allDeleteClientPath: undefined, allDeleteTrigger: undefined, inspectionClientPath: undefined, inspectionProfilePath: undefined, structureCheckPath: undefined, hasNavigationLink: undefined }
try {
  const smokeDir = dirname(fileURLToPath(import.meta.url))
  const ctx = { smokeDir, spawn, mkdtemp, rm, randomBytes, tmpdir, dirname, join, resolve, fileURLToPath, existsSync, mkdirSync, readFileSync, writeFileSync, execFileSync, ApiClient, datasetHash, validateSnapshot, accounts, CAPTURE_IDS, CHECK_IDS, FREIGABE, INSPECTION_IDS, args, argument, snapshotDir, snapshotName, composeProject, basisName, basisRestored, legacyOnly, dataOnly, adminChanged, onlyPrefix, partialLoginAccount, seedMode, DATA_SECTIONS, DATA_PREFIXES, deferredDataSteps, PRETEST_STEPS, positional, baseUrl, seed, startPassword, newPassword, managerInitialPassword, managerNewPassword, deletionManagerInitialPassword, deletionManagerNewPassword, deletionOtherManagerInitialPassword, deletionOtherManagerNewPassword, demoClientName, demoManagerName, demoInspectorName, demoCategoryName, demoTypeName, demoUnitName, demoBenInitialPassword, demoBenNewPassword, timeoutMs, findChrome, chromePath, port, pending, inflightRequests, completed, recentBrowserErrors, recentResponses, categoryTypeDeleteRequests, unitUnderTestDeleteRequests, categoryDeleteRequests, checkElementTypeDeleteRequests, checkElementCreateRequests, clientDeleteRequests, profileDeleteRequests, profileCreateRequests, profileRenameRequests, profileReleaseRequests, profileReleaseResponses, qualityElementTypeCreateRequests, qualityElementTypeRenameRequests, qualityElementCreateRequests, qualityElementDeleteRequests, checkCreateRequests, checkCompletionRequests, checkReopenRequests, checkDeleteRequests, checkEntryWriteRequests, pause, maxConsecutiveCdpTimeouts, BrowserDeadError, send, evaluate, until, waitExpression, settle, restoreWindowViewport, connectToPage, navigateDirect, leaveUnsavedCreateForm, targetRect, click, hover, clickFirstLine, doubleClick, clickText, logout, loginAs, apiSession, ensureAdministrator, deleteClientAsAdministrator, fill, focusDescription, pageState, safeDiagnosticText, failureDiagnostic, verifyManagerLoginOverApi, require, clientContentCountPhrase, assertClientDeleteCounts, readDemoClientContentCountsAsAdministrator, pressEscape, pressEnter, pressKey, step, LoginPretestError, startBrowser, docker, restoreBasisSnapshot, createSnapshot, loginForPartialRun, attemptCleanup, nextId: S.nextId, consecutiveCdpTimeouts: S.consecutiveCdpTimeouts, browserDead: S.browserDead, pageTargetId: S.pageTargetId, socket: S.socket, lastNetworkActivity: S.lastNetworkActivity, loggedIn: S.loggedIn, activeDataSection: S.activeDataSection, activeDataGroup: S.activeDataGroup, inLoginPretest: S.inLoginPretest, profile: S.profile, chrome: S.chrome, demoClientCreated: S.demoClientCreated, profileHelperClientCreated: S.profileHelperClientCreated, userCreated: S.userCreated, secondManagerCreated: S.secondManagerCreated, deletionManagerCreated: S.deletionManagerCreated, deletionOtherManagerCreated: S.deletionOtherManagerCreated, demoBenCreated: S.demoBenCreated, userName: S.userName, secondManagerName: S.secondManagerName, deletionManagerName: S.deletionManagerName, deletionOtherManagerName: S.deletionOtherManagerName, profileHelperClientName: S.profileHelperClientName, matrixCategoryName: S.matrixCategoryName, matrixCheckTypeName: S.matrixCheckTypeName, matrixQualityTypeName: S.matrixQualityTypeName, us421CheckId: S.us421CheckId, startedCheckId: S.startedCheckId, dataPhase: S.dataPhase, prepareDataSection: S.prepareDataSection, S, K }
  await runA(ctx)
  await runB(ctx)
  await runC(ctx)
  await runD(ctx)
  await runE(ctx)
  await runF(ctx)
  await runG(ctx)
  await runG2(ctx)
  await runH(ctx)
  await runI(ctx)
  await runJ(ctx)
  await runK(ctx)
}  catch (error) {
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
  try { S.socket ?.close() } catch { /* Prozess wird ohnehin beendet */ }
  if (S.chrome  && S.chrome .exitCode === null) {
    if (process.platform === 'win32') {
      const killer = spawn('taskkill', ['/PID', String(S.chrome .pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
      await new Promise((resolve) => { killer.once('exit', resolve); setTimeout(resolve, 3000) })
    } else {
      try { process.kill(-S.chrome .pid, 'SIGTERM') } catch { try { S.chrome .kill('SIGTERM') } catch { /* beendet */ } }
      await Promise.race([new Promise((resolve) => S.chrome .once('exit', resolve)), pause(3000)])
      try { process.kill(-S.chrome .pid, 'SIGKILL') } catch { /* Prozessgruppe bereits beendet */ }
    }
  }
  if (S.profile ) await rm(S.profile , { recursive: true, force: true }).catch(() => {})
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

#!/usr/bin/env node
// E1-Browserreise mit echten Mausereignissen ueber Chrome DevTools Protocol.
import * as childProcess from 'node:child_process'
import * as fsPromises from 'node:fs/promises'
import * as crypto from 'node:crypto'
import * as os from 'node:os'
import * as path from 'node:path'
import * as url from 'node:url'
import * as fs from 'node:fs'
import * as api from './lib/api.mjs'
import * as snapshot from './lib/snapshot.mjs'
import * as paths from './lib/paths.mjs'
import * as dataset from './dataset.mjs'
import * as config from './lib/config.mjs'
import * as state from './lib/state.mjs'
import * as browser from './lib/browser.mjs'
import * as ui from './lib/ui.mjs'
import * as auth from './lib/auth.mjs'
import * as data from './lib/data.mjs'
import * as stepTools from './lib/step.mjs'
import * as worker from './lib/worker.mjs'
import { run as runVortest } from './sections/vortest.mjs'
import { run as runE2Mandanten } from './sections/e2-mandanten.mjs'
import { runUserCreation as runManagerUserCreation, run as runManager } from './sections/e2-manager.mjs'
import { run as runSchemaCategoriesTypes } from './sections/e2-kategorien-typen.mjs'
import { run as runPruefer } from './sections/e2-pruefer.mjs'
import { run as runObjekte } from './sections/e2-objekte.mjs'
import { run as runDetail } from './sections/e2-detail.mjs'
import { run as runDemo } from './sections/e2-demo.mjs'
import { run as runClientContent } from './sections/e2-mandant-mit-inhalt.mjs'
import { run25_26 as runSchemaDelete, run27_28 as runSchemaDeleteFollowup } from './sections/e2-schema-loeschen.mjs'
import { run as runE1Users } from './sections/e1-benutzer.mjs'
import { runAdmin as runClientDeleteAdmin, runAnna as runClientDeleteAnna, runLena as runClientDeleteLena, runZoe as runRecentlyUpdated } from './sections/e2-mandant-loeschen.mjs'
import { run as runH } from './sections/e4-versionierung.mjs'
import { run as runI } from './sections/e4-abschluss.mjs'
import { run as runJ } from './sections/e4-pruefung.mjs'
import { run as runDatenbasis } from './sections/datenbasis.mjs'
import { run as runNeu1 } from './sections/e2-neu1.mjs'
import { run as runL } from './sections/e4-erfassung-layout.mjs'
import { run as runM } from './sections/e4-auto-senden.mjs'
import { run as runN } from './sections/e4-zeilenbewertung.mjs'
import { run as runO } from './sections/e4-pruefmerkmal-nicht-bewertet.mjs'
import { run as runP } from './sections/e4-pruefobjekt-nicht-bewertet.mjs'
import { run as runF1Kommentar } from './sections/f1-kommentar.mjs'
import { run as runF1Ebene } from './sections/f1-ebene.mjs'
import { run as runF1Standardmenge } from './sections/f1-standardmenge.mjs'
import { run as runQ } from './sections/c1-impressum.mjs'
import { run as runI1Sprache } from './sections/i1-sprache.mjs'
import { run as runK1Konto } from './sections/k1-konto.mjs'
import { run as runR } from './sections/e3-mandantengrenze.mjs'
import { run as runS } from './sections/e3-rollen.mjs'
import { run as runT } from './sections/e3-profilsperre.mjs'
import { run as runU } from './sections/e3-dezimal.mjs'
import { run as runV } from './sections/e3-profil-loeschen.mjs'
import { run as runW } from './sections/e3-qualitaetstyp-loeschen.mjs'
import { run as runX } from './sections/e3-vorschau.mjs'
import { run as runY } from './sections/e3-matrix.mjs'
import { run as runZ1 } from './sections/e3-typ-umbenennen.mjs'
import { run as runZ2 } from './sections/e3-typ-anlegen.mjs'
import { run as runReiseErstanlage } from './sections/e3-reise-erstanlage.mjs'
import { run as runReiseHaken } from './sections/e3-reise-haken.mjs'
import { run as runReiseAbnahme } from './sections/e3-reise-abnahme.mjs'
import { run as runReiseLesen } from './sections/e3-reise-lesen.mjs'
import { run as runProfilAnlegen } from './sections/e3-profil-anlegen.mjs'
import { run as runProfilAendern } from './sections/e3-profil-aendern.mjs'
import { runAdmin as runZ1AssociatesAdmin, runMember as runZ1AssociateMember } from './sections/z1-zugehoerige.mjs'
import { runInspectorManager as runZ1InspectorManager, runInspectorRevokeMember as runZ1InspectorRevokeMember,
  runAdminManager as runZ1AdminManager,
  runRevokedManager as runZ1RevokedManager } from './sections/z1-pruefer-manager.mjs'

const { S } = state
if (!browser.chromePath) {
  console.error('FAIL Konfiguration: Chrome/Edge nicht gefunden; CHROME_PATH setzen.')
  process.exit(2)
}

const K = { checkElementTypesPath: undefined, checkElementTypeCreatePath: undefined, unitsUnderTestPath: undefined, unitUnderTestCreatePath: undefined, checkBase: undefined, checkUrl: undefined, completionPath: undefined, releaseProfileListPath: undefined, releaseProfilePath: undefined, profileDeleteTrigger: undefined, inspectLogin: undefined, allDeleteName: undefined, allDeleteClientPath: undefined, allDeleteTrigger: undefined, inspectionClientPath: undefined, inspectionProfilePath: undefined, structureCheckPath: undefined, hasNavigationLink: undefined }
try {
  const ctx = {
    smokeDir: config.SMOKE_DIR,
    spawn: childProcess.spawn,
    execFileSync: childProcess.execFileSync,
    mkdtemp: fsPromises.mkdtemp,
    rm: fsPromises.rm,
    randomBytes: crypto.randomBytes,
    tmpdir: os.tmpdir,
    dirname: path.dirname,
    join: path.join,
    resolve: path.resolve,
    fileURLToPath: url.fileURLToPath,
    existsSync: fs.existsSync,
    mkdirSync: fs.mkdirSync,
    readFileSync: fs.readFileSync,
    writeFileSync: fs.writeFileSync,
    ...api, ...snapshot, ...paths, ...dataset, ...config, ...state, ...browser,
    ...ui, ...auth, ...data, ...stepTools, ...worker, K,
  }
  paths.installPaths(ctx)
  await runVortest(ctx)
  await runDatenbasis(ctx)
  await runManagerUserCreation(ctx)
  await runManager(ctx)
  await runSchemaCategoriesTypes(ctx)
  await runDemo(ctx)
  await runClientContent(ctx)
  await runH(ctx)
  await runI(ctx)
  await runQ(ctx)
  await runI1Sprache(ctx)
  await runK1Konto(ctx)
  await runJ(ctx)
  await runL(ctx)
  await runM(ctx)
  await runN(ctx)
  await runO(ctx)
  await runP(ctx)
  await runF1Kommentar(ctx)
  await runF1Ebene(ctx)
await runF1Standardmenge(ctx)
  await runR(ctx)
  await runT(ctx)
  await runU(ctx)
  await runV(ctx)
  await runW(ctx)
  await runX(ctx)
  await runY(ctx)
  await runZ1(ctx)
  await runZ2(ctx)
  await runReiseErstanlage(ctx)
  await runReiseHaken(ctx)
  await runReiseAbnahme(ctx)
  await runReiseLesen(ctx)
  await runS(ctx)
  await runProfilAnlegen(ctx)
  await runProfilAendern(ctx)
  await runClientDeleteAdmin(ctx)
  await runZ1AssociatesAdmin(ctx)
  await runZ1AssociateMember(ctx)
  await runZ1InspectorManager(ctx)
  await runZ1InspectorRevokeMember(ctx)
  await runZ1AdminManager(ctx)
  await runZ1RevokedManager(ctx)
  await runE2Mandanten(ctx)
  await runE1Users(ctx)
  await runClientDeleteAnna(ctx)
  await runSchemaDelete(ctx)
  await runSchemaDeleteFollowup(ctx)
  await runPruefer(ctx)
  await runObjekte(ctx)
  await runDetail(ctx)
  await runClientDeleteLena(ctx)
  await runRecentlyUpdated(ctx)
  await runNeu1(ctx)
} catch (error) {
  if (error instanceof browser.BrowserDeadError) {
    console.error(`ABBRUCH: ${error.message}; die restlichen Schritte wurden nicht ausgefuehrt (Lauf zaehlt als fehlgeschlagen).`)
    browser.completed.push({ name: 'Abbruch: Browser antwortet nicht mehr', ok: false, ms: 0 })
  } else if (error instanceof stepTools.LoginPretestError) {
    console.error('ABBRUCH: Vortest Erstanmeldung fehlgeschlagen; Datenbasis und Datenabschnitte wurden nicht ausgefuehrt.')
  } else {
    console.error(`FAIL Start/Verbindung - ${String(error?.message ?? error).replace(/[\r\n]+/g, ' ').slice(0, 240)}`)
    browser.completed.push({ name: 'Start/Verbindung', ok: false, ms: 0 })
  }
} finally {
  try { S.socket?.close() } catch { /* Prozess wird ohnehin beendet */ }
  if (S.chrome && S.chrome.exitCode === null) {
    if (process.platform === 'win32') {
      const killer = childProcess.spawn('taskkill', ['/PID', String(S.chrome.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
      await new Promise((resolve) => { killer.once('exit', resolve); setTimeout(resolve, 3000) })
    } else {
      try { process.kill(-S.chrome.pid, 'SIGTERM') } catch { try { S.chrome.kill('SIGTERM') } catch { /* beendet */ } }
      await Promise.race([new Promise((resolve) => S.chrome.once('exit', resolve)), browser.pause(3000)])
      try { process.kill(-S.chrome.pid, 'SIGKILL') } catch { /* Prozessgruppe bereits beendet */ }
    }
  }
  if (S.profile) await fsPromises.rm(S.profile, { recursive: true, force: true }).catch(() => {})
}

stepTools.printResults()

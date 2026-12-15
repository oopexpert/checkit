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
import { installPaths } from './lib/paths.mjs'
import { accounts, CAPTURE_IDS, CHECK_IDS, FREIGABE, INSPECTION_IDS } from './dataset.mjs'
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
import { run as runK } from './sections/aufraeumen-datenbasis.mjs'
import { run as runNeu1 } from './sections/e2-neu1.mjs'
import { run as runL } from './sections/e4-erfassung-layout.mjs'
import { run as runM } from './sections/e4-auto-senden.mjs'
import { run as runN } from './sections/e4-zeilenbewertung.mjs'
import { run as runO } from './sections/e4-pruefmerkmal-nicht-bewertet.mjs'
import { run as runP } from './sections/e4-pruefobjekt-nicht-bewertet.mjs'
import { run as runQ } from './sections/c1-impressum.mjs'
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

import { S } from './lib/state.mjs'
import { SMOKE_DIR } from './lib/config.mjs'
import { navigateDirect, leaveUnsavedCreateForm, targetRect, click, hover, clickFirstLine, doubleClick, clickText, fill, focusDescription, pageState, failureDiagnostic, pressEscape, pressEnter, pressKey } from './lib/ui.mjs'
import { logout, loginAs, apiSession, ensureAdministrator, deleteClientAsAdministrator, verifyManagerLoginOverApi, clientContentCountPhrase, assertClientDeleteCounts, readDemoClientContentCountsAsAdministrator } from './lib/auth.mjs'
import { require, step, LoginPretestError, printResults } from './lib/step.mjs'
import { docker, restoreBasisSnapshot, createSnapshot, loginForPartialRun, attemptCleanup } from './lib/data.mjs'

import { args, argument, snapshotDir, snapshotName, composeProject, basisName, basisRestored, legacyOnly, dataOnly, adminChanged, onlyPrefix, partialLoginAccount, seedMode, DATA_SECTIONS, DATA_PREFIXES, deferredDataSteps, PRETEST_STEPS, positional, baseUrl, seed, startPassword, newPassword, managerInitialPassword, managerNewPassword, deletionManagerInitialPassword, deletionManagerNewPassword, deletionOtherManagerInitialPassword, deletionOtherManagerNewPassword, demoClientName, timeoutMs } from './lib/config.mjs'
import { findChrome, chromePath, port, pending, inflightRequests, completed, recentBrowserErrors, recentResponses, categoryTypeDeleteRequests, unitUnderTestDeleteRequests, categoryDeleteRequests, checkElementTypeDeleteRequests, checkElementCreateRequests, clientDeleteRequests, userDeleteRequests, profileDeleteRequests, profileCreateRequests, profileRenameRequests, profileReleaseRequests, profileReleaseResponses, qualityElementTypeCreateRequests, qualityElementTypeRenameRequests, qualityElementCreateRequests, qualityElementDeleteRequests, checkCreateRequests, checkCompletionRequests, checkReopenRequests, checkDeleteRequests, checkEntryWriteRequests, pause, maxConsecutiveCdpTimeouts, BrowserDeadError, send, evaluate, until, waitExpression, settle, restoreWindowViewport, connectToPage, startBrowser, safeDiagnosticText } from './lib/browser.mjs'
if (!chromePath) {
  console.error('FAIL Konfiguration: Chrome/Edge nicht gefunden; CHROME_PATH setzen.')
  process.exit(2)
}
  const K = { checkElementTypesPath: undefined, checkElementTypeCreatePath: undefined, unitsUnderTestPath: undefined, unitUnderTestCreatePath: undefined, checkBase: undefined, checkUrl: undefined, completionPath: undefined, releaseProfileListPath: undefined, releaseProfilePath: undefined, profileDeleteTrigger: undefined, inspectLogin: undefined, allDeleteName: undefined, allDeleteClientPath: undefined, allDeleteTrigger: undefined, inspectionClientPath: undefined, inspectionProfilePath: undefined, structureCheckPath: undefined, hasNavigationLink: undefined }
try {
  const smokeDir = SMOKE_DIR
  const ctx = { smokeDir, spawn, mkdtemp, rm, randomBytes, tmpdir, dirname, join, resolve, fileURLToPath, existsSync, mkdirSync, readFileSync, writeFileSync, execFileSync, ApiClient, datasetHash, validateSnapshot, accounts, CAPTURE_IDS, CHECK_IDS, FREIGABE, INSPECTION_IDS, args, argument, snapshotDir, snapshotName, composeProject, basisName, basisRestored, legacyOnly, dataOnly, adminChanged, onlyPrefix, partialLoginAccount, seedMode, DATA_SECTIONS, DATA_PREFIXES, deferredDataSteps, PRETEST_STEPS, positional, baseUrl, seed, startPassword, newPassword, managerInitialPassword, managerNewPassword, deletionManagerInitialPassword, deletionManagerNewPassword, deletionOtherManagerInitialPassword, deletionOtherManagerNewPassword, demoClientName, timeoutMs, findChrome, chromePath, port, pending, inflightRequests, completed, recentBrowserErrors, recentResponses, categoryTypeDeleteRequests, unitUnderTestDeleteRequests, categoryDeleteRequests, checkElementTypeDeleteRequests, checkElementCreateRequests, clientDeleteRequests, userDeleteRequests, profileDeleteRequests, profileCreateRequests, profileRenameRequests, profileReleaseRequests, profileReleaseResponses, qualityElementTypeCreateRequests, qualityElementTypeRenameRequests, qualityElementCreateRequests, qualityElementDeleteRequests, checkCreateRequests, checkCompletionRequests, checkReopenRequests, checkDeleteRequests, checkEntryWriteRequests, pause, maxConsecutiveCdpTimeouts, BrowserDeadError, send, evaluate, until, waitExpression, settle, restoreWindowViewport, connectToPage, navigateDirect, leaveUnsavedCreateForm, targetRect, click, hover, clickFirstLine, doubleClick, clickText, logout, loginAs, apiSession, ensureAdministrator, deleteClientAsAdministrator, fill, focusDescription, pageState, safeDiagnosticText, failureDiagnostic, verifyManagerLoginOverApi, require, clientContentCountPhrase, assertClientDeleteCounts, readDemoClientContentCountsAsAdministrator, pressEscape, pressEnter, pressKey, step, LoginPretestError, startBrowser, docker, restoreBasisSnapshot, createSnapshot, loginForPartialRun, attemptCleanup, nextId: S.nextId, consecutiveCdpTimeouts: S.consecutiveCdpTimeouts, browserDead: S.browserDead, pageTargetId: S.pageTargetId, socket: S.socket, lastNetworkActivity: S.lastNetworkActivity, loggedIn: S.loggedIn, activeDataSection: S.activeDataSection, activeDataGroup: S.activeDataGroup, inLoginPretest: S.inLoginPretest, profile: S.profile, chrome: S.chrome, userCreated: S.userCreated, secondManagerCreated: S.secondManagerCreated, deletionManagerCreated: S.deletionManagerCreated, deletionOtherManagerCreated: S.deletionOtherManagerCreated, userName: S.userName, secondManagerName: S.secondManagerName, deletionManagerName: S.deletionManagerName, deletionOtherManagerName: S.deletionOtherManagerName, us421CheckId: S.us421CheckId, startedCheckId: S.startedCheckId, dataPhase: S.dataPhase, prepareDataSection: S.prepareDataSection, S, K }
  installPaths(ctx)
  await runVortest(ctx)
  await runManagerUserCreation(ctx)
  await runManager(ctx)
  await runSchemaCategoriesTypes(ctx)
  await runDemo(ctx)
  await runClientContent(ctx)
  await runH(ctx)
  await runI(ctx)
  await runJ(ctx)
  await runL(ctx)
  await runM(ctx)
  await runN(ctx)
  await runO(ctx)
  await runP(ctx)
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
  await runK(ctx)
  await runQ(ctx)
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

printResults()

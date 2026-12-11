#!/usr/bin/env node
// Prueft die Datenbasis (dataset.mjs) gegen ein laufendes Backend: Anmeldung der Konten und Erwartungen je Pruefung.
// Aufruf: node scripts/smoke/verify-dataset.mjs [--api http://127.0.0.1:38090]
import { ApiClient } from './lib/api.mjs'
import { accounts, clients, abschlussChecks } from './dataset.mjs'

const args = process.argv.slice(2)
const apiIndex = args.indexOf('--api')
const api = apiIndex >= 0 ? args[apiIndex + 1] : 'http://127.0.0.1:38090'
let failures = 0
const check = (ok, text) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${text}`); if (!ok) failures++ }

const started = Date.now()
const clientsByUser = {}
for (const key of ['admin', 'anna', 'ben']) {
  const client = new ApiClient(api, key)
  try { await client.login(accounts[key].username, accounts[key].password); clientsByUser[key] = client; check(true, `Anmeldung ${accounts[key].username}`) }
  catch (error) { check(false, `Anmeldung ${accounts[key].username}: ${error.message}`) }
}
const ben = clientsByUser.ben
const anna = clientsByUser.anna
if (anna) {
  const list = await anna.get('/api/my/clients')
  const names = (list.clients ?? list).map((entry) => entry.name ?? entry)
  for (const dataClient of clients.filter((entry) => entry.managers.length > 0)) check(names.includes(dataClient.name), `anna sieht Mandant ${dataClient.name}`)
}
if (ben) {
  const abschluss = clients.find((entry) => entry.key === 'abschluss')
  const base = `/api/clients/${encodeURIComponent(abschluss.name)}/checks`
  const list = await ben.get(base)
  check(list.checks.length === abschlussChecks.length, `Mandant ${abschluss.name}: ${list.checks.length} von ${abschlussChecks.length} Pruefungen`)
  for (const entry of abschlussChecks) {
    const view = await ben.get(`${base}/${entry.id}`)
    const recordedMatches = entry.expect.recorded === undefined || view.summary.recorded === entry.expect.recorded
    check(view.state === entry.expect.state && view.summary.missing === entry.expect.missing && recordedMatches,
      `${entry.key}: state ${view.state} (erwartet ${entry.expect.state}), missing ${view.summary.missing} (erwartet ${entry.expect.missing}), recorded ${view.summary.recorded}${entry.expect.recorded === undefined ? '' : ` (erwartet ${entry.expect.recorded})`}`)
  }
}
console.log(`Ergebnis: ${failures === 0 ? 'Datenbasis in Ordnung' : `${failures} Abweichung(en)`}, ${Date.now() - started} ms`)
process.exit(failures === 0 ? 0 : 1)

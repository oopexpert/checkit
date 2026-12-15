#!/usr/bin/env node
// Prueft die Datenbasis (dataset.mjs) gegen ein laufendes Backend: Anmeldung der Konten und Erwartungen je Pruefung.
// Aufruf: node scripts/smoke/verify-dataset.mjs [--api http://127.0.0.1:38090]
import { ApiClient } from './lib/api.mjs'
import { accounts, clients, FREIGABE, PROFILE_SPERRE, userKeys } from './dataset.mjs'

const args = process.argv.slice(2)
const apiIndex = args.indexOf('--api')
const api = apiIndex >= 0 ? args[apiIndex + 1] : 'http://127.0.0.1:38090'
let failures = 0
const check = (ok, text) => { console.log(`${ok ? 'OK  ' : 'FAIL'} ${text}`); if (!ok) failures++ }

const started = Date.now()
const clientsByUser = {}
for (const key of ['admin', ...userKeys]) {
  const client = new ApiClient(api, key)
  try { await client.login(accounts[key].username, accounts[key].password); clientsByUser[key] = client; check(true, `Anmeldung ${accounts[key].username}`) }
  catch (error) { check(false, `Anmeldung ${accounts[key].username}: ${error.message}`) }
}
for (const dataClient of clients) {
  if (dataClient.managers.length > 0) {
    const manager = clientsByUser[dataClient.managers[0]]
    if (manager) {
      const base = `/api/clients/${encodeURIComponent(dataClient.name)}`
      const inspectorList = await manager.get(`${base}/inspectors`)
      const assignedInspectors = (inspectorList.inspectors ?? []).map((inspector) => inspector.username)
      for (const key of dataClient.inspectors.slice(0, 1)) {
        check(assignedInspectors.includes(accounts[key].username), `${key} ist Pruefer in Mandant ${dataClient.name}`)
      }
      const structure = dataClient.structure
      if (structure) {
        const profileList = await manager.get(`${base}/profiles`)
        const expectedProfiles = structure.profiles ?? [{
          name: structure.profile, release: dataClient.release,
        }, ...(structure.draftProfile ? [{ name: structure.draftProfile, release: false }] : [])]
        const names = (profileList.profiles ?? []).map((profile) => profile.name)
        check(expectedProfiles.every((profile) => names.includes(profile.name)) && names.length === expectedProfiles.length,
          `Mandant ${dataClient.name}: Profile ${names.join(', ')} (erwartet ${expectedProfiles.map((profile) => profile.name).join(', ')})`)
        for (const profile of expectedProfiles) {
          const path = `${base}/profiles/${encodeURIComponent(profile.name)}`
          const details = await manager.get(path)
          check(details.version === 0, `Mandant ${dataClient.name}, Profil ${profile.name}: Schema-Version ${details.version} (erwartet 0)`)
          const status = await manager.get(`${path}/release`)
          const releaseNumber = profile.release ? (profile.releaseCount ?? 1) : 0
          check(profile.release ? status.currentRelease?.releaseNumber === releaseNumber : status.currentRelease === null,
            `Mandant ${dataClient.name}, Profil ${profile.name}: ${profile.release ? `Freigabe Version ${status.currentRelease?.releaseNumber} (erwartet ${releaseNumber})` : 'Entwurf ohne Freigabe'}`)
        }
      }
    }
  }
  for (const key of dataClient.managers) {
    const account = clientsByUser[key]
    if (!account) continue
    const list = await account.get('/api/my/clients')
    const names = (list.clients ?? list).map((entry) => entry.name ?? entry)
    check(names.includes(dataClient.name), `${key} sieht Mandant ${dataClient.name} als Manager`)
  }
  for (const key of dataClient.inspectors.slice(0, 1)) {
    const account = clientsByUser[key]
    if (!account) continue
    const base = `/api/clients/${encodeURIComponent(dataClient.name)}/checks`
    const list = await account.get(base)
    const expected = dataClient.checks.length
    check(list.checks.length === expected, `Mandant ${dataClient.name}: ${list.checks.length} von ${expected} Pruefungen fuer ${key}`)
    for (const entry of dataClient.checks) {
      const view = await account.get(`${base}/${entry.id}`)
      const recordedMatches = entry.expect.recorded === undefined || view.summary.recorded === entry.expect.recorded
      check(view.state === entry.expect.state && view.summary.missing === entry.expect.missing && recordedMatches,
        `${dataClient.name}/${entry.key}: state ${view.state} (erwartet ${entry.expect.state}), missing ${view.summary.missing} (erwartet ${entry.expect.missing}), recorded ${view.summary.recorded}${entry.expect.recorded === undefined ? '' : ` (erwartet ${entry.expect.recorded})`}`)
      for (const [unitName, reason] of Object.entries(entry.unitReasons ?? {})) {
        const unit = view.units.find((candidate) => candidate.name === unitName)
        const excludedNames = view.summary.excludedUnitNames ?? []
        check(unit?.reason === reason && excludedNames.includes(unitName),
          `${dataClient.name}/${entry.key}: ${unitName}.reason ${unit?.reason ?? 'null'} (erwartet ${reason}), excludedUnitNames ${excludedNames.join(', ')}`)
      }
    }
  }
  for (const [key, expected] of Object.entries(dataClient.expectedChecks ?? {})) {
    const account = clientsByUser[key]
    if (!account) continue
    const list = await account.get(`/api/clients/${encodeURIComponent(dataClient.name)}/checks`)
    check(list.checks.length === expected,
      `Mandant ${dataClient.name}: ${list.checks.length} von ${expected} Pruefungen fuer ${key}`)
  }
}
for (const key of ['freigabeErst', 'freigabeAendern', 'freigabeLoeschen', 'freigabeProfile', 'freigabeFremd', 'allesLoeschen']) {
  const dataClient = clients.find((client) => client.key === key)
  check(Boolean(dataClient), `Mandant ${key} vorhanden`)
  if (!dataClient) continue
  check(dataClient.managers.length > 0 && dataClient.managers.every((manager) => userKeys.includes(manager)),
    `Mandant ${dataClient.name}: Managerrollen ${dataClient.managers.join(', ')}`)
  if (key === 'freigabeAendern') check(dataClient.managers.includes('anna') && dataClient.managers.includes('cora'), 'Freigabe Aendern: anna und cora sind Managerinnen')
  if (key === 'freigabeFremd') check(dataClient.managers.length === 1 && dataClient.managers[0] === 'cora', 'Freigabe Fremd: cora ist Managerin')
  if (key === 'freigabeProfile') check(dataClient.inspectors.includes('ben'), 'Freigabe Profile: ben ist Pruefer')
}
// Profile Sperre (US-3.6): anna verwaltet den Mandanten, genau ein Profil mit gesetzter Zelle (sonst gibt es keine Blockade),
// Zuordnung und Kategorie vorhanden, kein Pruefobjekt (sonst waere der Blockadegrund ein anderer).
{
  const sperre = clients.find((client) => client.key === 'profileSperre')
  check(Boolean(sperre) && sperre.name === PROFILE_SPERRE.name, `Mandant ${PROFILE_SPERRE.name} vorhanden`)
  const anna = clientsByUser.anna
  if (sperre && anna) {
    check(sperre.managers.length === 1 && sperre.managers[0] === 'anna' && sperre.inspectors.length === 0, `Mandant ${PROFILE_SPERRE.name}: anna ist Managerin, kein Pruefer`)
    const base = `/api/clients/${encodeURIComponent(PROFILE_SPERRE.name)}`
    const profileList = await anna.get(`${base}/profiles`)
    check((profileList.profiles ?? []).map((profile) => profile.name).join(',') === PROFILE_SPERRE.profile, `Mandant ${PROFILE_SPERRE.name}: Profile ${(profileList.profiles ?? []).map((profile) => profile.name).join(', ')} (erwartet ${PROFILE_SPERRE.profile})`)
    const units = await anna.get(`${base}/units-under-test`)
    check((units.unitsUnderTest ?? []).length === 0, `Mandant ${PROFILE_SPERRE.name}: ${(units.unitsUnderTest ?? []).length} Pruefobjekte (erwartet 0)`)
    const matrix = await anna.get(`${base}/profiles/${encodeURIComponent(PROFILE_SPERRE.profile)}/quality-elements`)
    const row = matrix.categories?.find((entry) => entry.name === PROFILE_SPERRE.category)?.rows?.find((entry) => entry.checkElementType === PROFILE_SPERRE.checkType)
    check(Boolean(row) && row.selected.length === 1 && row.selected[0] === PROFILE_SPERRE.qualityType,
      `Mandant ${PROFILE_SPERRE.name}: Zelle ${PROFILE_SPERRE.category} / ${PROFILE_SPERRE.checkType} / ${PROFILE_SPERRE.qualityType} gesetzt (gefunden: ${JSON.stringify(row?.selected ?? null)})`)
  }
}
console.log(`Ergebnis: ${failures === 0 ? 'Datenbasis in Ordnung' : `${failures} Abweichung(en)`}, ${Date.now() - started} ms`)
process.exit(failures === 0 ? 0 : 1)

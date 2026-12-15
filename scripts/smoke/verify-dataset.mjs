#!/usr/bin/env node
// Prueft die Datenbasis (dataset.mjs) gegen ein laufendes Backend: Anmeldung der Konten und Erwartungen je Pruefung.
// Aufruf: node scripts/smoke/verify-dataset.mjs [--api http://127.0.0.1:38090]
import { ApiClient } from './lib/api.mjs'
import { accounts, clients, FREIGABE, PROFILE_DEZIMAL, PROFILE_DETAIL, PROFILE_LOESCHEN, PROFILE_MATRIX, PROFILE_SPERRE, PROFILE_TYP_LOESCHEN, PROFILE_TYP_UMBENENNEN, PROFILE_VORSCHAU, userKeys } from './dataset.mjs'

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
// E3-Kette Welle 1 (profilkette.mjs) und Welle 2 (profilmatrix.mjs): vier bzw. drei Mandanten, nur anna als Managerin, je die fuer die Schritte noetigen Zaehler.
{
  const anna = clientsByUser.anna
  const enc = encodeURIComponent
  const chainClient = (key, name) => {
    const dataClient = clients.find((client) => client.key === key)
    check(Boolean(dataClient) && dataClient.name === name, `Mandant ${name} vorhanden`)
    if (dataClient) check(dataClient.managers.length === 1 && dataClient.managers[0] === 'anna' && dataClient.inspectors.length === 0, `Mandant ${name}: anna ist Managerin, kein Pruefer`)
    return Boolean(dataClient) && Boolean(anna)
  }
  const cellCount = (matrix) => (matrix.categories ?? []).reduce((sum, category) => sum + (category.rows ?? []).reduce((rowSum, row) => rowSum + (row.selected ?? []).length, 0), 0)
  const typeNames = async (base, profile) => ((await anna.get(`${base}/profiles/${enc(profile)}/quality-element-types`)).qualityElementTypes ?? []).map((type) => type.name).sort()
  const profileNames = async (base) => ((await anna.get(`${base}/profiles`)).profiles ?? []).map((profile) => profile.name).sort()

  // Profile Dezimal (US-3.11): Pruefobjekt A ohne Pruefmerkmale, B mit 'Dezimaltyp' und Standardmenge 12,5, kein Profil.
  if (chainClient('profileDezimal', PROFILE_DEZIMAL.name)) {
    const base = `/api/clients/${enc(PROFILE_DEZIMAL.name)}`
    const unitNames = ((await anna.get(`${base}/units-under-test`)).unitsUnderTest ?? []).map((unit) => unit.name).sort()
    check(unitNames.join(',') === [PROFILE_DEZIMAL.unitCreate, PROFILE_DEZIMAL.unitChange].sort().join(','), `Mandant ${PROFILE_DEZIMAL.name}: Pruefobjekte ${unitNames.join(', ')}`)
    const first = (await anna.get(`${base}/units-under-test/${enc(PROFILE_DEZIMAL.unitCreate)}/check-elements`)).checkElements ?? []
    check(first.length === 0, `Mandant ${PROFILE_DEZIMAL.name}: ${PROFILE_DEZIMAL.unitCreate} hat ${first.length} Pruefmerkmale (erwartet 0)`)
    const second = (await anna.get(`${base}/units-under-test/${enc(PROFILE_DEZIMAL.unitChange)}/check-elements`)).checkElements ?? []
    check(second.length === 1 && second[0].checkElementType === PROFILE_DEZIMAL.typeFirst && Number(second[0].defaultQuantity) === PROFILE_DEZIMAL.presetQuantity,
      `Mandant ${PROFILE_DEZIMAL.name}: ${PROFILE_DEZIMAL.unitChange} Pruefmerkmale ${JSON.stringify(second.map((element) => [element.checkElementType, element.defaultQuantity]))} (erwartet ${PROFILE_DEZIMAL.typeFirst} ${PROFILE_DEZIMAL.presetQuantity})`)
    const profiles = await profileNames(base)
    check(profiles.length === 0, `Mandant ${PROFILE_DEZIMAL.name}: ${profiles.length} Profile (erwartet 0)`)
  }

  // Profile Loeschen (US-3.9): Kaskade mit 1 Typ und 1 Zelle, Nichtmehr ohne Typen.
  if (chainClient('profileLoeschen', PROFILE_LOESCHEN.name)) {
    const base = `/api/clients/${enc(PROFILE_LOESCHEN.name)}`
    const profiles = await profileNames(base)
    check(profiles.join(',') === [PROFILE_LOESCHEN.profile, PROFILE_LOESCHEN.staleProfile].sort().join(','), `Mandant ${PROFILE_LOESCHEN.name}: Profile ${profiles.join(', ')}`)
    const types = await typeNames(base, PROFILE_LOESCHEN.profile)
    check(types.join(',') === PROFILE_LOESCHEN.qualityType, `Mandant ${PROFILE_LOESCHEN.name}, ${PROFILE_LOESCHEN.profile}: Qualitaetsmerkmaltypen ${types.join(', ')} (erwartet ${PROFILE_LOESCHEN.qualityType})`)
    const cells = cellCount(await anna.get(`${base}/profiles/${enc(PROFILE_LOESCHEN.profile)}/quality-elements`))
    check(cells === 1, `Mandant ${PROFILE_LOESCHEN.name}, ${PROFILE_LOESCHEN.profile}: ${cells} Zellen (erwartet 1)`)
    const staleTypes = await typeNames(base, PROFILE_LOESCHEN.staleProfile)
    check(staleTypes.length === 0, `Mandant ${PROFILE_LOESCHEN.name}, ${PROFILE_LOESCHEN.staleProfile}: ${staleTypes.length} Qualitaetsmerkmaltypen (erwartet 0)`)
  }

  // Profile Typ Loeschen (US-3.8): ein Profil, zwei Typen, genau eine Zelle (nur Blockiert).
  if (chainClient('profileTypLoeschen', PROFILE_TYP_LOESCHEN.name)) {
    const base = `/api/clients/${enc(PROFILE_TYP_LOESCHEN.name)}`
    const profiles = await profileNames(base)
    check(profiles.join(',') === PROFILE_TYP_LOESCHEN.profile, `Mandant ${PROFILE_TYP_LOESCHEN.name}: Profile ${profiles.join(', ')} (erwartet ${PROFILE_TYP_LOESCHEN.profile})`)
    const types = await typeNames(base, PROFILE_TYP_LOESCHEN.profile)
    check(types.join(',') === [PROFILE_TYP_LOESCHEN.blockedType, PROFILE_TYP_LOESCHEN.removableType].sort().join(','), `Mandant ${PROFILE_TYP_LOESCHEN.name}: Qualitaetsmerkmaltypen ${types.join(', ')}`)
    const matrix = await anna.get(`${base}/profiles/${enc(PROFILE_TYP_LOESCHEN.profile)}/quality-elements`)
    const row = matrix.categories?.find((entry) => entry.name === PROFILE_TYP_LOESCHEN.category)?.rows?.find((entry) => entry.checkElementType === PROFILE_TYP_LOESCHEN.checkType)
    check(cellCount(matrix) === 1 && row?.selected?.length === 1 && row.selected[0] === PROFILE_TYP_LOESCHEN.blockedType,
      `Mandant ${PROFILE_TYP_LOESCHEN.name}: Zellen ${cellCount(matrix)} (erwartet 1, nur ${PROFILE_TYP_LOESCHEN.blockedType}; gefunden ${JSON.stringify(row?.selected ?? null)})`)
  }

  // Profile Vorschau (US-3.7): Leer und Klick ohne Zellen, Voll mit vier Bewertungen fuer zwei Pruefobjekte.
  if (chainClient('profileVorschau', PROFILE_VORSCHAU.name)) {
    const base = `/api/clients/${enc(PROFILE_VORSCHAU.name)}`
    const profiles = await profileNames(base)
    check(profiles.join(',') === [PROFILE_VORSCHAU.profileEmpty, PROFILE_VORSCHAU.profileClick, PROFILE_VORSCHAU.profileFull].sort().join(','), `Mandant ${PROFILE_VORSCHAU.name}: Profile ${profiles.join(', ')}`)
    for (const [profile, expectedTotal, expectedUncovered] of [[PROFILE_VORSCHAU.profileEmpty, 0, 2], [PROFILE_VORSCHAU.profileClick, 0, 2], [PROFILE_VORSCHAU.profileFull, 4, 0]]) {
      const ratings = await anna.get(`${base}/profiles/${enc(profile)}/required-ratings`)
      const uncovered = (ratings.uncoveredUnitsUnderTest ?? []).length
      check(ratings.total === expectedTotal && uncovered === expectedUncovered && (ratings.groups ?? []).length === (expectedTotal === 0 ? 0 : 2),
        `Mandant ${PROFILE_VORSCHAU.name}, ${profile}: ${ratings.total} notwendige Bewertungen (erwartet ${expectedTotal}), ${uncovered} nicht abgedeckte Pruefobjekte (erwartet ${expectedUncovered})`)
    }
  }

  // E3-Kette Welle 2 (profilmatrix.mjs): drei Mandanten, nur anna als Managerin.
  // Profile Matrix (US-3.5): 'Matrix Setzen' mit zwei Typen und genau einer gesetzten Zelle (Zaehler 1 vor dem Klick),
  // 'Matrix Konflikt' mit einem Typ ohne Zelle.
  if (chainClient('profileMatrix', PROFILE_MATRIX.name)) {
    const base = `/api/clients/${enc(PROFILE_MATRIX.name)}`
    const profiles = await profileNames(base)
    check(profiles.join(',') === [PROFILE_MATRIX.profileSet, PROFILE_MATRIX.profileConflict].sort().join(','), `Mandant ${PROFILE_MATRIX.name}: Profile ${profiles.join(', ')}`)
    const setTypes = await typeNames(base, PROFILE_MATRIX.profileSet)
    check(setTypes.join(',') === [PROFILE_MATRIX.qualityPreset, PROFILE_MATRIX.qualityClick].sort().join(','), `Mandant ${PROFILE_MATRIX.name}, ${PROFILE_MATRIX.profileSet}: Qualitaetsmerkmaltypen ${setTypes.join(', ')}`)
    const setMatrix = await anna.get(`${base}/profiles/${enc(PROFILE_MATRIX.profileSet)}/quality-elements`)
    const setRow = setMatrix.categories?.find((entry) => entry.name === PROFILE_MATRIX.category)?.rows?.find((entry) => entry.checkElementType === PROFILE_MATRIX.checkType)
    check(cellCount(setMatrix) === 1 && setRow?.selected?.length === 1 && setRow.selected[0] === PROFILE_MATRIX.qualityPreset,
      `Mandant ${PROFILE_MATRIX.name}, ${PROFILE_MATRIX.profileSet}: Zellen ${cellCount(setMatrix)} (erwartet 1, nur ${PROFILE_MATRIX.qualityPreset}; gefunden ${JSON.stringify(setRow?.selected ?? null)})`)
    const conflictTypes = await typeNames(base, PROFILE_MATRIX.profileConflict)
    check(conflictTypes.join(',') === PROFILE_MATRIX.qualityConflict, `Mandant ${PROFILE_MATRIX.name}, ${PROFILE_MATRIX.profileConflict}: Qualitaetsmerkmaltypen ${conflictTypes.join(', ')} (erwartet ${PROFILE_MATRIX.qualityConflict})`)
    const conflictCells = cellCount(await anna.get(`${base}/profiles/${enc(PROFILE_MATRIX.profileConflict)}/quality-elements`))
    check(conflictCells === 0, `Mandant ${PROFILE_MATRIX.name}, ${PROFILE_MATRIX.profileConflict}: ${conflictCells} Zellen (erwartet 0)`)
  }

  // Profile Typ Umbenennen (US-3.4): ein Profil mit genau drei Typen.
  if (chainClient('profileTypUmbenennen', PROFILE_TYP_UMBENENNEN.name)) {
    const base = `/api/clients/${enc(PROFILE_TYP_UMBENENNEN.name)}`
    const profiles = await profileNames(base)
    check(profiles.join(',') === PROFILE_TYP_UMBENENNEN.profile, `Mandant ${PROFILE_TYP_UMBENENNEN.name}: Profile ${profiles.join(', ')} (erwartet ${PROFILE_TYP_UMBENENNEN.profile})`)
    const types = await typeNames(base, PROFILE_TYP_UMBENENNEN.profile)
    check(types.join(',') === [PROFILE_TYP_UMBENENNEN.renameType, PROFILE_TYP_UMBENENNEN.cancelType, PROFILE_TYP_UMBENENNEN.duplicateType].sort().join(','),
      `Mandant ${PROFILE_TYP_UMBENENNEN.name}: Qualitaetsmerkmaltypen ${types.join(', ')}`)
  }

  // Profile Detail (US-3.3): 'Oel & Wasser' mit genau einem Typ (Duplikatvergleich), 'Anlegeprofil' ohne Typen (Zaehler 0).
  if (chainClient('profileDetail', PROFILE_DETAIL.name)) {
    const base = `/api/clients/${enc(PROFILE_DETAIL.name)}`
    const profiles = await profileNames(base)
    check(profiles.join(',') === [PROFILE_DETAIL.profileLink, PROFILE_DETAIL.profileCreate].sort().join(','), `Mandant ${PROFILE_DETAIL.name}: Profile ${profiles.join(', ')}`)
    const linkTypes = await typeNames(base, PROFILE_DETAIL.profileLink)
    check(linkTypes.join(',') === PROFILE_DETAIL.existingType, `Mandant ${PROFILE_DETAIL.name}, ${PROFILE_DETAIL.profileLink}: Qualitaetsmerkmaltypen ${linkTypes.join(', ')} (erwartet ${PROFILE_DETAIL.existingType})`)
    const createTypes = await typeNames(base, PROFILE_DETAIL.profileCreate)
    check(createTypes.length === 0, `Mandant ${PROFILE_DETAIL.name}, ${PROFILE_DETAIL.profileCreate}: ${createTypes.length} Qualitaetsmerkmaltypen (erwartet 0)`)
  }
}
console.log(`Ergebnis: ${failures === 0 ? 'Datenbasis in Ordnung' : `${failures} Abweichung(en)`}, ${Date.now() - started} ms`)
process.exit(failures === 0 ? 0 : 1)

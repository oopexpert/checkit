#!/usr/bin/env node
// Prueft die Datenbasis (dataset.mjs) gegen ein laufendes Backend: Anmeldung der Konten und Erwartungen je Pruefung.
// Aufruf: node scripts/smoke/verify-dataset.mjs [--api http://127.0.0.1:38090]
import { ApiClient } from './lib/api.mjs'
import { accounts, clients, E2_DEMO, E2_LOESCHEN, E2_MANAGER, E2_PRUEFER, E2_SCHEMA, E2_ZULETZT, F1_EBENE, F1_STANDARDMENGE, FREIGABE, DEFAULT_LEVEL, levelTypes, levelOrder, PROFILE_ANLEGEN, PROFILE_DEZIMAL, PROFILE_DETAIL, PROFILE_LOESCHEN, PROFILE_MATRIX, PROFILE_REISE, PROFILE_SPERRE, PROFILE_TYP_LOESCHEN, PROFILE_TYP_UMBENENNEN, PROFILE_VORSCHAU, Z1_PRUEFER, initialKeys, passiveKeys, userKeys } from './dataset.mjs'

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
for (const key of passiveKeys) {
  try {
    const listed = await clientsByUser.admin.get('/api/users')
    check((listed.users ?? []).some((user) => user.username === accounts[key].username), `${key} ist als passives Konto vorhanden`)
  } catch (error) { check(false, `${key} Kontopruefung: ${error.message}`) }
}
try {
  const listed = await clientsByUser.admin.get('/api/users')
  for (const key of initialKeys) {
    check((listed.users ?? []).some((user) => user.username === accounts[key].username), `${key} ist als Konto vorhanden`)
  }
} catch (error) { check(false, `Kontenliste des Administrators: ${error.message}`) }
for (const key of initialKeys) {
  const account = accounts[key]
  const client = new ApiClient(api, key)
  try {
    const user = await client.login(account.username, account.initialPassword)
    check(user.passwordChangeRequired === true, `${key} verlangt nach offenem Initialpasswort einen Wechsel`)
  } catch (error) { check(false, `${key} Initialanmeldung: ${error.message}`) }
}
for (const dataClient of clients) {
  const base = `/api/clients/${encodeURIComponent(dataClient.name)}`
  try {
    const admin = clientsByUser.admin
    const associateList = (await admin.get(`${base}/associates`)).associates ?? []
    const actualAssociates = associateList.map((entry) => typeof entry === 'string' ? entry : entry.username).sort()
    const expectedAssociates = [...new Set([...(dataClient.associates ?? []), ...dataClient.inspectors])]
      .filter((key) => !dataClient.managers.includes(key))
      .map((key) => accounts[key].username).sort()
    check(actualAssociates.join('|') === expectedAssociates.join('|'),
      `Mandant ${dataClient.name}: Zugehoerige ${actualAssociates.join(', ') || 'keine'} (erwartet ${expectedAssociates.join(', ') || 'keine'})`)

  } catch (error) { check(false, `Mandant ${dataClient.name} Zugehoerigen-/Prueferpruefung: ${error.message}`) }

  if (dataClient.managers.length > 0) {
    const manager = clientsByUser[dataClient.managers[0]]
    if (manager) {
      const base = `/api/clients/${encodeURIComponent(dataClient.name)}`
      const inspectorList = await manager.get(`${base}/inspectors`)
      const actualInspectors = (inspectorList.inspectors ?? []).filter((entry) => !entry.manager).map((inspector) => inspector.username).sort()
      const expectedInspectors = dataClient.inspectors.map((key) => accounts[key].username).sort()
      check(actualInspectors.join('|') === expectedInspectors.join('|'),
        `Mandant ${dataClient.name}: Pruefer ${actualInspectors.join(', ') || 'keine'} (erwartet ${expectedInspectors.join(', ') || 'keine'})`)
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

const expectedSeedClients = [
  { key: 'e2UmbenennenSchreibweise', name: 'Umbenennen Schreibweise', managers: 0, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2UmbenennenDoppelklick', name: 'Umbenennen Doppelklick', managers: 0, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2UmbenennenKonflikt', name: 'Umbenennen Konflikt', managers: 0, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  ...[
    ['e2ManagerLeer', E2_MANAGER.empty, 0], ['e2ManagerTastatur', E2_MANAGER.keyboard, 0],
    ['e2ManagerDoppelklick', E2_MANAGER.doubleClick, 1], ['e2ManagerEntziehen', E2_MANAGER.revoke, 2],
    ['e2ManagerAnmeldung', E2_MANAGER.login, 1],
  ].map(([key, name, managers]) => ({ key, name, managers, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 })),
  { key: 'e2Zuletzt', name: E2_ZULETZT.name, managers: 1, inspectors: 0, categories: 1, types: 1, assignments: 1, units: 1, elements: 1 },
  { key: 'e2SchemaLeer', name: E2_SCHEMA.empty, managers: 1, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2SchemaKategorien', name: 'Kategorien Anlegen', managers: 1, inspectors: 0, categories: 1, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2SchemaTypen', name: E2_SCHEMA.types, managers: 1, inspectors: 0, categories: 0, types: 1, assignments: 0, units: 0, elements: 0 },
  { key: 'e2SchemaObjekte', name: E2_SCHEMA.objects, managers: 1, inspectors: 0, categories: 1, types: 0, assignments: 0, units: 1, elements: 0 },
  { key: 'e2SchemaAendern', name: E2_SCHEMA.change, managers: 1, inspectors: 0, categories: 4, types: 3, assignments: 0, units: 3, elements: 0 },
  { key: 'e2SchemaDetail', name: E2_SCHEMA.detail, managers: 1, inspectors: 0, categories: 3, types: 3, assignments: 2, units: 4, elements: 2 },
  { key: 'e2SchemaLoeschen', name: E2_LOESCHEN.schema, managers: 1, inspectors: 0, categories: 9, types: 9, assignments: 9, units: 5, elements: 3 },
  { key: 'e2LoeschenLeer', name: E2_LOESCHEN.noContent, managers: 1, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2LoeschenInhalt', name: E2_LOESCHEN.content, managers: 1, inspectors: 0, categories: E2_LOESCHEN.contentOnlyCategoryCount, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2PrueferAnsicht', name: E2_PRUEFER.view, managers: 1, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2PrueferZuordnen', name: E2_PRUEFER.assign, managers: 1, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2PrueferEntziehen', name: E2_PRUEFER.revoke, managers: 1, inspectors: 1, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2DemoLeer', name: E2_DEMO.empty, managers: 0, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'e2DemoFertig', name: E2_DEMO.ready, managers: 1, inspectors: 0, categories: 1, types: 1, assignments: 1, units: 1, elements: 1 },
  { key: 'z1pInspectorAssign', name: Z1_PRUEFER.assign, managers: 1, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'z1pInspectorNoAssociates', name: Z1_PRUEFER.noAssociates, managers: 1, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'z1pInspectorAllAssigned', name: Z1_PRUEFER.allAssigned, managers: 1, inspectors: 1, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'z1pInspectorRevoke', name: Z1_PRUEFER.revoke, managers: 1, inspectors: 1, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'z1pPromotion', name: Z1_PRUEFER.promotion, managers: 1, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
  { key: 'z1pManagerRevoke', name: Z1_PRUEFER.managerRevoke, managers: 2, inspectors: 0, categories: 0, types: 0, assignments: 0, units: 0, elements: 0 },
]

const countElements = (dataClient) => (dataClient.structure?.categories ?? []).reduce((sum, category) =>
  sum + (category.unitsUnderTest ?? []).reduce((unitSum, unit) => unitSum + (unit.elements ?? []).length, 0), 0)
for (const expected of expectedSeedClients) {
  const dataClient = clients.find((client) => client.key === expected.key)
  check(Boolean(dataClient) && dataClient.name === expected.name, `E2-Mandant ${expected.name} vorhanden`)
  if (!dataClient) continue
  const structure = dataClient.structure
  const categories = structure?.categories ?? (structure?.category ? [{ name: structure.category, unitsUnderTest: structure.unitsUnderTest ?? [], types: [] }] : [])
  const types = structure?.checkElementTypes ?? []
  const assignments = categories.reduce((sum, category) => sum + (category.types ?? []).length, 0)
  const units = categories.reduce((sum, category) => sum + (category.unitsUnderTest ?? []).length, 0)
  const actual = { managers: dataClient.managers.length, inspectors: dataClient.inspectors.length, categories: categories.length, types: types.length, assignments, units, elements: countElements(dataClient) }
  check(Object.entries(actual).every(([key, value]) => value === expected[key]),
      `Mandant ${expected.name}: ${JSON.stringify(actual)} (erwartet ${JSON.stringify(Object.fromEntries(Object.keys(actual).map((key) => [key, expected[key]])))})`)
  const manager = clientsByUser[dataClient.managers[0]]
  const base = `/api/clients/${encodeURIComponent(dataClient.name)}`
  try {
    const admin = clientsByUser.admin
    const managerList = (await admin.get(`${base}/managers`)).managers ?? []
    const actualManagers = managerList.map((entry) => typeof entry === 'string' ? entry : entry.username).sort()
    const expectedManagers = dataClient.managers.map((key) => accounts[key].username).sort()
    check(actualManagers.join('|') === expectedManagers.join('|'), `Mandant ${expected.name}: Manager ${actualManagers.join(', ') || 'keine'} (erwartet ${expectedManagers.join(', ') || 'keine'})`)
    const associateList = (await admin.get(`${base}/associates`)).associates ?? []
    const actualAssociates = associateList.map((entry) => typeof entry === 'string' ? entry : entry.username).sort()
    const expectedAssociates = [...new Set([...(dataClient.associates ?? []), ...dataClient.inspectors])]
      .filter((key) => !dataClient.managers.includes(key))
      .map((key) => accounts[key].username).sort()
    check(actualAssociates.join('|') === expectedAssociates.join('|'),
      `Mandant ${expected.name}: Zugehoerige ${actualAssociates.join(', ') || 'keine'} (erwartet ${expectedAssociates.join(', ') || 'keine'})`)
    if (!manager) continue
    const inspectorList = (await manager.get(`${base}/inspectors`)).inspectors ?? []
    const actualInspectors = inspectorList.filter((entry) => !entry.manager).map((entry) => entry.username).sort()
    const expectedInspectors = dataClient.inspectors.map((key) => accounts[key].username).sort()
    check(actualInspectors.join('|') === expectedInspectors.join('|'), `Mandant ${expected.name}: Pruefer ${actualInspectors.join(', ') || 'keine'} (erwartet ${expectedInspectors.join(', ') || 'keine'})`)
    {
      const actualCategories = (await manager.get(`${base}/categories`)).categories ?? []
      const expectedCategoryNames = categories.map((category) => category.name).sort()
      check(actualCategories.map((category) => category.name).sort().join('|') === expectedCategoryNames.join('|'),
        `Mandant ${expected.name}: Kategorien ${actualCategories.map((category) => category.name).join(', ')} (erwartet ${expectedCategoryNames.join(', ')})`)
      for (const category of categories) {
        if (!category.types && !category.unitsUnderTest) continue
        const assignmentsInCategory = (await manager.get(`${base}/categories/${encodeURIComponent(category.name)}/check-element-types`)).checkElementTypes ?? []
        const expectedAssignments = (category.types ?? []).map((entry) => `${entry.name}:${entry.importance}`).sort()
        const actualAssignments = assignmentsInCategory.map((entry) => `${entry.name}:${entry.importance}`).sort()
        check(actualAssignments.join('|') === expectedAssignments.join('|'),
          `Mandant ${expected.name}, Kategorie ${category.name}: Zuordnungen ${actualAssignments.join(', ') || 'keine'} (erwartet ${expectedAssignments.join(', ') || 'keine'})`)
        for (const unit of category.unitsUnderTest ?? []) {
          const elements = (await manager.get(`${base}/units-under-test/${encodeURIComponent(unit.name)}/check-elements`)).checkElements ?? []
          const expectedElements = (unit.elements ?? []).map((element) => `${element.type}:${Number(element.defaultQuantity)}`).sort()
          const actualElements = elements.map((element) => `${element.checkElementType}:${Number(element.defaultQuantity)}`).sort()
          check(actualElements.join('|') === expectedElements.join('|'),
            `Mandant ${expected.name}, Pruefobjekt ${unit.name}: Pruefmerkmale/Standardmengen ${actualElements.join(', ') || 'keine'} (erwartet ${expectedElements.join(', ') || 'keine'})`)
        }
      }
      const actualTypesList = (await manager.get(`${base}/check-element-types`)).checkElementTypes ?? []
      const expectedTypes = (dataClient.structure.checkElementTypes ?? []).map((entry) => `${entry.name}:${entry.unit ?? 'ohne Einheit'}`).sort()
      const actualTypes = actualTypesList.map((entry) => `${entry.name}:${entry.unit ?? 'ohne Einheit'}`).sort()
      check(actualTypes.join('|') === expectedTypes.join('|'), `Mandant ${expected.name}: Typen/Einheiten ${actualTypes.join(', ') || 'keine'} (erwartet ${expectedTypes.join(', ') || 'keine'})`)
    }
  } catch (error) { check(false, `Mandant ${expected.name} API-Pruefung: ${error.message}`) }
}

const zoe = clientsByUser.zoe
if (zoe) {
  try {
    const recent = await zoe.get('/api/my/recent-changes')
    const rows = recent.items ?? []
    check(rows.length === 3 && rows[0]?.name === E2_ZULETZT.unit && rows.every((row) => row.updatedBy === accounts.zoe.username),
      `Zuletzt Mandant: ${rows.length} Eintraege, zuerst ${rows[0]?.name ?? 'keiner'}, Bearbeiter ${rows.map((row) => row.updatedBy).join(', ')} (erwartet 3, ${E2_ZULETZT.unit}, nur zoe)`)
  } catch (error) { check(false, `Zuletzt Mandant: ${error.message}`) }
}
const lena = clientsByUser.lena
if (lena) {
  try {
    const list = await lena.get('/api/my/clients')
    const names = (list.clients ?? list).map((entry) => entry.name ?? entry)
    check(names.length === 1 && names[0] === E2_LOESCHEN.noContent, `lena sieht ${names.join(', ') || 'keinen Mandanten'} (erwartet nur ${E2_LOESCHEN.noContent})`)
  } catch (error) { check(false, `lena Mandantenliste: ${error.message}`) }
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

  // US-3.10 Reise: vier getrennte Mandanten belegen Mehrkategorien-Schema, unzugeordnete Typen und Vorschau.
  const expectedTravelClients = [PROFILE_REISE.nameFirst, PROFILE_REISE.nameHooks, PROFILE_REISE.nameAcceptance, PROFILE_REISE.nameJourney]
  const travelSpecs = [
    { key: 'profileReiseErstanlage', name: PROFILE_REISE.nameFirst, categories: 1, assignments: 1, units: 0, types: 1, profile: false, cells: 0 },
    { key: 'profileReiseHaken', name: PROFILE_REISE.nameHooks, categories: 2, assignments: 3, units: 3, types: 2, profile: true, cells: 0, required: 0, groups: 0, uncovered: 3 },
    { key: 'profileReiseAbnahme', name: PROFILE_REISE.nameAcceptance, categories: 2, assignments: 3, units: 3, types: 3, profile: true, cells: 3, required: 5, groups: 3, uncovered: 0 },
    { key: 'profileReise', name: PROFILE_REISE.nameJourney, categories: 3, assignments: 4, units: 4, types: 3, profile: true, cells: 4, required: 7, groups: 3, uncovered: 1 },
  ]
  for (const spec of travelSpecs) {
    const dataClient = clients.find((client) => client.key === spec.key)
    check(Boolean(dataClient) && dataClient.name === spec.name, `Mandant ${spec.name} vorhanden`)
    if (!dataClient || !anna) continue
    check(dataClient.managers.length === 1 && dataClient.managers[0] === 'anna' && dataClient.inspectors.length === 0,
      `Mandant ${spec.name}: anna ist Managerin, kein Pruefer`)
    const base = `/api/clients/${enc(spec.name)}`
    const categories = (await anna.get(`${base}/categories`)).categories ?? []
    check(categories.length === spec.categories, `Mandant ${spec.name}: ${categories.length} Kategorien (erwartet ${spec.categories})`)
    const expectedCategoryNames = (dataClient.structure.categories ?? []).map((category) => category.name).sort()
    check(categories.map((category) => category.name).sort().join(',') === expectedCategoryNames.join(','),
      `Mandant ${spec.name}: Kategorien ${categories.map((category) => category.name).join(', ')} (erwartet ${expectedCategoryNames.join(', ')})`)
    let assignments = 0
    const assignedTypes = []
    for (const category of categories) {
      const assigned = (await anna.get(`${base}/categories/${enc(category.name)}/check-element-types`)).checkElementTypes ?? []
      assignments += assigned.length
      for (const type of assigned) assignedTypes.push({ category: category.name, name: type.name, importance: type.importance })
    }
    check(assignments === spec.assignments, `Mandant ${spec.name}: ${assignments} Kategoriezuordnungen mit Gewichtung (erwartet ${spec.assignments})`)
    const expectedAssignments = (dataClient.structure.categories ?? []).flatMap((category) => (category.types ?? []).map((type) => ({
      category: category.name, name: type.name, importance: type.importance,
    }))).sort((a, b) => `${a.category}/${a.name}`.localeCompare(`${b.category}/${b.name}`))
    const actualAssignments = assignedTypes.sort((a, b) => `${a.category}/${a.name}`.localeCompare(`${b.category}/${b.name}`))
    check(JSON.stringify(actualAssignments) === JSON.stringify(expectedAssignments),
      `Mandant ${spec.name}: Kategoriezuordnungen und Gewichtungen stimmen (${actualAssignments.map((type) => `${type.category}/${type.name}=${type.importance}`).join(', ')})`)
    const checkTypes = (await anna.get(`${base}/check-element-types`)).checkElementTypes ?? []
    check(checkTypes.length === spec.types, `Mandant ${spec.name}: ${checkTypes.length} Pruefmerkmaltypen angelegt (erwartet ${spec.types})`)
    const expectedTypeNames = dataClient.structure.checkElementTypes.map((type) => type.name).sort()
    check(checkTypes.map((type) => type.name).sort().join(',') === expectedTypeNames.join(','),
      `Mandant ${spec.name}: Pruefmerkmaltypen ${checkTypes.map((type) => type.name).join(', ')} (erwartet ${expectedTypeNames.join(', ')})`)
    const expectedTypes = dataClient.structure.checkElementTypes.map((type) => ({ name: type.name, unit: type.unit ?? null }))
    const actualTypes = checkTypes.map((type) => ({ name: type.name, unit: type.unit ?? null }))
      .sort((a, b) => a.name.localeCompare(b.name))
    expectedTypes.sort((a, b) => a.name.localeCompare(b.name))
    check(JSON.stringify(actualTypes) === JSON.stringify(expectedTypes),
      `Mandant ${spec.name}: Pruefmerkmaltypen und Einheiten stimmen (${actualTypes.map((type) => `${type.name}/${type.unit ?? 'ohne Einheit'}`).join(', ')})`)
    const units = (await anna.get(`${base}/units-under-test`)).unitsUnderTest ?? []
    check(units.length === spec.units, `Mandant ${spec.name}: ${units.length} Pruefobjekte (erwartet ${spec.units})`)
    const expectedUnits = (dataClient.structure.categories ?? []).flatMap((category) => (category.unitsUnderTest ?? []).map((unit) => ({ ...unit, category: category.name })))
    check(units.map((unit) => `${unit.name}/${unit.category}`).sort().join(',') === expectedUnits.map((unit) => `${unit.name}/${unit.category}`).sort().join(','),
      `Mandant ${spec.name}: Pruefobjekte und Kategorien ${units.map((unit) => `${unit.name}/${unit.category}`).join(', ')}`)
    for (const unit of units) {
      const elements = (await anna.get(`${base}/units-under-test/${enc(unit.name)}/check-elements`)).checkElements ?? []
      const isWc1 = unit.name === PROFILE_REISE.unitWc1
      check(isWc1
        ? elements.length === 1 && elements[0].checkElementType === PROFILE_REISE.typeClean && Number(elements[0].defaultQuantity) === PROFILE_REISE.quantityWc1
        : elements.length === 0,
      `Mandant ${spec.name}, ${unit.name}: ${elements.length} Pruefmerkmale${isWc1 ? `, Sauberkeit Standardmenge ${elements[0]?.defaultQuantity ?? 'fehlt'} (erwartet 5)` : ' (erwartet 0)'}`)
    }
    const profiles = await profileNames(base)
    check(profiles.length === Number(spec.profile) && (!spec.profile || profiles[0] === PROFILE_REISE.profile),
      `Mandant ${spec.name}: ${profiles.length} Profile (erwartet ${Number(spec.profile)})`)
    if (!spec.profile) continue
    const typeNamesInProfile = await typeNames(base, PROFILE_REISE.profile)
    check(typeNamesInProfile.join(',') === [PROFILE_REISE.qualityVisible, PROFILE_REISE.qualityOdorFree].sort().join(','),
      `Mandant ${spec.name}: Qualitaetsmerkmaltypen ${typeNamesInProfile.join(', ')} (erwartet 2)`)
    const matrix = await anna.get(`${base}/profiles/${enc(PROFILE_REISE.profile)}/quality-elements`)
    const cells = (matrix.categories ?? []).flatMap((category) => (category.rows ?? []).flatMap((row) =>
      (row.selected ?? []).map((qualityElementType) => ({ category: category.name, checkElementType: row.checkElementType, qualityElementType }))))
    check(cells.length === spec.cells, `Mandant ${spec.name}: ${cells.length} Profilzellen (erwartet ${spec.cells})`)
    const expectedCells = dataClient.structure.profiles[0].cells.map((cell) => ({ ...cell })).sort((a, b) => `${a.category}/${a.checkElementType}/${a.qualityElementType}`.localeCompare(`${b.category}/${b.checkElementType}/${b.qualityElementType}`))
    const actualCells = cells.sort((a, b) => `${a.category}/${a.checkElementType}/${a.qualityElementType}`.localeCompare(`${b.category}/${b.checkElementType}/${b.qualityElementType}`))
    check(JSON.stringify(actualCells) === JSON.stringify(expectedCells), `Mandant ${spec.name}: Profilzellen entsprechen den vorgesehenen Kombinationen`)
    if (spec.cells === 3) {
      const windowCategory = categories.find((category) => category.name === PROFILE_REISE.categorySanitary)
      const windowAssignment = (await anna.get(`${base}/categories/${enc(PROFILE_REISE.categorySanitary)}/check-element-types`)).checkElementTypes ?? []
      check(checkTypes.some((type) => type.name === PROFILE_REISE.typeWindow) && !windowAssignment.some((type) => type.name === PROFILE_REISE.typeWindow),
        `Mandant ${spec.name}: Fenster angelegt, aber keiner Kategorie zugeordnet${windowCategory ? '' : ' (Sanitaer-Kategorie fehlt)'}`)
    }
    if (spec.cells === 4) {
      const sanitaryAssignments = (await anna.get(`${base}/categories/${enc(PROFILE_REISE.categorySanitary)}/check-element-types`)).checkElementTypes ?? []
      check(sanitaryAssignments.some((type) => type.name === PROFILE_REISE.typeWindow && type.importance === PROFILE_REISE.importanceWindow),
        `Mandant ${spec.name}: Fenster Sanitär mit Gewichtung 2 zugeordnet`)
    }
    if (spec.required !== undefined) {
      const ratings = await anna.get(`${base}/profiles/${enc(PROFILE_REISE.profile)}/required-ratings`)
      const uncovered = ratings.uncoveredUnitsUnderTest ?? []
      check(ratings.total === spec.required && (ratings.groups ?? []).length === spec.groups && uncovered.length === spec.uncovered,
        `Mandant ${spec.name}: Vorschau ${ratings.total} notwendige Bewertungen fuer ${(ratings.groups ?? []).length} Pruefobjekte, ${uncovered.length} nicht abgedeckt (erwartet ${spec.required}/${spec.groups}/${spec.uncovered})`)
      if (spec.key === 'profileReise') check(uncovered.some((unit) => unit.name === PROFILE_REISE.unitOffice),
        `Mandant ${spec.name}: ${PROFILE_REISE.unitOffice} bleibt nicht abgedeckt`)
    }
  }
  check(expectedTravelClients.every((name) => clients.some((client) => client.name === name)), 'US-3.10 Reise: alle vier Mandanten sind im Dataset eingetragen')

  // US-3.1/US-3.2 Profile anlegen und umbenennen: genau die Profile fuer die Schritte,
  // ausschliesslich anna als Managerin und kein Pruefschema oder Pruefobjekt.
  const profileAnlegenSpecs = [
    { key: 'profileAnlegenLeer', name: PROFILE_ANLEGEN.nameEmpty, profiles: [] },
    { key: 'profileAnlegen', name: PROFILE_ANLEGEN.nameCreate, profiles: [PROFILE_ANLEGEN.profileStandard] },
    { key: 'profileFormular', name: PROFILE_ANLEGEN.nameForm, profiles: [PROFILE_ANLEGEN.profileStandard] },
    { key: 'profileAendern', name: PROFILE_ANLEGEN.nameChange, profiles: [
      PROFILE_ANLEGEN.profileSpelling,
      PROFILE_ANLEGEN.profileCancel,
      PROFILE_ANLEGEN.profileDuplicateSource,
      PROFILE_ANLEGEN.profileDuplicateTarget,
    ] },
  ]
  for (const spec of profileAnlegenSpecs) {
    const dataClient = clients.find((client) => client.key === spec.key)
    check(Boolean(dataClient) && dataClient.name === spec.name, `Mandant ${spec.name} vorhanden`)
    if (!dataClient || !anna) continue
    check(dataClient.managers.length === 1 && dataClient.managers[0] === 'anna' && dataClient.inspectors.length === 0,
      `Mandant ${spec.name}: anna ist Managerin, kein Pruefer`)
    const base = `/api/clients/${enc(spec.name)}`
    const profiles = await profileNames(base)
    const expectedProfiles = [...spec.profiles].sort()
    check(profiles.length === expectedProfiles.length && profiles.join(',') === expectedProfiles.join(','),
      `Mandant ${spec.name}: ${profiles.length} Profile ${profiles.join(', ')} (erwartet ${expectedProfiles.length}: ${expectedProfiles.join(', ') || 'keine'})`)
    const categories = (await anna.get(`${base}/categories`)).categories ?? []
    check(categories.length === 0, `Mandant ${spec.name}: ${categories.length} Kategorien (erwartet 0)`)
    const checkTypes = (await anna.get(`${base}/check-element-types`)).checkElementTypes ?? []
    check(checkTypes.length === 0, `Mandant ${spec.name}: ${checkTypes.length} Pruefmerkmaltypen (erwartet 0)`)
    const units = (await anna.get(`${base}/units-under-test`)).unitsUnderTest ?? []
    check(units.length === 0, `Mandant ${spec.name}: ${units.length} Pruefobjekte (erwartet 0)`)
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
// US-F1.2 / US-F1.3 (dataset/f1.mjs): Ebenen der Zuordnungen, Pruefobjekte mit ihren Pruefmerkmalen (Standardmenge ohne Zeile / ohne Menge /
// mit Menge), freigegebene Profile und noch nicht begonnene Pruefungen (keine Eintraege, Reihenfolge der Items nach Ebene).
{
  const anna = clientsByUser.anna
  const ben = clientsByUser.ben
  const enc = encodeURIComponent
  if (anna && ben) {
    const assignmentsOf = async (clientName, categoryName) => ((await anna.get(`/api/clients/${enc(clientName)}/categories/${enc(categoryName)}/check-element-types`)).checkElementTypes ?? [])
      .map((entry) => `${entry.name}:${entry.importance}:${entry.level}`).sort()
    const rowsOf = async (clientName, unitName) => ((await anna.get(`/api/clients/${enc(clientName)}/units-under-test/${enc(unitName)}/check-elements`)).checkElements ?? [])
      .map((entry) => `${entry.checkElementType}:${entry.defaultQuantity === null ? 'ohne' : Number(entry.defaultQuantity)}`).sort()
    const same = (actual, expected, text) => check(actual.join('|') === expected.join('|'), `${text}: ${actual.join(', ') || 'keine'} (erwartet ${expected.join(', ') || 'keine'})`)
    const notBegun = async (clientName, checkId, expectedMissing) => {
      const view = await ben.get(`/api/clients/${enc(clientName)}/checks/${checkId}`)
      check(view.state === 'OPEN' && view.summary.recorded === 0 && view.summary.missing === expectedMissing,
        `Mandant ${clientName}: Pruefung noch nicht begonnen (state ${view.state}, recorded ${view.summary.recorded}, missing ${view.summary.missing}; erwartet OPEN/0/${expectedMissing})`)
      return view
    }
    const order = F1_EBENE.order
    same(await assignmentsOf(order.name, order.category), levelTypes.map((type) => `${type.name}:${type.importance}:${type.level}`).sort(), `Mandant ${order.name}: Zuordnungen Gewichtung:Ebene`)
    same(await rowsOf(order.name, order.unit), levelTypes.map((type, index) => `${type.name}:${index === 0 ? 'ohne' : index}`).sort(), `Mandant ${order.name}, ${order.unit}: Pruefmerkmale/Standardmengen`)
    const orderView = await notBegun(order.name, order.checkId, levelTypes.length)
    same((orderView.units.find((unit) => unit.name === order.unit)?.items ?? []).map((item) => item.checkElementType), levelOrder, `Mandant ${order.name}: Reihenfolge der Items in der Pruefung (Ebene, dann Name)`)

    const care = F1_EBENE.care
    same(await assignmentsOf(care.name, care.createCategory), [], `Mandant ${care.name}, ${care.createCategory}: Zuordnungen`)
    same(await assignmentsOf(care.name, care.changeCategory), [
      `${care.changeType}:${care.changeImportance}:${care.changeLevel}`, `${care.errorType}:${care.errorImportance}:${care.errorLevel}`, `${care.layoutType}:${care.layoutImportance}:${care.layoutLevel}`,
    ].sort(), `Mandant ${care.name}, ${care.changeCategory}: Zuordnungen Gewichtung:Ebene`)

    const basis = F1_STANDARDMENGE.basis
    same(await assignmentsOf(basis.name, basis.category), [basis.typeWithoutRow, basis.typeWithoutQuantity, basis.typeWithQuantity].map((name) => `${name}:5:${DEFAULT_LEVEL}`).sort(), `Mandant ${basis.name}: Zuordnungen Gewichtung:Ebene`)
    same(await rowsOf(basis.name, basis.unit), [`${basis.typeWithoutQuantity}:ohne`, `${basis.typeWithQuantity}:${basis.presetQuantity}`].sort(), `Mandant ${basis.name}, ${basis.unit}: Pruefmerkmale (ohne Zeile fuer ${basis.typeWithoutRow})`)
    await notBegun(basis.name, basis.checkId, 3)
    for (const spec of [F1_STANDARDMENGE.remove, F1_STANDARDMENGE.assignment]) {
      same(await assignmentsOf(spec.name, spec.category), [`${spec.type}:5:${DEFAULT_LEVEL}`], `Mandant ${spec.name}: Zuordnung`)
      same(await rowsOf(spec.name, spec.unit), [], `Mandant ${spec.name}, ${spec.unit}: Pruefmerkmale (keine Zeile)`)
      await notBegun(spec.name, spec.checkId, 1)
    }
  }
}
console.log(`Ergebnis: ${failures === 0 ? 'Datenbasis in Ordnung' : `${failures} Abweichung(en)`}, ${Date.now() - started} ms`)
process.exit(failures === 0 ? 0 : 1)

// Legt die Datenbasis des Rauchtests rein ueber die Backend-HTTP-API an (kein Browser).
// Aufruf: node scripts/smoke/seed.mjs --api http://127.0.0.1:38090 [--dump basis] [--snapshot-dir <Ordner>] [--container checkitdev-db-1]
// Startpasswort des Administrators: Umgebungsvariable SMOKE_ADMIN_START_PASSWORD (Wert wird nie ausgegeben).
// Voraussetzung: LEERE Datenbank (keine Idempotenz); bei Statusabweichung bricht das Skript mit Fehlertext ab.
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ApiClient, ApiError } from './lib/api.mjs'
import { createSnapshot } from './lib/snapshot.mjs'
import { accounts, clients, demoClientName, initialKeys, passiveKeys, userKeys } from './dataset.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
const repoRoot = resolve(here, '..', '..')
const args = process.argv.slice(2)
const option = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : undefined }

const apiBase = option('--api') ?? 'http://127.0.0.1:38090'
const dumpName = option('--dump')
const snapshotDir = option('--snapshot-dir') ?? resolve(here, 'snapshots')
const dbContainer = option('--container') ?? 'checkitdev-db-1'
if (dumpName && !/^[a-zA-Z0-9_-]+$/.test(dumpName)) throw new Error('--dump erlaubt nur Buchstaben, Zahlen, Bindestrich und Unterstrich.')
const adminChanged = args.includes('--admin-changed')
const startPassword = process.env.SMOKE_ADMIN_START_PASSWORD

const started = Date.now()
const clientsInUse = []
const line = (text) => console.log(text)
const enc = encodeURIComponent
const temporaryPassword = () => `T-${randomBytes(18).toString('base64url')}!`

function totalCalls() { return clientsInUse.reduce((sum, client) => sum + client.calls, 0) }
function newClient(label) { const client = new ApiClient(apiBase, label); clientsInUse.push(client); return client }

async function main() {
  if (!adminChanged && !startPassword) throw new Error('Umgebungsvariable SMOKE_ADMIN_START_PASSWORD fehlt (Startpasswort des Administrators).')
  const health = await fetch(`${apiBase}/api/health`, { signal: AbortSignal.timeout(5000) }).catch(() => null)
  if (health?.status !== 200) throw new Error(`Backend ${apiBase} nicht erreichbar (/api/health liefert ${health?.status ?? 'keine Antwort'}).`)

  // 1. Administrator: erster Login erzwingt den Passwortwechsel, ausser Phase 1 hat ihn bereits gewechselt.
  const admin = newClient(accounts.admin.username)
  if (adminChanged) {
    const adminUser = await admin.login(accounts.admin.username, accounts.admin.password)
    if (adminUser.passwordChangeRequired !== false) throw new Error('Administrator verlangt weiter einen Passwortwechsel: Phase 1 hat nicht wie erwartet geendet.')
  } else {
    const adminUser = await admin.login(accounts.admin.username, startPassword)
    if (adminUser.passwordChangeRequired !== true) throw new Error('Administrator verlangt keinen Passwortwechsel: Datenbank ist nicht leer (Abbruch).')
    await admin.changePassword(startPassword, accounts.admin.password)
  }
  const adminAfter = await admin.login(accounts.admin.username, accounts.admin.password)
  if (adminAfter.passwordChangeRequired !== false) throw new Error('Administrator verlangt nach dem Wechsel weiter einen Passwortwechsel.')
  line(`Administrator ${accounts.admin.username}: ${adminChanged ? 'Seed-Passwort bestaetigt' : 'Passwort gewechselt'}, angemeldet`)

  // 2. Benutzer anlegen (Initialpasswort zufaellig) und deren Passwort auf den festen Dummy-Wert wechseln.
  const sessions = {}
  for (const key of userKeys) {
    const account = accounts[key]
    const initial = temporaryPassword()
    await admin.post('/api/users', { username: account.username, initialPassword: initial })
    const own = newClient(account.username)
    const user = await own.login(account.username, initial)
    if (user.passwordChangeRequired !== true) throw new Error(`Benutzer ${account.username} verlangt keinen Passwortwechsel.`)
    await own.changePassword(initial, account.password)
    const after = await own.login(account.username, account.password)
    if (after.passwordChangeRequired !== false) throw new Error(`Benutzer ${account.username}: Passwortwechsel nicht wirksam.`)
    sessions[key] = own
    line(`Benutzer ${account.username}: angelegt, Passwort auf Dummy-Wert gewechselt`)
  }
  for (const key of passiveKeys) {
    const account = accounts[key]
    await admin.post('/api/users', { username: account.username, initialPassword: temporaryPassword() })
    line(`Benutzer ${account.username}: passiv angelegt`)
  }
  for (const key of initialKeys) {
    const account = accounts[key]
    await admin.post('/api/users', { username: account.username, initialPassword: account.initialPassword })
    line(`Benutzer ${account.username}: mit offenem Initialpasswort angelegt`)
  }

  // 3. Mandanten.
  for (const client of clients) await seedClient(client, admin, sessions)

  // 4. Pruefungen und Erwartungen belegen.
  for (const client of clients) await verifyChecks(client, sessions)
}

async function seedClient(client, admin, sessions) {
  const api = `/api/clients/${enc(client.name)}`
  await admin.post('/api/clients', { name: client.name })
  line(`Mandant ${client.name}: angelegt (${client.purpose})`)
  for (const key of client.managers) {
    await admin.post(`${api}/managers`, { username: accounts[key].username })
    line(`Mandant ${client.name}: Manager ${accounts[key].username} zugeordnet`)
  }
  const associates = [...new Set([...(client.associates ?? []), ...client.inspectors])]
  for (const key of associates) {
    await admin.post(`${api}/associates`, { username: accounts[key].username })
    line(`Mandant ${client.name}: Zugehoeriger ${accounts[key].username} zugeordnet`)
  }
  if (client.managers.length === 0) return
  const manager = sessions[client.managers[0]]
  for (const key of client.inspectors) {
    await manager.post(`${api}/inspectors`, { username: accounts[key].username })
    line(`Mandant ${client.name}: Pruefer ${accounts[key].username} zugeordnet`)
  }
  if (client.structure) await seedStructure(client, manager, api)
  if (client.checks.length > 0) await seedChecks(client, sessions[client.inspectors[0]], api)
}

async function seedStructure(client, manager, api) {
  const s = client.structure
  if (s.categories) {
    await seedCategoriesStructure(client, manager, api, s)
    return
  }
  if (s.category) {
    await manager.post(`${api}/categories`, { name: s.category })
    line(`Mandant ${client.name}: Kategorie ${s.category}`)
    for (const type of s.checkElementTypes ?? []) {
      await manager.post(`${api}/check-element-types`, type.unit === undefined ? { name: type.name } : { name: type.name, unit: type.unit })
      await manager.post(`${api}/categories/${enc(s.category)}/check-element-types`, { checkElementType: type.name, importance: type.importance })
      line(`Mandant ${client.name}: Pruefmerkmaltyp ${type.name} (${type.unit}) der Kategorie zugeordnet`)
    }
    for (const unit of s.unitsUnderTest ?? []) {
      await manager.post(`${api}/units-under-test`, { name: unit.name, category: s.category })
      for (const element of unit.elements) {
        await manager.post(`${api}/units-under-test/${enc(unit.name)}/check-elements`, { checkElementType: element.type, defaultQuantity: element.defaultQuantity })
      }
      line(`Mandant ${client.name}: Pruefobjekt ${unit.name} mit ${unit.elements.length} Pruefmerkmalen`)
    }
  }
  const profiles = s.profiles ?? [{
    name: s.profile,
    qualityElementTypes: s.qualityElementTypes,
    qualityElements: true,
    release: client.release,
  }, ...(s.draftProfile ? [{ name: s.draftProfile, qualityElementTypes: [], qualityElements: false, release: false }] : [])]
  for (const profile of profiles) {
    const profilePath = `${api}/profiles/${enc(profile.name)}`
    await manager.post(`${api}/profiles`, { name: profile.name })
    for (const name of profile.qualityElementTypes) await manager.post(`${profilePath}/quality-element-types`, { name })
    // Zellen: explizite Liste `cells` (einzelne Zellen) oder bei qualityElements alle Pruefmerkmaltypen x Qualitaetsmerkmaltypen.
    const cells = profile.cells ?? (profile.qualityElements
      ? (s.checkElementTypes ?? []).flatMap((type) => profile.qualityElementTypes.map((quality) => ({ checkElementType: type.name, qualityElementType: quality })))
      : [])
    for (const cell of cells) {
      await manager.post(`${profilePath}/quality-elements`, { category: s.category, checkElementType: cell.checkElementType, qualityElementType: cell.qualityElementType })
    }
    line(`Mandant ${client.name}: Profil ${profile.name} mit ${profile.qualityElementTypes.length} Qualitaetsmerkmaltypen und ${cells.length} Qualitaetsmerkmalen`)
    const releaseCount = profile.release ? (profile.releaseCount ?? 1) : 0
    for (let releaseNumber = 1; releaseNumber <= releaseCount; releaseNumber++) {
      if (releaseNumber > 1) {
        await manager.post(`${profilePath}/quality-element-types`, { name: `Seed Version ${releaseNumber}` })
      }
      const status = await manager.get(`${profilePath}/release`)
      const released = await manager.post(`${profilePath}/releases`, { changeToken: status.changeToken })
      if (released.releaseNumber !== releaseNumber) throw new Error(`Mandant ${client.name}, Profil ${profile.name}: erwartete Version ${releaseNumber}, erhalten ${released.releaseNumber}`)
      line(`Mandant ${client.name}: Profil ${profile.name} freigegeben (Version ${released.releaseNumber})`)
    }
  }
}

async function seedCategoriesStructure(client, manager, api, structure) {
  for (const type of structure.checkElementTypes ?? []) {
    await manager.post(`${api}/check-element-types`, type.unit === undefined ? { name: type.name } : { name: type.name, unit: type.unit })
    line(`Mandant ${client.name}: Pruefmerkmaltyp ${type.name} (${type.unit ?? 'ohne Einheit'})`)
  }
  for (const category of structure.categories) {
    await manager.post(`${api}/categories`, { name: category.name })
    line(`Mandant ${client.name}: Kategorie ${category.name}`)
    for (const type of category.types ?? []) {
      await manager.post(`${api}/categories/${enc(category.name)}/check-element-types`, { checkElementType: type.name, importance: type.importance, ...(type.level === undefined ? {} : { level: type.level }) })
      line(`Mandant ${client.name}: Pruefmerkmaltyp ${type.name} der Kategorie ${category.name} zugeordnet`)
    }
    for (const unit of category.unitsUnderTest ?? []) {
      await manager.post(`${api}/units-under-test`, { name: unit.name, category: category.name })
      for (const element of unit.elements ?? []) {
        await manager.post(`${api}/units-under-test/${enc(unit.name)}/check-elements`, { checkElementType: element.type, defaultQuantity: element.defaultQuantity })
      }
      line(`Mandant ${client.name}: Pruefobjekt ${unit.name} mit ${(unit.elements ?? []).length} Pruefmerkmalen`)
    }
  }
  for (const profile of structure.profiles ?? []) {
    const profilePath = `${api}/profiles/${enc(profile.name)}`
    await manager.post(`${api}/profiles`, { name: profile.name })
    for (const name of profile.qualityElementTypes ?? []) await manager.post(`${profilePath}/quality-element-types`, { name })
    for (const cell of profile.cells ?? []) {
      await manager.post(`${profilePath}/quality-elements`, {
        category: cell.category,
        checkElementType: cell.checkElementType,
        qualityElementType: cell.qualityElementType,
      })
    }
    line(`Mandant ${client.name}: Profil ${profile.name} mit ${(profile.qualityElementTypes ?? []).length} Qualitaetsmerkmaltypen und ${(profile.cells ?? []).length} Qualitaetsmerkmalen`)
    const releaseCount = profile.release ? (profile.releaseCount ?? 1) : 0
    for (let releaseNumber = 1; releaseNumber <= releaseCount; releaseNumber++) {
      if (releaseNumber > 1) await manager.post(`${profilePath}/quality-element-types`, { name: `Seed Version ${releaseNumber}` })
      const status = await manager.get(`${profilePath}/release`)
      const released = await manager.post(`${profilePath}/releases`, { changeToken: status.changeToken })
      if (released.releaseNumber !== releaseNumber) throw new Error(`Mandant ${client.name}, Profil ${profile.name}: erwartete Version ${releaseNumber}, erhalten ${released.releaseNumber}`)
      line(`Mandant ${client.name}: Profil ${profile.name} freigegeben (Version ${released.releaseNumber})`)
    }
  }
}

async function seedChecks(client, inspector, api) {
  for (const check of client.checks) {
    const path = `${api}/checks/${check.id}`
    await inspector.put(path, { profile: check.profile ?? client.structure.profile }, [201])
    for (const entry of check.entries) {
      const item = `${path}/units/${enc(entry.unit)}/items/${enc(entry.item)}`
      if (entry.quantity !== undefined) await inspector.put(`${item}/quantity`, { quantity: entry.quantity }, [200])
      if (entry.ratings) await inspector.put(`${item}/ratings`, { values: entry.ratings }, [200])
      // Auf Pruefmerkmal-Ebene verdraengt die Begruendung Menge, Werte und Zeilenbegruendungen.
      // Sie wird deshalb nach allen optionalen Mengen-/Werteingaben gesendet.
      if (entry.reason) await inspector.put(`${item}/reason`, { reason: entry.reason }, [200])
    }
    // Auf Prüfobjekt-Ebene werden Werte aller Prüfmerkmale entfernt; deshalb immer zuletzt setzen.
    for (const [unit, reason] of Object.entries(check.unitReasons ?? {})) {
      await inspector.put(`${path}/units/${enc(unit)}/reason`, { reason }, [200])
    }
    if (check.complete) {
      const done = await inspector.post(`${path}/completion`, {}, [200])
      if (done.state !== 'COMPLETED') throw new Error(`Pruefung ${check.key}: Abschluss lieferte Zustand ${done.state}`)
    }
    line(`Mandant ${client.name}: Pruefung ${check.key} (${check.id}): ${check.purpose}`)
  }
}

async function verifyChecks(client, sessions) {
  if (client.checks.length === 0) return
  const inspector = sessions[client.inspectors[0]]
  for (const check of client.checks) {
    const view = await inspector.get(`/api/clients/${enc(client.name)}/checks/${check.id}`)
    if (view.state !== check.expect.state || view.summary.missing !== check.expect.missing
      || (check.expect.recorded !== undefined && view.summary.recorded !== check.expect.recorded)) {
      throw new Error(`Pruefung ${check.key}: erwartet ${check.expect.state}/missing ${check.expect.missing}/recorded ${check.expect.recorded ?? 'beliebig'}, erhalten ${view.state}/missing ${view.summary.missing}/recorded ${view.summary.recorded}`)
    }
    for (const [unitName, reason] of Object.entries(check.unitReasons ?? {})) {
      const unit = view.units.find((candidate) => candidate.name === unitName)
      const excludedNames = view.summary.excludedUnitNames ?? []
      if (unit?.reason !== reason || !excludedNames.includes(unitName)) {
        throw new Error(`Pruefung ${check.key}: ${unitName}.reason/summary.excludedUnitNames erwartet ${reason}/${unitName}, erhalten ${unit?.reason ?? 'null'}/${excludedNames.join(', ')}`)
      }
    }
  }
  line(`Mandant ${client.name}: ${client.checks.length} Pruefungen gegen Erwartung geprueft`)
}

try {
  await main()
  if (dumpName) {
    const info = createSnapshot({
      container: dbContainer, dir: snapshotDir, name: dumpName, repoRoot,
      accounts: Object.fromEntries(Object.entries(accounts).map(([key, account]) => [key, account.username])),
      demoClient: demoClientName,
      zustand: `Datenbasis aus scripts/smoke/dataset.mjs (Mandanten ${clients.map((c) => c.name).join(', ')}); Passwoerter siehe seed-accounts.json`,
    })
    line(`Abzug: ${info}`)
  }
  line(`Ergebnis: ok, ${totalCalls()} API-Aufrufe, ${((Date.now() - started) / 1000).toFixed(1)} s`)
} catch (error) {
  const text = error instanceof ApiError ? error.message : (error?.message ?? String(error))
  console.error(`FEHLER: ${text}`)
  console.error(`Abbruch nach ${totalCalls()} API-Aufrufen, ${((Date.now() - started) / 1000).toFixed(1)} s`)
  process.exitCode = 1
}

import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'



export const SMOKE_DIR = dirname(dirname(fileURLToPath(import.meta.url)))

export const args = process.argv.slice(2)

export function argument(name) {
  const index = args.indexOf(name)
  return index < 0 ? undefined : args[index + 1]
}

// Datenbasis und Teilausfuehrung:
//   --compose-project <Name>  Compose-Projekt des Stacks (Standard: checkitsmoke); der DB-Container heisst <Name>-db-1
//   --only <Praefix>          fuehrt nur Schritte aus, deren Name mit dem Praefix beginnt
//   --login <Benutzer>        meldet sich vor den Schritten mit dem Seed-Passwort an (Seed-Konto aus seed-accounts.json)
//   --seed                    feste Dummy-Passwoerter aus seed-accounts.json (gilt automatisch fuer die drei Optionen oben)
export const composeProject = argument('--compose-project') ?? 'checkitsmoke'

export const basisName = argument('--basis') ?? 'basis'

export const basisRestored = args.includes('--basis-restored')

export const dataOnly = args.includes('--data-only')

export const adminChanged = args.includes('--admin-changed')

if (!/^[a-zA-Z0-9_-]+$/.test(basisName)) {
  console.error('FAIL Konfiguration: --basis erlaubt nur Buchstaben, Zahlen, Bindestrich und Unterstrich.')
  process.exit(2)
}

export const onlyPrefix = argument('--only')

export const partialLoginAccount = argument('--login')

// --cpu-throttle <Faktor>: drosselt die CPU des Seitenprozesses (CDP Emulation.setCPUThrottlingRate) fuer Stabilitaetspruefungen
// unter Last ohne Parallellauf. Faktor >= 1 (4 = viermal langsamer); ohne die Option bleibt der Lauf unveraendert.
export const cpuThrottle = argument('--cpu-throttle') === undefined ? 1 : Number(argument('--cpu-throttle'))

if (!Number.isFinite(cpuThrottle) || cpuThrottle < 1 || cpuThrottle > 20) {
  console.error('FAIL Konfiguration: --cpu-throttle erwartet einen Faktor zwischen 1 und 20.')
  process.exit(2)
}

export const seedMode = true

export const DATA_SECTIONS = [{ prefix: 'US-4.6 ', login: 'admin' }, { prefix: 'US-4.5 ', login: 'anna' }, { prefix: 'US-4.1 ', login: 'anna' }, { prefix: 'US-4.3 ', login: 'anna' }, { prefix: 'US-4.2 ', login: 'anna' }, { prefix: 'US-4.4 ', login: 'anna' }, { prefix: 'US-4.17 ', login: 'ben' }, { prefix: 'US-4.18 ', login: 'anna' }, { prefix: 'US-4.19 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.20 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.21 ', login: 'ben', group: 'checks-ben' }, { prefix: 'UX1 ', login: 'anna' }, { prefix: 'US-4.8 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.11 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.9 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.10 ', login: 'admin' }, { prefix: 'US-4.12 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.13 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.14 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.15 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.16 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.31 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.33 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.30a ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.30b ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-4.30c ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-F1.1 ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-F1.2 Pruefung ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-F1.2 Pflege ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-F1.3 Pruefung ', login: 'ben', group: 'checks-ben' }, { prefix: 'US-F1.3 Pflege ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.10 Mandantengrenze', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.6 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.11 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.9 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.8 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.7 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.5 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.4 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.3 ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.10 Reise Erstanlage ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.10 Reise Haken ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.10 Reise Abnahme ', login: 'anna', group: 'rollen-anna' }, { prefix: 'US-3.10 Reise Lesen ', login: 'anna', group: 'rollen-anna' }, { prefix: 'Rollen anna ', login: 'anna', group: 'rollen-anna' }, { prefix: 'Rollen ben ', login: 'ben' }, { prefix: 'Rollen admin ', login: 'admin' }]

DATA_SECTIONS.unshift(
  { prefix: 'C1-US-C1.1 anonym ', login: 'none', group: 'c1-anonym' },
  { prefix: 'C1-US-C1.2 anonym ', login: 'none', group: 'c1-anonym' },
  { prefix: 'C1-US-C1.1 angemeldet ', login: 'ben', group: 'checks-ben' },
  { prefix: 'I1 ben US-I1.1 ', login: 'ben', group: 'checks-ben' },
  { prefix: 'K1 ben US-K1.1 ', login: 'ben', group: 'checks-ben' },
  { prefix: 'US-4.34 ', login: 'ben', group: 'checks-ben' },
  { prefix: 'US-4.35 ', login: 'ben', group: 'checks-ben' },
  { prefix: 'E2 admin E2-Demo ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin Mandant mit Inhalt ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.12 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.13 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.35 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.31 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.32 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.34 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.33 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.9 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.11 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin US-2.29 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 admin E1 ', login: 'admin', group: 'e2-admin' },
  { prefix: 'E2 anna E2-Demo Reise ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna E2-Demo Fertig ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.25 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.26 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.15 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.16 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.21 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.22 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.17 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.18 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.19 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.20 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.23 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.24 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.27 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.28 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'E2 anna US-2.29 ', login: 'anna', group: 'e2-anna' },
  { prefix: 'Z1 admin ', login: 'admin', group: 'z1-admin' },
  { prefix: 'Z1 mira ', login: 'mira', group: 'z1-mira' },
  { prefix: 'Z1 anna US-Z1.5 ', login: 'anna', group: 'z1-us-z1-5-anna' },
  { prefix: 'Z1 toni US-Z1.5 ', login: 'toni', group: 'z1-us-z1-5-toni' },
  { prefix: 'Z1 admin US-Z1.6 ', login: 'admin', group: 'z1-us-z1-6-admin' },
  { prefix: 'Z1 toni US-Z1.6 ', login: 'toni', group: 'z1-us-z1-6-toni' },
  { prefix: 'E2 lena US-2.29 ', login: 'lena', group: 'e2-lena' },
  { prefix: 'E2 zoe US-2.32 ', login: 'zoe', group: 'e2-zoe' },
  // neu1 muss abgemeldet bleiben, damit der erste Browser-Login das Initialpasswort wechseln kann.
  { prefix: 'E2 neu1 ', login: 'none', group: 'e2-neu1' },
  { prefix: 'US-3.1 ', login: 'anna', group: 'rollen-anna' },
  { prefix: 'US-3.2 ', login: 'anna', group: 'rollen-anna' },
)

export const DATA_PREFIXES = DATA_SECTIONS.map((section) => section.prefix)

export const PRETEST_STEPS = [
  'Geschuetzte Seite ohne Anmeldung -> Login',
  'Anmeldefehler: Eingabefelder bleiben bedienbar und Fokus bleibt im Formular',
  'Administrator anmelden -> Passwortwechsel mit Titel, h1 und Fokus',
  'US-2.34 Passwortwechsel: Kontomenue nur mit Abmelden',
  '/users waehrend Pflichtwechsel gesperrt',
  'Zu kurzes Passwort -> Feldfehler und Fokus auf erstes ungueltiges Feld',
  'Passwort aendern -> Startseite',
  'US-2.9 Leerzustand Mandantenliste',
]

export const positional = args.find((value, index) => !value.startsWith('--') && !(index > 0 && args[index - 1].startsWith('--') && !['--seed'].includes(args[index - 1])))

export const baseUrl = (argument('--base-url') ?? positional ?? process.env.BASE_URL ?? 'http://127.0.0.1:18081').replace(/\/$/, '')

export const seed = seedMode ? JSON.parse(readFileSync(join(SMOKE_DIR, 'seed-accounts.json'), 'utf8')) : undefined

export const startPassword = process.env.SMOKE_ADMIN_START_PASSWORD

export const newPassword = seed?.admin.password ?? process.env.SMOKE_ADMIN_NEW_PASSWORD ?? `Sm-${randomBytes(24).toString('base64url')}!`

export const timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS ?? 10000)


if (partialLoginAccount !== undefined && partialLoginAccount !== 'none' && !seed?.[partialLoginAccount]) {
  console.error('FAIL Konfiguration: --login erwartet ein Seed-Konto oder none.')
  process.exit(2)
}

if (!startPassword && !onlyPrefix && !(dataOnly && basisRestored)) {
  console.error('FAIL Konfiguration: SMOKE_ADMIN_START_PASSWORD ist erforderlich (Wert nicht ausgeben).')
  process.exit(2)
}

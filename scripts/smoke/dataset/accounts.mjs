import { readFileSync } from 'node:fs'

const accountFile = JSON.parse(readFileSync(new URL('../seed-accounts.json', import.meta.url), 'utf8'))

/** Konten: feste Dummy-Zugaenge fuer lokale Stacks. */
export const accounts = {
  admin: accountFile.admin,
  anna: accountFile.anna,
  ben: accountFile.ben,
  cora: accountFile.cora,
}

/** Benutzer, die ausser dem Administrator angelegt werden (Schluessel in accounts). */
export const userKeys = ['anna', 'ben', 'cora']

export const clients = []

import { readFileSync } from 'node:fs'

const accountFile = JSON.parse(readFileSync(new URL('../seed-accounts.json', import.meta.url), 'utf8'))

/** Konten: feste Dummy-Zugaenge fuer lokale Stacks. */
export const accounts = {
  admin: accountFile.admin,
  anna: accountFile.anna,
  ben: accountFile.ben,
  cora: accountFile.cora,
  zoe: accountFile.zoe,
  lena: accountFile.lena,
  mira: accountFile.mira,
  toni: accountFile.toni,
  dora: accountFile.dora,
  emil: accountFile.emil,
  neu1: accountFile.neu1,
}

/** Benutzer, die ausser dem Administrator angelegt werden (Schluessel in accounts). */
export const userKeys = ['anna', 'ben', 'cora', 'zoe', 'lena', 'mira', 'toni']
export const passiveKeys = ['dora', 'emil']
export const initialKeys = ['neu1']

/** @type {Array<any>} */
export const clients = []

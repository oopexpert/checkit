// Stable public facade for smoke-test dataset imports.
export { accounts, userKeys, passiveKeys, initialKeys } from './dataset/accounts.mjs'
export {
  category,
  checkElementTypes,
  unitsUnderTest,
  profile,
  qualityElementTypes,
  structure,
  // Namenskonstanten des Pruefschemas (neue Abschnitte: diese statt Literalen)
  sinkType,
  doorType,
  captureType,
  captureProfile,
  draftProfile,
  wc2Unit,
  wc10Unit,
  visuallyCleanQuality,
  odorFreeQuality,
  completeQuality,
  // US-F1.2/F1.3 Ebene und Standardmenge
  DEFAULT_LEVEL,
  levelTypes,
  levelFloorType,
  levelMirrorType,
  levelBasinType,
  levelCeilingType,
  levelOrder,
  alphabeticalOrder,
  weightOrder,
  levelUnit,
  levelProfile,
  levelQuality,
} from './dataset/schema.mjs'
export { CHECK_IDS, abschlussChecks } from './dataset/abschluss.mjs'
export { INSPECTION_IDS } from './dataset/pruefung.mjs'
export { CAPTURE_IDS } from './dataset/erfassung.mjs'
export { FREIGABE } from './dataset/freigabe.mjs'
export { PROFILE_SPERRE } from './dataset/profilsperre.mjs'
export { PROFILE_DEZIMAL, PROFILE_LOESCHEN, PROFILE_TYP_LOESCHEN, PROFILE_VORSCHAU } from './dataset/profilkette.mjs'
export { PROFILE_MATRIX, PROFILE_TYP_UMBENENNEN, PROFILE_DETAIL } from './dataset/profilmatrix.mjs'
export { PROFILE_REISE } from './dataset/profilreise.mjs'
export { PROFILE_ANLEGEN } from './dataset/profilanlegen.mjs'
export { E2_MANDANTEN } from './dataset/e2mandanten.mjs'
export { E2_MANAGER } from './dataset/e2manager.mjs'
export { E2_ZULETZT } from './dataset/e2zuletzt.mjs'
export { E2_SCHEMA } from './dataset/e2schema.mjs'
export { E2_LOESCHEN } from './dataset/e2loeschen.mjs'
export { E2_PRUEFER } from './dataset/e2pruefer.mjs'
export { E2_DEMO } from './dataset/e2demo.mjs'
export { Z1_ZUGEHOERIGE } from './dataset/z1zugehoerige.mjs'
export { Z1_PRUEFER } from './dataset/z1pruefer.mjs'
export { F1_EBENE, F1_STANDARDMENGE } from './dataset/f1.mjs'

import { clients as basisClients } from './dataset/basis.mjs'
import { clients as abschlussClients } from './dataset/abschluss.mjs'
import { clients as inspectionClients } from './dataset/pruefung.mjs'
import { clients as captureClients } from './dataset/erfassung.mjs'
import { clients as releaseClients } from './dataset/freigabe.mjs'
import { clients as profileLockClients } from './dataset/profilsperre.mjs'
import { clients as profileChainClients } from './dataset/profilkette.mjs'
import { clients as profileMatrixClients } from './dataset/profilmatrix.mjs'
import { clients as profileReiseClients } from './dataset/profilreise.mjs'
import { clients as profileAnlegenClients } from './dataset/profilanlegen.mjs'
import { clients as e2MandantenClients } from './dataset/e2mandanten.mjs'
import { clients as e2ManagerClients } from './dataset/e2manager.mjs'
import { clients as e2ZuletztClients } from './dataset/e2zuletzt.mjs'
import { clients as e2SchemaClients } from './dataset/e2schema.mjs'
import { clients as e2LoeschenClients } from './dataset/e2loeschen.mjs'
import { clients as e2PrueferClients } from './dataset/e2pruefer.mjs'
import { clients as e2DemoClients } from './dataset/e2demo.mjs'
import { clients as z1AssociateClients } from './dataset/z1zugehoerige.mjs'
import { clients as z1InspectorManagerClients } from './dataset/z1pruefer.mjs'
import { clients as f1Clients } from './dataset/f1.mjs'

export const clients = [
  ...basisClients,
  ...abschlussClients,
  ...inspectionClients,
  ...captureClients,
  ...releaseClients,
  ...profileLockClients,
  ...profileChainClients,
  ...profileMatrixClients,
  ...profileReiseClients,
  ...profileAnlegenClients,
  ...e2MandantenClients,
  ...e2ManagerClients,
  ...e2ZuletztClients,
  ...e2SchemaClients,
  ...e2LoeschenClients,
  ...e2PrueferClients,
  ...e2DemoClients,
  ...z1AssociateClients,
  ...z1InspectorManagerClients,
  ...f1Clients,
]

/** Mandantennamen nach Schluessel (fuer den Rauchtest). */
export const clientNames = Object.fromEntries(clients.map((client) => [client.key, client.name]))

/** Name des Mandanten mit Inhalt (Inhaltstests, Abzug-Metadaten). */
export const demoClientName = clientNames.klinikNord

export const E2_LOESCHEN = {
  schema: 'Schema Loeschen',
  freeCategory: 'LZ Frei',
  blockedCategory: 'LZ Blockiert',
  cancelCategory: 'LO Abbrechen',
  deleteCategory: 'LO Loeschen',
  cancelLinkCategory: 'LK Abbrechen',
  blockedLinkCategory: 'LK Blockiert',
  missingLinkCategory: 'LK 404',
  deleteLinkCategory: 'LK Loeschen',
  blockedTypeCategory: 'LT Blockiert Kategorie',
  freeType: 'LZ Frei Typ',
  blockedType: 'LZ Blockiert Typ',
  cancelType: 'LO Typ',
  cancelLinkType: 'LK Abbrechen Typ',
  blockedLinkType: 'LK Blockiert Typ',
  deleteLinkType: 'LK Loeschen Typ',
  cancelTypeDelete: 'LT Abbrechen',
  blockedTypeDelete: 'LT Blockiert',
  deleteType: 'LT Loeschen',
  blockedObject: 'LZ Blockiert Objekt',
  cancelObject: 'LO Abbrechen',
  deleteObject: 'LO Loeschen',
  blockedLinkObject: 'LK Blockiert Objekt',
  deleteLinkObject: 'LK Loeschen Objekt',
  linkedUnit: 'St\u00fcck',
  noContent: 'Loeschen Leer',
  content: 'Loeschen Inhalt',
  contentCategory: 'Loeschinhalt',
  contentOnlyCategoryCount: 1,
}

const type = (name) => ({ name, unit: E2_LOESCHEN.linkedUnit })
const group = (name, typeName, unit = null, withElement = true) => ({
  name,
  types: [{ name: typeName, importance: 5 }],
  unitsUnderTest: unit ? [{ name: unit, elements: withElement ? [{ type: typeName, defaultQuantity: 1 }] : [] }] : [],
})

const schemaCategories = [
  group(E2_LOESCHEN.freeCategory, E2_LOESCHEN.freeType),
  group(E2_LOESCHEN.blockedCategory, E2_LOESCHEN.blockedType, E2_LOESCHEN.blockedObject),
  group(E2_LOESCHEN.cancelCategory, E2_LOESCHEN.cancelType, E2_LOESCHEN.cancelObject),
  group(E2_LOESCHEN.deleteCategory, E2_LOESCHEN.cancelType, E2_LOESCHEN.deleteObject),
  group(E2_LOESCHEN.cancelLinkCategory, E2_LOESCHEN.cancelLinkType),
  group(E2_LOESCHEN.blockedLinkCategory, E2_LOESCHEN.blockedLinkType, E2_LOESCHEN.blockedLinkObject, false),
  group(E2_LOESCHEN.missingLinkCategory, E2_LOESCHEN.cancelLinkType),
  group(E2_LOESCHEN.deleteLinkCategory, E2_LOESCHEN.deleteLinkType, E2_LOESCHEN.deleteLinkObject, false),
  group(E2_LOESCHEN.blockedTypeCategory, E2_LOESCHEN.blockedTypeDelete),
]

export const clients = [
  { key: 'e2SchemaLoeschen', name: E2_LOESCHEN.schema, purpose: 'US-2.25 bis 2.28 Loeschabhaengigkeiten', managers: ['anna'], inspectors: [],
    structure: { categories: schemaCategories, checkElementTypes: [
      E2_LOESCHEN.freeType, E2_LOESCHEN.blockedType, E2_LOESCHEN.cancelType, E2_LOESCHEN.cancelLinkType,
      E2_LOESCHEN.blockedLinkType, E2_LOESCHEN.deleteLinkType, E2_LOESCHEN.cancelTypeDelete,
      E2_LOESCHEN.blockedTypeDelete, E2_LOESCHEN.deleteType,
    ].map(type), profiles: [] }, release: false, checks: [] },
  { key: 'e2LoeschenLeer', name: E2_LOESCHEN.noContent, purpose: 'US-2.29 leerer Mandant fuer lena', managers: ['lena'], inspectors: [], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
  { key: 'e2LoeschenInhalt', name: E2_LOESCHEN.content, purpose: 'US-2.29 genau eine Kategorie ohne weitere Inhalte', managers: ['anna'], inspectors: [],
    structure: { categories: [{ name: E2_LOESCHEN.contentCategory, types: [], unitsUnderTest: [] }], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
]

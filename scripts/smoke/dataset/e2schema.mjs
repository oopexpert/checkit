export const E2_SCHEMA = {
  empty: 'Schema Leer',
  categories: 'Kategorien Anlegen',
  categoryExisting: 'Vorhanden K',
  categoryUmlaut: '\u00c4hre & \u00d6l',
  types: 'Typen Anlegen',
  typeExisting: 'Vorhanden T',
  typeUnit: 'St\u00fcck',
  typeWindow: 'Fenster',
  typeWindowUnit: 'St\u00fcck',
  typeArea: 'Fl\u00e4che',
  objects: 'Objekte Anlegen',
  objectCategory: 'R\u00e4ume & \u00d6l',
  objectExisting: 'Vorhanden O',
  objectCreate: 'Raum',
  change: 'Schema Aendern',
  spellingCategory: 'kategorie schreibweise',
  sourceCategory: 'Kategorie Quelle',
  targetCategory: 'Kategorie Ziel',
  sourceUnit: 'Einheit Aendern',
  emptyUnit: 'Einheit Leeren',
  targetType: 'Typ Ziel',
  spellingUnit: 'objekt schreibweise',
  sourceObject: 'Objekt Quelle',
  targetObject: 'Objekt Ziel',
  detail: 'Schema Detail',
  assignCategory: 'Detail Zuordnen',
  weightCategory: 'Detail Gewichtung',
  singleTypeCategory: 'Detail Einzeltyp',
  typeA: 'Detail Typ A',
  typeB: 'Detail Typ B',
  typeC: 'Detail Typ C',
  unitCreate: 'Detail Anlegen',
  unitChange: 'Detail Menge',
  unitRemove: 'Detail Entfernen',
  unitError: 'Detail Fehler',
  defaultQuantity: 12,
}

const categories = (categoryName, units = []) => [{ name: categoryName, types: [], unitsUnderTest: units }]
const type = (name, unit) => unit === undefined ? { name } : { name, unit }
const manager = (key, name, purpose, structure) => ({ key, name, purpose, managers: ['anna'], inspectors: [], structure, release: false, checks: [] })

export const clients = [
  { key: 'e2SchemaLeer', name: E2_SCHEMA.empty, purpose: 'US-2.17/19/21 Leerzustaende', managers: ['anna'], inspectors: [], structure: { categories: [], checkElementTypes: [], profiles: [] }, release: false, checks: [] },
  manager('e2SchemaKategorien', 'Kategorien Anlegen', 'US-2.17 vorhandene Kategorie fuer Neuanlage und Duplikat', { categories: [{ name: E2_SCHEMA.categoryExisting, types: [], unitsUnderTest: [] }], checkElementTypes: [], profiles: [] }),
  manager('e2SchemaTypen', E2_SCHEMA.types, 'US-2.19 vorhandener Typ mit Einheit; neue Typen ohne/mit Einheit', { categories: [], checkElementTypes: [type(E2_SCHEMA.typeExisting, E2_SCHEMA.typeUnit)], profiles: [] }),
  manager('e2SchemaObjekte', E2_SCHEMA.objects, 'US-2.21 vorhandene Kategorie und Prüfobjekt', { categories: [{ name: E2_SCHEMA.objectCategory, types: [], unitsUnderTest: [{ name: E2_SCHEMA.objectExisting, elements: [] }] }], checkElementTypes: [], profiles: [] }),
  manager('e2SchemaAendern', E2_SCHEMA.change, 'US-2.18/20/22 Umbenennen und Einheiten', { categories: categories(E2_SCHEMA.spellingCategory).concat([
    { name: E2_SCHEMA.sourceCategory, types: [], unitsUnderTest: [] },
    { name: E2_SCHEMA.targetCategory, types: [], unitsUnderTest: [] },
    { name: 'Raum Aendern', types: [], unitsUnderTest: [{ name: E2_SCHEMA.spellingUnit, elements: [] }, { name: E2_SCHEMA.sourceObject, elements: [] }, { name: E2_SCHEMA.targetObject, elements: [] }] },
  ]), checkElementTypes: [type(E2_SCHEMA.sourceUnit, E2_SCHEMA.typeUnit), type(E2_SCHEMA.emptyUnit, E2_SCHEMA.typeUnit), type(E2_SCHEMA.targetType)], profiles: [] }),
  manager('e2SchemaDetail', E2_SCHEMA.detail, 'US-2.23/24 Zuordnung, Gewichtung und Standardmengen', {
    categories: [
      { name: E2_SCHEMA.assignCategory, types: [], unitsUnderTest: [] },
      { name: E2_SCHEMA.weightCategory, types: [{ name: E2_SCHEMA.typeB, importance: 5 }], unitsUnderTest: [] },
      { name: E2_SCHEMA.singleTypeCategory, types: [{ name: E2_SCHEMA.typeC, importance: 5 }], unitsUnderTest: [
        { name: E2_SCHEMA.unitCreate, elements: [] },
        { name: E2_SCHEMA.unitChange, elements: [{ type: E2_SCHEMA.typeC, defaultQuantity: E2_SCHEMA.defaultQuantity }] },
        { name: E2_SCHEMA.unitRemove, elements: [{ type: E2_SCHEMA.typeC, defaultQuantity: 2 }] },
        { name: E2_SCHEMA.unitError, elements: [] },
      ] },
    ],
    checkElementTypes: [type(E2_SCHEMA.typeA, E2_SCHEMA.typeUnit), type(E2_SCHEMA.typeB, E2_SCHEMA.typeUnit), type(E2_SCHEMA.typeC, E2_SCHEMA.typeUnit)], profiles: [],
  }),
]

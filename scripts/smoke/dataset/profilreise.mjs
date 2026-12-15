// Datenbasis fuer US-3.10 Reise (B16-B19): Erstanlage, verbrauchter Haken, Abnahme und lesende Reise.
// Alle vier Mandanten gehoeren ausschliesslich anna; Haken setzen und Abnahme veraendern eigene Daten.
export const PROFILE_REISE = {
  categorySanitary: 'Sanit\u00e4r',
  categoryHall: 'Flur',
  categoryOffice: 'B\u00fcro',
  unitOffice: 'B\u00fcro 1',
  unitWc1: 'WC 1',
  unitWc2: 'WC 2',
  unitWc3: 'WC 3',
  unitHall: 'Flur EG',
  typeClean: 'Sauberkeit',
  typeOdor: 'Geruch',
  typeWindow: 'Fenster',
  qualityVisible: 'sichtbar sauber',
  qualityOdorFree: 'geruchsfrei',
  profile: 'Standard',
  unitPiece: 'St\u00fcck',
  unitSquareMetre: 'm\u00b2',
  labelCellCleanVisible: 'Sanit\u00e4r, Sauberkeit, sichtbar sauber',
  labelCellOdorFree: 'Sanit\u00e4r, Geruch, geruchsfrei',
  labelCellHallVisible: 'Flur, Sauberkeit, sichtbar sauber',
  labelCategoryTypeClean: 'Sanit\u00e4r, Sauberkeit',
  labelCategoryTypeOdor: 'Sanit\u00e4r, Geruch',
  labelCategoryTypeHall: 'Flur, Sauberkeit',
  nameFirst: 'Profile Erstanlage',
  nameHooks: 'Profile Haken',
  nameAcceptance: 'Profile Abnahme',
  nameJourney: 'Profile Reise',
  importanceClean: 5,
  importanceOdor: 3,
  importanceWindow: 2,
  quantityWc1: 5,
}

const checkElementTypes = [
  { name: PROFILE_REISE.typeClean, unit: PROFILE_REISE.unitPiece },
  { name: PROFILE_REISE.typeOdor, unit: PROFILE_REISE.unitPiece },
]
const checkElementTypesWithWindow = [
  ...checkElementTypes,
  { name: PROFILE_REISE.typeWindow, unit: PROFILE_REISE.unitSquareMetre },
]
const sanitaryAndHallCategories = [
  { name: PROFILE_REISE.categorySanitary, types: [
    { name: PROFILE_REISE.typeClean, importance: PROFILE_REISE.importanceClean },
    { name: PROFILE_REISE.typeOdor, importance: PROFILE_REISE.importanceOdor },
  ], unitsUnderTest: [
    { name: PROFILE_REISE.unitWc1, elements: [{ type: PROFILE_REISE.typeClean, defaultQuantity: PROFILE_REISE.quantityWc1 }] },
    { name: PROFILE_REISE.unitWc2, elements: [] },
  ] },
  { name: PROFILE_REISE.categoryHall, types: [
    { name: PROFILE_REISE.typeClean, importance: PROFILE_REISE.importanceClean },
  ], unitsUnderTest: [{ name: PROFILE_REISE.unitHall, elements: [] }] },
]
const qualityElementTypes = [PROFILE_REISE.qualityVisible, PROFILE_REISE.qualityOdorFree]
const acceptanceCells = [
  { category: PROFILE_REISE.categorySanitary, checkElementType: PROFILE_REISE.typeClean, qualityElementType: PROFILE_REISE.qualityVisible },
  { category: PROFILE_REISE.categorySanitary, checkElementType: PROFILE_REISE.typeOdor, qualityElementType: PROFILE_REISE.qualityOdorFree },
  { category: PROFILE_REISE.categoryHall, checkElementType: PROFILE_REISE.typeClean, qualityElementType: PROFILE_REISE.qualityVisible },
]

export const clients = [
  { key: 'profileReiseErstanlage', name: PROFILE_REISE.nameFirst, purpose: 'US-3.10 Profil-Erstanlage (verbraucht Profil und Qualitaetsmerkmaltypen)',
    managers: ['anna'], inspectors: [], structure: {
      checkElementTypes: checkElementTypes.slice(0, 1),
      categories: [{ name: PROFILE_REISE.categorySanitary, types: [{ name: PROFILE_REISE.typeClean, importance: PROFILE_REISE.importanceClean }], unitsUnderTest: [] }],
      profiles: [],
    }, release: false, checks: [] },
  { key: 'profileReiseHaken', name: PROFILE_REISE.nameHooks, purpose: 'US-3.10 Haken setzen und Vorschau (verbraucht Profilzellen)',
    managers: ['anna'], inspectors: [], structure: {
      checkElementTypes: checkElementTypes.slice(0, 2), categories: sanitaryAndHallCategories,
      profiles: [{ name: PROFILE_REISE.profile, qualityElementTypes, cells: [], release: false }],
    }, release: false, checks: [] },
  { key: 'profileReiseAbnahme', name: PROFILE_REISE.nameAcceptance, purpose: 'US-3.10 Abnahmefall 5, 7, 10 (verbraucht WC 3, Fenster-Zuordnung und Zelle)',
    managers: ['anna'], inspectors: [], structure: {
      checkElementTypes: checkElementTypesWithWindow, categories: sanitaryAndHallCategories,
      profiles: [{ name: PROFILE_REISE.profile, qualityElementTypes, cells: acceptanceCells, release: false }],
    }, release: false, checks: [] },
  { key: 'profileReise', name: PROFILE_REISE.nameJourney, purpose: 'US-3.10 lesende Reise und idempotenter Tastaturhaken',
    managers: ['anna'], inspectors: [], structure: {
      checkElementTypes: checkElementTypesWithWindow, categories: [
        { name: PROFILE_REISE.categorySanitary, types: [
          { name: PROFILE_REISE.typeClean, importance: PROFILE_REISE.importanceClean },
          { name: PROFILE_REISE.typeOdor, importance: PROFILE_REISE.importanceOdor },
          { name: PROFILE_REISE.typeWindow, importance: PROFILE_REISE.importanceWindow },
        ], unitsUnderTest: [
          { name: PROFILE_REISE.unitWc1, elements: [{ type: PROFILE_REISE.typeClean, defaultQuantity: PROFILE_REISE.quantityWc1 }] },
          { name: PROFILE_REISE.unitWc2, elements: [] },
        ] },
        { name: PROFILE_REISE.categoryHall, types: [{ name: PROFILE_REISE.typeClean, importance: PROFILE_REISE.importanceClean }], unitsUnderTest: [{ name: PROFILE_REISE.unitHall, elements: [] }] },
        { name: PROFILE_REISE.categoryOffice, types: [], unitsUnderTest: [{ name: PROFILE_REISE.unitOffice, elements: [] }] },
      ],
      profiles: [{ name: PROFILE_REISE.profile, qualityElementTypes, cells: [
        ...acceptanceCells,
        { category: PROFILE_REISE.categorySanitary, checkElementType: PROFILE_REISE.typeWindow, qualityElementType: PROFILE_REISE.qualityOdorFree },
      ], release: false }],
    }, release: false, checks: [] },
]

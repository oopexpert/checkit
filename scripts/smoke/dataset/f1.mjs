// Datenbasis fuer US-F1.2 (Ebene) und US-F1.3 (Standardmenge nachfuehren). Je Interaktion EIN eigenes benanntes Objekt,
// je Reise eigene Mandanten. Schema-Namen stehen in schema.mjs (levelTypes, levelUnit, ...). Alle Mandanten: Managerin anna;
// Pruefer ben nur dort, wo eine Pruefung vorbereitet ist (noch nicht begonnen: keine Eintraege).
import { DEFAULT_LEVEL, category, levelProfile, levelQuality, levelTypes, levelUnit } from './schema.mjs'

const unit = 'St\u00fcck'
const lastId = (nr) => `f1200000-0000-4000-8000-${String(nr).padStart(12, '0')}`

export const F1_EBENE = {
  // US-F1.2 Pruefung (ben): Pruefobjekt WC mit vier Zuordnungen auf Ebene 1, 3, 3, 9 und gegenlaeufigen Gewichtungen.
  order: { key: 'f1EbeneReihenfolge', name: 'Ebene Reihenfolge', checkKey: 'reihenfolge', checkId: lastId(1), category, unit: levelUnit },
  // US-F1.2 Pflege (anna): zwei Kategorien, je Interaktion ein eigener Typ.
  care: {
    key: 'f1EbenePflege', name: 'Ebene Pflege',
    createCategory: 'Ebene Anlegen', createType: 'Anlegen Typ', createErrorType: 'Anlegen Fehler Typ',
    changeCategory: 'Ebene Aendern', changeType: 'Aendern Typ', changeImportance: 7, changeLevel: DEFAULT_LEVEL,
    errorType: 'Fehler Typ', errorImportance: 4, errorLevel: 6,
    layoutType: 'Layout Typ', layoutImportance: 3, layoutLevel: 8,
    unit,
  },
}

export const F1_STANDARDMENGE = {
  // US-F1.3 Basis: ein Pruefobjekt mit drei Items: Zuordnung ohne check_element-Zeile, Zeile ohne Standardmenge, Zeile mit Standardmenge.
  basis: {
    key: 'f1StandardmengeBasis', name: 'Standardmenge Basis', category, unit: 'WC Menge',
    typeWithoutRow: 'Menge Ohne Zeile', typeWithoutQuantity: 'Menge Ohne Menge', typeWithQuantity: 'Menge Mit Menge', presetQuantity: 4,
    profile: 'Standardmenge', quality: levelQuality, checkKey: 'erste', checkId: lastId(2),
  },
  // US-F1.3 Manager entfernt die vom Pruefer angelegte Zeile: eigenes Pruefobjekt mit Zuordnung ohne Zeile.
  remove: {
    key: 'f1StandardmengeEntfernen', name: 'Standardmenge Entfernen', category, unit: 'WC Entfernen', type: 'Entfernen Typ',
    profile: 'Standardmenge', quality: levelQuality, checkKey: 'entfernen', checkId: lastId(3),
  },
  // US-F1.3 Zuordnung mit nur automatisch angelegter Zeile entfernen (nach Entfernen der Profilzelle): eigenes Pruefobjekt und eigene Zuordnung.
  assignment: {
    key: 'f1StandardmengeZuordnung', name: 'Standardmenge Zuordnung', category, unit: 'WC Zuordnung', type: 'Zuordnung Typ',
    profile: 'Standardmenge', quality: levelQuality, checkKey: 'zuordnung', checkId: lastId(4),
  },
}

const releasedProfile = (name, quality, cells) => ({ name, qualityElementTypes: [quality], cells, release: true })
const openCheck = (key, id, purpose, missing) => ({ key, id, purpose, profile: undefined, entries: [], complete: false, expect: { state: 'OPEN', missing } })

const order = F1_EBENE.order
const care = F1_EBENE.care
const basis = F1_STANDARDMENGE.basis
const remove = F1_STANDARDMENGE.remove
const assignment = F1_STANDARDMENGE.assignment

const clientOf = (data, purpose, structure, checks, inspectors) => ({
  key: data.key, name: data.name, purpose, managers: ['anna'], inspectors, structure, release: false, checks, expectedChecks: inspectors.length ? { ben: checks.length } : undefined,
})

export const clients = [
  clientOf(order, 'US-F1.2 Reihenfolge in der Pruefung nach Ebene (ben, noch nicht begonnene Pruefung)', {
    checkElementTypes: levelTypes.map(({ name, unit: typeUnit }) => ({ name, unit: typeUnit })),
    categories: [{
      name: order.category,
      types: levelTypes.map(({ name, importance, level }) => ({ name, importance, level })),
      unitsUnderTest: [{ name: order.unit, elements: levelTypes.map(({ name }, index) => ({ type: name, defaultQuantity: index === 0 ? null : index })) }],
    }],
    profiles: [releasedProfile(levelProfile, levelQuality, levelTypes.map(({ name }) => ({ category: order.category, checkElementType: name, qualityElementType: levelQuality })))],
  }, [{ ...openCheck(order.checkKey, order.checkId, 'US-F1.2 Reihenfolge: Pruefung noch nicht begonnen', levelTypes.length), profile: levelProfile }], ['ben']),

  clientOf(care, 'US-F1.2 Pflege der Ebene: Anlegen (5 vorbelegt), Aendern, Fehlerpfad 11, 320 px', {
    checkElementTypes: [
      { name: care.createType, unit }, { name: care.createErrorType, unit }, { name: care.changeType, unit },
      { name: care.errorType, unit }, { name: care.layoutType, unit },
    ],
    categories: [
      { name: care.createCategory, types: [], unitsUnderTest: [] },
      { name: care.changeCategory, unitsUnderTest: [], types: [
        { name: care.changeType, importance: care.changeImportance, level: care.changeLevel },
        { name: care.errorType, importance: care.errorImportance, level: care.errorLevel },
        { name: care.layoutType, importance: care.layoutImportance, level: care.layoutLevel },
      ] },
    ],
    profiles: [],
  }, [], []),

  clientOf(basis, 'US-F1.3 Standardmenge nachfuehren (Basis): Item ohne Zeile, Zeile ohne Menge, Zeile mit Menge', {
    checkElementTypes: [basis.typeWithoutRow, basis.typeWithoutQuantity, basis.typeWithQuantity].map((name) => ({ name, unit })),
    categories: [{
      name: basis.category,
      types: [basis.typeWithoutRow, basis.typeWithoutQuantity, basis.typeWithQuantity].map((name) => ({ name, importance: 5 })),
      unitsUnderTest: [{ name: basis.unit, elements: [
        { type: basis.typeWithoutQuantity, defaultQuantity: null },
        { type: basis.typeWithQuantity, defaultQuantity: basis.presetQuantity },
      ] }],
    }],
    profiles: [releasedProfile(basis.profile, basis.quality, [basis.typeWithoutRow, basis.typeWithoutQuantity, basis.typeWithQuantity]
      .map((name) => ({ category: basis.category, checkElementType: name, qualityElementType: basis.quality })))],
  }, [{ ...openCheck(basis.checkKey, basis.checkId, 'US-F1.3 Basis: noch nicht begonnene Pruefung mit drei Items', 3), profile: basis.profile }], ['ben']),

  clientOf(remove, 'US-F1.3 Manager entfernt die vom Pruefer angelegte Zeile', {
    checkElementTypes: [{ name: remove.type, unit }],
    categories: [{ name: remove.category, types: [{ name: remove.type, importance: 5 }], unitsUnderTest: [{ name: remove.unit, elements: [] }] }],
    profiles: [releasedProfile(remove.profile, remove.quality, [{ category: remove.category, checkElementType: remove.type, qualityElementType: remove.quality }])],
  }, [{ ...openCheck(remove.checkKey, remove.checkId, 'US-F1.3 Entfernen: noch nicht begonnene Pruefung', 1), profile: remove.profile }], ['ben']),

  clientOf(assignment, 'US-F1.3 Zuordnung mit nur automatisch angelegter Zeile entfernen', {
    checkElementTypes: [{ name: assignment.type, unit }],
    categories: [{ name: assignment.category, types: [{ name: assignment.type, importance: 5 }], unitsUnderTest: [{ name: assignment.unit, elements: [] }] }],
    profiles: [releasedProfile(assignment.profile, assignment.quality, [{ category: assignment.category, checkElementType: assignment.type, qualityElementType: assignment.quality }])],
  }, [{ ...openCheck(assignment.checkKey, assignment.checkId, 'US-F1.3 Zuordnung: noch nicht begonnene Pruefung', 1), profile: assignment.profile }], ['ben']),
]

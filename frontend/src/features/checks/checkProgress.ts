import type { CheckStructure, CheckStructureItem, CheckStructureUnit } from '../../api/checks';

export interface CheckPosition {
  unit: CheckStructureUnit;
  item: CheckStructureItem;
}

export function isRatingDone(state: string): boolean {
  return state === 'RATED' || state === 'REASONED' || state === 'QUANTITY_ZERO';
}

export function flattenCheckItems(structure: CheckStructure): CheckPosition[] {
  return structure.units.flatMap((unit) => unit.items.map((item) => ({ unit, item })));
}

export function findFirstMissingItem(structure: CheckStructure): CheckPosition | undefined {
  return flattenCheckItems(structure).find(({ item }) => item.ratings.some((rating) => rating.state === 'MISSING'));
}

export function findNextMissingItem(structure: CheckStructure, unitName: string, itemName: string): CheckPosition | undefined {
  const positions = flattenCheckItems(structure);
  const currentIndex = positions.findIndex(({ unit, item }) => unit.name === unitName && item.checkElementType === itemName);
  const startIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % positions.length;
  for (let offset = 0; offset < positions.length; offset += 1) {
    const position = positions[(startIndex + offset) % positions.length];
    if (position.item.ratings.some((rating) => rating.state === 'MISSING')) return position;
  }
  return undefined;
}

export function countDoneRatings(item: CheckStructureItem): number {
  return item.ratings.filter((rating) => isRatingDone(rating.state)).length;
}

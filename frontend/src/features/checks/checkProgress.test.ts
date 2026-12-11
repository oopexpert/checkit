import { describe, expect, it } from 'vitest';
import type { CheckStructure } from '../../api/checks';
import { countDoneRatings, findFirstMissingItem, findNextMissingItem } from './checkProgress';

const structure: CheckStructure = {
  check: 'internal', profile: 'Standard', releaseNumber: 1, createdAt: '', state: 'OPEN',
  summary: { total: 4, rated: 2, recorded: 2, missing: 2, reasonedItems: 1, zeroQuantityItems: 1, missingRatings: [] }, counts: { units: 2, items: 2, ratings: 4 },
  units: [
    { name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: '', defaultQuantity: 1, quantity: null, reason: null, ratings: [
      { qualityElementType: 'bestückt', value: null, state: 'MISSING' },
      { qualityElementType: 'geleert', value: null, state: 'REASONED' },
    ] }] },
    { name: 'Flur EG', category: 'Flur', items: [{ checkElementType: 'Boden', unit: '', defaultQuantity: 1, quantity: 0, reason: null, ratings: [
      { qualityElementType: 'sichtbar sauber', value: null, state: 'QUANTITY_ZERO' },
      { qualityElementType: 'frei', value: null, state: 'MISSING' },
    ] }] },
  ],
};

describe('check progress navigation', () => {
  it('counts rated, reasoned and zero quantity as done, but returns only missing entries', () => {
    expect(countDoneRatings(structure.units[0].items[0])).toBe(1);
    expect(findFirstMissingItem(structure)?.item.checkElementType).toBe('Mülleimer');
  });

  it('searches after the current item, wraps at the end and returns none when everything is done', () => {
    expect(findNextMissingItem(structure, 'WC 2', 'Mülleimer')?.unit.name).toBe('Flur EG');
    expect(findNextMissingItem(structure, 'Flur EG', 'Boden')?.unit.name).toBe('WC 2');
    const done = { ...structure, units: structure.units.map((unit) => ({ ...unit, items: unit.items.map((item) => ({ ...item, ratings: item.ratings.map((rating) => ({ ...rating, state: 'REASONED' })) })) })) };
    expect(findNextMissingItem(done, 'WC 2', 'Mülleimer')).toBeUndefined();
  });
});

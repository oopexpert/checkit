import { describe, expect, it } from 'vitest';
import { formatQuantity, parseQuantityInput } from './quantity';

describe('Mengenformat', () => {
  it.each([
    ['12', { kind: 'value', value: 12 }],
    [' 12,125 ', { kind: 'value', value: 12.125 }],
    ['0,000001', { kind: 'value', value: 0.000001 }],
    ['1000000', { kind: 'value', value: 1_000_000 }],
    ['', { kind: 'empty' }],
    ['  ', { kind: 'empty' }],
    ['12.5', { kind: 'invalid' }],
    ['1.000', { kind: 'invalid' }],
    ['1,1234567', { kind: 'invalid' }],
    ['1 2', { kind: 'invalid' }],
    ['-3', { kind: 'invalid' }],
    ['1e2', { kind: 'invalid' }],
    ['0', { kind: 'zero' }],
    ['0,0', { kind: 'zero' }],
    ['1000000,1', { kind: 'out-of-range' }],
  ])('parst %s', (input, expected) => {
    expect(parseQuantityInput(input)).toEqual(expected);
  });

  it.each([
    [12, '12'], [12.5, '12,5'], [12.125, '12,125'], [0.000001, '0,000001'], [1_000_000, '1000000'],
  ])('formatiert %s ohne Gruppierung oder überflüssige Nullen', (value, expected) => {
    expect(formatQuantity(value)).toBe(expected);
  });

  it('serialisiert die erlaubten Dezimalwerte ohne Exponent', () => {
    for (const value of [0.000001, 12.125, 1_000_000, 12]) {
      expect(JSON.stringify({ defaultQuantity: value })).not.toMatch(/[eE][+-]?\d/u);
    }
    expect(JSON.stringify({ defaultQuantity: 0.000001 })).toBe('{"defaultQuantity":0.000001}');
  });
});

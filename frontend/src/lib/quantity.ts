export type QuantityInputResult =
  | { kind: 'empty' }
  | { kind: 'invalid' }
  | { kind: 'zero' }
  | { kind: 'out-of-range' }
  | { kind: 'value'; value: number };

const MAX_QUANTITY = 1_000_000;

export function parseQuantityInput(input: string): QuantityInputResult {
  const value = input.trim();
  if (!value) return { kind: 'empty' };
  if (!/^\d+(,\d{1,6})?$/u.test(value)) return { kind: 'invalid' };

  const numericValue = Number(value.replace(',', '.'));
  if (numericValue === 0) return { kind: 'zero' };
  if (numericValue > MAX_QUANTITY) return { kind: 'out-of-range' };
  return { kind: 'value', value: numericValue };
}

export function formatQuantity(value: number): string {
  return String(value).replace('.', ',');
}

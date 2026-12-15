import { describe, expect, it } from 'vitest';
import { registry } from './registry';
import { registryTestGroups } from './registryTestUtils';

describe('Sandbox registry test coverage', () => {
  it('assigns every registry entry to exactly one scenario test group', () => {
    const assigned = registryTestGroups.flat();
    expect(assigned).toHaveLength(registry.length);
    expect(new Set(assigned).size).toBe(assigned.length);
    expect([...assigned].sort()).toEqual(registry.map(({ id }) => id).sort());
  });
});

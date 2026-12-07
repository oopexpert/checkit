import { ApiError } from '../api/client';
import type { CategorySummary } from '../api/categories';

export class FakeCategoryBackend {
  private categories: CategorySummary[];
  private failures: { list?: number; create?: number } = {};
  delayMs = 0;

  constructor(names: string[] = []) {
    this.categories = names.map((name, version) => ({ name, version }));
  }

  setFailures(failures: { list?: number; create?: number }): void { this.failures = { ...failures }; }
  replace(names: string[]): void { this.categories = names.map((name, version) => ({ name, version })); }

  async list(client: string) {
    await this.wait();
    if (this.failures.list) throw new ApiError(this.failures.list, this.failures.list === 404 ? 'CLIENT_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    return { client: { name: client }, categories: [...this.categories].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' })) };
  }

  async create(_client: string, input: string): Promise<CategorySummary> {
    await this.wait();
    if (this.failures.create) throw new ApiError(this.failures.create, 'SERVICE_UNAVAILABLE');
    const name = input.trim().normalize('NFC');
    const fail = (code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'sandbox-request'); };
    if (!name || [...name].every((character) => /\s/u.test(character) || /\p{Z}/u.test(character))) fail('NAME_REQUIRED');
    if ([...name].length > 100) fail('NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('NAME_INVALID');
    if (['new', '.', '..'].includes(name.toLowerCase())) fail('NAME_RESERVED');
    const key = (value: string) => value.trim().normalize('NFC').toLowerCase();
    if (this.categories.some((category) => key(category.name) === key(name))) {
      throw new ApiError(409, 'CATEGORY_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    }
    const result = { name, version: 0 };
    this.categories = [...this.categories, result];
    return result;
  }

  private wait(): Promise<void> { return new Promise((resolve) => setTimeout(resolve, this.delayMs)); }
}

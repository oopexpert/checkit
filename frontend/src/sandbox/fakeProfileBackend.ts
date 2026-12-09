import { ApiError } from '../api/client';
import type { ProfileSummary } from '../api/profiles';

export class FakeProfileBackend {
  private profiles: ProfileSummary[] = [];
  private failure?: { list?: number; create?: number };
  private duplicateOnCreate = false;
  delayMs = 0;

  replace(names: string[]): void { this.profiles = names.map((name, version) => ({ name, version })); }
  setFailures(failure: { list?: number; create?: number }): void { this.failure = { ...failure }; }
  setDuplicateOnCreate(value: boolean): void { this.duplicateOnCreate = value; }

  async list(client: string) {
    await this.wait();
    if (this.failure?.list) throw this.error(this.failure.list);
    return { client: { name: client }, profiles: [...this.profiles] };
  }

  async create(_client: string, input: string): Promise<ProfileSummary> {
    await this.wait();
    if (this.failure?.create) throw this.error(this.failure.create);
    const name = input.trim().normalize('NFC');
    const fail = (code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'sandbox-request'); };
    if (!name || [...name].every((character) => /\s/u.test(character) || /\p{Z}/u.test(character))) fail('NAME_REQUIRED');
    if ([...name].length > 100) fail('NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('NAME_INVALID');
    if (['new', '.', '..'].includes(name.toLowerCase())) fail('NAME_RESERVED');
    const key = (value: string) => value.trim().normalize('NFC').toLowerCase();
    if (this.duplicateOnCreate || this.profiles.some((item) => key(item.name) === key(name))) {
      throw new ApiError(409, 'PROFILE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    }
    const result = { name, version: 0 };
    this.profiles = [...this.profiles, result];
    return result;
  }

  private error(status: number): ApiError {
    return new ApiError(status, status === 404 ? 'CLIENT_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
  }
  private wait(): Promise<void> { return new Promise((resolve) => setTimeout(resolve, this.delayMs)); }
}

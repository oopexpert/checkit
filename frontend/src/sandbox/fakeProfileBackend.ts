import { ApiError } from '../api/client';
import type { ProfileSummary } from '../api/profiles';

export class FakeProfileBackend {
  private profiles: ProfileSummary[] = [];
  private failure?: { list?: number; create?: number; get?: number; rename?: number };
  private duplicateOnCreate = false;
  private duplicateOnRename = false;
  private staleOnRename = false;
  delayMs = 0;

  replace(names: string[]): void { this.profiles = names.map((name, version) => ({ name, version })); }
  setFailures(failure: { list?: number; create?: number; get?: number; rename?: number }): void { this.failure = { ...failure }; }
  setDuplicateOnCreate(value: boolean): void { this.duplicateOnCreate = value; }
  setDuplicateOnRename(value: boolean): void { this.duplicateOnRename = value; }
  changeBetweenRenameRequests(): void { this.staleOnRename = true; }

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

  async get(_client: string, profile: string): Promise<ProfileSummary> {
    await this.wait();
    if (this.failure?.get) throw this.error(this.failure.get, 'PROFILE_NOT_FOUND');
    const found = this.profiles.find((item) => this.key(item.name) === this.key(profile));
    if (!found) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    return { ...found };
  }

  async rename(_client: string, profile: string, input: string, version: number): Promise<ProfileSummary> {
    await this.wait();
    if (this.failure?.rename) throw this.error(this.failure.rename, 'PROFILE_NOT_FOUND');
    const index = this.profiles.findIndex((item) => this.key(item.name) === this.key(profile));
    if (index < 0) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    const current = this.profiles[index];
    if (this.staleOnRename) {
      this.staleOnRename = false;
      this.profiles[index] = { ...current, version: current.version + 1 };
    }
    const latest = this.profiles[index];
    if (latest.version !== version) throw new ApiError(409, 'VERSION_CONFLICT');
    const name = input.trim().normalize('NFC');
    const fail = (code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'sandbox-request'); };
    if (!name || [...name].every((character) => /\s/u.test(character) || /\p{Z}/u.test(character))) fail('NAME_REQUIRED');
    if ([...name].length > 100) fail('NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('NAME_INVALID');
    if (['new', '.', '..'].includes(name.toLowerCase())) fail('NAME_RESERVED');
    if (this.duplicateOnRename || this.profiles.some((item) => item !== latest && this.key(item.name) === this.key(name))) {
      throw new ApiError(409, 'PROFILE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    }
    const updated = { name, version: latest.version + (latest.name === name ? 0 : 1) };
    this.profiles[index] = updated;
    return { ...updated };
  }

  private key(value: string): string { return value.trim().normalize('NFC').toLowerCase(); }

  private error(status: number, notFoundCode = 'CLIENT_NOT_FOUND'): ApiError {
    return new ApiError(status, status === 404 ? notFoundCode : 'SERVICE_UNAVAILABLE');
  }
  private wait(): Promise<void> { return new Promise((resolve) => setTimeout(resolve, this.delayMs)); }
}

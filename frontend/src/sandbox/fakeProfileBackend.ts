import { ApiError } from '../api/client';
import type { ProfileSummary } from '../api/profiles';
import type { QualityElementTypeSummary } from '../api/qualityElementTypes';
import type { QualityElementMatrix } from '../api/qualityElements';
import type { RequiredRatings } from '../api/requiredRatings';
import type { CurrentProfileRelease, ProfileRelease } from '../api/profileReleases';

export class FakeProfileBackend {
  private profiles: ProfileSummary[] = [];
  private failure?: { list?: number; create?: number; get?: number; rename?: number; delete?: number };
  private duplicateOnCreate = false;
  private duplicateOnRename = false;
  private staleOnRename = false;
  private qualityTypes: QualityElementTypeSummary[] = [];
  private qualityFailure?: { list?: number; create?: number; get?: number; rename?: number; delete?: number };
  private duplicateQualityType = false;
  private duplicateQualityRename = false;
  private staleQualityRename = false;
  private matrix: QualityElementMatrix = { profile: { name: 'Standard' }, qualityElementTypes: [], categories: [] };
  private matrixFailure?: number;
  private requiredRatings: RequiredRatings = { profile: { name: 'Standard' }, total: 0, groups: [], uncoveredUnitsUnderTest: [] };
  private requiredRatingsFailure?: { status: number; code: string };
  private elementFailure?: { status: number; code: string; field?: string; fieldCode?: string };
  private releases = new Map<string, ProfileRelease>();
  private releaseFailure?: { status: number; code: string };
  private releaseChanges = new Map<string, { schemaChanged: boolean; profileChanged: boolean; changeToken: string }>();
  private draftChangedOnce = false;
  private releaseDuringNextDelete = false;
  releaseRequests = 0;
  elementDelayMs = 0;
  requiredRatingsDelayMs = 0;
  delayMs = 0;

  replace(names: string[]): void {
    this.profiles = names.map((name, version) => ({ name, version,
      currentReleaseNumber: this.releases.get(this.key(name))?.releaseNumber ?? null }));
  }
  setFailures(failure: { list?: number; create?: number; get?: number; rename?: number; delete?: number }): void { this.failure = { ...failure }; }
  setDuplicateOnCreate(value: boolean): void { this.duplicateOnCreate = value; }
  setDuplicateOnRename(value: boolean): void { this.duplicateOnRename = value; }
  changeBetweenRenameRequests(): void { this.staleOnRename = true; }
  replaceQualityTypes(names: string[]): void { this.qualityTypes = names.map((name) => ({ name, version: 0 })); }
  setQualityFailures(failure: { list?: number; create?: number; get?: number; rename?: number; delete?: number }): void { this.qualityFailure = { ...failure }; }
  setDuplicateQualityType(value: boolean): void { this.duplicateQualityType = value; }
  setDuplicateQualityRename(value: boolean): void { this.duplicateQualityRename = value; }
  changeQualityTypeBetweenRenameRequests(): void { this.staleQualityRename = true; }
  replaceMatrix(categories: QualityElementMatrix['categories']): void {
    this.matrix = { profile: { name: 'Standard' }, qualityElementTypes: this.qualityTypes.map(({ name }) => name), categories: structuredClone(categories) };
  }
  setMatrixFailure(status?: number): void { this.matrixFailure = status; }
  replaceRequiredRatings(data: RequiredRatings): void { this.requiredRatings = structuredClone(data); }
  setRequiredRatingsFailure(failure?: { status: number; code: string }): void { this.requiredRatingsFailure = failure; }
  setElementFailure(failure?: { status: number; code: string; field?: string; fieldCode?: string }): void { this.elementFailure = failure; }
  setReleaseFailure(failure?: { status: number; code: string }): void { this.releaseFailure = failure; }
  setReleaseChanges(profile: string, schemaChanged: boolean, profileChanged: boolean): void {
    this.releaseChanges.set(this.key(profile), { schemaChanged, profileChanged, changeToken: `token-${this.key(profile)}-${schemaChanged}-${profileChanged}` });
  }
  changeDraftBeforeNextRelease(): void { this.draftChangedOnce = true; }
  /** Simuliert: Das Profil wird (in einem anderen Fenster) freigegeben, bevor das Loeschen den Server erreicht. */
  releaseDuringNextDeleteRequest(): void { this.releaseDuringNextDelete = true; }
  setCurrentRelease(profile: string, value: ProfileRelease): void {
    const key = this.key(profile);
    this.releases.set(key, value);
    this.profiles = this.profiles.map((item) => this.key(item.name) === key
      ? { ...item, currentReleaseNumber: value.releaseNumber } : item);
  }

  async currentRelease(_client: string, profile: string): Promise<CurrentProfileRelease> {
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    const value = this.releases.get(this.key(profile));
    const changes = this.releaseChanges.get(this.key(profile)) ?? { schemaChanged: !value, profileChanged: !value, changeToken: `token-${this.key(profile)}-initial` };
    return { currentRelease: value ? { ...value } : null, schemaChanged: changes.schemaChanged,
      profileChanged: changes.profileChanged, changeToken: changes.schemaChanged || changes.profileChanged ? changes.changeToken : null };
  }

  async releaseProfile(_client: string, profile: string, changeToken: string): Promise<ProfileRelease> {
    this.releaseRequests++;
    if (this.releaseFailure) throw new ApiError(this.releaseFailure.status, this.releaseFailure.code);
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    if (this.draftChangedOnce) {
      this.draftChangedOnce = false;
      const current = this.releaseChanges.get(this.key(profile)) ?? { schemaChanged: true, profileChanged: true, changeToken: 'changed-token' };
      this.releaseChanges.set(this.key(profile), { ...current, schemaChanged: false, profileChanged: true, changeToken: `${current.changeToken}-updated` });
      throw new ApiError(409, 'DRAFT_CHANGED');
    }
    const changes = (await this.currentRelease(_client, profile));
    if (!changes.schemaChanged && !changes.profileChanged) throw new ApiError(409, 'NOTHING_TO_RELEASE');
    if (!changeToken || !changes.changeToken) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'changeToken', code: 'CHANGE_TOKEN_REQUIRED' }]);
    if (changeToken !== changes.changeToken) throw new ApiError(409, 'DRAFT_CHANGED');
    const current = this.releases.get(this.key(profile));
    const created = { releaseNumber: (current?.releaseNumber ?? 0) + 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' };
    this.releases.set(this.key(profile), created);
    this.releaseChanges.set(this.key(profile), { schemaChanged: false, profileChanged: false, changeToken: '' });
    this.profiles = this.profiles.map((item) => this.key(item.name) === this.key(profile)
      ? { ...item, currentReleaseNumber: created.releaseNumber } : item);
    return { ...created };
  }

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
    const result = { name, version: 0, currentReleaseNumber: null };
    this.profiles = [...this.profiles, result];
    return result;
  }

  async get(_client: string, profile: string): Promise<ProfileSummary> {
    await this.wait();
    if (this.failure?.get) throw this.error(this.failure.get, 'PROFILE_NOT_FOUND');
    const found = this.profiles.find((item) => this.key(item.name) === this.key(profile));
    if (!found) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    return { name: found.name, version: found.version };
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
    const updated = { name, version: latest.version + (latest.name === name ? 0 : 1), currentReleaseNumber: latest.currentReleaseNumber ?? null };
    const release = this.releases.get(this.key(profile));
    if (release) {
      this.releases.delete(this.key(profile));
      this.releases.set(this.key(name), release);
    }
    this.profiles[index] = updated;
    return { name: updated.name, version: updated.version };
  }

  async delete(_client: string, profile: string): Promise<void> {
    await this.wait();
    if (this.failure?.delete === 404) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    if (this.failure?.delete) throw this.error(this.failure.delete);
    const index = this.profiles.findIndex((item) => this.key(item.name) === this.key(profile));
    if (index < 0) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    if (this.releaseDuringNextDelete) {
      this.releaseDuringNextDelete = false;
      this.releases.set(this.key(profile), { releaseNumber: 1, releasedAt: '2026-12-10T12:00:00Z', releasedBy: 'anna' });
    }
    if (this.releases.has(this.key(profile))) throw new ApiError(409, 'PROFILE_RELEASED');
    this.profiles = this.profiles.filter((_, current) => current !== index);
    this.qualityTypes = [];
    this.matrix = { profile: { name: profile }, qualityElementTypes: [], categories: [] };
  }

  async listQualityTypes(_client: string, profile: string) {
    await this.wait();
    if (this.qualityFailure?.list) throw this.error(this.qualityFailure.list, 'PROFILE_NOT_FOUND');
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    return { profile: { name: profile }, qualityElementTypes: [...this.qualityTypes] };
  }

  async createQualityType(_client: string, profile: string, input: string): Promise<QualityElementTypeSummary> {
    await this.wait();
    if (this.qualityFailure?.create) throw this.error(this.qualityFailure.create, 'PROFILE_NOT_FOUND');
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    const name = input.trim().normalize('NFC');
    const fail = (code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code, ...(code === 'NAME_TOO_LONG' ? { params: { max: 100 } } : {}) }], 'sandbox-request'); };
    if (!name || [...name].every((character) => /\s/u.test(character) || /\p{Z}/u.test(character))) fail('NAME_REQUIRED');
    if ([...name].length > 100) fail('NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('NAME_INVALID');
    if (this.duplicateQualityType || this.qualityTypes.some((item) => this.key(item.name) === this.key(name))) {
      throw new ApiError(409, 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    }
    const result = { name, version: 0 };
    this.qualityTypes = [...this.qualityTypes, result];
    return result;
  }

  async getQualityType(_client: string, profile: string, type: string): Promise<QualityElementTypeSummary> {
    await this.wait();
    if (this.qualityFailure?.get) throw this.error(this.qualityFailure.get, 'QUALITY_ELEMENT_TYPE_NOT_FOUND');
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    const found = this.qualityTypes.find((item) => this.key(item.name) === this.key(type));
    if (!found) throw new ApiError(404, 'QUALITY_ELEMENT_TYPE_NOT_FOUND');
    return { ...found };
  }

  async renameQualityType(_client: string, profile: string, type: string, input: string, version: number): Promise<QualityElementTypeSummary> {
    await this.wait();
    if (this.qualityFailure?.rename) throw this.error(this.qualityFailure.rename, 'QUALITY_ELEMENT_TYPE_NOT_FOUND');
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    const index = this.qualityTypes.findIndex((item) => this.key(item.name) === this.key(type));
    if (index < 0) throw new ApiError(404, 'QUALITY_ELEMENT_TYPE_NOT_FOUND');
    const current = this.qualityTypes[index];
    if (this.staleQualityRename) { this.staleQualityRename = false; this.qualityTypes[index] = { ...current, version: current.version + 1 }; }
    const latest = this.qualityTypes[index];
    if (latest.version !== version) throw new ApiError(409, 'VERSION_CONFLICT');
    const name = input.trim().normalize('NFC');
    const key = this.key;
    if (this.duplicateQualityRename || this.qualityTypes.some((item) => item !== latest && key(item.name) === key(name))) {
      throw new ApiError(409, 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    }
    const updated = { name, version: latest.version + (latest.name === name ? 0 : 1) };
    this.qualityTypes[index] = updated;
    return { ...updated };
  }

  async deleteQualityType(_client: string, profile: string, type: string): Promise<void> {
    await this.wait();
    if (this.qualityFailure?.delete) throw this.error(this.qualityFailure.delete, 'QUALITY_ELEMENT_TYPE_NOT_FOUND');
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    const index = this.qualityTypes.findIndex((item) => this.key(item.name) === this.key(type));
    if (index < 0) throw new ApiError(404, 'QUALITY_ELEMENT_TYPE_NOT_FOUND');
    const references = this.matrix.categories.flatMap((category) => category.rows
      .filter((row) => row.selected.includes(this.qualityTypes[index].name))
      .map((row) => ({ kind: 'QUALITY_ELEMENT', name: `${category.name} / ${row.checkElementType}` })));
    if (references.length) throw new ApiError(409, 'QUALITY_ELEMENT_TYPE_IN_USE', [], 'sandbox-request', { total: references.length, references });
    this.qualityTypes = this.qualityTypes.filter((_, current) => current !== index);
  }

  async listQualityElements(_client: string, profile: string): Promise<QualityElementMatrix> {
    await this.wait();
    if (this.matrixFailure) throw this.error(this.matrixFailure, 'PROFILE_NOT_FOUND');
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    return structuredClone({ ...this.matrix, profile: { name: profile }, qualityElementTypes: this.qualityTypes.map(({ name }) => name) });
  }

  async listRequiredRatings(_client: string, profile: string): Promise<RequiredRatings> {
    if (this.requiredRatingsDelayMs) await new Promise((resolve) => setTimeout(resolve, this.requiredRatingsDelayMs));
    if (this.requiredRatingsFailure) throw new ApiError(this.requiredRatingsFailure.status, this.requiredRatingsFailure.code);
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    return structuredClone({ ...this.requiredRatings, profile: { name: profile } });
  }

  async setQualityElement(_client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<void> {
    await this.waitElement();
    this.throwElementFailure();
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    if (!this.qualityTypes.some((item) => item.name === qualityElementType)) throw this.validation('qualityElementType', 'QUALITY_ELEMENT_TYPE_UNKNOWN');
    const categoryEntry = this.matrix.categories.find((item) => item.name === category);
    const row = categoryEntry?.rows.find((item) => item.checkElementType === checkElementType);
    if (!row) throw this.validation('checkElementType', 'CATEGORY_TYPE_UNKNOWN');
    if (row.selected.includes(qualityElementType)) throw new ApiError(409, 'QUALITY_ELEMENT_ALREADY_EXISTS');
    row.selected = [...row.selected, qualityElementType];
  }

  async removeQualityElement(_client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<void> {
    await this.waitElement();
    this.throwElementFailure();
    if (!this.profiles.some((item) => this.key(item.name) === this.key(profile))) throw new ApiError(404, 'PROFILE_NOT_FOUND');
    const row = this.matrix.categories.find((item) => item.name === category)?.rows.find((item) => item.checkElementType === checkElementType);
    if (!row || !row.selected.includes(qualityElementType)) throw new ApiError(404, 'QUALITY_ELEMENT_NOT_FOUND');
    row.selected = row.selected.filter((name) => name !== qualityElementType);
  }

  private throwElementFailure(): void {
    const failure = this.elementFailure;
    if (!failure) return;
    if (failure.status === 422) throw this.validation(failure.field ?? 'checkElementType', failure.fieldCode ?? 'CATEGORY_TYPE_UNKNOWN');
    throw new ApiError(failure.status, failure.code);
  }

  private validation(field: string, code: string): ApiError {
    return new ApiError(422, 'VALIDATION_FAILED', [{ field, code }], 'sandbox-request');
  }

  private async waitElement(): Promise<void> {
    if (this.elementDelayMs) await new Promise((resolve) => setTimeout(resolve, this.elementDelayMs));
  }

  private key(value: string): string { return value.trim().normalize('NFC').toLowerCase(); }

  private error(status: number, notFoundCode = 'CLIENT_NOT_FOUND'): ApiError {
    return new ApiError(status, status === 404 ? notFoundCode : 'SERVICE_UNAVAILABLE');
  }
  private wait(): Promise<void> { return new Promise((resolve) => setTimeout(resolve, this.delayMs)); }
}

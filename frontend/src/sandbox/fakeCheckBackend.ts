import { ApiError } from '../api/client';
import type { CheckableProfile } from '../api/checkableProfiles';
import type { CheckRecord, CheckStructure } from '../api/checks';

/** Fake der Route GET /api/clients/{client}/checkable-profiles (Form: `{ profiles: [{ name, releaseNumber, releasedAt }] }`). */
export class FakeCheckBackend {
  delayMs = 0;
  private profiles: CheckableProfile[] = [];
  private failure?: number;
  private checkFailure?: { status: number; code: string };
  private checks: CheckRecord[] = [];
  private structures = new Map<string, CheckStructure>();
  readonly createCalls: Array<{ client: string; id: string; profile: string }> = [];

  replace(profiles: CheckableProfile[]): void { this.profiles = profiles.map((profile) => ({ ...profile })); }
  failWith(status: number): void { this.failure = status; }
  replaceChecks(checks: CheckRecord[]): void { this.checks = checks.map((check) => ({ ...check })); }
  replaceStructure(check: string, structure: CheckStructure): void { this.structures.set(check, structuredClone(structure)); }
  failCheckWith(status: number, code: string): void { this.checkFailure = { status, code }; }

  async listCheckable(_client: string): Promise<{ profiles: CheckableProfile[] }> {
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.failure !== undefined) throw new ApiError(this.failure, this.failure === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR');
    return { profiles: this.profiles.map((profile) => ({ ...profile })) };
  }

  async listChecks(_client: string): Promise<{ checks: CheckRecord[] }> {
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    return { checks: this.checks.map((check) => ({ ...check })) };
  }

  async getStructure(_client: string, check: string): Promise<CheckStructure> {
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    const structure = this.structures.get(check);
    if (!structure) throw new ApiError(404, 'CHECK_NOT_FOUND');
    return structuredClone(structure);
  }

  async createCheck(client: string, id: string, profile: string): Promise<CheckRecord> {
    this.createCalls.push({ client, id, profile });
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    const existing = this.checks.find((check) => check.check === id);
    if (existing) return { ...existing };
    const check: CheckRecord = { check: id, profile, releaseNumber: 1, createdAt: new Date().toISOString(), state: 'OPEN' };
    this.checks = [check, ...this.checks];
    return { ...check };
  }
}

import { ApiError } from '../api/client';
import type { CheckableProfile } from '../api/checkableProfiles';

/** Fake der Route GET /api/clients/{client}/checkable-profiles (Form: `{ profiles: [{ name, releaseNumber, releasedAt }] }`). */
export class FakeCheckBackend {
  delayMs = 0;
  private profiles: CheckableProfile[] = [];
  private failure?: number;

  replace(profiles: CheckableProfile[]): void { this.profiles = profiles.map((profile) => ({ ...profile })); }
  failWith(status: number): void { this.failure = status; }

  async listCheckable(_client: string): Promise<{ profiles: CheckableProfile[] }> {
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.failure !== undefined) throw new ApiError(this.failure, this.failure === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR');
    return { profiles: this.profiles.map((profile) => ({ ...profile })) };
  }
}

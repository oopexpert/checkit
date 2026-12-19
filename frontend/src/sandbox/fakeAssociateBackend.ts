import type { AssociateAssignmentBackend } from '../features/assignments/useAssociateAssignmentData';
import type { AssociateList, AssociateCandidates } from '../api/assignments';
import { ApiError } from '../api/client';

/** Fake of the proven GET/POST /associates response shapes only. */
export class FakeAssociateBackend implements AssociateAssignmentBackend {
  private associates: Array<{ username: string }> = [];
  private users: Array<{ username: string }> = [];
  private revokeFailure?: { status: number; code: string };
  private readonly revokeFailures: Array<{ status: number; code: string }> = [];

  setAssociates(usernames: string[]): void {
    this.associates = usernames.map((username) => ({ username }));
  }

  setCandidates(usernames: string[]): void {
    this.users = usernames.map((username) => ({ username }));
  }

  failRevocation(status: number, code: string): void { this.revokeFailure = { status, code }; }
  failNextRevocation(status: number, code: string): void { this.revokeFailures.push({ status, code }); }

  async list(clientName: string): Promise<AssociateList> {
    return { client: { name: clientName }, associates: this.associates.map(({ username }) => ({ username })) };
  }

  async candidates(_clientName: string): Promise<AssociateCandidates> {
    return { users: this.users.map(({ username }) => ({ username })) };
  }

  async assign(_clientName: string, username: string): Promise<{ username: string }> {
    this.associates = [...this.associates, { username }];
    return { username };
  }

  async revoke(_clientName: string, username: string): Promise<void> {
    const failure = this.revokeFailures.shift() ?? this.revokeFailure;
    if (failure) {
      const { status, code } = failure;
      this.revokeFailure = undefined;
      throw new ApiError(status, code);
    }
    if (!this.associates.some((associate) => associate.username === username)) throw new ApiError(404, 'ASSIGNMENT_NOT_FOUND');
    this.associates = this.associates.filter((associate) => associate.username !== username);
  }
}

import type { AssociateAssignmentBackend } from '../features/assignments/useAssociateAssignmentData';
import type { AssociateList, AssociateCandidates } from '../api/assignments';

/** Fake of the proven GET/POST /associates response shapes only. */
export class FakeAssociateBackend implements AssociateAssignmentBackend {
  private associates: Array<{ username: string }> = [];
  private users: Array<{ username: string }> = [];

  setAssociates(usernames: string[]): void {
    this.associates = usernames.map((username) => ({ username }));
  }

  setCandidates(usernames: string[]): void {
    this.users = usernames.map((username) => ({ username }));
  }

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
}

import { getJson, postJson } from './client';

export interface UserSummary {
  username: string;
  passwordChangeRequired: boolean;
  self: boolean;
}

export function fetchUsers(): Promise<{ users: UserSummary[] }> {
  return getJson('/api/users');
}

export function createUser(username: string, initialPassword: string): Promise<{ username: string; passwordChangeRequired: boolean }> {
  return postJson('/api/users', { username, initialPassword });
}

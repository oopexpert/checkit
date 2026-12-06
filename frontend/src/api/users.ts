import { deleteJson, getJson, postJson } from './client';

export interface UserSummary {
  username: string;
  passwordChangeRequired: boolean;
  self: boolean;
}

export function fetchUsers(): Promise<{ users: UserSummary[] }> {
  return getJson('/api/users');
}

export function getUser(username: string): Promise<UserSummary> {
  return getJson(`/api/users/${encodeURIComponent(username)}`);
}

export function resetPassword(username: string, newInitialPassword: string): Promise<void> {
  return postJson(`/api/users/${encodeURIComponent(username)}/password-reset`, { newInitialPassword });
}

export function deleteUser(username: string): Promise<void> {
  return deleteJson(`/api/users/${encodeURIComponent(username)}`);
}

export function createUser(username: string, initialPassword: string): Promise<{ username: string; passwordChangeRequired: boolean }> {
  return postJson('/api/users', { username, initialPassword });
}

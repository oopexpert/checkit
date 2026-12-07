import { deleteJson, getJson, postJson } from './client';
import { clientPath } from './clients';

export interface ManagerList {
  client: { name: string };
  managers: Array<{ username: string }>;
}

export interface ManagerCandidates {
  users: Array<{ username: string }>;
}

export interface ManagerAssignment {
  username: string;
}

export function fetchManagers(clientName: string): Promise<ManagerList> {
  return getJson(clientPath(clientName, 'managers'));
}

export function fetchManagerCandidates(clientName: string): Promise<ManagerCandidates> {
  return getJson(clientPath(clientName, 'manager-candidates'));
}

export function assignManager(clientName: string, username: string): Promise<ManagerAssignment> {
  return postJson(clientPath(clientName, 'managers'), { username });
}

export function revokeManager(clientName: string, username: string): Promise<void> {
  return deleteJson(`${clientPath(clientName, 'managers')}/${encodeURIComponent(username)}`);
}

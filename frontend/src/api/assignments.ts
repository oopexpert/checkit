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

export interface InspectorList {
  client: { name: string };
  inspectors: Array<{ username: string; role: 'INSPECTOR' | 'MANAGER'; manager: boolean }>;
}

export type InspectorCandidates = ManagerCandidates;
export type InspectorAssignment = ManagerAssignment;

export interface AssociateList {
  client: { name: string };
  associates: Array<{ username: string }>;
}

export type AssociateCandidates = ManagerCandidates;
export type AssociateAssignment = ManagerAssignment;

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

export function fetchInspectors(clientName: string): Promise<InspectorList> {
  return getJson(clientPath(clientName, 'inspectors'));
}

export function fetchInspectorCandidates(clientName: string): Promise<InspectorCandidates> {
  return getJson(clientPath(clientName, 'inspector-candidates'));
}

export function assignInspector(clientName: string, username: string): Promise<InspectorAssignment> {
  return postJson(clientPath(clientName, 'inspectors'), { username });
}

export function revokeInspector(clientName: string, username: string): Promise<void> {
  return deleteJson(`${clientPath(clientName, 'inspectors')}/${encodeURIComponent(username)}`);
}

export function revokeAssociate(clientName: string, username: string): Promise<void> {
  return deleteJson(`${clientPath(clientName, 'associates')}/${encodeURIComponent(username)}`);
}

export function fetchAssociates(clientName: string): Promise<AssociateList> {
  return getJson(clientPath(clientName, 'associates'));
}

export function fetchAssociateCandidates(clientName: string): Promise<AssociateCandidates> {
  return getJson(clientPath(clientName, 'associate-candidates'));
}

export function assignAssociate(clientName: string, username: string): Promise<AssociateAssignment> {
  return postJson(clientPath(clientName, 'associates'), { username });
}

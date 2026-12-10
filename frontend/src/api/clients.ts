import { deleteJson, getJson, postJson, putJson } from './client';

export interface ClientSummary {
  name: string;
  version: number;
}

export interface ClientDetail extends ClientSummary {
  version: number;
  counts: ClientContentCounts;
}

export interface ClientContentCounts {
  profiles: number;
  releasedProfiles: number;
  categories: number;
  checkElementTypes: number;
  unitsUnderTest: number;
  checks: number;
}

/** Builds an API path for a client and its optional child resource. */
export function clientPath(name: string, ...segments: string[]): string {
  const suffix = segments.map((segment) => encodeURIComponent(segment)).join('/');
  return `/api/clients/${encodeURIComponent(name)}${suffix ? `/${suffix}` : ''}`;
}

export function fetchClients(): Promise<{ clients: ClientSummary[] }> {
  return getJson('/api/clients');
}

export function createClient(name: string): Promise<{ name: string }> {
  return postJson('/api/clients', { name });
}

export function fetchClient(name: string): Promise<ClientDetail> {
  return getJson(clientPath(name));
}

export function renameClient(name: string, newName: string, version: number): Promise<ClientSummary> {
  return putJson(clientPath(name), { name: newName, version });
}

export function deleteClient(name: string): Promise<void> {
  return deleteJson(clientPath(name));
}

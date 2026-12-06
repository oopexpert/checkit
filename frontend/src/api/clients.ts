import { getJson, postJson, putJson } from './client';

export interface ClientSummary {
  name: string;
  version: number;
}

export interface ClientDetail extends ClientSummary {
  version: number;
}

export function fetchClients(): Promise<{ clients: ClientSummary[] }> {
  return getJson('/api/clients');
}

export function createClient(name: string): Promise<{ name: string }> {
  return postJson('/api/clients', { name });
}

export function fetchClient(name: string): Promise<ClientDetail> {
  return getJson(`/api/clients/${encodeURIComponent(name)}`);
}

export function renameClient(name: string, newName: string, version: number): Promise<ClientDetail> {
  return putJson(`/api/clients/${encodeURIComponent(name)}`, { name: newName, version });
}

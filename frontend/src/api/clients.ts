import { getJson, postJson } from './client';

export interface ClientSummary {
  name: string;
}

export function fetchClients(): Promise<{ clients: ClientSummary[] }> {
  return getJson('/api/clients');
}

export function createClient(name: string): Promise<ClientSummary> {
  return postJson('/api/clients', { name });
}

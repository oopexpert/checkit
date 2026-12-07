import { getJson } from './client';

export type ClientRole = 'MANAGER' | 'INSPECTOR';

export interface MyClient {
  name: string;
  role: ClientRole;
}

export function myClientPath(name: string): string {
  return `/api/my/clients/${encodeURIComponent(name)}`;
}

export function fetchMyClients(): Promise<{ clients: MyClient[] }> {
  return getJson('/api/my/clients');
}

export function fetchMyClient(name: string): Promise<MyClient> {
  return getJson(myClientPath(name));
}

import { getJson } from './client';

export type ClientRole = 'MANAGER' | 'INSPECTOR' | 'ASSOCIATE';

export interface MyClient {
  name: string;
  role: ClientRole;
}

export type RecentChangeKind = 'CATEGORY' | 'CHECK_ELEMENT_TYPE' | 'UNIT_UNDER_TEST';

export interface RecentChange {
  kind: RecentChangeKind;
  name: string;
  clientName: string;
  updatedAt: string;
  updatedBy: string;
}

export function myClientPath(name: string): string {
  return `/api/my/clients/${encodeURIComponent(name)}`;
}

export function fetchMyClients(): Promise<{ clients: MyClient[] }> {
  return getJson('/api/my/clients');
}

export function getRecentChanges(): Promise<{ items: RecentChange[] }> {
  return getJson('/api/my/recent-changes');
}

export function fetchMyClient(name: string): Promise<MyClient> {
  return getJson(myClientPath(name));
}

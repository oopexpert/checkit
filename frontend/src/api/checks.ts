import { getJson, putJson } from './client';
import { clientPath } from './clients';

export interface CheckRecord {
  check: string;
  profile: string;
  releaseNumber: number;
  createdAt: string;
  createdBy?: string;
  state: 'OPEN' | 'COMPLETED';
}

export function createCheck(client: string, id: string, profile: string): Promise<CheckRecord> {
  return putJson(clientPath(client, 'checks', id), { profile });
}

export function fetchChecks(client: string): Promise<{ checks: CheckRecord[] }> {
  return getJson(clientPath(client, 'checks'));
}

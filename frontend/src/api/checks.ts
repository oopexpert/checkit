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

export interface CheckStructureRating {
  qualityElementType: string;
  value: number | null;
  state: string;
}

export interface CheckStructureItem {
  checkElementType: string;
  unit: string;
  defaultQuantity: number | null;
  quantity: number | null;
  reason: string | null;
  ratings: CheckStructureRating[];
}

export interface CheckStructureUnit {
  name: string;
  category: string;
  items: CheckStructureItem[];
}

export interface CheckStructure extends CheckRecord {
  summary: { total: number; rated: number; missing: number; reasonedItems: number; zeroQuantityItems: number };
  counts: { units: number; items: number; ratings: number };
  units: CheckStructureUnit[];
}

export function createCheck(client: string, id: string, profile: string): Promise<CheckRecord> {
  return putJson(clientPath(client, 'checks', id), { profile });
}

export function fetchChecks(client: string): Promise<{ checks: CheckRecord[] }> {
  return getJson(clientPath(client, 'checks'));
}

export function fetchCheckStructure(client: string, check: string): Promise<CheckStructure> {
  return getJson(clientPath(client, 'checks', check));
}

import { getJson, postJson } from './client';
import { clientPath } from './clients';

export interface CheckElementTypeSummary { name: string; unit: string | null; version: number }
export interface CheckElementTypeList { client: { name: string }; checkElementTypes: CheckElementTypeSummary[] }
export function fetchCheckElementTypes(client: string): Promise<CheckElementTypeList> {
  return getJson(clientPath(client, 'check-element-types'));
}
export function createCheckElementType(client: string, name: string, unit: string): Promise<CheckElementTypeSummary> {
  return postJson(clientPath(client, 'check-element-types'), { name, unit });
}

import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface CheckElementTypeSummary { name: string; unit: string | null; version: number }
export interface CheckElementTypeList { client: { name: string }; checkElementTypes: CheckElementTypeSummary[] }
export function fetchCheckElementTypes(client: string): Promise<CheckElementTypeList> {
  return getJson(clientPath(client, 'check-element-types'));
}
export function createCheckElementType(client: string, name: string, unit: string): Promise<CheckElementTypeSummary> {
  return postJson(clientPath(client, 'check-element-types'), { name, unit });
}
export function fetchCheckElementType(client: string, type: string): Promise<CheckElementTypeSummary> {
  return getJson(`${clientPath(client, 'check-element-types')}/${encodeURIComponent(type)}`);
}
export function updateCheckElementType(client: string, type: string, value: CheckElementTypeSummary): Promise<CheckElementTypeSummary> {
  return putJson(`${clientPath(client, 'check-element-types')}/${encodeURIComponent(type)}`, value);
}
export function deleteCheckElementType(client: string, type: string): Promise<void> {
  return deleteJson(`${clientPath(client, 'check-element-types')}/${encodeURIComponent(type)}`);
}

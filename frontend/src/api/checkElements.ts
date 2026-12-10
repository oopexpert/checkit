import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';
import { fetchCategoryTypes, type CategoryTypeAssignment } from './categoryTypes';

export interface CheckElement {
  checkElementType: string;
  unit: string | null;
  defaultQuantity: number | null;
  version: number;
}

export interface CheckElementsList {
  client: { name: string };
  unitUnderTest: { name: string; category: { name: string } };
  checkElements: CheckElement[];
}

export interface CheckElementTypeChoice { name: string; unit: string | null; version: number }

export function fetchCheckElements(client: string, unit: string): Promise<CheckElementsList> {
  return getJson(clientPath(client, 'units-under-test', unit, 'check-elements'));
}

export async function fetchCheckElementTypes(client: string, category: string): Promise<CategoryTypeAssignment[]> {
  const result = await fetchCategoryTypes(client, category);
  return result.checkElementTypes;
}

export function createCheckElement(client: string, unit: string, checkElementType: string, defaultQuantity: number | null): Promise<CheckElement> {
  return postJson(clientPath(client, 'units-under-test', unit, 'check-elements'), { checkElementType, defaultQuantity });
}

export function updateCheckElementDefaultQuantity(client: string, unit: string, type: string, defaultQuantity: number | null, version: number): Promise<CheckElement> {
  return putJson(`${clientPath(client, 'units-under-test', unit, 'check-elements')}/${encodeURIComponent(type)}`, { defaultQuantity, version });
}

export function deleteCheckElement(client: string, unit: string, type: string): Promise<void> {
  return deleteJson(`${clientPath(client, 'units-under-test', unit, 'check-elements')}/${encodeURIComponent(type)}`);
}

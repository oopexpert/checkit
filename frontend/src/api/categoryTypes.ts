import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface CategoryTypeAssignment {
  name: string;
  unit: string | null;
  importance: number;
  version: number;
}

export interface CategoryTypesList {
  client: { name: string };
  category: { name: string };
  checkElementTypes: CategoryTypeAssignment[];
}

export function fetchCategoryTypes(client: string, category: string): Promise<CategoryTypesList> {
  return getJson(clientPath(client, 'categories', category, 'check-element-types'));
}

export function assignCategoryType(client: string, category: string, checkElementType: string, importance: number): Promise<CategoryTypeAssignment> {
  return postJson(clientPath(client, 'categories', category, 'check-element-types'), { checkElementType, importance });
}

export function updateCategoryTypeImportance(client: string, category: string, type: string, importance: number, version: number): Promise<CategoryTypeAssignment> {
  return putJson(`${clientPath(client, 'categories', category, 'check-element-types')}/${encodeURIComponent(type)}`, { importance, version });
}

export function deleteCategoryType(client: string, category: string, type: string): Promise<void> {
  return deleteJson(`${clientPath(client, 'categories', category, 'check-element-types')}/${encodeURIComponent(type)}`);
}

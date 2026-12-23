import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface CategoryTypeAssignment {
  name: string;
  unit: string | null;
  importance: number;
  level: number;
  version: number;
}

export interface CategoryTypeValues {
  importance: number;
  level: number;
}

export interface CategoryTypesList {
  client: { name: string };
  category: { name: string };
  checkElementTypes: CategoryTypeAssignment[];
}

export function fetchCategoryTypes(client: string, category: string): Promise<CategoryTypesList> {
  return getJson(clientPath(client, 'categories', category, 'check-element-types'));
}

export function assignCategoryType(client: string, category: string, checkElementType: string, importance: number, level: number): Promise<CategoryTypeAssignment> {
  return postJson(clientPath(client, 'categories', category, 'check-element-types'), { checkElementType, importance, level });
}

export function updateCategoryType(client: string, category: string, type: string, values: CategoryTypeValues, version: number): Promise<CategoryTypeAssignment> {
  return putJson(`${clientPath(client, 'categories', category, 'check-element-types')}/${encodeURIComponent(type)}`, { importance: values.importance, level: values.level, version });
}

export function deleteCategoryType(client: string, category: string, type: string): Promise<void> {
  return deleteJson(`${clientPath(client, 'categories', category, 'check-element-types')}/${encodeURIComponent(type)}`);
}

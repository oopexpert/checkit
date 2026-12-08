import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface CategorySummary {
  name: string;
  version: number;
}

export interface CategoryList {
  client: { name: string };
  categories: CategorySummary[];
}

export function fetchCategories(client: string): Promise<CategoryList> {
  return getJson(clientPath(client, 'categories'));
}

export function createCategory(client: string, name: string): Promise<CategorySummary> {
  return postJson(clientPath(client, 'categories'), { name });
}

export function fetchCategory(client: string, category: string): Promise<CategorySummary> {
  return getJson(`${clientPath(client, 'categories')}/${encodeURIComponent(category)}`);
}

export function renameCategory(client: string, category: string, name: string, version: number): Promise<CategorySummary> {
  return putJson(`${clientPath(client, 'categories')}/${encodeURIComponent(category)}`, { name, version });
}

export function deleteCategory(client: string, category: string): Promise<void> {
  return deleteJson(`${clientPath(client, 'categories')}/${encodeURIComponent(category)}`);
}

import { getJson, postJson } from './client';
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

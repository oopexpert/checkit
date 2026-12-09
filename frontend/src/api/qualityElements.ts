import { deleteJson, getJson, postJson } from './client';
import { clientPath } from './clients';

export interface QualityElementMatrix {
  profile: { name: string };
  qualityElementTypes: string[];
  categories: Array<{
    name: string;
    rows: Array<{ checkElementType: string; unit: string; selected: string[] }>;
  }>;
}

function matrixPath(client: string, profile: string): string {
  return `${clientPath(client, 'profiles')}/${encodeURIComponent(profile)}/quality-elements`;
}

export function fetchQualityElements(client: string, profile: string): Promise<QualityElementMatrix> {
  return getJson<QualityElementMatrix>(matrixPath(client, profile));
}

export function createQualityElement(client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<unknown> {
  return postJson(matrixPath(client, profile), { category, checkElementType, qualityElementType });
}

export function deleteQualityElement(client: string, profile: string, category: string, checkElementType: string, qualityElementType: string): Promise<void> {
  const segments = [category, checkElementType, qualityElementType].map(encodeURIComponent).join('/');
  return deleteJson(`${matrixPath(client, profile)}/${segments}`);
}

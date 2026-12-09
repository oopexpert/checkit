import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface QualityElementTypeSummary { name: string; version: number }
export interface QualityElementTypesList {
  profile: { name: string };
  qualityElementTypes: QualityElementTypeSummary[];
}

function profilePath(client: string, profile: string): string {
  return `${clientPath(client, 'profiles')}/${encodeURIComponent(profile)}`;
}

export function fetchQualityElementTypes(client: string, profile: string): Promise<QualityElementTypesList> {
  return getJson<QualityElementTypesList>(`${profilePath(client, profile)}/quality-element-types`);
}

export function createQualityElementType(client: string, profile: string, name: string): Promise<QualityElementTypeSummary> {
  return postJson<QualityElementTypeSummary>(`${profilePath(client, profile)}/quality-element-types`, { name });
}

export function fetchQualityElementType(client: string, profile: string, type: string): Promise<QualityElementTypeSummary> {
  return getJson<QualityElementTypeSummary>(`${profilePath(client, profile)}/quality-element-types/${encodeURIComponent(type)}`);
}

export function renameQualityElementType(client: string, profile: string, type: string, name: string, version: number): Promise<QualityElementTypeSummary> {
  return putJson<QualityElementTypeSummary>(`${profilePath(client, profile)}/quality-element-types/${encodeURIComponent(type)}`, { name, version });
}

export function deleteQualityElementType(client: string, profile: string, type: string): Promise<void> {
  return deleteJson(`${profilePath(client, profile)}/quality-element-types/${encodeURIComponent(type)}`);
}

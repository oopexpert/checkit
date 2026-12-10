import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface ProfileSummary {
  name: string;
  version: number;
  currentReleaseNumber?: number | null;
}

export interface ProfileList {
  client: { name: string };
  profiles: ProfileSummary[];
}

export function fetchProfiles(client: string): Promise<ProfileList> {
  return getJson(clientPath(client, 'profiles'));
}

export function createProfile(client: string, name: string): Promise<ProfileSummary> {
  return postJson(clientPath(client, 'profiles'), { name });
}

export function fetchProfile(client: string, profile: string): Promise<ProfileSummary> {
  return getJson(`${clientPath(client, 'profiles')}/${encodeURIComponent(profile)}`);
}

export function renameProfile(client: string, profile: string, name: string, version: number): Promise<ProfileSummary> {
  return putJson(`${clientPath(client, 'profiles')}/${encodeURIComponent(profile)}`, { name, version });
}

export function deleteProfile(client: string, profile: string): Promise<void> {
  return deleteJson(`${clientPath(client, 'profiles')}/${encodeURIComponent(profile)}`);
}

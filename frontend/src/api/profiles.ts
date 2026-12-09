import { getJson, postJson } from './client';
import { clientPath } from './clients';

export interface ProfileSummary {
  name: string;
  version: number;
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

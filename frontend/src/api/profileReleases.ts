import { getJson, postJson } from './client';
import { clientPath } from './clients';

export interface ProfileRelease {
  releaseNumber: number;
  releasedAt: string;
  releasedBy: string;
}

export interface CurrentProfileRelease {
  currentRelease: ProfileRelease | null;
  schemaChanged: boolean;
  profileChanged: boolean;
  changeToken: string | null;
}

function releasePath(client: string, profile: string, action: string): string {
  return `${clientPath(client, 'profiles')}/${encodeURIComponent(profile)}/${action}`;
}

export function fetchCurrentProfileRelease(client: string, profile: string): Promise<CurrentProfileRelease> {
  return getJson(releasePath(client, profile, 'release'));
}

export function releaseProfile(client: string, profile: string, changeToken: string): Promise<ProfileRelease> {
  return postJson(releasePath(client, profile, 'releases'), { changeToken });
}

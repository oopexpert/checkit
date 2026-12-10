import { getJson } from './client';
import { clientPath } from './clients';

export interface RequiredRatingEntry {
  checkElementType: string;
  unit: string | null;
  qualityElementType: string;
  defaultQuantity: number | null;
}

export interface RequiredRatings {
  profile: { name: string };
  total: number;
  groups: Array<{ unitUnderTest: string; category: string; ratings: RequiredRatingEntry[] }>;
  uncoveredUnitsUnderTest: Array<{ name: string; category: string }>;
}

export function fetchRequiredRatings(client: string, profile: string): Promise<RequiredRatings> {
  return getJson<RequiredRatings>(`${clientPath(client, 'profiles')}/${encodeURIComponent(profile)}/required-ratings`);
}

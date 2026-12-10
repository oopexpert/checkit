import { getJson } from './client';
import { clientPath } from './clients';

export interface CheckableProfile {
  name: string;
  releaseNumber: number;
  releasedAt: string;
}

/** Freigegebene Prüfprofile; für Prüfer und Manager des Mandanten (nur Name, Versionsnummer, Freigabedatum). */
export function fetchCheckableProfiles(client: string): Promise<{ profiles: CheckableProfile[] }> {
  return getJson(clientPath(client, 'checkable-profiles'));
}

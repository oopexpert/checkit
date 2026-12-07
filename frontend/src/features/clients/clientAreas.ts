import type { ClientRole } from '../../api/myClients';

export interface ClientArea {
  key: string;
  path: string;
  roles: readonly ClientRole[];
  titleKey: string;
}

// Bereichsstories registrieren hier ausschließlich bereits existierende Seiten.
export const clientAreas: readonly ClientArea[] = [
  { key: 'inspectors', path: 'inspectors', roles: ['MANAGER'], titleKey: 'inspectors.areaTitle' },
  { key: 'categories', path: 'categories', roles: ['MANAGER'], titleKey: 'categories.areaTitle' },
];

export function areasForRole(areas: readonly ClientArea[], role: ClientRole): ClientArea[] {
  return areas.filter((area) => area.roles.includes(role));
}

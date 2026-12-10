import type { ClientRole } from '../../api/myClients';

export interface ClientArea {
  key: string;
  path: string;
  roles: readonly ClientRole[];
  titleKey: string;
}

// Bereichsstories registrieren hier ausschließlich bereits existierende Seiten.
export const clientAreas: readonly ClientArea[] = [
  { key: 'checks', path: 'checks', roles: ['INSPECTOR', 'MANAGER'], titleKey: 'checks.areaTitle' },
  { key: 'inspectors', path: 'inspectors', roles: ['MANAGER'], titleKey: 'inspectors.areaTitle' },
  { key: 'categories', path: 'categories', roles: ['MANAGER'], titleKey: 'categories.areaTitle' },
  { key: 'check-element-types', path: 'check-element-types', roles: ['MANAGER'], titleKey: 'checkElementTypes.areaTitle' },
  { key: 'units-under-test', path: 'units-under-test', roles: ['MANAGER'], titleKey: 'unitsUnderTest.areaTitle' },
  { key: 'profiles', path: 'profiles', roles: ['MANAGER'], titleKey: 'profiles.areaTitle' },
];

export function areasForRole(areas: readonly ClientArea[], role: ClientRole): ClientArea[] {
  return areas.filter((area) => area.roles.includes(role));
}

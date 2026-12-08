import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface UnitUnderTestSummary { name: string; category: string; version: number }
export interface UnitUnderTestList { client: { name: string }; unitsUnderTest: UnitUnderTestSummary[] }
export function fetchUnitsUnderTest(client: string): Promise<UnitUnderTestList> {
  return getJson(clientPath(client, 'units-under-test'));
}
export function createUnitUnderTest(client: string, name: string, category: string): Promise<UnitUnderTestSummary> {
  return postJson(clientPath(client, 'units-under-test'), { name, category });
}
export function fetchUnitUnderTest(client: string, unit: string): Promise<UnitUnderTestSummary> {
  return getJson(`${clientPath(client, 'units-under-test')}/${encodeURIComponent(unit)}`);
}
export function renameUnitUnderTest(client: string, unit: string, name: string, version: number): Promise<UnitUnderTestSummary> {
  return putJson(`${clientPath(client, 'units-under-test')}/${encodeURIComponent(unit)}`, { name, version });
}
export function deleteUnitUnderTest(client: string, unit: string): Promise<void> {
  return deleteJson(`${clientPath(client, 'units-under-test')}/${encodeURIComponent(unit)}`);
}

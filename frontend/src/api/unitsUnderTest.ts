import { getJson, postJson } from './client';
import { clientPath } from './clients';

export interface UnitUnderTestSummary { name: string; category: string; version: number }
export interface UnitUnderTestList { client: { name: string }; unitsUnderTest: UnitUnderTestSummary[] }
export function fetchUnitsUnderTest(client: string): Promise<UnitUnderTestList> {
  return getJson(clientPath(client, 'units-under-test'));
}
export function createUnitUnderTest(client: string, name: string, category: string): Promise<UnitUnderTestSummary> {
  return postJson(clientPath(client, 'units-under-test'), { name, category });
}

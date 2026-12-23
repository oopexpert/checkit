import { deleteJson, getJson, postJson, putJson } from './client';
import { clientPath } from './clients';

export interface CheckRecord {
  check: string;
  profile: string;
  releaseNumber: number;
  createdAt: string;
  createdBy?: string;
  state: 'OPEN' | 'COMPLETED';
  completedAt?: string;
}

export interface MissingRating {
  unit: string;
  checkElementType: string;
  qualityElementType: string;
}

export interface CheckSummary {
  total: number;
  rated: number;
  recorded: number;
  missing: number;
  reasonedItems: number;
  notRatedRatings?: number;
  excludedUnits?: number;
  excludedUnitNames?: string[];
  missingRatings: MissingRating[];
}

export interface CheckStructureRating {
  qualityElementType: string;
  value: number | null;
  state: string;
  reason?: string | null;
  reasonLevel?: 'RATING' | 'ITEM' | 'UNIT' | null;
  /** Eigener Zeilentext: Kommentar (bewertet) oder Begruendung (nicht bewertet); unter hoeherer Ebene null. */
  comment?: string | null;
}

export interface CheckStructureItem {
  checkElementType: string;
  unit: string;
  defaultQuantity: number | null;
  quantity: number | null;
  reason: string | null;
  ratings: CheckStructureRating[];
}

export interface CheckStructureUnit {
  name: string;
  category: string;
  reason?: string | null;
  items: CheckStructureItem[];
}

export interface CheckStructure extends CheckRecord {
  summary: CheckSummary;
  counts: { units: number; items: number; ratings: number };
  units: CheckStructureUnit[];
}

export function createCheck(client: string, id: string, profile: string): Promise<CheckRecord> {
  return putJson(clientPath(client, 'checks', id), { profile });
}

export function fetchChecks(client: string): Promise<{ checks: CheckRecord[] }> {
  return getJson(clientPath(client, 'checks'));
}

export function fetchCheckStructure(client: string, check: string): Promise<CheckStructure> {
  return getJson(clientPath(client, 'checks', check));
}

export function completeCheck(client: string, check: string): Promise<CheckStructure> {
  return postJson(clientPath(client, 'checks', check, 'completion'), undefined);
}

export function reopenCheck(client: string, check: string): Promise<CheckStructure> {
  return deleteJson(clientPath(client, 'checks', check, 'completion'));
}

export function deleteCheck(clientName: string, checkId: string): Promise<void> {
  return deleteJson<void>(clientPath(clientName, 'checks', checkId));
}

export interface CheckItemUpdate {
  checkElementType: string;
  unit: string;
  defaultQuantity: number | null;
  quantity: number | null;
  reason: string | null;
  ratings: CheckStructureRating[];
}

function itemPath(client: string, check: string, unit: string, item: string): string {
  return clientPath(client, 'checks', check, 'units', unit, 'items', item);
}

export function updateCheckQuantity(client: string, check: string, unit: string, item: string, quantity: number | null): Promise<{ item: CheckItemUpdate }> {
  return putJson(`${itemPath(client, check, unit, item)}/quantity`, { quantity });
}

export function updateCheckRating(client: string, check: string, unit: string, item: string, quality: string, value: number | null): Promise<{ item: CheckItemUpdate }> {
  return putJson(`${itemPath(client, check, unit, item)}/ratings/${encodeURIComponent(quality)}`, { value });
}

/** Zeilennotiz: "nicht bewertet" mit Begruendung (Pflicht) oder Kommentar (optional) zu einer bewerteten Zeile. */
export interface CheckRatingNote {
  notRated: boolean;
  comment: string | null;
}

export function updateCheckRatingNote(client: string, check: string, unit: string, item: string, quality: string, note: CheckRatingNote): Promise<{ item: CheckItemUpdate }> {
  return putJson(`${itemPath(client, check, unit, item)}/ratings/${encodeURIComponent(quality)}/comment`, { notRated: note.notRated, comment: note.comment });
}

export function updateCheckRatings(client: string, check: string, unit: string, item: string, values: Record<string, number>): Promise<{ item: CheckItemUpdate }> {
  return putJson(`${itemPath(client, check, unit, item)}/ratings`, { values });
}

export function updateCheckReason(client: string, check: string, unit: string, item: string, reason: string | null): Promise<{ item: CheckItemUpdate }> {
  return putJson(`${itemPath(client, check, unit, item)}/reason`, { reason });
}

export type CheckUnitUpdate = CheckStructureUnit;

export function updateCheckUnitReason(client: string, check: string, unit: string, reason: string | null): Promise<{ unit: CheckUnitUpdate }> {
  return putJson(`${clientPath(client, 'checks', check, 'units', unit, 'reason')}`, { reason });
}

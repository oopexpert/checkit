import { ApiError } from '../api/client';
import type { CheckableProfile } from '../api/checkableProfiles';
import type { CheckItemUpdate, CheckRatingNote, CheckRecord, CheckStructure, CheckStructureUnit } from '../api/checks';

/** Fake der Route GET /api/clients/{client}/checkable-profiles (Form: `{ profiles: [{ name, releaseNumber, releasedAt }] }`). */
export class FakeCheckBackend {
  delayMs = 0;
  private profiles: CheckableProfile[] = [];
  private failure?: number;
  private checkFailure?: { status: number; code: string };
  private entryFailure?: { status: number; code: string };
  private ratingNoteFailure?: { status: number; fieldCode: string };
  private unitReasonFailure?: { status: number; fieldCode: string };
  private entryFailureCount = 1;
  private deleteFailure?: { status: number; code: string };
  private completeBeforeNextEntry = false;
  private checks: CheckRecord[] = [];
  private structures = new Map<string, CheckStructure>();
  readonly createCalls: Array<{ client: string; id: string; profile: string }> = [];
  readonly quantityCalls: Array<{ client: string; check: string; unit: string; item: string; quantity: number | null }> = [];
  readonly ratingCalls: Array<{ client: string; check: string; unit: string; item: string; quality: string; value: number | null }> = [];
  readonly ratingsCalls: Array<{ client: string; check: string; unit: string; item: string; values: Record<string, number> }> = [];
  readonly reasonCalls: Array<{ client: string; check: string; unit: string; item: string; reason: string | null }> = [];
  readonly ratingNoteCalls: Array<{ client: string; check: string; unit: string; item: string; quality: string; notRated: boolean; comment: string | null }> = [];
  readonly unitReasonCalls: Array<{ client: string; check: string; unit: string; reason: string | null }> = [];
  readonly completionCalls: Array<{ client: string; check: string }> = [];
  readonly reopenCalls: Array<{ client: string; check: string }> = [];
  readonly deleteCalls: Array<{ client: string; check: string }> = [];

  replace(profiles: CheckableProfile[]): void { this.profiles = profiles.map((profile) => ({ ...profile })); }
  failWith(status: number): void { this.failure = status; }
  replaceChecks(checks: CheckRecord[]): void { this.checks = checks.map((check) => ({ ...check })); }
  replaceStructure(check: string, structure: CheckStructure): void { this.structures.set(check, structuredClone(structure)); }
  failCheckWith(status: number, code: string): void { this.checkFailure = { status, code }; }
  failEntryWith(status: number, code: string, count = 1): void {
    this.entryFailure = { status, code }; this.entryFailureCount = count;
  }
  failRatingNoteWith(status: number, fieldCode: string): void { this.ratingNoteFailure = { status, fieldCode }; }
  failUnitReasonWith(status: number, fieldCode: string): void { this.unitReasonFailure = { status, fieldCode }; }
  failDeleteWith(status: number, code: string): void { this.deleteFailure = { status, code }; }
  completeBeforeNextEntryWrite(): void { this.completeBeforeNextEntry = true; }

  async listCheckable(_client: string): Promise<{ profiles: CheckableProfile[] }> {
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.failure !== undefined) throw new ApiError(this.failure, this.failure === 503 ? 'SERVICE_UNAVAILABLE' : 'INTERNAL_ERROR');
    return { profiles: this.profiles.map((profile) => ({ ...profile })) };
  }

  async listChecks(_client: string): Promise<{ checks: CheckRecord[] }> {
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    return { checks: this.checks.map((check) => ({ ...check })) };
  }

  async getStructure(_client: string, check: string): Promise<CheckStructure> {
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    const structure = this.structures.get(check);
    if (!structure) throw new ApiError(404, 'CHECK_NOT_FOUND');
    return structuredClone(structure);
  }

  async complete(client: string, check: string): Promise<CheckStructure> {
    this.completionCalls.push({ client, check });
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    const structure = this.structures.get(check);
    if (!structure) throw new ApiError(404, 'CHECK_NOT_FOUND');
    if (structure.state === 'COMPLETED') throw new ApiError(409, 'CHECK_COMPLETED');
    const completed = { ...structure, state: 'COMPLETED' as const, completedAt: new Date().toISOString() };
    this.structures.set(check, completed);
    this.checks = this.checks.map((record) => record.check === check ? { ...record, state: 'COMPLETED', completedAt: completed.completedAt } : record);
    return structuredClone(completed);
  }

  async reopen(client: string, check: string): Promise<CheckStructure> {
    this.reopenCalls.push({ client, check });
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    const structure = this.structures.get(check);
    if (!structure) throw new ApiError(404, 'CHECK_NOT_FOUND');
    if (structure.state === 'OPEN') throw new ApiError(409, 'CHECK_NOT_COMPLETED');
    const { completedAt: _completedAt, ...rest } = structure;
    const reopened = { ...rest, state: 'OPEN' as const };
    this.structures.set(check, reopened);
    this.checks = this.checks.map((record) => record.check === check ? { ...record, state: 'OPEN', completedAt: undefined } : record);
    return structuredClone(reopened);
  }

  async delete(client: string, check: string): Promise<void> {
    this.deleteCalls.push({ client, check });
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.deleteFailure) throw new ApiError(this.deleteFailure.status, this.deleteFailure.code);
    if (!this.structures.has(check)) throw new ApiError(404, 'CHECK_NOT_FOUND');
    this.structures.delete(check);
    this.checks = this.checks.filter((record) => record.check !== check);
  }

  async createCheck(client: string, id: string, profile: string): Promise<CheckRecord> {
    this.createCalls.push({ client, id, profile });
    if (this.delayMs > 0) await new Promise((resolve) => window.setTimeout(resolve, this.delayMs));
    if (this.checkFailure) throw new ApiError(this.checkFailure.status, this.checkFailure.code);
    const existing = this.checks.find((check) => check.check === id);
    if (existing) return { ...existing };
    const check: CheckRecord = { check: id, profile, releaseNumber: 1, createdAt: new Date().toISOString(), state: 'OPEN' };
    this.checks = [check, ...this.checks];
    return { ...check };
  }

  async saveQuantity(client: string, check: string, unit: string, item: string, quantity: number | null): Promise<{ item: CheckItemUpdate }> {
    this.quantityCalls.push({ client, check, unit, item, quantity });
    if (quantity === 0) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'quantity', code: 'QUANTITY_MUST_BE_POSITIVE' }]);
    return this.updateItem(check, unit, item, (target) => { target.quantity = quantity; });
  }

  async saveRating(client: string, check: string, unit: string, item: string, quality: string, value: number | null): Promise<{ item: CheckItemUpdate }> {
    this.ratingCalls.push({ client, check, unit, item, quality, value });
    return this.updateItem(check, unit, item, (target) => {
      const rating = target.ratings.find((entry) => entry.qualityElementType === quality);
      if (rating) { rating.value = value;
        // Ein Wert ueber einer nicht bewerteten Zeile: der Text bleibt als Kommentar (Zustand "nicht bewertet" entfaellt).
        if (rating.reasonLevel === 'RATING') rating.comment = rating.reason ?? rating.comment ?? null;
        rating.reason = null; rating.reasonLevel = null;
        rating.state = value === null ? (target.reason ? 'REASONED' : 'MISSING') : 'RATED'; }
    });
  }

  async saveRatings(client: string, check: string, unit: string, item: string, values: Record<string, number>): Promise<{ item: CheckItemUpdate }> {
    this.ratingsCalls.push({ client, check, unit, item, values: { ...values } });
    return this.updateItem(check, unit, item, (target) => {
      for (const [quality, value] of Object.entries(values)) {
        const rating = target.ratings.find((entry) => entry.qualityElementType === quality);
        if (rating && rating.value === null && rating.reasonLevel !== 'RATING') { rating.value = value; rating.reason = null; rating.reasonLevel = null; rating.state = 'RATED'; }
      }
    });
  }

  async saveReason(client: string, check: string, unit: string, item: string, reason: string | null): Promise<{ item: CheckItemUpdate }> {
    this.reasonCalls.push({ client, check, unit, item, reason });
    if (reason !== null && !reason.trim()) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'reason', code: 'REASON_REQUIRED' }]);
    if (reason !== null && reason.trim().length > 500) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'reason', code: 'REASON_TOO_LONG' }]);
    return this.updateItem(check, unit, item, (target) => {
      target.reason = reason === null ? null : reason.trim();
      if (reason !== null) {
        target.quantity = null;
        target.ratings = target.ratings.map((rating) => ({ ...rating, value: null, reason: target.reason,
          reasonLevel: 'ITEM', comment: null, state: 'REASONED' }));
      } else {
        target.ratings = target.ratings.map((rating) => ({ ...rating, value: null, reason: null, reasonLevel: null, comment: null, state: 'MISSING' }));
      }
    }, true);
  }

  /** Fake der Route PUT .../ratings/{quality}/comment: Antwort `{ item }` mit `ratings[].comment` (Kommentar bzw. Begruendung der Zeile). */
  async saveRatingNote(client: string, check: string, unit: string, item: string, quality: string, note: CheckRatingNote): Promise<{ item: CheckItemUpdate }> {
    this.ratingNoteCalls.push({ client, check, unit, item, quality, notRated: note.notRated, comment: note.comment });
    if (this.ratingNoteFailure) {
      const { status, fieldCode } = this.ratingNoteFailure;
      this.ratingNoteFailure = undefined;
      throw new ApiError(status, 'VALIDATION_FAILED', [{ field: 'comment', code: fieldCode }]);
    }
    const comment = note.comment?.trim() || null;
    if (comment !== null && comment.length > 500) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'comment', code: 'REASON_TOO_LONG' }]);
    if (note.notRated && comment === null) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'comment', code: 'REASON_REQUIRED' }]);
    return this.updateItem(check, unit, item, (target) => {
      const rating = target.ratings.find((entry) => entry.qualityElementType === quality);
      if (!rating) return;
      rating.comment = comment;
      if (note.notRated) {
        rating.value = null; rating.reason = comment; rating.reasonLevel = 'RATING'; rating.state = 'REASONED';
        return;
      }
      if (rating.reasonLevel === 'RATING') { rating.reason = null; rating.reasonLevel = null; }
      rating.state = rating.value !== null ? 'RATED' : target.reason ? 'REASONED' : 'MISSING';
    });
  }

  async saveUnitReason(client: string, check: string, unit: string, reason: string | null): Promise<{ unit: CheckStructureUnit }> {
    this.unitReasonCalls.push({ client, check, unit, reason });
    if (this.unitReasonFailure) {
      const { status, fieldCode } = this.unitReasonFailure;
      this.unitReasonFailure = undefined;
      throw new ApiError(status, 'VALIDATION_FAILED', [{ field: 'reason', code: fieldCode }]);
    }
    if (reason !== null && !reason.trim()) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'reason', code: 'REASON_REQUIRED' }]);
    if (reason !== null && reason.trim().length > 500) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'reason', code: 'REASON_TOO_LONG' }]);
    const structure = this.structures.get(check);
    if (!structure) throw new ApiError(404, 'CHECK_NOT_FOUND');
    if (structure.state === 'COMPLETED') throw new ApiError(409, 'CHECK_COMPLETED');
    const target = structure.units.find((entry) => entry.name === unit);
    if (!target) throw new ApiError(404, 'CHECK_ITEM_NOT_FOUND');
    target.reason = reason?.trim() ?? null;
    target.items = target.items.map((item) => target.reason ? { ...item, quantity: null, reason: null,
      ratings: item.ratings.map((rating) => ({ ...rating, value: null, reason: target.reason,
        reasonLevel: 'UNIT', comment: null, state: 'REASONED' })) }
      : { ...item, quantity: null, reason: null, ratings: item.ratings.map((rating) => ({ ...rating, value: null,
        reason: null, reasonLevel: null, comment: null, state: 'MISSING' })) });
    const unitCopy = structuredClone(target);
    this.structures.set(check, summarizeStructure(structure));
    return { unit: unitCopy };
  }

  async includeUnit(client: string, check: string, unitName: string): Promise<{ unit: CheckStructureUnit }> {
    return this.saveUnitReason(client, check, unitName, null);
  }

  private updateItem(check: string, unit: string, itemName: string, update: (item: CheckStructure['units'][number]['items'][number]) => void,
    allowReasonedItem = false): { item: CheckItemUpdate } {
    if (this.completeBeforeNextEntry) {
      this.completeBeforeNextEntry = false;
      const current = this.structures.get(check);
      if (current) this.structures.set(check, { ...current, state: 'COMPLETED', completedAt: new Date().toISOString() });
    }
    const structure = this.structures.get(check);
    if (structure?.state === 'COMPLETED') throw new ApiError(409, 'CHECK_COMPLETED');
    if (this.entryFailure) {
      const { status, code } = this.entryFailure;
      if (this.entryFailureCount <= 1) this.entryFailure = undefined;
      else this.entryFailureCount -= 1;
      if (status === 422) throw new ApiError(status, code, [{ field: 'value', code: 'VALUE_ABOVE_QUANTITY', params: { quantity: 2 } }]);
      throw new ApiError(status, code);
    }
    const item = structure?.units.find((entry) => entry.name === unit)?.items.find((entry) => entry.checkElementType === itemName);
    if (!structure || !item) throw new ApiError(404, 'CHECK_ITEM_NOT_FOUND');
    if (structure.units.find((entry) => entry.name === unit)?.reason) throw new ApiError(409, 'UNIT_EXCLUDED');
    if (item.reason !== null && !allowReasonedItem) throw new ApiError(409, 'ITEM_NOT_RATED');
    update(item);
    return { item: structuredClone(item) };
  }
}

function summarizeStructure(structure: CheckStructure): CheckStructure {
  const items = structure.units.flatMap((unit) => unit.items);
  const ratings = items.flatMap((item) => item.ratings);
  const excludedUnitNames = structure.units.filter((unit) => unit.reason).map((unit) => unit.name).sort((a, b) => a.localeCompare(b, 'de', { numeric: true }));
  return { ...structure, summary: { ...structure.summary, total: ratings.length,
    rated: ratings.filter((rating) => ['RATED', 'REASONED'].includes(rating.state)).length,
    recorded: ratings.filter((rating) => rating.value !== null).length,
    missing: ratings.filter((rating) => rating.state === 'MISSING').length,
    reasonedItems: items.filter((item) => item.reason !== null || item.ratings.some((rating) => rating.reasonLevel === 'ITEM')).length,
    notRatedRatings: ratings.filter((rating) => rating.reasonLevel === 'RATING').length,
    excludedUnits: excludedUnitNames.length, excludedUnitNames } };
}

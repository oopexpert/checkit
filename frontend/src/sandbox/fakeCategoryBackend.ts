import { ApiError } from '../api/client';
import type { CategorySummary } from '../api/categories';
import type { CategoryTypeAssignment } from '../api/categoryTypes';
import type { CheckElement } from '../api/checkElements';

export class FakeCategoryBackend {
  private categories: CategorySummary[];
  private checkElementTypes: { name: string; unit: string | null; version: number }[] = [];
  private unitsUnderTest: { name: string; category: string; version: number }[] = [];
  private categoryTypes: CategoryTypeAssignment[] = [];
  private checkElements: CheckElement[] = [];
  private failures: { list?: number; create?: number; get?: number; rename?: number; updateType?: number; renameUnit?: number;
    categoryTypes?: number; assignCategoryType?: number; updateCategoryType?: number; checkTypes?: number;
    checkElements?: number; createCheckElement?: number; updateCheckElement?: number; deleteCheckElement?: number; deleteUnit?: number; deleteCategory?: number; deleteCheckElementType?: number } = {};
  private categoryTypeFailure?: { status: number; code: string; field: string; fieldCode: string };
  private categoryTypeRemoveFailure?: number;
  private categoryTypeRemoveConflict?: { references: { kind: string; name: string }[]; total: number; totals?: Record<string, number> };
  private categoryDeleteConflict?: { references: { kind: string; name: string }[]; total: number; totals?: Record<string, number> };
  private checkElementTypeDeleteConflict?: { references: { kind: string; name: string }[]; total: number };
  private checkElementFailure?: { status: number; code: string; field: string; fieldCode: string };
  delayMs = 0;

  constructor(names: string[] = []) {
    this.categories = names.map((name, version) => ({ name, version }));
  }

  setFailures(failures: { list?: number; create?: number; get?: number; rename?: number; updateType?: number; renameUnit?: number;
    categoryTypes?: number; assignCategoryType?: number; updateCategoryType?: number; checkTypes?: number;
    checkElements?: number; createCheckElement?: number; updateCheckElement?: number; deleteCheckElement?: number; deleteUnit?: number; deleteCategory?: number; deleteCheckElementType?: number }): void { this.failures = { ...failures }; }
  setCategoryTypeFailure(failure?: { status: number; code: string; field: string; fieldCode: string }): void { this.categoryTypeFailure = failure ? { ...failure } : undefined; }
  setCategoryTypeRemoveFailure(status?: number): void { this.categoryTypeRemoveFailure = status; }
  setCategoryTypeRemoveConflict(references?: string[], total = references?.length ?? 0): void {
    this.categoryTypeRemoveConflict = references
      ? { references: references.map((name) => ({ kind: 'UNIT_UNDER_TEST', name })), total }
      : undefined;
  }
  setCategoryTypeProfileConflict(names: string[], withUnits = false, profileTotal = names.length): void {
    const references = [...(withUnits ? [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }] : []), ...names.map((name) => ({ kind: 'PROFILE', name }))];
    this.categoryTypeRemoveConflict = { references, total: (withUnits ? 1 : 0) + profileTotal,
      ...(withUnits ? { totals: { UNIT_UNDER_TEST: 1, PROFILE: profileTotal } } : {}) };
  }
  setCategoryDeleteConflict(references?: string[], total = references?.length ?? 0): void {
    this.categoryDeleteConflict = references
      ? { references: references.map((name) => ({ kind: 'UNIT_UNDER_TEST', name })), total }
      : undefined;
  }
  setCategoryProfileConflict(names: string[], withUnits = false, profileTotal = names.length): void {
    const references = [...(withUnits ? [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }] : []), ...names.map((name) => ({ kind: 'PROFILE', name }))];
    this.categoryDeleteConflict = { references, total: (withUnits ? 1 : 0) + profileTotal,
      ...(withUnits ? { totals: { UNIT_UNDER_TEST: 1, PROFILE: profileTotal } } : {}) };
  }
  setCheckElementTypeDeleteConflict(references?: string[], total = references?.length ?? 0): void {
    this.checkElementTypeDeleteConflict = references
      ? { references: references.map((name) => ({ kind: 'CATEGORY', name })), total }
      : undefined;
  }
  setCheckElementFailure(failure?: { status: number; code: string; field: string; fieldCode: string }): void { this.checkElementFailure = failure ? { ...failure } : undefined; }
  replace(names: string[]): void { this.categories = names.map((name, version) => ({ name, version })); }
  replaceCheckElementTypes(names: string[], unit: string | null = null): void {
    this.checkElementTypes = names.map((name) => ({ name, unit, version: 0 }));
  }
  replaceUnitsUnderTest(names: string[], category = 'Büro'): void { this.unitsUnderTest = names.map((name) => ({ name, category, version: 0 })); }
  replaceCategoryTypes(items: CategoryTypeAssignment[]): void { this.categoryTypes = items.map((item) => ({ ...item })); }
  replaceCheckElements(items: CheckElement[]): void { this.checkElements = items.map((item) => ({ ...item })); }
  async listCheckElements(client: string, unit: string) {
    await this.wait();
    if (this.failures.checkElements) throw this.error(this.failures.checkElements, 'UNIT_UNDER_TEST_NOT_FOUND');
    const found = this.unitsUnderTest.find((entry) => this.key(entry.name) === this.key(unit));
    if (!found) throw new ApiError(404, 'UNIT_UNDER_TEST_NOT_FOUND');
    return { client: { name: client }, unitUnderTest: { name: found.name, category: { name: found.category } },
      checkElements: [...this.checkElements].sort((a, b) => a.checkElementType.localeCompare(b.checkElementType, 'de', { sensitivity: 'base' })) };
  }
  async listCategoryTypeAssignments(client: string, category: string) {
    return this.listCategoryTypes(client, category).then((result) => result.checkElementTypes);
  }
  async createCheckElement(_client: string, _unit: string, type: string, defaultQuantity: number | null): Promise<CheckElement> {
    await this.wait();
    if (this.checkElementFailure) {
      const { status, code, field, fieldCode } = this.checkElementFailure;
      throw new ApiError(status, code, [{ field, code: fieldCode, ...(fieldCode === 'DEFAULT_QUANTITY_OUT_OF_RANGE' ? { params: { min: 0, max: 1_000_000, maxDecimals: 6 } } : {}) }]);
    }
    if (this.failures.createCheckElement === 503) throw new ApiError(503, 'SERVICE_UNAVAILABLE');
    if (this.failures.createCheckElement === 409) {
      if (!this.checkElements.some((item) => item.checkElementType === type)) {
        const assigned = this.categoryTypes.find((item) => item.name === type);
        if (assigned) this.checkElements.push({ checkElementType: type, unit: assigned.unit, defaultQuantity, version: 0 });
      }
      throw new ApiError(409, 'CHECK_ELEMENT_ALREADY_EXISTS', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_ALREADY_PRESENT' }]);
    }
    if (this.failures.createCheckElement === 422) {
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_TYPE_UNKNOWN' }]);
    }
    const assigned = this.categoryTypes.find((item) => item.name === type);
    if (!assigned) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_TYPE_UNKNOWN' }]);
    if (this.checkElements.some((item) => item.checkElementType === type)) throw new ApiError(409, 'CHECK_ELEMENT_ALREADY_EXISTS', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_ALREADY_PRESENT' }]);
    if (defaultQuantity !== null && (!Number.isFinite(defaultQuantity) || defaultQuantity <= 0 || defaultQuantity > 1_000_000 || decimalPlaces(defaultQuantity) > 6)) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'defaultQuantity', code: 'DEFAULT_QUANTITY_OUT_OF_RANGE', params: { min: 0, max: 1_000_000, maxDecimals: 6 } }]);
    const created = { checkElementType: type, unit: assigned.unit, defaultQuantity, version: 0 };
    this.checkElements.push(created);
    return { ...created };
  }
  async updateCheckElementDefaultQuantity(_client: string, _unit: string, type: string, defaultQuantity: number | null, version: number): Promise<CheckElement> {
    await this.wait();
    if (this.failures.updateCheckElement === 503) throw new ApiError(503, 'SERVICE_UNAVAILABLE');
    const index = this.checkElements.findIndex((item) => item.checkElementType === type);
    if (index < 0 || this.failures.updateCheckElement === 404) throw new ApiError(404, 'CHECK_ELEMENT_NOT_FOUND');
    const current = this.checkElements[index];
    if (this.failures.updateCheckElement === 409 || current.version !== version) throw new ApiError(409, 'VERSION_CONFLICT');
    if (defaultQuantity !== null && (!Number.isFinite(defaultQuantity) || defaultQuantity <= 0 || defaultQuantity > 1_000_000 || decimalPlaces(defaultQuantity) > 6)) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'defaultQuantity', code: 'DEFAULT_QUANTITY_OUT_OF_RANGE', params: { min: 0, max: 1_000_000, maxDecimals: 6 } }]);
    if (current.defaultQuantity === defaultQuantity) return { ...current };
    const updated = { ...current, defaultQuantity, version: current.version + 1 };
    this.checkElements[index] = updated;
    return { ...updated };
  }
  async deleteCheckElement(_client: string, _unit: string, type: string): Promise<void> {
    await this.wait();
    if (this.failures.deleteCheckElement === 503) throw new ApiError(503, 'SERVICE_UNAVAILABLE');
    const index = this.checkElements.findIndex((item) => item.checkElementType === type);
    if (index < 0 || this.failures.deleteCheckElement === 404) throw new ApiError(404, 'CHECK_ELEMENT_NOT_FOUND');
    this.checkElements.splice(index, 1);
  }
  async listCategoryTypes(client: string, category: string) {
    await this.wait();
    if (this.failures.categoryTypes) throw this.error(this.failures.categoryTypes, 'CATEGORY_NOT_FOUND');
    if (!this.categories.some((item) => item.name === category) && this.categories.length > 0) throw new ApiError(404, 'CATEGORY_NOT_FOUND');
    return { client: { name: client }, category: { name: category }, checkElementTypes: [...this.categoryTypes].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' })) };
  }
  async assignCategoryType(_client: string, _category: string, name: string, importance: number, level = 5): Promise<CategoryTypeAssignment> {
    await this.wait();
    if (this.categoryTypeFailure) {
      const { status, code, field, fieldCode } = this.categoryTypeFailure;
      throw new ApiError(status, code, [{ field, code: fieldCode, ...(/_OUT_OF_RANGE$/.test(fieldCode) ? { params: { min: 1, max: 10 } } : {}) }]);
    }
    const failure = this.failures.assignCategoryType;
    if (failure === 409) {
      const type = this.checkElementTypes.find((item) => item.name === name);
      if (type && !this.categoryTypes.some((item) => item.name === name)) this.categoryTypes.push({ ...type, importance, level, version: 0 });
      throw new ApiError(409, 'CATEGORY_TYPE_ALREADY_EXISTS', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED' }]);
    }
    if (failure === 422) {
      this.checkElementTypes = this.checkElementTypes.filter((item) => item.name !== name);
      throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_TYPE_UNKNOWN' }]);
    }
    if (failure === 503) throw new ApiError(503, 'SERVICE_UNAVAILABLE');
    if (!this.checkElementTypes.some((item) => item.name === name)) throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_TYPE_UNKNOWN' }]);
    if (this.categoryTypes.some((item) => item.name === name)) throw new ApiError(409, 'CATEGORY_TYPE_ALREADY_EXISTS', [{ field: 'checkElementType', code: 'CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED' }]);
    const rangeErrors = [...importanceErrors(importance), ...levelErrors(level)];
    if (rangeErrors.length) throw new ApiError(422, 'VALIDATION_FAILED', rangeErrors);
    const type = this.checkElementTypes.find((item) => item.name === name)!;
    const created = { name, unit: type.unit, importance, level, version: 0 };
    this.categoryTypes = [...this.categoryTypes, created];
    return { ...created };
  }
  async updateCategoryType(_client: string, _category: string, name: string, values: { importance: number; level: number }, version: number): Promise<CategoryTypeAssignment> {
    await this.wait();
    if (this.failures.updateCategoryType === 503) throw new ApiError(503, 'SERVICE_UNAVAILABLE');
    const index = this.categoryTypes.findIndex((item) => item.name === name);
    if (index < 0 || this.failures.updateCategoryType === 404) throw new ApiError(404, 'CATEGORY_TYPE_NOT_FOUND');
    const current = this.categoryTypes[index];
    const rangeErrors = [...importanceErrors(values.importance), ...levelErrors(values.level)];
    if (rangeErrors.length) throw new ApiError(422, 'VALIDATION_FAILED', rangeErrors);
    if (current.importance === values.importance && current.level === values.level) return { ...current };
    if (this.failures.updateCategoryType === 409 || current.version !== version) throw new ApiError(409, 'VERSION_CONFLICT');
    const updated = { ...current, importance: values.importance, level: values.level, version: current.version + 1 };
    this.categoryTypes[index] = updated;
    return { ...updated };
  }
  async deleteCategoryType(_client: string, _category: string, name: string): Promise<void> {
    await this.wait();
    if (this.categoryTypeRemoveFailure === 503) throw new ApiError(503, 'SERVICE_UNAVAILABLE');
    const index = this.categoryTypes.findIndex((item) => item.name === name);
    if (index < 0 || this.categoryTypeRemoveFailure === 404) throw new ApiError(404, 'CATEGORY_TYPE_NOT_FOUND');
    if (this.categoryTypeRemoveConflict) throw new ApiError(409, 'CATEGORY_TYPE_IN_USE', [], undefined, this.categoryTypeRemoveConflict);
    this.categoryTypes.splice(index, 1);
  }
  async listUnitsUnderTest(client: string) {
    await this.wait();
    if (this.failures.list) throw new ApiError(this.failures.list, this.failures.list === 404 ? 'CLIENT_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    return { client: { name: client }, unitsUnderTest: [...this.unitsUnderTest] };
  }
  async createUnitUnderTest(_client: string, rawName: string, category: string) {
    await this.wait();
    if (this.failures.create) throw new ApiError(this.failures.create, 'SERVICE_UNAVAILABLE');
    const name = rawName.trim().normalize('NFC');
    const fail = (field: string, code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field, code }], 'sandbox-request'); };
    if (!name) fail('name', 'NAME_REQUIRED');
    if ([...name].length > 100) fail('name', 'NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('name', 'NAME_INVALID');
    if (['new', '.', '..'].includes(name.toLowerCase())) fail('name', 'NAME_RESERVED');
    if (!category.trim()) fail('category', 'CATEGORY_REQUIRED');
    if (!this.categories.some((item) => this.key(item.name) === this.key(category))) fail('category', 'CATEGORY_UNKNOWN');
    if (this.unitsUnderTest.some((item) => this.key(item.name) === this.key(name)))
      throw new ApiError(409, 'UNIT_UNDER_TEST_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    const created = { name, category, version: 0 }; this.unitsUnderTest.push(created); return created;
  }
  async getUnitUnderTest(_client: string, unit: string) {
    await this.wait();
    if (this.failures.get) throw new ApiError(this.failures.get, this.failures.get === 404 ? 'UNIT_UNDER_TEST_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    const found = this.unitsUnderTest.find((entry) => this.key(entry.name) === this.key(unit));
    if (!found) throw new ApiError(404, 'UNIT_UNDER_TEST_NOT_FOUND');
    return { ...found };
  }
  async deleteUnitUnderTest(_client: string, unit: string): Promise<void> {
    await this.wait();
    if (this.failures.deleteUnit) throw new ApiError(this.failures.deleteUnit, this.failures.deleteUnit === 404 ? 'UNIT_UNDER_TEST_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    const index = this.unitsUnderTest.findIndex((entry) => this.key(entry.name) === this.key(unit));
    if (index < 0) throw new ApiError(404, 'UNIT_UNDER_TEST_NOT_FOUND');
    this.unitsUnderTest.splice(index, 1);
    this.checkElements = [];
  }
  async renameUnitUnderTest(_client: string, unit: string, input: string, version: number) {
    await this.wait();
    if (this.failures.renameUnit) throw new ApiError(this.failures.renameUnit, this.failures.renameUnit === 404 ? 'UNIT_UNDER_TEST_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    const index = this.unitsUnderTest.findIndex((entry) => this.key(entry.name) === this.key(unit));
    if (index < 0) throw new ApiError(404, 'UNIT_UNDER_TEST_NOT_FOUND');
    const current = this.unitsUnderTest[index]; const name = input.trim().normalize('NFC');
    const fail = (code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'sandbox-request'); };
    if (!name || [...name].every((character) => /\s/u.test(character) || /\p{Z}/u.test(character))) fail('NAME_REQUIRED');
    if ([...name].length > 100) fail('NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('NAME_INVALID');
    if (['new', '.', '..'].includes(name.toLowerCase())) fail('NAME_RESERVED');
    if (current.name === name) return { ...current };
    if (current.version !== version) throw new ApiError(409, 'VERSION_CONFLICT');
    if (this.unitsUnderTest.some((entry, other) => other !== index && this.key(entry.name) === this.key(name)))
      throw new ApiError(409, 'UNIT_UNDER_TEST_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    const updated = { ...current, name, version: current.version + 1 }; this.unitsUnderTest[index] = updated; return { ...updated };
  }
  changeUnitUnderTestBetweenRequests(unit: string): void {
    const index = this.unitsUnderTest.findIndex((entry) => this.key(entry.name) === this.key(unit));
    if (index >= 0) this.unitsUnderTest[index] = { ...this.unitsUnderTest[index], version: this.unitsUnderTest[index].version + 1 };
  }
  async listCheckElementTypes(client: string) {
    await this.wait();
    const failure = this.failures.checkTypes ?? this.failures.list;
    if (failure) throw new ApiError(failure, failure === 404 ? 'CLIENT_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    return { client: { name: client }, checkElementTypes: [...this.checkElementTypes].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' })) };
  }
  async createCheckElementType(_client: string, rawName: string, rawUnit: string) {
    await this.wait();
    if (this.failures.create) throw new ApiError(this.failures.create, 'SERVICE_UNAVAILABLE');
    const name = rawName.trim().normalize('NFC'); const unit = rawUnit.trim() || null;
    const fail = (field: string, code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field, code }], 'sandbox-request'); };
    if (!name) fail('name', 'NAME_REQUIRED'); if ([...name].length > 100) fail('name', 'NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('name', 'NAME_INVALID'); if (['new', '.', '..'].includes(name.toLowerCase())) fail('name', 'NAME_RESERVED');
    if (unit && [...unit].length > 20) fail('unit', 'UNIT_TOO_LONG');
    const key = (value: string) => value.trim().normalize('NFC').toLowerCase();
    if (this.checkElementTypes.some((entry) => key(entry.name) === key(name)))
      throw new ApiError(409, 'CHECK_ELEMENT_TYPE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    const created = { name, unit, version: 0 }; this.checkElementTypes.push(created); return created;
  }
  async getCheckElementType(_client: string, type: string) {
    await this.wait();
    if (this.failures.get) throw new ApiError(this.failures.get, this.failures.get === 404 ? 'CHECK_ELEMENT_TYPE_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    const found = this.checkElementTypes.find((entry) => this.key(entry.name) === this.key(type));
    if (!found) throw new ApiError(404, 'CHECK_ELEMENT_TYPE_NOT_FOUND');
    return { ...found };
  }
  async deleteCheckElementType(_client: string, type: string): Promise<void> {
    await this.wait();
    if (this.failures.deleteCheckElementType) throw this.error(this.failures.deleteCheckElementType, 'CHECK_ELEMENT_TYPE_NOT_FOUND');
    const index = this.checkElementTypes.findIndex((entry) => this.key(entry.name) === this.key(type));
    if (index < 0) throw new ApiError(404, 'CHECK_ELEMENT_TYPE_NOT_FOUND');
    if (this.checkElementTypeDeleteConflict) throw new ApiError(409, 'CHECK_ELEMENT_TYPE_IN_USE', [], undefined, this.checkElementTypeDeleteConflict);
    this.checkElementTypes.splice(index, 1);
  }
  async updateCheckElementType(_client: string, type: string, input: { name: string; unit: string | null; version: number }) {
    await this.wait();
    if (this.failures.updateType) throw new ApiError(this.failures.updateType, 'SERVICE_UNAVAILABLE');
    const index = this.checkElementTypes.findIndex((entry) => this.key(entry.name) === this.key(type));
    if (index < 0) throw new ApiError(404, 'CHECK_ELEMENT_TYPE_NOT_FOUND');
    const current = this.checkElementTypes[index]; const name = input.name.trim().normalize('NFC');
    const unitValue = input.unit?.trim() || null;
    const fail = (field: string, code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field, code }], 'sandbox-request'); };
    if (!name) fail('name', 'NAME_REQUIRED'); if ([...name].length > 100) fail('name', 'NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('name', 'NAME_INVALID'); if (['new', '.', '..'].includes(name.toLowerCase())) fail('name', 'NAME_RESERVED');
    if (unitValue && [...unitValue].length > 20) fail('unit', 'UNIT_TOO_LONG');
    if (this.checkElementTypes.some((entry, other) => other !== index && this.key(entry.name) === this.key(name)))
      throw new ApiError(409, 'CHECK_ELEMENT_TYPE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    if (current.version !== input.version) throw new ApiError(409, 'VERSION_CONFLICT');
    if (current.name === name && current.unit === unitValue) return { ...current };
    const updated = { name, unit: unitValue, version: current.version + 1 };
    this.checkElementTypes[index] = updated; return { ...updated };
  }
  changeCheckElementTypeBetweenRequests(type: string): void {
    const index = this.checkElementTypes.findIndex((entry) => this.key(entry.name) === this.key(type));
    if (index >= 0) this.checkElementTypes[index] = { ...this.checkElementTypes[index], version: this.checkElementTypes[index].version + 1 };
  }

  async list(client: string) {
    await this.wait();
    if (this.failures.list) throw new ApiError(this.failures.list, this.failures.list === 404 ? 'CLIENT_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    return { client: { name: client }, categories: [...this.categories].sort((a, b) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' })) };
  }

  async create(_client: string, input: string): Promise<CategorySummary> {
    await this.wait();
    if (this.failures.create) throw new ApiError(this.failures.create, 'SERVICE_UNAVAILABLE');
    const name = input.trim().normalize('NFC');
    const fail = (code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'sandbox-request'); };
    if (!name || [...name].every((character) => /\s/u.test(character) || /\p{Z}/u.test(character))) fail('NAME_REQUIRED');
    if ([...name].length > 100) fail('NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('NAME_INVALID');
    if (['new', '.', '..'].includes(name.toLowerCase())) fail('NAME_RESERVED');
    const key = (value: string) => value.trim().normalize('NFC').toLowerCase();
    if (this.categories.some((category) => key(category.name) === key(name))) {
      throw new ApiError(409, 'CATEGORY_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    }
    const result = { name, version: 0 };
    this.categories = [...this.categories, result];
    return result;
  }

  async get(_client: string, category: string): Promise<CategorySummary> {
    await this.wait();
    if (this.failures.get) throw new ApiError(this.failures.get, this.failures.get === 404 ? 'CATEGORY_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    const found = this.categories.find((entry) => this.key(entry.name) === this.key(category));
    if (!found) throw new ApiError(404, 'CATEGORY_NOT_FOUND');
    return { ...found };
  }

  async deleteCategory(_client: string, category: string): Promise<void> {
    await this.wait();
    if (this.failures.deleteCategory) throw this.error(this.failures.deleteCategory, 'CATEGORY_NOT_FOUND');
    const index = this.categories.findIndex((entry) => this.key(entry.name) === this.key(category));
    if (index < 0) throw new ApiError(404, 'CATEGORY_NOT_FOUND');
    if (this.categoryDeleteConflict) throw new ApiError(409, 'CATEGORY_IN_USE', [], undefined, this.categoryDeleteConflict);
    this.categories.splice(index, 1);
    this.categoryTypes = [];
  }

  async rename(_client: string, category: string, input: string, version: number): Promise<CategorySummary> {
    await this.wait();
    if (this.failures.rename) throw new ApiError(this.failures.rename, this.failures.rename === 404 ? 'CATEGORY_NOT_FOUND' : 'SERVICE_UNAVAILABLE');
    const index = this.categories.findIndex((entry) => this.key(entry.name) === this.key(category));
    if (index < 0) throw new ApiError(404, 'CATEGORY_NOT_FOUND');
    const current = this.categories[index];
    const name = input.trim().normalize('NFC');
    const fail = (code: string) => { throw new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'sandbox-request'); };
    if (!name || [...name].every((character) => /\s/u.test(character) || /\p{Z}/u.test(character))) fail('NAME_REQUIRED');
    if ([...name].length > 100) fail('NAME_TOO_LONG');
    if (/[\/\\\p{Cc}]/u.test(name)) fail('NAME_INVALID');
    if (['new', '.', '..'].includes(name.toLowerCase())) fail('NAME_RESERVED');
    if (name === current.name) return { ...current };
    if (current.version !== version) throw new ApiError(409, 'VERSION_CONFLICT');
    if (this.categories.some((entry, other) => other !== index && this.key(entry.name) === this.key(name))) {
      throw new ApiError(409, 'CATEGORY_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'sandbox-request');
    }
    const updated = { name, version: current.version + 1 };
    this.categories = this.categories.map((entry, other) => other === index ? updated : entry);
    return updated;
  }

  changeBetweenRequests(category: string): void {
    const index = this.categories.findIndex((entry) => this.key(entry.name) === this.key(category));
    if (index >= 0) this.categories[index] = { ...this.categories[index], version: this.categories[index].version + 1 };
  }

  private key(value: string): string { return value.trim().normalize('NFC').toLowerCase(); }

  private error(status: number, notFoundCode: string): ApiError {
    return new ApiError(status, status === 404 ? notFoundCode : 'SERVICE_UNAVAILABLE');
  }

  private wait(): Promise<void> { return new Promise((resolve) => setTimeout(resolve, this.delayMs)); }
}

function importanceErrors(value: number | undefined): { field: string; code: string; params?: Record<string, number> }[] {
  if (value === undefined || value === null) return [{ field: 'importance', code: 'IMPORTANCE_REQUIRED' }];
  if (!Number.isInteger(value) || value < 1 || value > 10) return [{ field: 'importance', code: 'IMPORTANCE_OUT_OF_RANGE', params: { min: 1, max: 10 } }];
  return [];
}

function levelErrors(value: number | undefined): { field: string; code: string; params?: Record<string, number> }[] {
  if (value === undefined || value === null) return [{ field: 'level', code: 'LEVEL_REQUIRED' }];
  if (!Number.isInteger(value) || value < 1 || value > 10) return [{ field: 'level', code: 'LEVEL_OUT_OF_RANGE', params: { min: 1, max: 10 } }];
  return [];
}

function decimalPlaces(value: number): number {
  const text = String(value);
  const exponent = Number(text.split('e')[1] ?? 0);
  const fractionLength = text.split('.')[1]?.split('e')[0].length ?? 0;
  return Math.max(0, fractionLength - exponent);
}

import type { TFunction } from 'i18next';
import type { ApiError } from '../api/client';

export interface FieldMessageConfig {
  fallbackKey: string;
  overrides?: Record<string, string>;
  params?: Record<string, string | number>;
}

export interface MappedFieldErrors {
  errors: Record<string, string>;
  hasUnknownField: boolean;
}

export const categoryFieldErrorOverrides: Record<string, string> = {
  NAME_TAKEN: 'categories.errors.nameTaken',
  NAME_INVALID: 'categories.errors.nameInvalid',
};
export const categoryTypeFieldErrorOverrides: Record<string, string> = {
  CHECK_ELEMENT_TYPE_REQUIRED: 'categories.types.errors.typeRequired',
  CHECK_ELEMENT_TYPE_UNKNOWN: 'categories.types.errors.typeUnknown',
  CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED: 'categories.types.errors.typeAssigned',
  IMPORTANCE_REQUIRED: 'categories.types.errors.importanceRequired',
  IMPORTANCE_OUT_OF_RANGE: 'categories.types.errors.importanceRange',
  LEVEL_REQUIRED: 'categories.types.errors.levelRequired',
  LEVEL_OUT_OF_RANGE: 'categories.types.errors.levelRange',
};
export const checkElementTypeFieldErrorOverrides: Record<string, string> = {
  NAME_TAKEN: 'checkElementTypes.errors.nameTaken',
  NAME_INVALID: 'checkElementTypes.errors.nameInvalid',
  NAME_RESERVED: 'checkElementTypes.errors.nameReserved',
};
export const unitUnderTestFieldErrorOverrides: Record<string, string> = {
  NAME_TAKEN: 'unitsUnderTest.errors.nameTaken',
  NAME_INVALID: 'unitsUnderTest.errors.nameInvalid',
  NAME_RESERVED: 'unitsUnderTest.errors.nameReserved',
};
export const checkElementFieldErrorOverrides: Record<string, string> = {
  CHECK_ELEMENT_TYPE_REQUIRED: 'unitsUnderTest.checkElements.errors.typeRequired',
  CHECK_ELEMENT_TYPE_UNKNOWN: 'unitsUnderTest.checkElements.errors.typeUnknown',
  CHECK_ELEMENT_ALREADY_PRESENT: 'unitsUnderTest.checkElements.errors.alreadyPresent',
  DEFAULT_QUANTITY_OUT_OF_RANGE: 'unitsUnderTest.checkElements.errors.defaultQuantityRange',
};

const apiMessageKeys: Record<string, string> = {
  CSRF_INVALID: 'errors.action.CSRF_INVALID',
  FORBIDDEN: 'errors.forbidden.explanation',
  SERVICE_UNAVAILABLE: 'errors.action.GENERIC',
  BACKEND_UNREACHABLE: 'errors.action.GENERIC',
  CLIENT_ALREADY_EXISTS: 'clients.errors.nameTaken',
  CATEGORY_ALREADY_EXISTS: 'categories.errors.nameTaken',
  CHECK_ELEMENT_TYPE_ALREADY_EXISTS: 'checkElementTypes.errors.nameTaken',
  UNIT_UNDER_TEST_ALREADY_EXISTS: 'unitsUnderTest.errors.nameTaken',
  PROFILE_ALREADY_EXISTS: 'profiles.errors.nameTaken',
  QUALITY_ELEMENT_TYPE_ALREADY_EXISTS: 'qualityElementTypes.errors.nameTaken',
  CLIENT_NOT_FOUND: 'clients.notFound',
  CATEGORY_NOT_FOUND: 'categories.notFound',
  CATEGORY_TYPE_NOT_FOUND: 'categories.types.assignmentNotFound',
  CATEGORY_TYPE_ALREADY_EXISTS: 'categories.types.errors.generic',
  CHECK_ELEMENT_TYPE_NOT_FOUND: 'checkElementTypes.notFound',
  UNIT_UNDER_TEST_NOT_FOUND: 'unitsUnderTest.notFound',
  PROFILE_NOT_FOUND: 'profiles.notFound',
  CHECK_ELEMENT_NOT_FOUND: 'unitsUnderTest.checkElements.notFound',
  CHECK_COMPLETED: 'checks.summary.errors.CHECK_COMPLETED',
  VERSION_CONFLICT: 'clients.versionConflict',
  RIGHTS_SETUP_UNAVAILABLE: 'clients.errors.rightsSetupUnavailable',
  ASSIGNMENT_INCOMPLETE: 'assignment.errors.incomplete',
  ASSIGNMENT_NOT_FOUND: 'assignment.errors.notFound',
  USER_SELECTION_UNAVAILABLE: 'assignment.errors.userSelectionUnavailable',
};

const fieldMessageKeys: Record<string, string> = {
  CURRENT_PASSWORD_REQUIRED: 'auth.password.currentRequired',
  CURRENT_PASSWORD_WRONG: 'auth.password.currentWrong',
  PASSWORD_REQUIRED: 'auth.password.newRequired',
  PASSWORD_TOO_SHORT: 'auth.password.tooShort',
  PASSWORD_TOO_LONG: 'auth.password.tooLong',
  PASSWORD_UNCHANGED: 'auth.password.unchanged',
  USERNAME_REQUIRED: 'users.errors.usernameRequired',
  USERNAME_TOO_SHORT: 'users.errors.usernameTooShort',
  USERNAME_TOO_LONG: 'users.errors.usernameTooLong',
  USERNAME_INVALID_CHARS: 'users.errors.usernameInvalid',
  USERNAME_RESERVED: 'users.errors.usernameReserved',
  USERNAME_TAKEN: 'users.errors.usernameTaken',
  USERNAME_UNKNOWN: 'assignment.errors.usernameUnknown',
  ASSIGNMENT_ALREADY_EXISTS: 'assignment.errors.alreadyExists',
  ADMINISTRATOR_CANNOT_MANAGE: 'assignment.errors.administratorCannotManage',
  ADMINISTRATOR_CANNOT_ASSOCIATE: 'associates.errors.administratorCannotAssociate',
  ASSOCIATE_VIA_MANAGER: 'associates.errors.associateViaManager',
  NAME_REQUIRED: 'clients.errors.nameRequired',
  NAME_TOO_LONG: 'clients.errors.nameTooLong',
  NAME_INVALID: 'clients.errors.nameInvalid',
  NAME_RESERVED: 'clients.errors.nameReserved',
  NAME_TAKEN: 'clients.errors.nameTaken',
  PROFILE_NOT_FOUND: 'profiles.notFound',
  UNIT_TOO_LONG: 'checkElementTypes.errors.unitTooLong',
};

export function apiErrorMessage(code: string, t: TFunction, fallbackKey = 'errors.action.GENERIC', overrides: Record<string, string> = {}): string {
  const key = code === 'CSRF_INVALID' ? apiMessageKeys[code] : overrides[code] ?? apiMessageKeys[code] ?? fallbackKey;
  return t(key as never);
}

export function fieldErrorMessage(
  code: string,
  params: Record<string, string | number> | undefined,
  t: TFunction,
  fallbackKey: string,
  overrides: Record<string, string> = {},
): string {
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  return translate(overrides[code] ?? fieldMessageKeys[code] ?? fallbackKey, params ?? {});
}

export function mapApiFieldErrors(
  error: ApiError,
  fields: Record<string, FieldMessageConfig>,
  t: TFunction,
): MappedFieldErrors {
  const errors: Record<string, string> = {};
  let hasUnknownField = false;

  for (const fieldError of error.fieldErrors) {
    const config = fields[fieldError.field];
    if (!config) {
      hasUnknownField = true;
      continue;
    }
    errors[fieldError.field] = fieldErrorMessage(
      fieldError.code,
      { ...fieldError.params, ...config.params },
      t,
      config.fallbackKey,
      config.overrides,
    );
  }

  return { errors, hasUnknownField };
}

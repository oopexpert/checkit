import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import type { CategoryTypeAssignment } from '../../api/categoryTypes';
import type { CheckElementTypeSummary } from '../../api/checkElementTypes';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FilterCombobox } from '../../components/UserCombobox';
import { FormField } from '../../components/FormField';
import { categoryTypeFieldErrorOverrides, fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';

export interface CategoryTypesSectionDeps {
  client: string;
  canonicalClient: string;
  category: string;
  categoryName?: string;
  clientName?: string;
  assignments?: CategoryTypeAssignment[];
  types?: CheckElementTypeSummary[];
  typePath?: string;
  load(client: string, category: string): Promise<{ client: { name: string }; category: { name: string }; checkElementTypes: CategoryTypeAssignment[] }>;
  loadTypes(client: string): Promise<{ client: { name: string }; checkElementTypes: CheckElementTypeSummary[] }>;
  assign(client: string, category: string, type: string, importance: number): Promise<CategoryTypeAssignment>;
  updateImportance(client: string, category: string, type: string, importance: number, version: number): Promise<CategoryTypeAssignment>;
  onChanged(assignments: CategoryTypeAssignment[]): void;
  onReload(): void;
}

interface FieldErrors { checkElementType?: string; importance?: string }

export function CategoryTypesSection({ deps }: { deps: CategoryTypesSectionDeps }) {
  const { t } = useTranslation();
  const [localAssignments, setLocalAssignments] = useState<CategoryTypeAssignment[]>();
  useEffect(() => setLocalAssignments(deps.assignments), [deps.assignments]);
  const assignments = [...(localAssignments ?? deps.assignments ?? [])].sort(compareType);
  const allTypes = deps.types ?? [];
  const [selectedType, setSelectedType] = useState('');
  const [importance, setImportance] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [editing, setEditing] = useState<string>();
  const [editImportance, setEditImportance] = useState('');
  const [editError, setEditError] = useState('');
  const [editUnavailable, setEditUnavailable] = useState(false);
  const [editPending, setEditPending] = useState(false);
  const [newlyAssigned, setNewlyAssigned] = useState<string>();
  const [focusRestoreName, setFocusRestoreName] = useState<string>();
  const [optionsState, setOptionsState] = useState<'ready' | 'loading' | 'error'>('ready');
  const [resetKey, setResetKey] = useState(0);
  const [refreshedTypes, setRefreshedTypes] = useState<CheckElementTypeSummary[] | undefined>();
  const typeInput = useRef<HTMLInputElement>(null);
  const importanceInput = useRef<HTMLInputElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const { pending, submit } = useSubmit(submitButton);
  const focusFirstError = useFocusFirstError([typeInput, importanceInput], submitButton);
  const assignedNames = new Set(assignments.map(({ name }) => name));
  const updateAssignments = (next: CategoryTypeAssignment[]) => {
    const sorted = [...next].sort(compareType);
    setLocalAssignments(sorted);
    deps.onChanged(sorted);
  };
  useLayoutEffect(() => {
    if (editing || !focusRestoreName) return;
    focusChangeButton(focusRestoreName);
    setFocusRestoreName(undefined);
  }, [editing, focusRestoreName]);

  const reloadData = async () => {
    setOptionsState('loading');
    try {
      const [list, typeList] = await Promise.all([deps.load(deps.canonicalClient || deps.client, deps.category), deps.loadTypes(deps.canonicalClient || deps.client)]);
      updateAssignments(list.checkElementTypes);
      setOptionsState('ready');
      setResetKey((key) => key + 1);
      setRefreshedTypes([...typeList.checkElementTypes]);
      setEditing(undefined); setEditError(''); setEditUnavailable(false);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && error.code === 'CATEGORY_NOT_FOUND') { deps.onReload(); return; }
      setOptionsState('error');
    }
  };
  const availableTypes = refreshedTypes ?? allTypes;
  const availableChoices = availableTypes.filter(({ name }) => !assignedNames.has(name)).map(({ name, unit }) => displayType(name, unit));
  const choiceToName = (choice: string) => availableTypes.find(({ name, unit }) => displayType(name, unit) === choice)?.name ?? '';

  const validateImportance = (value: string): string | undefined => {
    if (!value.trim()) return fieldErrorMessage('IMPORTANCE_REQUIRED', undefined, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides);
    const number = Number(value);
    if (!Number.isInteger(number) || number < 1 || number > 10) return fieldErrorMessage('IMPORTANCE_OUT_OF_RANGE', { min: 1, max: 10 }, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides);
    return undefined;
  };
  const validateForm = (withFocus: boolean) => {
    const next: FieldErrors = {};
    if (!selectedType) next.checkElementType = fieldErrorMessage('CHECK_ELEMENT_TYPE_REQUIRED', undefined, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides);
    next.importance = validateImportance(importance);
    if (!next.importance) delete next.importance;
    setErrors(next);
    if (withFocus) focusFirstError([Boolean(next.checkElementType), Boolean(next.importance)]);
    return Object.keys(next).length > 0;
  };
  const submitAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (validateForm(true)) return;
    await submit(async () => {
      try {
        const created = await deps.assign(deps.canonicalClient || deps.client, deps.category, selectedType, Number(importance));
        updateAssignments([...assignments, created]);
        setNewlyAssigned(created.name);
        setSelectedType(''); setImportance(''); setErrors({}); setFormError(''); setResetKey((key) => key + 1);
        requestAnimationFrame(() => typeInput.current?.focus());
      } catch (error) {
        if (error instanceof ApiError && error.fieldErrors.length) {
          const mapped = mapApiFieldErrors(error, {
            checkElementType: { fallbackKey: 'categories.types.errors.generic', overrides: categoryTypeFieldErrorOverrides,
              params: { type: selectedType, category: deps.categoryName ?? deps.category } },
            importance: { fallbackKey: 'categories.types.errors.generic', overrides: categoryTypeFieldErrorOverrides },
          }, t);
          setErrors({ checkElementType: mapped.errors.checkElementType, importance: mapped.errors.importance });
          if (error.fieldErrors.some((field) => field.field === 'checkElementType' && ['CHECK_ELEMENT_TYPE_UNKNOWN', 'CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED'].includes(field.code))) {
            setSelectedType(''); setResetKey((key) => key + 1);
          }
          if (mapped.hasUnknownField || !mapped.errors.checkElementType && !mapped.errors.importance) setFormError(error.code);
          focusFirstError([Boolean(mapped.errors.checkElementType), Boolean(mapped.errors.importance)]);
          if (error.status === 409 || error.status === 422) await reloadData();
          return;
        }
        if (error instanceof ApiError && error.status === 404 && ['CATEGORY_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) { deps.onReload(); return; }
        setFormError(error instanceof ApiError ? error.code : 'INTERNAL_ERROR');
        focusFirstError([]);
      }
    });
  };

  const beginEdit = (assignment: CategoryTypeAssignment, trigger: HTMLButtonElement) => {
    setNewlyAssigned(undefined); setFocusRestoreName(undefined); setEditing(assignment.name); setEditImportance(String(assignment.importance)); setEditError('');
    editTrigger.current = trigger;
    requestAnimationFrame(() => editInput.current?.focus());
  };
  const cancelEdit = () => { const name = editing; setEditing(undefined); setEditError(''); if (name) setFocusRestoreName(name); };
  const saveEdit = async (assignment: CategoryTypeAssignment) => {
    if (editPending) return;
    const error = validateImportance(editImportance);
    if (error) { setEditError(error); editInput.current?.focus(); return; }
    if (Number(editImportance) === assignment.importance) { cancelEdit(); return; }
    setEditPending(true);
    try {
      const updated = await deps.updateImportance(deps.canonicalClient || deps.client, deps.category, assignment.name, Number(editImportance), assignment.version);
      updateAssignments(assignments.map((item) => item.name === updated.name ? updated : item));
      setEditing(undefined); setEditError(''); setFocusRestoreName(updated.name);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'VERSION_CONFLICT') { setEditError(t('categories.types.versionConflict')); setEditUnavailable(true); return; }
      if (error instanceof ApiError && error.status === 404 && error.code === 'CATEGORY_TYPE_NOT_FOUND') { setEditError(t('categories.types.assignmentNotFound')); setEditUnavailable(true); return; }
      if (error instanceof ApiError && error.status === 404 && ['CATEGORY_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) { deps.onReload(); return; }
      if (error instanceof ApiError && error.fieldErrors.length) {
        const field = error.fieldErrors.find(({ field: name }) => name === 'importance');
        setEditError(field ? fieldErrorMessage(field.code, field.params, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides) : t('categories.types.errors.generic'));
        editInput.current?.focus(); return;
      }
      setEditError(t('errors.action.GENERIC'));
      editInput.current?.focus();
    } finally {
      setEditPending(false);
    }
  };

  const headingId = 'category-types-heading';
  return <section className="category-types" aria-labelledby={headingId}>
    <h2 id={headingId}>{t('categories.types.heading', { count: assignments.length })}</h2>
    <form className="user-form category-types__form" onSubmit={submitAssignment} noValidate>
      <FilterCombobox label={t('categories.types.type')} hint={t('categories.types.typeHint')} error={errors.checkElementType}
        options={availableChoices} state={optionsState} value={selectedType ? displayType(selectedType, availableTypes.find(({ name }) => name === selectedType)?.unit ?? null) : ''}
        onChange={(value) => { setNewlyAssigned(undefined); setSelectedType(choiceToName(value)); setErrors((current) => ({ ...current, checkElementType: undefined })); }}
        retry={() => void reloadData()} inputRef={typeInput} resetKey={resetKey} loadingText={t('categories.types.loadingTypes')}
        emptyText={t('categories.types.noMatchingTypes')} listLabel={t('categories.types.typeOptions')} retryLabel={t('categories.retry')}
        unavailableMessage={t('categories.types.typesUnavailable')} emptyContent={availableTypes.length === 0 && assignments.length > 0 && optionsState === 'ready'
          ? <p className="form-hint">{t('categories.types.noTypes')} <Link to={deps.typePath ?? '#'}>{t('categories.types.typesLink')}</Link></p> : undefined} />
      <FormField id="category-type-importance" label={t('categories.types.importance')} hint={t('categories.types.importanceHint')} hintId="category-type-importance-hint" error={errors.importance} errorId="category-type-importance-error">
        <input ref={importanceInput} id="category-type-importance" name="importance" type="number" inputMode="numeric" min="1" max="10" step="1" value={importance}
          onChange={(event) => { setNewlyAssigned(undefined); setImportance(event.target.value); setErrors((current) => ({ ...current, importance: undefined })); }}
          aria-invalid={Boolean(errors.importance)} aria-describedby={errors.importance ? 'category-type-importance-hint category-type-importance-error' : 'category-type-importance-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions"><button ref={submitButton} className="button" type="submit" disabled={pending}>{pending ? t('categories.types.assignPending') : t('categories.types.assign')}</button></div>
    </form>
    {assignments.length === 0 && <p role="status" aria-live="polite">{t('categories.types.empty')}{availableTypes.length === 0 && <> {t('categories.types.noTypes')} <Link to={deps.typePath ?? '#'}>{t('categories.types.typesLink')}</Link></>}</p>}
    {assignments.length > 0 && <ul className="assignment-list category-types__list">{assignments.map((assignment) => <li key={assignment.name} className={newlyAssigned === assignment.name ? 'category-types__new' : undefined}>
      <span>{displayType(assignment.name, assignment.unit)}{newlyAssigned === assignment.name && <span className="users-new" role="status"> {t('categories.types.newlyAssigned')}</span>}</span>
      {editing === assignment.name ? <div className="category-types__edit">
        {editUnavailable && <div className="category-types__conflict" role="alert"><p>{editError}</p><button className="button button--secondary" type="button" onClick={() => void reloadData()}>{t('categories.reload')}</button></div>}
        <FormField id={`importance-${safeId(assignment.name)}`} label={t('categories.types.importance')} hint={t('categories.types.importanceHint')} hintId={`importance-${safeId(assignment.name)}-hint`} error={editError && !editUnavailable ? editError : undefined} errorId={`importance-${safeId(assignment.name)}-error`}>
          <input ref={editInput} id={`importance-${safeId(assignment.name)}`} type="number" inputMode="numeric" min="1" max="10" step="1" value={editImportance}
            aria-invalid={Boolean(editError && !editUnavailable)} aria-describedby={editError && !editUnavailable ? `importance-${safeId(assignment.name)}-hint importance-${safeId(assignment.name)}-error` : `importance-${safeId(assignment.name)}-hint`}
            onChange={(event) => { setEditImportance(event.target.value); setEditError(''); setEditUnavailable(false); }}
            onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); } }} />
        </FormField>
        <div className="user-form__actions"><button className="button" type="button" disabled={editPending} onClick={() => void saveEdit(assignment)}>{editPending ? t('categories.types.savePending') : t('categories.types.save')}</button>
          <button className="button button--secondary" type="button" disabled={editPending} onClick={cancelEdit}>{t('categories.cancel')}</button></div>
      </div> : <>
        <span className="category-types__importance">{t('categories.types.importanceValue', { value: assignment.importance })}</span>
        <button ref={editTrigger} data-type-name={assignment.name} className="button button--secondary" type="button" aria-label={t('categories.types.changeAccessible', { name: assignment.name })}
          onClick={(event) => { setNewlyAssigned(undefined); beginEdit(assignment, event.currentTarget); }}>{t('categories.types.change')}</button>
      </>}
    </li>)}</ul>}
  </section>;
}

function displayType(name: string, unit: string | null): string { return `${name} (${unit ?? '–'})`; }
function focusChangeButton(name: string): void {
  [...document.querySelectorAll<HTMLButtonElement>('.category-types__list button[data-type-name]')]
    .find((button) => button.dataset.typeName === name)?.focus();
}
function safeId(value: string): string { return Array.from(value).map((character) => /[a-zA-Z0-9_-]/u.test(character) ? character : '-').join(''); }
function compareType(a: { name: string }, b: { name: string }): number { return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' }); }

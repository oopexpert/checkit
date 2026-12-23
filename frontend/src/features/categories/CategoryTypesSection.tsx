import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import type { CategoryTypeAssignment, CategoryTypeValues } from '../../api/categoryTypes';
import type { CheckElementTypeSummary } from '../../api/checkElementTypes';
import { ErrorNotice } from '../../components/ErrorNotice';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ReferenceConflictNotice } from '../../components/ReferenceConflictNotice';
import { FilterCombobox } from '../../components/UserCombobox';
import { FormField } from '../../components/FormField';
import { categoryTypeFieldErrorOverrides, fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { compareText } from '../../i18n/textCompare';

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
  assign(client: string, category: string, type: string, importance: number, level: number): Promise<CategoryTypeAssignment>;
  update(client: string, category: string, type: string, values: CategoryTypeValues, version: number): Promise<CategoryTypeAssignment>;
  remove(client: string, category: string, type: string): Promise<void>;
  onChanged(assignments: CategoryTypeAssignment[]): void;
  onReload(): void;
}

interface FieldErrors { checkElementType?: string; importance?: string; level?: string }

const DEFAULT_LEVEL = '5';
const LEVEL_PARAMS = { min: 1, max: 10 };

export function CategoryTypesSection({ deps }: { deps: CategoryTypesSectionDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const [localAssignments, setLocalAssignments] = useState<CategoryTypeAssignment[]>();
  useEffect(() => setLocalAssignments(deps.assignments), [deps.assignments]);
  const assignments = [...(localAssignments ?? deps.assignments ?? [])].sort((a, b) => compareType(a, b, language));
  const allTypes = deps.types ?? [];
  const [selectedType, setSelectedType] = useState('');
  const [importance, setImportance] = useState('');
  const [level, setLevel] = useState(DEFAULT_LEVEL);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [editing, setEditing] = useState<string>();
  const [editImportance, setEditImportance] = useState('');
  const [editLevel, setEditLevel] = useState('');
  const [editError, setEditError] = useState('');
  const [editLevelError, setEditLevelError] = useState('');
  const [editUnavailable, setEditUnavailable] = useState(false);
  const [editPending, setEditPending] = useState(false);
  const [newlyAssigned, setNewlyAssigned] = useState<string>();
  const [removeTarget, setRemoveTarget] = useState<CategoryTypeAssignment>();
  const [removeBlock, setRemoveBlock] = useState<{ references: { kind: string; name: string }[]; total: number; totals?: Record<string, number> }>();
  const [removeError, setRemoveError] = useState('');
  const [focusRestoreName, setFocusRestoreName] = useState<string>();
  const [optionsState, setOptionsState] = useState<'ready' | 'loading' | 'error'>('ready');
  const [resetKey, setResetKey] = useState(0);
  const [refreshedTypes, setRefreshedTypes] = useState<CheckElementTypeSummary[] | undefined>();
  const typeInput = useRef<HTMLInputElement>(null);
  const importanceInput = useRef<HTMLInputElement>(null);
  const levelInput = useRef<HTMLInputElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const editLevelInput = useRef<HTMLInputElement>(null);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const removeConfirm = useRef<HTMLButtonElement>(null);
  const sectionHeading = useRef<HTMLHeadingElement>(null);
  const returnFocus = useRef<HTMLElement>(null);
  const { pending, submit } = useSubmit(submitButton);
  const { pending: removePending, submit: submitRemove } = useSubmit(removeConfirm);
  const removeActive = useRef(false);
  const restoreRemoveConfirmFocus = useRef(false);
  const focusFirstError = useFocusFirstError([typeInput, importanceInput, levelInput], submitButton);
  const assignedNames = new Set(assignments.map(({ name }) => name));
  const updateAssignments = (next: CategoryTypeAssignment[]) => {
    const sorted = [...next].sort((a, b) => compareType(a, b, language));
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
      setEditing(undefined); setEditError(''); setEditLevelError(''); setEditUnavailable(false);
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
  const validateLevel = (value: string): string | undefined => {
    if (!value.trim()) return fieldErrorMessage('LEVEL_REQUIRED', undefined, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides);
    const number = Number(value);
    if (!Number.isInteger(number) || number < LEVEL_PARAMS.min || number > LEVEL_PARAMS.max) return fieldErrorMessage('LEVEL_OUT_OF_RANGE', LEVEL_PARAMS, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides);
    return undefined;
  };
  const validateForm = (withFocus: boolean) => {
    const next: FieldErrors = {};
    if (!selectedType) next.checkElementType = fieldErrorMessage('CHECK_ELEMENT_TYPE_REQUIRED', undefined, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides);
    next.importance = validateImportance(importance);
    if (!next.importance) delete next.importance;
    next.level = validateLevel(level);
    if (!next.level) delete next.level;
    setErrors(next);
    if (withFocus) focusFirstError([Boolean(next.checkElementType), Boolean(next.importance), Boolean(next.level)]);
    return Object.keys(next).length > 0;
  };
  const submitAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (validateForm(true)) return;
    await submit(async () => {
      try {
        const created = await deps.assign(deps.canonicalClient || deps.client, deps.category, selectedType, Number(importance), Number(level));
        updateAssignments([...assignments, created]);
        setNewlyAssigned(created.name);
        setSelectedType(''); setImportance(''); setLevel(DEFAULT_LEVEL); setErrors({}); setFormError(''); setResetKey((key) => key + 1);
        requestAnimationFrame(() => typeInput.current?.focus());
      } catch (error) {
        if (error instanceof ApiError && error.fieldErrors.length) {
          const mapped = mapApiFieldErrors(error, {
            checkElementType: { fallbackKey: 'categories.types.errors.generic', overrides: categoryTypeFieldErrorOverrides,
              params: { type: selectedType, category: deps.categoryName ?? deps.category } },
            importance: { fallbackKey: 'categories.types.errors.generic', overrides: categoryTypeFieldErrorOverrides },
            level: { fallbackKey: 'categories.types.errors.generic', overrides: categoryTypeFieldErrorOverrides },
          }, t);
          setErrors({ checkElementType: mapped.errors.checkElementType, importance: mapped.errors.importance, level: mapped.errors.level });
          if (error.fieldErrors.some((field) => field.field === 'checkElementType' && ['CHECK_ELEMENT_TYPE_UNKNOWN', 'CHECK_ELEMENT_TYPE_ALREADY_ASSIGNED'].includes(field.code))) {
            setSelectedType(''); setResetKey((key) => key + 1);
          }
          if (mapped.hasUnknownField || !mapped.errors.checkElementType && !mapped.errors.importance && !mapped.errors.level) setFormError(error.code);
          focusFirstError([Boolean(mapped.errors.checkElementType), Boolean(mapped.errors.importance), Boolean(mapped.errors.level)]);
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
    setNewlyAssigned(undefined); setFocusRestoreName(undefined); setEditing(assignment.name);
    setEditImportance(String(assignment.importance)); setEditLevel(String(assignment.level)); setEditError(''); setEditLevelError('');
    editTrigger.current = trigger;
    requestAnimationFrame(() => editInput.current?.focus());
  };
  const cancelEdit = () => { const name = editing; setEditing(undefined); setEditError(''); setEditLevelError(''); if (name) setFocusRestoreName(name); };
  const focusFirstEditError = (importanceFailed: boolean, levelFailed: boolean) => {
    if (importanceFailed || !levelFailed) editInput.current?.focus(); else editLevelInput.current?.focus();
  };
  const saveEdit = async (assignment: CategoryTypeAssignment) => {
    if (editPending) return;
    const importanceError = validateImportance(editImportance);
    const levelError = validateLevel(editLevel);
    if (importanceError || levelError) {
      setEditError(importanceError ?? ''); setEditLevelError(levelError ?? '');
      focusFirstEditError(Boolean(importanceError), Boolean(levelError));
      return;
    }
    if (Number(editImportance) === assignment.importance && Number(editLevel) === assignment.level) { cancelEdit(); return; }
    setEditPending(true);
    try {
      const updated = await deps.update(deps.canonicalClient || deps.client, deps.category, assignment.name,
        { importance: Number(editImportance), level: Number(editLevel) }, assignment.version);
      updateAssignments(assignments.map((item) => item.name === updated.name ? updated : item));
      setEditing(undefined); setEditError(''); setEditLevelError(''); setFocusRestoreName(updated.name);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'VERSION_CONFLICT') { setEditError(t('categories.types.versionConflict')); setEditUnavailable(true); return; }
      if (error instanceof ApiError && error.status === 404 && error.code === 'CATEGORY_TYPE_NOT_FOUND') { setEditError(t('categories.types.assignmentNotFound')); setEditUnavailable(true); return; }
      if (error instanceof ApiError && error.status === 404 && ['CATEGORY_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) { deps.onReload(); return; }
      if (error instanceof ApiError && error.fieldErrors.length) {
        const importanceField = error.fieldErrors.find(({ field: name }) => name === 'importance');
        const levelField = error.fieldErrors.find(({ field: name }) => name === 'level');
        const message = (field: { code: string; params?: Record<string, string | number> }) => fieldErrorMessage(field.code, field.params, t, 'categories.types.errors.generic', categoryTypeFieldErrorOverrides);
        setEditError(importanceField ? message(importanceField) : levelField ? '' : t('categories.types.errors.generic'));
        setEditLevelError(levelField ? message(levelField) : '');
        focusFirstEditError(Boolean(importanceField) || !levelField, Boolean(levelField));
        return;
      }
      setEditError(t('errors.action.GENERIC'));
      editInput.current?.focus();
    } finally {
      setEditPending(false);
    }
  };

  const cancelRemove = () => {
    setRemoveTarget(undefined);
    setRemoveBlock(undefined);
    setRemoveError('');
  };

  const confirmRemove = async () => {
    if (!removeTarget || removeActive.current) return;
    removeActive.current = true;
    removeConfirm.current?.focus();
    try {
      await submitRemove(async () => {
        try {
          await deps.remove(deps.canonicalClient || deps.client, deps.category, removeTarget.name);
          updateAssignments(assignments.filter(({ name }) => name !== removeTarget.name));
          setNewlyAssigned(undefined);
          setRemoveTarget(undefined);
          setRemoveBlock(undefined);
          setRemoveError('');
          returnFocus.current = sectionHeading.current;
          requestAnimationFrame(() => sectionHeading.current?.focus());
        } catch (error) {
          if (error instanceof ApiError && error.status === 409 && error.code === 'CATEGORY_TYPE_IN_USE') {
            setRemoveBlock(error.conflict ?? { references: [], total: 0 });
            setRemoveError('');
            restoreRemoveConfirmFocus.current = true;
            return;
          }
          if (error instanceof ApiError && error.status === 404 && error.code === 'CATEGORY_TYPE_NOT_FOUND') {
            setRemoveError('categories.types.remove.notFound');
            setRemoveBlock(undefined);
            restoreRemoveConfirmFocus.current = true;
            return;
          }
          if (error instanceof ApiError && error.status === 404 && ['CATEGORY_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) {
            deps.onReload();
            return;
          }
          setRemoveError(error instanceof ApiError ? error.code : 'INTERNAL_ERROR');
          setRemoveBlock(undefined);
          restoreRemoveConfirmFocus.current = true;
        }
      });
    } finally {
      removeActive.current = false;
    }
  };

  useLayoutEffect(() => {
    if (removeTarget || removePending || !returnFocus.current) return;
    returnFocus.current?.focus();
  }, [removePending, removeTarget]);

  useLayoutEffect(() => {
    if (!removeTarget || removePending || !restoreRemoveConfirmFocus.current) return;
    restoreRemoveConfirmFocus.current = false;
    requestAnimationFrame(() => removeConfirm.current?.focus());
  }, [removePending, removeTarget]);

  const closeRemoveDialog = () => {
    const shouldReload = removeError === 'categories.types.remove.notFound';
    cancelRemove();
    if (shouldReload) void reloadData();
  };

  const headingId = 'category-types-heading';
  return <section className="category-types" aria-labelledby={headingId}>
    <h2 id={headingId} ref={sectionHeading} tabIndex={-1}>{t('categories.types.heading', { count: assignments.length })}</h2>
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
      <FormField id="category-type-level" label={t('categories.types.level')} hint={t('categories.types.levelHint')} hintId="category-type-level-hint" error={errors.level} errorId="category-type-level-error">
        <input ref={levelInput} id="category-type-level" name="level" type="number" inputMode="numeric" min="1" max="10" step="1" value={level}
          onChange={(event) => { setNewlyAssigned(undefined); setLevel(event.target.value); setErrors((current) => ({ ...current, level: undefined })); }}
          aria-invalid={Boolean(errors.level)} aria-describedby={errors.level ? 'category-type-level-hint category-type-level-error' : 'category-type-level-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions"><button ref={submitButton} className="button" type="submit" disabled={pending}>{pending ? t('categories.types.assignPending') : t('categories.types.assign')}</button></div>
    </form>
    {assignments.length === 0 && <p role="status" aria-live="polite">{t('categories.types.empty')}{availableTypes.length === 0 && <> {t('categories.types.noTypes')} <Link to={deps.typePath ?? '#'}>{t('categories.types.typesLink')}</Link></>}</p>}
    {assignments.length > 0 && <ul className="assignment-list entity-list category-types__list">{assignments.map((assignment) => <li key={assignment.name} className={newlyAssigned === assignment.name ? 'category-types__new' : undefined}>
      <span className="entity-row__main"><span className="entity-row__name">{displayType(assignment.name, assignment.unit)}{newlyAssigned === assignment.name && <span className="users-new" role="status"> {t('categories.types.newlyAssigned')}</span>}</span>
        {editing !== assignment.name && <span className="entity-row__sub category-types__importance"><span>{t('categories.types.importanceValue', { value: assignment.importance })}</span><span aria-hidden="true"> / </span><span>{t('categories.types.levelValue', { value: assignment.level })}</span></span>}</span>
      {editing === assignment.name ? <div className="category-types__edit entity-edit">
        {editUnavailable && <div className="category-types__conflict" role="alert"><p>{editError}</p><button className="button button--secondary" type="button" onClick={() => void reloadData()}>{t('categories.reload')}</button></div>}
        <FormField id={`importance-${safeId(assignment.name)}`} label={t('categories.types.importance')} hint={t('categories.types.importanceHint')} hintId={`importance-${safeId(assignment.name)}-hint`} error={editError && !editUnavailable ? editError : undefined} errorId={`importance-${safeId(assignment.name)}-error`}>
          <input ref={editInput} id={`importance-${safeId(assignment.name)}`} type="number" inputMode="numeric" min="1" max="10" step="1" value={editImportance}
            aria-invalid={Boolean(editError && !editUnavailable)} aria-describedby={editError && !editUnavailable ? `importance-${safeId(assignment.name)}-hint importance-${safeId(assignment.name)}-error` : `importance-${safeId(assignment.name)}-hint`}
            onChange={(event) => { setEditImportance(event.target.value); setEditError(''); setEditUnavailable(false); }}
            onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); } }} />
        </FormField>
        <FormField id={`level-${safeId(assignment.name)}`} label={t('categories.types.level')} hint={t('categories.types.levelHint')} hintId={`level-${safeId(assignment.name)}-hint`} error={editLevelError || undefined} errorId={`level-${safeId(assignment.name)}-error`}>
          <input ref={editLevelInput} id={`level-${safeId(assignment.name)}`} type="number" inputMode="numeric" min="1" max="10" step="1" value={editLevel}
            aria-invalid={Boolean(editLevelError)} aria-describedby={editLevelError ? `level-${safeId(assignment.name)}-hint level-${safeId(assignment.name)}-error` : `level-${safeId(assignment.name)}-hint`}
            onChange={(event) => { setEditLevel(event.target.value); setEditLevelError(''); setEditUnavailable(false); }}
            onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); } }} />
        </FormField>
        <div className="user-form__actions"><button className="button" type="button" disabled={editPending} onClick={() => void saveEdit(assignment)}>{editPending ? t('categories.types.savePending') : t('categories.types.save')}</button>
          <button className="button button--secondary" type="button" disabled={editPending} onClick={cancelEdit}>{t('categories.cancel')}</button></div>
      </div> : <div className="category-types__actions entity-row__actions">
         <button ref={editTrigger} data-type-name={assignment.name} className="button button--secondary" type="button" aria-label={t('categories.types.changeAccessible', { name: assignment.name })}
            onClick={(event) => { setNewlyAssigned(undefined); beginEdit(assignment, event.currentTarget); }}>{t('categories.types.change')}</button>
         <button className="button button--danger" type="button" aria-label={t('categories.types.remove.accessible', { name: assignment.name })}
           onClick={(event) => { setNewlyAssigned(undefined); setRemoveBlock(undefined); setRemoveError(''); returnFocus.current = event.currentTarget; setRemoveTarget(assignment); }}>{t('categories.types.remove.action')}</button>
       </div>}
    </li>)}</ul>}
    <ConfirmDialog open={Boolean(removeTarget)} title={removeTarget ? t('categories.types.remove.title', { type: removeTarget.name, category: deps.categoryName ?? deps.category }) : ''}
      description={removeTarget ? t('categories.types.remove.description', { importance: removeTarget.importance, level: removeTarget.level }) : ''}
      cancelLabel={t('categories.cancel')} confirmLabel={t('categories.types.remove.confirm')} pending={removePending}
      pendingLabel={t('categories.types.remove.pending')} onCancel={closeRemoveDialog}
      onConfirm={() => void confirmRemove()} returnFocusRef={returnFocus} confirmButtonRef={removeConfirm}
      error={removeBlock ? <ReferenceConflictNotice intro={t(removeBlock.references.length === 0 && removeBlock.total === 0
        ? 'references.unknown.intro' : removeBlock.references.some(({ kind }) => kind === 'PROFILE')
          ? 'categories.types.remove.inUse.profiles.intro' : 'categories.types.remove.inUse.intro', { count: removeBlock.total })}
        references={removeBlock.references} total={removeBlock.total} totals={removeBlock.totals}
        introsByKind={{
          UNIT_UNDER_TEST: t('categories.types.remove.inUse.intro', { count: removeBlock.totals?.UNIT_UNDER_TEST ?? removeBlock.total }),
          PROFILE: t('categories.types.remove.inUse.profiles.intro', { count: removeBlock.totals?.PROFILE ?? removeBlock.total }),
        }}
        hint={t(removeBlock.references.length === 0 && removeBlock.total === 0 ? 'references.unknown.hint'
          : removeBlock.references.some(({ kind }) => kind === 'PROFILE') ? 'categories.types.remove.inUse.profiles.hint' : 'categories.types.remove.inUse.hint')} />
        : removeError === 'categories.types.remove.notFound' ? <div className="confirm-dialog__error" role="alert"><p>{t(removeError)}</p></div>
          : removeError ? <div className="confirm-dialog__error"><ErrorNotice code={removeError} /></div> : undefined} />
  </section>;
}

function displayType(name: string, unit: string | null): string { return `${name} (${unit ?? '–'})`; }
function focusChangeButton(name: string): void {
  [...document.querySelectorAll<HTMLButtonElement>('.category-types__list button[data-type-name]')]
    .find((button) => button.dataset.typeName === name)?.focus();
}
function safeId(value: string): string { return Array.from(value).map((character) => /[a-zA-Z0-9_-]/u.test(character) ? character : '-').join(''); }
function compareType(a: { name: string }, b: { name: string }, language: string | undefined): number { return compareText(a.name, b.name, language, { sensitivity: 'base' }); }

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import type { CheckElement, CheckElementsList } from '../../api/checkElements';
import type { CategoryTypeAssignment } from '../../api/categoryTypes';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ErrorNotice } from '../../components/ErrorNotice';
import { FilterCombobox } from '../../components/UserCombobox';
import { FormField } from '../../components/FormField';
import { checkElementFieldErrorOverrides, fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { compareText } from '../../i18n/textCompare';
import type { UnitUnderTestDetailDeps } from './UnitUnderTestDetailPage';
import { formatQuantity, parseQuantityInput } from '../../lib/quantity';

export interface CheckElementsSectionDeps extends UnitUnderTestDetailDeps {
  detail: CheckElementsList;
  onChanged(elements: CheckElement[]): void;
  onReload(): void;
  categoryPath: string;
  /** Wird einmal gemeldet, sobald die Typen zum ersten Mal geladen sind (Erfolg oder Fehler); erst dann ist das Layout der Seite endgueltig. */
  onSettled?(): void;
}

interface FieldErrors { checkElementType?: string; defaultQuantity?: string }
type OptionsState = 'ready' | 'loading' | 'error';

export function CheckElementsSection({ deps }: { deps: CheckElementsSectionDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const { detail, client, canonicalClient, unit } = deps;
  const [types, setTypes] = useState<CategoryTypeAssignment[]>();
  const [optionsState, setOptionsState] = useState<OptionsState>('loading');
  const [settled, setSettled] = useState(false);
  const [selectedType, setSelectedType] = useState('');
  const [defaultQuantity, setDefaultQuantity] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState('');
  const [newlyCreated, setNewlyCreated] = useState<string>();
  const [focusNewlyCreated, setFocusNewlyCreated] = useState<string>();
  const [resetKey, setResetKey] = useState(0);
  const [editingType, setEditingType] = useState<string>();
  const [editValue, setEditValue] = useState('');
  const [editError, setEditError] = useState('');
  const [editUnavailable, setEditUnavailable] = useState(false);
  const [editPending, setEditPending] = useState(false);
  const [restoreEditType, setRestoreEditType] = useState<string>();
  const [removeTarget, setRemoveTarget] = useState<CheckElement>();
  const [removeError, setRemoveError] = useState('');
  const [actionNotice, setActionNotice] = useState('');
  const typeInput = useRef<HTMLInputElement>(null);
  const quantityInput = useRef<HTMLInputElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const sectionHeading = useRef<HTMLHeadingElement>(null);
  const editInput = useRef<HTMLInputElement>(null);
  const editTriggers = useRef(new Map<string, HTMLButtonElement>());
  const createdItemRefs = useRef(new Map<string, HTMLSpanElement>());
  const removeConfirm = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement>(null);
  const { pending, submit } = useSubmit(submitButton);
  const { pending: removePending, submit: submitRemove } = useSubmit(sectionHeading);
  const focusFirstError = useFocusFirstError([typeInput, quantityInput], sectionHeading);
  const [items, setItems] = useState<CheckElement[]>(detail.checkElements);
  useEffect(() => setItems(detail.checkElements), [detail.checkElements]);

  const loadTypes = async () => {
    setOptionsState('loading');
    try {
      const result = await deps.loadTypes(canonicalClient || client, detail.unitUnderTest.category.name);
      setTypes([...result].sort((a, b) => compareType(a, b, language)));
      setOptionsState('ready');
      setResetKey((key) => key + 1);
    } catch {
      setOptionsState('error');
    }
    setSettled(true);
  };

  useEffect(() => { if (settled) deps.onSettled?.(); }, [settled]);
  useEffect(() => { void loadTypes(); }, [canonicalClient, client, detail.unitUnderTest.category.name, language]);

  const reloadData = async () => {
    try {
      const refreshed = await deps.load(canonicalClient || client, unit);
      deps.onChanged(refreshed.checkElements);
      setItems(refreshed.checkElements);
      await loadTypes();
      if (editingType) {
        setEditingType(undefined);
        setEditError('');
        setEditUnavailable(false);
        setRestoreEditType(editingType);
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && error.code === 'UNIT_UNDER_TEST_NOT_FOUND') { deps.onReload(); return; }
      if (error instanceof ApiError && error.status === 404 && error.code === 'CLIENT_NOT_FOUND') { deps.onReload(); return; }
      setOptionsState('error');
    }
  };

  const choices = types ?? [];
  const present = new Set(items.map(({ checkElementType }) => checkElementType));
  const available = choices.filter(({ name }) => !present.has(name));
  const availableLabels = available.map(({ name, unit: typeUnit }) => displayType(name, typeUnit));
  const selectedLabel = choices.find(({ name }) => name === selectedType);
  const noAssignedTypes = optionsState === 'ready' && choices.length === 0;
  const allTypesUsed = optionsState === 'ready' && choices.length > 0 && available.length === 0;
  const headingId = 'check-elements-heading';

  useLayoutEffect(() => {
    if (editingType || !restoreEditType) return;
    editTriggers.current.get(restoreEditType)?.focus();
    setRestoreEditType(undefined);
  }, [editingType, restoreEditType]);

  useLayoutEffect(() => {
    if (!focusNewlyCreated) return;
    const target = createdItemRefs.current.get(focusNewlyCreated);
    if (!target) return;
    target.focus();
    setFocusNewlyCreated(undefined);
  }, [focusNewlyCreated, newlyCreated, items]);

  const updateItems = (next: CheckElement[]) => {
    const sorted = [...next].sort((a, b) => compareText(a.checkElementType, b.checkElementType, language, { sensitivity: 'base' }));
    setItems(sorted);
    deps.onChanged(sorted);
  };

  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    setFormError('');
    const next: FieldErrors = {};
    if (!selectedType) next.checkElementType = t('unitsUnderTest.checkElements.errors.typeRequired');
    const parsedQuantity = parseQuantityInput(defaultQuantity);
    if (parsedQuantity.kind === 'invalid') next.defaultQuantity = t('unitsUnderTest.checkElements.errors.defaultQuantityFormat');
    if (parsedQuantity.kind === 'zero' || parsedQuantity.kind === 'out-of-range') next.defaultQuantity = t('unitsUnderTest.checkElements.errors.defaultQuantityRange');
    setErrors(next);
    if (Object.keys(next).length) { focusFirstError([Boolean(next.checkElementType), Boolean(next.defaultQuantity)]); return; }
    await submit(async () => {
      setNewlyCreated(undefined);
      try {
        const created = await deps.create(canonicalClient || client, unit, selectedType, parsedQuantity.kind === 'value' ? parsedQuantity.value : null);
        const remainingTypes = choices.filter(({ name }) => name !== created.checkElementType && !present.has(name));
        updateItems([...items, created]);
        setNewlyCreated(created.checkElementType);
        setFocusNewlyCreated(remainingTypes.length === 0 ? created.checkElementType : undefined);
        setSelectedType(''); setDefaultQuantity(''); setErrors({}); setFormError(''); setResetKey((key) => key + 1);
        if (remainingTypes.length > 0) requestAnimationFrame(() => typeInput.current?.focus());
      } catch (error) {
        if (error instanceof ApiError && error.fieldErrors.length) {
          const mapped = mapApiFieldErrors(error, {
            checkElementType: { fallbackKey: 'unitsUnderTest.checkElements.errors.generic', overrides: checkElementFieldErrorOverrides,
              params: { type: selectedType, unit: detail.unitUnderTest.name, category: detail.unitUnderTest.category.name } },
            defaultQuantity: { fallbackKey: 'unitsUnderTest.checkElements.errors.generic', overrides: checkElementFieldErrorOverrides },
          }, t);
          setErrors({ checkElementType: mapped.errors.checkElementType, defaultQuantity: mapped.errors.defaultQuantity });
          const firstField = error.fieldErrors.find(({ field }) => field === 'checkElementType' || field === 'defaultQuantity')?.field;
          if (firstField === 'defaultQuantity') requestAnimationFrame(() => quantityInput.current?.focus());
          if (firstField === 'checkElementType') requestAnimationFrame(() => typeInput.current?.focus());
          if (error.fieldErrors.some((field) => field.field === 'checkElementType'
            && ['CHECK_ELEMENT_TYPE_UNKNOWN', 'CHECK_ELEMENT_ALREADY_PRESENT'].includes(field.code))) {
            setSelectedType(''); setResetKey((key) => key + 1);
          }
          if (error.status === 409 || error.status === 422) await reloadData();
          if (mapped.hasUnknownField || !mapped.errors.checkElementType && !mapped.errors.defaultQuantity) setFormError(error.code);
          focusFirstError([Boolean(mapped.errors.checkElementType), Boolean(mapped.errors.defaultQuantity)]);
          return;
        }
        if (error instanceof ApiError && error.status === 404 && ['UNIT_UNDER_TEST_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) { deps.onReload(); return; }
        setFormError(error instanceof ApiError ? error.code : 'INTERNAL_ERROR');
        focusFirstError([]);
      }
    });
  };

  const beginEdit = (item: CheckElement, trigger: HTMLButtonElement) => {
    setNewlyCreated(undefined); setEditingType(item.checkElementType); setEditValue(item.defaultQuantity === null ? '' : formatQuantity(item.defaultQuantity));
    setEditError(''); setEditUnavailable(false); setRestoreEditType(undefined); trigger.dataset.typeName = item.checkElementType;
    requestAnimationFrame(() => editInput.current?.focus());
  };
  const cancelEdit = () => { const name = editingType; setEditingType(undefined); setEditError(''); if (name) setRestoreEditType(name); };

  const saveEdit = async (item: CheckElement) => {
    if (editPending) return;
    const parsedQuantity = parseQuantityInput(editValue);
    if (parsedQuantity.kind === 'invalid') { setEditError(t('unitsUnderTest.checkElements.errors.defaultQuantityFormat')); editInput.current?.focus(); return; }
    if (parsedQuantity.kind === 'zero' || parsedQuantity.kind === 'out-of-range') { setEditError(t('unitsUnderTest.checkElements.errors.defaultQuantityRange')); editInput.current?.focus(); return; }
    const nextValue = parsedQuantity.kind === 'value' ? parsedQuantity.value : null;
    if (nextValue === item.defaultQuantity) { cancelEdit(); return; }
    setEditPending(true);
    try {
      const updated = await deps.updateDefaultQuantity(canonicalClient || client, unit, item.checkElementType, nextValue, item.version);
      updateItems(items.map((entry) => entry.checkElementType === updated.checkElementType ? updated : entry));
      setEditingType(undefined); setEditError(''); setRestoreEditType(updated.checkElementType);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409 && error.code === 'VERSION_CONFLICT') { setEditError(t('unitsUnderTest.checkElements.versionConflict')); setEditUnavailable(true); return; }
      if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_ELEMENT_NOT_FOUND') { setEditError(t('unitsUnderTest.checkElements.notFound')); setEditUnavailable(true); return; }
      if (error instanceof ApiError && error.fieldErrors.length) {
        const field = error.fieldErrors.find(({ field: name }) => name === 'defaultQuantity');
        setEditError(field ? fieldErrorMessage(field.code, field.params, t, 'unitsUnderTest.checkElements.errors.generic', checkElementFieldErrorOverrides) : t('unitsUnderTest.checkElements.errors.generic'));
        editInput.current?.focus(); return;
      }
      if (error instanceof ApiError && error.status === 404 && ['UNIT_UNDER_TEST_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) { deps.onReload(); return; }
      setEditError(t('errors.action.GENERIC')); editInput.current?.focus();
    } finally { setEditPending(false); }
  };

  const confirmRemove = async () => {
    if (!removeTarget || removePending) return;
    await submitRemove(async () => {
      try {
        await deps.remove(canonicalClient || client, unit, removeTarget.checkElementType);
        updateItems(items.filter(({ checkElementType }) => checkElementType !== removeTarget.checkElementType));
        setNewlyCreated(undefined);
        setActionNotice('');
        returnFocus.current = sectionHeading.current;
        setRemoveTarget(undefined); setRemoveError('');
      } catch (error) {
        if (error instanceof ApiError && error.status === 404 && error.code === 'CHECK_ELEMENT_NOT_FOUND') {
          await reloadData();
          returnFocus.current = sectionHeading.current;
          setRemoveTarget(undefined); setRemoveError(''); setActionNotice('notFound');
          return;
        }
        if (error instanceof ApiError && error.status === 404 && error.code === 'UNIT_UNDER_TEST_NOT_FOUND') { deps.onReload(); return; }
        setRemoveError(error instanceof ApiError ? error.code : 'INTERNAL_ERROR');
      }
    });
  };

  const sectionHeadingRef = (node: HTMLHeadingElement | null) => { sectionHeading.current = node; };
  const choicesState = optionsState;
  // Bis die Typen zum ersten Mal da sind, steht nur die Ueberschrift mit EINEM Ladehinweis: Formular, Liste und die Aktionen darunter
  // erscheinen gemeinsam und danach unverschoben (Layout bleibt stabil, wenn Typen spaet eintreffen).
  if (!settled) return <section className="check-elements check-elements--loading" aria-labelledby={headingId}>
    <h2 id={headingId} ref={sectionHeadingRef} tabIndex={-1}>{t('unitsUnderTest.checkElements.heading', { count: items.length })}</h2>
    <p className="status-loading" role="status" aria-live="polite">{t('unitsUnderTest.checkElements.loadingTypes')}</p>
  </section>;
  return <section className="check-elements" aria-labelledby={headingId}>
    <h2 id={headingId} ref={sectionHeadingRef} tabIndex={-1}>{t('unitsUnderTest.checkElements.heading', { count: items.length })}</h2>
    {actionNotice === 'notFound' && <p role="status" aria-live="polite">{t('unitsUnderTest.checkElements.notFound')}</p>}
    {optionsState === 'error' && <div className="check-elements__error"><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={() => void reloadData()}>{t('unitsUnderTest.reload')}</button></div>}
    {noAssignedTypes && <p className="form-hint">{t('unitsUnderTest.checkElements.noAssignedTypes')} <Link to={deps.categoryPath}>{t('unitsUnderTest.checkElements.categoryLink')}</Link></p>}
    {!noAssignedTypes && !allTypesUsed && optionsState !== 'error' && <form className="user-form check-elements__form" onSubmit={submitCreate} noValidate>
      <FilterCombobox label={t('unitsUnderTest.checkElements.type')} hint={t('unitsUnderTest.checkElements.typeHint')} error={errors.checkElementType}
        options={availableLabels} state={choicesState} value={selectedType ? displayType(selectedType, selectedLabel?.unit ?? null) : ''}
        onChange={(value) => { const type = available.find(({ name, unit: typeUnit }) => displayType(name, typeUnit) === value)?.name ?? ''; setSelectedType(type); setErrors((current) => ({ ...current, checkElementType: undefined })); setNewlyCreated(undefined); }}
        retry={() => void reloadData()} inputRef={typeInput} resetKey={resetKey} loadingText={t('unitsUnderTest.checkElements.loadingTypes')}
        emptyText={t('unitsUnderTest.checkElements.noMatchingTypes')} listLabel={t('unitsUnderTest.checkElements.typeOptions')} retryLabel={t('unitsUnderTest.reload')}
        unavailableMessage={t('unitsUnderTest.checkElements.typesUnavailable')} disabled={optionsState !== 'ready'} />
      <FormField id="check-element-default-quantity" label={t('unitsUnderTest.checkElements.defaultQuantity')} hint={t('unitsUnderTest.checkElements.defaultQuantityHint')} hintId="check-element-default-quantity-hint" error={errors.defaultQuantity} errorId="check-element-default-quantity-error">
        <input ref={quantityInput} id="check-element-default-quantity" name="defaultQuantity" type="text" inputMode="decimal" value={defaultQuantity}
          onChange={(event) => { setDefaultQuantity(event.target.value); setErrors((current) => ({ ...current, defaultQuantity: undefined })); setNewlyCreated(undefined); }}
          aria-invalid={Boolean(errors.defaultQuantity)} aria-describedby={errors.defaultQuantity ? 'check-element-default-quantity-hint check-element-default-quantity-error' : 'check-element-default-quantity-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions"><button ref={submitButton} className="button" type="submit" disabled={pending}>{pending ? t('unitsUnderTest.checkElements.createPending') : t('unitsUnderTest.checkElements.create')}</button></div>
    </form>}
    {items.length === 0 && <p role="status" aria-live="polite">{t('unitsUnderTest.checkElements.empty')}</p>}
      {items.length > 0 && <ul className="assignment-list entity-list check-elements__list">{items.map((item) => {
      const isNew = newlyCreated === item.checkElementType;
      return <li key={item.checkElementType} className={isNew ? 'check-elements__new' : undefined}>
         <span ref={(node) => { if (node) createdItemRefs.current.set(item.checkElementType, node); else createdItemRefs.current.delete(item.checkElementType); }}
           className="check-elements__name entity-row__main" role={isNew ? 'group' : undefined} tabIndex={isNew ? -1 : undefined}
           aria-label={isNew ? t('unitsUnderTest.checkElements.newItemAccessible', { name: item.checkElementType, unit: item.unit ?? t('unitsUnderTest.checkElements.withoutUnit') }) : undefined}>
            <span className="entity-row__name">{displayType(item.checkElementType, item.unit)}{isNew && <span className="users-new" role="status"> {t('unitsUnderTest.checkElements.newlyCreated')}</span>}</span>
            <span className="entity-row__sub">{item.defaultQuantity === null ? t('unitsUnderTest.checkElements.withoutDefaultQuantity') : t('unitsUnderTest.checkElements.defaultQuantityValue', { value: formatQuantity(item.defaultQuantity) })}</span>
         </span>
        {editingType === item.checkElementType ? <div className="check-elements__edit entity-edit">
          {editUnavailable && <div className="clients-version-conflict"><p role="alert">{editError}</p><button className="button button--secondary" type="button" onClick={() => void reloadData()}>{t('unitsUnderTest.reload')}</button></div>}
          <FormField id="check-element-edit-default-quantity" label={t('unitsUnderTest.checkElements.defaultQuantity')} hint={t('unitsUnderTest.checkElements.defaultQuantityHint')} hintId="check-element-edit-default-quantity-hint" error={editError && !editUnavailable ? editError : undefined} errorId="check-element-edit-default-quantity-error">
            <input ref={editInput} id="check-element-edit-default-quantity" type="text" inputMode="decimal" value={editValue}
              aria-invalid={Boolean(editError && !editUnavailable)} aria-describedby={editError && !editUnavailable ? 'check-element-edit-default-quantity-hint check-element-edit-default-quantity-error' : 'check-element-edit-default-quantity-hint'}
              onChange={(event) => { setEditValue(event.target.value); setEditError(''); setEditUnavailable(false); }}
              onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); } }} />
          </FormField>
          <div className="user-form__actions"><button className="button" type="button" disabled={editPending} onClick={() => void saveEdit(item)}>{t('unitsUnderTest.checkElements.save')}</button>
            <button className="button button--secondary" type="button" disabled={editPending} onClick={cancelEdit}>{t('unitsUnderTest.cancel')}</button></div>
        </div> : <div className="check-elements__actions entity-row__actions">
          <button ref={(node) => { if (node) editTriggers.current.set(item.checkElementType, node); else editTriggers.current.delete(item.checkElementType); }}
            className="button button--secondary" type="button" aria-label={t('unitsUnderTest.checkElements.changeAccessible', { name: item.checkElementType })}
            onClick={(event) => { setNewlyCreated(undefined); beginEdit(item, event.currentTarget); }}>{t('unitsUnderTest.checkElements.change')}</button>
      <button className="button button--danger" type="button" aria-label={t('unitsUnderTest.checkElements.removeAccessible', { name: item.checkElementType })}
        onClick={(event) => { setNewlyCreated(undefined); setRemoveError(''); setActionNotice(''); returnFocus.current = event.currentTarget; setRemoveTarget(item); }}>{t('unitsUnderTest.checkElements.remove')}</button>
        </div>}
      </li>;
    })}</ul>}
    {allTypesUsed && <p className="form-hint">{t('unitsUnderTest.checkElements.allTypesUsed')}</p>}
    <ConfirmDialog open={Boolean(removeTarget)} title={removeTarget ? t('unitsUnderTest.checkElements.removeTitle', { type: removeTarget.checkElementType, unit: detail.unitUnderTest.name }) : ''}
      description={t('unitsUnderTest.checkElements.removeDescription')} cancelLabel={t('unitsUnderTest.cancel')} confirmLabel={t('unitsUnderTest.checkElements.remove')}
      pending={removePending} pendingLabel={t('unitsUnderTest.checkElements.removePending')} onCancel={() => { setRemoveTarget(undefined); setRemoveError(''); }}
      onConfirm={() => void confirmRemove()} returnFocusRef={returnFocus} confirmButtonRef={removeConfirm}
      error={removeError && <div className="confirm-dialog__error" role="alert"><ErrorNotice code={removeError} /></div>} />
  </section>;
}

function displayType(name: string, unit: string | null): string { return `${name} (${unit ?? '–'})`; }
function compareType(a: { name: string }, b: { name: string }, language: string | undefined): number { return compareText(a.name, b.name, language, { sensitivity: 'base' }); }

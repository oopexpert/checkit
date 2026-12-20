import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useBlocker } from 'react-router';
import { ApiError } from '../../api/client';
import type { QualityElementTypeSummary } from '../../api/qualityElementTypes';
import { ErrorNotice } from '../../components/ErrorNotice';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { DeleteEntityAction } from '../../components/DeleteEntityAction';
import { FormField } from '../../components/FormField';
import { fieldErrorMessage, mapApiFieldErrors } from '../../components/formMessages';
import { useFocusFirstError } from '../../hooks/useFocusFirstError';
import { useSubmit } from '../../hooks/useSubmit';
import { compareText } from '../../i18n/textCompare';
import type { LeaveGuard } from '../categories/CategoryCreatePage';

export interface QualityElementTypesSectionDeps {
  client: string;
  profile: string;
  types?: QualityElementTypeSummary[];
  loading: boolean;
  failed: boolean;
  retry(): void;
  load(client: string, profile: string): Promise<{ qualityElementTypes: QualityElementTypeSummary[] }>;
  create(client: string, profile: string, name: string): Promise<QualityElementTypeSummary>;
  remove(client: string, profile: string, type: string): Promise<void>;
  onChanged(types: QualityElementTypeSummary[]): void;
  onGone(): void;
  renamedType?: string;
  clearRenameMarker?(): void;
  useLeaveGuard?(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard;
  hideHeading?: boolean;
}

function routerGuard(dirty: boolean, pending: boolean, allow: RefObject<boolean>): LeaveGuard {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && !pending && !allow.current && currentLocation.pathname !== nextLocation.pathname);
  return blocker.state === 'blocked' ? { state: 'blocked', reset: () => blocker.reset(), proceed: () => blocker.proceed() } : { state: 'unblocked' };
}

const nameErrors = {
  NAME_REQUIRED: 'qualityElementTypes.errors.nameRequired',
  NAME_TOO_LONG: 'qualityElementTypes.errors.nameTooLong',
  NAME_TAKEN: 'qualityElementTypes.errors.nameTaken',
  NAME_INVALID: 'qualityElementTypes.errors.nameInvalid',
};

export function QualityElementTypesSection({ deps }: { deps: QualityElementTypesSectionDeps }) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const [name, setName] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [formError, setFormError] = useState('');
  const [items, setItems] = useState<QualityElementTypeSummary[] | undefined>(deps.types);
  const sortedItems = items === undefined ? undefined : sortTypes(items, language);
  const [newName, setNewName] = useState<string>();
  const nameRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement>(null);
  const setNameRef = (element: HTMLInputElement | null) => {
    nameRef.current = element;
    returnFocusRef.current = element;
  };
  const allow = useRef(false);
  const markerRef = useRef<HTMLSpanElement>(null);
  const markerHandled = useRef(false);
  const pendingMarkerFocus = useRef(false);
  const { pending, submit } = useSubmit(submitRef);
  const focusFirstError = useFocusFirstError([nameRef], submitRef);
  const blocker = (deps.useLeaveGuard ?? routerGuard)(Boolean(name), pending, allow);

  useEffect(() => {
    setItems((current) => {
      const keepRenamedItemDuringReload = deps.types === undefined && markerHandled.current && deps.renamedType
        && current?.some(({ name: typeName }) => typeName === deps.renamedType);
      return keepRenamedItemDuringReload ? current : deps.types;
    });
  }, [deps.renamedType, deps.types]);
  useEffect(() => {
    if (!deps.renamedType) return;
    const typeIsLoaded = deps.types?.some(({ name }) => name === deps.renamedType);
    const typeIsRendered = items?.some(({ name }) => name === deps.renamedType);
    if (!typeIsLoaded || !typeIsRendered) {
      if (markerHandled.current && document.activeElement === document.body) pendingMarkerFocus.current = true;
      return;
    }

    if (!markerHandled.current) {
      markerHandled.current = true;
      requestAnimationFrame(() => {
        const activeElement = document.activeElement;
        if (activeElement === document.body || activeElement?.matches('.page-heading')) markerRef.current?.focus();
      });
      deps.clearRenameMarker?.();
      return;
    }
    if (!pendingMarkerFocus.current) return;

    const frame = requestAnimationFrame(() => {
      if (document.activeElement === document.body) markerRef.current?.focus();
      pendingMarkerFocus.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [deps.renamedType, deps.types, deps.clearRenameMarker, items]);
  useEffect(() => {
    if (!name) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [name]);

  const submitForm = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNewName(undefined);
    setFieldError(''); setFormError('');
    if (!name.trim()) {
      setFieldError(fieldErrorMessage('NAME_REQUIRED', undefined, t, 'qualityElementTypes.errors.generic', nameErrors));
      focusFirstError([true]);
      return;
    }
    await submit(async () => {
      try {
        const created = await deps.create(deps.client, deps.profile, name.trim());
        const next = sortTypes([...(items ?? []), created], language);
        setItems(next); deps.onChanged(next);
        setName(''); setFieldError(''); setFormError(''); setNewName(created.name);
        requestAnimationFrame(() => nameRef.current?.focus());
      } catch (error) {
        if (error instanceof ApiError && error.status === 404 && ['PROFILE_NOT_FOUND', 'CLIENT_NOT_FOUND'].includes(error.code)) { deps.onGone(); return; }
        if (error instanceof ApiError && error.fieldErrors.length) {
          const mapped = mapApiFieldErrors(error, { name: { fallbackKey: 'qualityElementTypes.errors.generic', overrides: nameErrors } }, t);
          setFieldError(mapped.errors.name ?? '');
          if (mapped.hasUnknownField || !mapped.errors.name) setFormError(error.code);
          focusFirstError([Boolean(mapped.errors.name)]); return;
        }
        setFormError(error instanceof ApiError ? error.code : 'INTERNAL_ERROR');
        focusFirstError([]);
      }
    });
  };

  const heading = sortedItems === undefined ? t('qualityElementTypes.headingLabel') : t('qualityElementTypes.heading', { count: sortedItems.length });
  const guard = blocker as LeaveGuard;
  return <section className="quality-element-types">
    {!deps.hideHeading && <h2>{heading}</h2>}
    <form className="user-form quality-element-types__form" onSubmit={submitForm} noValidate>
      <FormField id="quality-element-type-name" label={t('qualityElementTypes.name')} hint={t('qualityElementTypes.nameHint')}
        hintId="quality-element-type-name-hint" error={fieldError || undefined} errorId="quality-element-type-name-error">
        <input ref={setNameRef} id="quality-element-type-name" name="name" autoComplete="off" value={name}
          onChange={(event) => { setName(event.target.value); setFieldError(''); setFormError(''); setNewName(undefined); }}
          aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? 'quality-element-type-name-hint quality-element-type-name-error' : 'quality-element-type-name-hint'} />
      </FormField>
      {formError && <ErrorNotice code={formError} />}
      <div className="user-form__actions"><button ref={submitRef} className="button" type="submit" disabled={pending}>
        {pending ? t('qualityElementTypes.pending') : t('qualityElementTypes.create')}
      </button></div>
    </form>
    {deps.loading && <p className="status-loading" role="status" aria-live="polite">{t('qualityElementTypes.loading')}</p>}
    {deps.failed && <div className="quality-element-types__error"><ErrorNotice code="GENERIC" /><button className="button button--secondary" type="button" onClick={deps.retry}>{t('qualityElementTypes.retry')}</button></div>}
    {sortedItems?.length === 0 && <div className="quality-element-types__empty" role="status" aria-live="polite">
      <p>{t('qualityElementTypes.empty')}</p><p>{t('qualityElementTypes.emptyHint')}</p>
    </div>}
    {Boolean(sortedItems?.length) && <ul className="assignment-list entity-list quality-element-types__list">{sortedItems?.map(({ name: typeName }) => <li key={typeName} className={newName === typeName || deps.renamedType === typeName ? 'quality-element-types__new' : undefined}>
      <span ref={deps.renamedType === typeName ? markerRef : undefined} tabIndex={deps.renamedType === typeName ? -1 : undefined} className="quality-element-types__name entity-row__main entity-row__name" aria-label={deps.renamedType === typeName ? `${typeName} ${t('qualityElementTypes.rename.renamed')}` : undefined}>{typeName}{deps.renamedType === typeName && <span className="users-new" role="status"> {t('qualityElementTypes.rename.renamed')}</span>}{newName === typeName && <span className="users-new" role="status"> {t('qualityElementTypes.newlyCreated')}</span>}</span>
       <div className="entity-row__actions">
        <Link className="button button--secondary" to={`${`/my-clients/${encodeURIComponent(deps.client)}/profiles/${encodeURIComponent(deps.profile)}`}/quality-element-types/${encodeURIComponent(typeName)}/rename`} aria-label={t('qualityElementTypes.rename.accessName', { name: typeName })}>{t('qualityElementTypes.rename.action')}</Link>
        <DeleteEntityAction compact name={typeName} labels={{ action: 'qualityElementTypes.delete.action', accessible: 'qualityElementTypes.delete.accessible',
         title: 'qualityElementTypes.delete.title', cancel: 'qualityElementTypes.delete.cancel', confirm: 'qualityElementTypes.delete.confirm',
         pending: 'qualityElementTypes.delete.pending', notFound: 'qualityElementTypes.delete.notFound' }}
         description={t('qualityElementTypes.delete.description')} remove={() => deps.remove(deps.client, deps.profile, typeName)}
         onDeleted={() => {
           const next = (items ?? []).filter(({ name: current }) => current !== typeName);
            setItems(next); deps.onChanged(next);
          }} onGone={deps.onGone} focusTargetAfterDelete={() => document.querySelector<HTMLElement>('.profile-detail h1')} blockedCode="QUALITY_ELEMENT_TYPE_IN_USE"
         inUse={{ intro: 'qualityElementTypes.delete.inUse.intro', hint: 'qualityElementTypes.delete.inUse.hint' }}
         inUseByKind={{ QUALITY_ELEMENT: { intro: 'references.QUALITY_ELEMENT.intro' } }} />
        </div>
     </li>)}</ul>}
    <ConfirmDialog open={guard.state === 'blocked'} title={t('profiles.discardTitle')} description={t('qualityElementTypes.discardDescription')}
      cancelLabel={t('clients.continueEditing')} confirmLabel={t('clients.discard')} confirmButtonRef={confirmRef} returnFocusRef={returnFocusRef}
      onCancel={() => guard.reset?.()} onConfirm={() => { allow.current = true; guard.proceed?.(); }} />
  </section>;
}

function sortTypes(types: QualityElementTypeSummary[], language: string | undefined): QualityElementTypeSummary[] {
  return [...types].sort((a, b) => compareText(a.name, b.name, language, { sensitivity: 'base' }));
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { ApiError } from '../api/client';
import { ConfirmDialog } from './ConfirmDialog';
import { ErrorNotice } from './ErrorNotice';
import { ReferenceConflictNotice } from './ReferenceConflictNotice';
import { CountConflictNotice } from './CountConflictNotice';
import { useSubmit } from '../hooks/useSubmit';

export interface DeleteEntityLabels {
  action: string;
  accessible: string;
  title: string;
  cancel: string;
  confirm: string;
  pending: string;
  notFound: string;
}

export interface DeleteEntityActionProps {
  name: string;
  labels: DeleteEntityLabels;
  description: string;
  remove(): Promise<void>;
  onDeleted(): void;
  onGone(): void;
  blockedCode?: string;
  inUse?: { intro: string; hint: string };
  inUseByKind?: Record<string, { intro: string; hint?: string }>;
  countConflict?: { intro(counts: Record<string, number>): string; hint: string };
  /** 409-Fehlercodes, die als veralteter Stand gelten: Meldung (i18n-Schluessel) im Dialog, beim Schliessen Neuladen. */
  staleByCode?: Record<string, string>;
  compact?: boolean;
  className?: string;
  focusTargetAfterDelete?: () => HTMLElement | null;
  notFoundLink?: { to: string; label: string };
}

type DeleteError = { kind: 'notFound' } | { kind: 'stale'; messageKey: string } | { kind: 'blocked'; error: ApiError } | { kind: 'other'; code: string };

export function DeleteEntityAction({ name, labels, description, remove, onDeleted, onGone, blockedCode, inUse, inUseByKind, countConflict, staleByCode, compact = false, className, focusTargetAfterDelete, notFoundLink }: DeleteEntityActionProps) {
  const { t } = useTranslation();
  const translate = t as unknown as (key: string, options?: Record<string, string | number>) => string;
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<DeleteError>();
  const [gone, setGone] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const active = useRef(false);
  const deleted = useRef(false);
  const pendingFocusTarget = useRef<(() => HTMLElement | null) | undefined>(undefined);
  const { pending, submit } = useSubmit(confirmRef);
  useLayoutEffect(() => {
    if (!pending && error) requestAnimationFrame(() => confirmRef.current?.focus());
  }, [error, pending]);

  // Der Fokus geht erst an das Ziel, wenn React den modalen Dialog geschlossen oder samt Eintrag entfernt hat (vorher ist die Seite inert).
  // Kindeffekte (Rueckfokus im ConfirmDialog) laufen vor diesem Elterneffekt; beim Entfernen des Eintrags laeuft die Aufraeumfunktion nach dem Entfernen des DOM.
  const focusPendingTarget = useCallback(() => {
    const target = pendingFocusTarget.current;
    pendingFocusTarget.current = undefined;
    target?.()?.focus();
  }, []);
  useEffect(() => { if (!open) focusPendingTarget(); }, [open, focusPendingTarget]);
  useEffect(() => () => focusPendingTarget(), [focusPendingTarget]);

  const openDialog = (trigger: HTMLButtonElement) => {
    triggerRef.current = trigger;
    deleted.current = false;
    setError(undefined);
    setGone(false);
    setOpen(true);
  };

  const closeDialog = () => {
    const shouldReload = gone;
    setOpen(false);
    setError(undefined);
    setGone(false);
    if (shouldReload) onGone();
  };

  const confirmDelete = async () => {
    if (active.current || deleted.current) return;
    active.current = true;
    try {
      await submit(async () => {
        try {
          await remove();
          deleted.current = true;
          setOpen(false);
          setError(undefined);
          pendingFocusTarget.current = focusTargetAfterDelete;
          onDeleted();
        } catch (caught) {
          if (caught instanceof ApiError && caught.status === 404 && caught.code === 'CLIENT_NOT_FOUND') {
            onGone();
            return;
          }
          if (caught instanceof ApiError && caught.status === 404 && caught.code.endsWith('_NOT_FOUND')) {
            setGone(true);
            setError({ kind: 'notFound' });
            return;
          }
          if (caught instanceof ApiError && caught.status === 409 && staleByCode && Object.hasOwn(staleByCode, caught.code)) {
            setGone(true);
            setError({ kind: 'stale', messageKey: staleByCode[caught.code] });
            return;
          }
          if (caught instanceof ApiError && caught.status === 409 && caught.code === blockedCode && (caught.conflict || caught.counts)) {
            setError({ kind: 'blocked', error: caught });
            return;
          }
          setError({ kind: 'other', code: caught instanceof ApiError ? caught.code : 'INTERNAL_ERROR' });
        }
      });
    } finally {
      active.current = false;
    }
  };

  const resolvedError = error?.kind === 'other' && error.code === 'UNIT_UNDER_TEST_NOT_FOUND'
    ? { kind: 'notFound' as const }
    : error;
  const referenceConflict = resolvedError?.kind === 'blocked' ? resolvedError.error.conflict : undefined;
  const hasUnknownReferenceConflict = referenceConflict?.references.length === 0 && referenceConflict.total === 0;
  const conflictIntros = referenceConflict && inUseByKind
    ? Object.fromEntries(Object.entries(inUseByKind).map(([kind, value]) => [kind,
      translate(value.intro, { count: referenceConflict.totals?.[kind] ?? referenceConflict.total })]))
    : undefined;
  const conflictHint = referenceConflict?.references.some(({ kind }) => kind === 'PROFILE')
    ? inUseByKind?.PROFILE?.hint ?? inUse?.hint
    : inUse?.hint;

  const errorContent = resolvedError?.kind === 'notFound'
      ? <div className="confirm-dialog__error" role="alert"><p>{translate(labels.notFound)}</p>{notFoundLink && <Link to={notFoundLink.to}>{translate(notFoundLink.label)}</Link>}</div>
      : resolvedError?.kind === 'stale'
        ? <div className="confirm-dialog__error" role="alert"><p>{translate(resolvedError.messageKey)}</p></div>
        : resolvedError?.kind === 'blocked' && countConflict && resolvedError.error.counts
        ? <CountConflictNotice intro={countConflict.intro(resolvedError.error.counts)} hint={translate(countConflict.hint)} />
      : resolvedError?.kind === 'blocked' && inUse && resolvedError.error.conflict
      ? <ReferenceConflictNotice intro={translate(hasUnknownReferenceConflict ? 'references.unknown.intro' : inUse.intro,
          { count: resolvedError.error.conflict.total })}
          references={resolvedError.error.conflict.references} total={resolvedError.error.conflict.total}
          totals={resolvedError.error.conflict.totals}
          introsByKind={hasUnknownReferenceConflict ? undefined : conflictIntros}
          hint={translate(hasUnknownReferenceConflict ? 'references.unknown.hint' : conflictHint ?? inUse.hint)} />
      : resolvedError?.kind === 'blocked'
        ? <div className="confirm-dialog__error"><ErrorNotice code={resolvedError.error.code} /></div>
      : resolvedError?.kind === 'other'
        ? <div className="confirm-dialog__error"><ErrorNotice code={resolvedError.code} /></div>
        : undefined;

  return <div className={[compact ? 'delete-entity-action delete-entity-action--compact' : 'danger-zone', className].filter(Boolean).join(' ')}>
    <button ref={triggerRef} className="button button--danger" type="button" aria-label={translate(labels.accessible, { name })}
      onClick={(event) => openDialog(event.currentTarget)}>{translate(labels.action)}</button>
    <ConfirmDialog open={open} title={translate(labels.title, { name })} description={description}
      cancelLabel={translate(labels.cancel)} confirmLabel={translate(labels.confirm)} pending={pending} cancelDisabled={pending} pendingLabel={translate(labels.pending)}
      onCancel={closeDialog} onConfirm={() => void confirmDelete()} returnFocusRef={triggerRef}
      confirmButtonRef={confirmRef} error={errorContent} />
  </div>;
}

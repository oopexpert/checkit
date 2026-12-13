import { useEffect, useId, useRef, type RefObject } from 'react';

interface ReasonDialogProps {
  open: boolean;
  unit: string;
  value: string;
  error: string;
  pending: boolean;
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  confirmRef: RefObject<HTMLButtonElement | null>;
  returnFocusRef: RefObject<HTMLElement | null>;
  text(key: string, params?: Record<string, string | number>): string;
  onChange(value: string): void;
  onCancel(): void;
  onConfirm(): void;
}

export function ReasonDialog({ open, unit, value, error, pending, fieldRef, confirmRef, returnFocusRef, text,
  onChange, onCancel, onConfirm }: ReasonDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpen = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  const hintId = useId();
  const errorId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      wasOpen.current = true;
      fieldRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    if (!open && wasOpen.current) {
      wasOpen.current = false;
      returnFocusRef.current?.focus();
    }
  }, [fieldRef, open, returnFocusRef]);

  return <dialog ref={dialogRef} className="confirm-dialog confirm-dialog--reason" aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={(event) => { if (pending) event.preventDefault(); else onCancel(); }}
    onKeyDown={(event) => {
      if (event.key !== 'Tab') return;
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled)');
      const first = controls[0]; const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <h2 id={titleId}>{text('checks.capture.unitReasonTitle', { unit })}</h2>
    <p id={descriptionId}>{text('checks.capture.unitReasonDescription', { unit })}</p>
    <label htmlFor="capture-unit-reason">{text('checks.capture.reasonLabel')}</label>
    <textarea ref={fieldRef} id="capture-unit-reason" maxLength={500} required value={value}
      aria-invalid={Boolean(error)} aria-describedby={`${hintId}${error ? ` ${errorId}` : ''}`}
      onChange={(event) => onChange(event.target.value)} />
    <p id={hintId} className="check-capture__hint">{text('checks.capture.reasonCount', { count: value.length })}</p>
    <p id={errorId} className="confirm-dialog__error check-capture__error" role={error ? 'alert' : undefined} aria-live="polite">{error}</p>
    <div className="user-form__actions">
      <button className="button button--secondary" type="button" disabled={pending} onClick={onCancel}>{text('checks.capture.cancel')}</button>
      <button ref={confirmRef} className="button" type="button" aria-busy={pending} disabled={pending} onClick={onConfirm}>
        {pending ? text('checks.capture.unitReasonPending') : text('checks.capture.unitReasonConfirm')}
      </button>
    </div>
  </dialog>;
}

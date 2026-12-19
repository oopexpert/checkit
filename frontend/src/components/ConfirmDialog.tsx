import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  confirmAvailable?: boolean;
  cancelDisabled?: boolean;
  pendingLabel?: string;
  pending?: boolean;
  error?: ReactNode;
  confirmButtonRef: RefObject<HTMLButtonElement | null>;
  onCancel: () => void;
  onConfirm: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}

export function ConfirmDialog({ open, title, description, cancelLabel, confirmLabel, pendingLabel,
  confirmAvailable = true, cancelDisabled = false, pending = false, error, onCancel, onConfirm, returnFocusRef, confirmButtonRef }: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      wasOpen.current = true;
      cancelRef.current?.focus();
    } else if (open && dialog.open && !confirmAvailable) {
      cancelRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
    if (!open && wasOpen.current) {
      wasOpen.current = false;
      returnFocusRef.current?.focus();
    }
  }, [open, confirmAvailable, returnFocusRef]);

  return <dialog ref={dialogRef} className="confirm-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}
     onCancel={(event) => { if (cancelDisabled) event.preventDefault(); else onCancel(); }} onKeyDown={(event) => {
      if (event.key !== 'Tab') return;
      const controls = event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]');
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }}>
     <h2 id={titleId}>{title}</h2>
     <p id={descriptionId}>{description}</p>
    {error}
    <div className="user-form__actions">
      <button ref={cancelRef} className="button button--secondary" type="button" disabled={cancelDisabled} onClick={onCancel}>{cancelLabel}</button>
      {confirmAvailable && <button ref={confirmButtonRef} className="button button--danger" type="button" disabled={pending} onClick={onConfirm}>{pending ? pendingLabel : confirmLabel}</button>}
    </div>
  </dialog>;
}

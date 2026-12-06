import { createRef } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts on the safe action, supports Escape, restores trigger focus and keeps focus within the modal', async () => {
    const user = userEvent.setup();
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    const returnFocusRef = createRef<HTMLElement>();
    returnFocusRef.current = trigger;
    const confirmButtonRef = createRef<HTMLButtonElement>();
    const onCancel = vi.fn();
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close });
    const view = render(<ConfirmDialog open title="Benutzer „anna“ löschen?" description="Das Konto wird entfernt."
      cancelLabel="Abbrechen" confirmLabel="Benutzer löschen" onCancel={onCancel} onConfirm={() => undefined} returnFocusRef={returnFocusRef} confirmButtonRef={confirmButtonRef} />);

    expect(showModal).toHaveBeenCalledOnce();
    const dialog = screen.getByRole('dialog', { name: 'Benutzer „anna“ löschen?' });
    const cancel = screen.getByRole('button', { name: 'Abbrechen' });
    const confirm = screen.getByRole('button', { name: 'Benutzer löschen' });
    expect(cancel).toHaveFocus();
    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
    await user.tab();
    expect(cancel).toHaveFocus();

    const cancelEvent = new Event('cancel', { bubbles: false, cancelable: true });
    fireEvent(dialog, cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(false);
    expect(onCancel).toHaveBeenCalledOnce();

    view.rerender(<ConfirmDialog open={false} title="Benutzer „anna“ löschen?" description="Das Konto wird entfernt."
      cancelLabel="Abbrechen" confirmLabel="Benutzer löschen" onCancel={onCancel} onConfirm={() => undefined} returnFocusRef={returnFocusRef} confirmButtonRef={confirmButtonRef} />);
    await waitFor(() => expect(trigger).toHaveFocus());
    trigger.remove();
  });
});

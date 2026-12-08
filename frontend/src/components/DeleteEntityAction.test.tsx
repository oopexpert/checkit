import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/client';
import { runAxe } from '../test/axe';
import { renderWithI18n } from '../test/render';
import { DeleteEntityAction } from './DeleteEntityAction';

const labels = { action: 'unitsUnderTest.delete.action', accessible: 'unitsUnderTest.delete.accessible', title: 'unitsUnderTest.delete.title',
  cancel: 'unitsUnderTest.cancel', confirm: 'unitsUnderTest.delete.confirm', pending: 'unitsUnderTest.delete.pending', notFound: 'unitsUnderTest.delete.notFound' };

afterEach(() => vi.restoreAllMocks());

function dialogMocks() {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
}

describe('DeleteEntityAction', () => {
  it('dialog names object and consequence, focuses cancel, supports Escape and restores trigger focus', async () => {
    dialogMocks();
    const user = userEvent.setup(); const remove = vi.fn(async () => undefined);
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Das Prüfobjekt und sein 1 Prüfmerkmal werden endgültig entfernt."
      remove={remove} onDeleted={vi.fn()} onGone={vi.fn()} />);
    const trigger = screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' });
    await user.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Prüfobjekt ‚WC‘ löschen?' });
    expect(within(dialog).getByText('Das Prüfobjekt und sein 1 Prüfmerkmal werden endgültig entfernt.')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus());
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(dialog).not.toHaveAttribute('open');
    expect(remove).not.toHaveBeenCalled();
  });

  it('passes axe for the open confirmation dialog', async () => {
    dialogMocks();
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Das Prüfobjekt wird endgültig entfernt."
      remove={vi.fn(async () => undefined)} onDeleted={vi.fn()} onGone={vi.fn()} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    expect(await runAxe(dialog)).toEqual([]);
  });

  it('rapid confirmation calls remove once', async () => {
    dialogMocks();
    let finish!: () => void;
    const remove = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const onDeleted = vi.fn();
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Beschreibung" remove={remove} onDeleted={onDeleted} onGone={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
    await user.dblClick(screen.getByRole('button', { name: 'Prüfobjekt löschen' }));
    expect(remove).toHaveBeenCalledOnce();
    finish();
    await waitFor(() => expect(onDeleted).toHaveBeenCalledOnce());
  });

  it('503 keeps dialog open and focuses confirmation action', async () => {
    dialogMocks();
    const remove = vi.fn(async () => { throw new ApiError(503, 'SERVICE_UNAVAILABLE'); });
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Beschreibung" remove={remove} onDeleted={vi.fn()} onGone={vi.fn()} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
    expect(await within(dialog).findByText('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.')).toHaveAttribute('role', 'alert');
    const confirm = within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' });
    await waitFor(() => expect(confirm).toHaveFocus());
    expect(dialog).toHaveAttribute('open');
  });

  it('404 stays open, can be retried, and calls onGone when closed', async () => {
    dialogMocks();
    const remove = vi.fn(async () => { throw new ApiError(404, 'UNIT_UNDER_TEST_NOT_FOUND'); });
    const onGone = vi.fn();
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Beschreibung" remove={remove} onDeleted={vi.fn()} onGone={onGone} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
    expect((await within(dialog).findByText('Dieses Prüfobjekt existiert nicht mehr.')).closest('[role="alert"]')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' })).toHaveFocus());
    await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(onGone).toHaveBeenCalledOnce());
    expect(remove).toHaveBeenCalledTimes(2);
  });

  it('displays 10 references and total, retries block, then clears the notice on cancel/reopen', async () => {
    dialogMocks();
    const conflict = new ApiError(409, 'CATEGORY_IN_USE', [], undefined, { total: 12, references: Array.from({ length: 10 }, (_, index) => ({ kind: 'UNIT_UNDER_TEST', name: `Objekt ${index + 1}` })) });
    const remove = vi.fn(async () => { throw conflict; });
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Beschreibung" remove={remove} onDeleted={vi.fn()} onGone={vi.fn()}
      blockedCode="CATEGORY_IN_USE" inUse={{ intro: 'categories.types.remove.inUse.intro', hint: 'categories.types.remove.inUse.hint' }} />);
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' });
    await user.click(trigger);
    let dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
    expect(await within(dialog).findByText(/Betroffene Prüfobjekte \(12\)/)).toBeInTheDocument();
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(10);
    expect(within(dialog).getByText('… und 2 weitere')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' })).toHaveFocus());
    await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
    await waitFor(() => expect(remove).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' })).toHaveFocus());
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(trigger).toHaveFocus());
    await user.click(trigger);
    dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByText(/Betroffene Prüfobjekte/)).not.toBeInTheDocument();
    expect(await runAxe(dialog)).toEqual([]);
  });

  it('calls onGone immediately when the client no longer exists', async () => {
    dialogMocks();
    const onGone = vi.fn();
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Beschreibung"
      remove={vi.fn(async () => { throw new ApiError(404, 'CLIENT_NOT_FOUND'); })} onDeleted={vi.fn()} onGone={onGone} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt löschen' }));
    await waitFor(() => expect(onGone).toHaveBeenCalledOnce());
  });
});

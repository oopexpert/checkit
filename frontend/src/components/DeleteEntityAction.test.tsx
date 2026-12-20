import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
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

  it('409 mit leeren Referenzen und total 0 zeigt den allgemeinen Rückfalltext statt „Betroffene Prüfobjekte (0)“', async () => {
    dialogMocks();
    const remove = vi.fn(async () => { throw new ApiError(409, 'CATEGORY_IN_USE', [], undefined,
      { total: 0, references: [] }); });
    renderWithI18n(<DeleteEntityAction name="WC" labels={labels} description="Beschreibung" remove={remove}
      onDeleted={vi.fn()} onGone={vi.fn()} blockedCode="CATEGORY_IN_USE"
      inUse={{ intro: 'categories.delete.inUse.intro', hint: 'categories.delete.inUse.hint' }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Es bestehen noch Abhängigkeiten, zum Beispiel aus Prüfprofilen.');
    expect(alert).toHaveTextContent('Entfernen Sie zuerst die Qualitätsmerkmale in den Prüfprofilen.');
    expect(alert).not.toHaveTextContent('Betroffene Prüfobjekte (0)');
  });

  it('gruppiert eine Mehrfachblockade mit Referenznamen und Nenner je Art', async () => {
    dialogMocks();
    const remove = vi.fn(async () => { throw new ApiError(409, 'CATEGORY_IN_USE', [], undefined,
      { references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'PROFILE', name: 'Standard' }], total: 2,
        totals: { UNIT_UNDER_TEST: 1, PROFILE: 1 } }); });
    renderWithI18n(<DeleteEntityAction name="Sanitär" labels={labels} description="Beschreibung" remove={remove}
      onDeleted={vi.fn()} onGone={vi.fn()} blockedCode="CATEGORY_IN_USE"
      inUse={{ intro: 'categories.delete.inUse.intro', hint: 'categories.delete.inUse.hint' }}
      inUseByKind={{ UNIT_UNDER_TEST: { intro: 'categories.delete.inUse.intro' },
        PROFILE: { intro: 'categories.delete.inUse.profiles.intro', hint: 'categories.delete.inUse.profiles.hint' } }} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt ‚Sanitär‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Betroffene Prüfobjekte (1):');
    expect(alert).toHaveTextContent('Betroffenes Prüfprofil (1):');
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['WC', 'Standard']);
    expect(alert).toHaveTextContent('Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.');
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

  describe('Fokus nach erfolgreichem Löschen', () => {
    /** Wie ein modaler Browserdialog: Solange ein Dialog offen ist, nehmen Elemente ausserhalb keinen Fokus an. */
    function simulateInertOutsideOpenDialog() {
      const originalFocus = HTMLElement.prototype.focus;
      vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement, options?: FocusOptions) {
        const modal = document.querySelector('dialog[open]');
        if (modal && !modal.contains(this)) return;
        originalFocus.call(this, options);
      });
    }

    /** Erzwingt die Reihenfolge des Browsers: der Animationsframe läuft vor dem React-Commit, der den Dialog entfernt oder schließt. */
    function runAnimationFramesImmediately() {
      vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback: FrameRequestCallback) => { callback(0); return 0; });
    }

    function Page({ removeOnDelete, withTarget = true }: { removeOnDelete: boolean; withTarget?: boolean }) {
      const [names, setNames] = useState(['WC', 'Bad']);
      return <div>
        <h1 tabIndex={-1}>Seite</h1>
        <button type="button">Anderer Fokus</button>
        {names.map((name) => <DeleteEntityAction key={name} compact name={name} labels={labels} description="Beschreibung" remove={async () => undefined}
          onDeleted={() => { if (removeOnDelete) setNames((current) => current.filter((entry) => entry !== name)); }} onGone={vi.fn()}
          focusTargetAfterDelete={withTarget ? () => document.querySelector<HTMLElement>('h1') : undefined} />)}
      </div>;
    }

    async function deleteWc(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Prüfobjekt löschen' }));
    }

    it('fokussiert das Ziel auch dann, wenn der Animationsframe vor dem Entfernen des Dialogs läuft (Eintrag verschwindet)', async () => {
      dialogMocks();
      simulateInertOutsideOpenDialog();
      runAnimationFramesImmediately();
      renderWithI18n(<Page removeOnDelete />);
      await deleteWc(userEvent.setup());
      await waitFor(() => expect(screen.queryByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' })).not.toBeInTheDocument());
      expect(document.querySelector('dialog[open]')).toBeNull();
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Seite' })).toHaveFocus());
    });

    it('fokussiert das Ziel statt des Auslösers, wenn der Eintrag bestehen bleibt und der Animationsframe zu früh läuft', async () => {
      dialogMocks();
      simulateInertOutsideOpenDialog();
      runAnimationFramesImmediately();
      renderWithI18n(<Page removeOnDelete={false} />);
      await deleteWc(userEvent.setup());
      await waitFor(() => expect(document.querySelector('dialog[open]')).toBeNull());
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Seite' })).toHaveFocus());
    });

    it('fokussiert das Ziel nur einmal: ein späteres Abbrechen gibt den Fokus an den Auslöser zurück', async () => {
      dialogMocks();
      simulateInertOutsideOpenDialog();
      const user = userEvent.setup();
      renderWithI18n(<Page removeOnDelete={false} />);
      await deleteWc(user);
      await waitFor(() => expect(screen.getByRole('heading', { name: 'Seite' })).toHaveFocus());
      const trigger = screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' });
      await user.click(trigger);
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Abbrechen' }));
      await waitFor(() => expect(trigger).toHaveFocus());
    });

    it('lässt ohne Fokusziel den Fokus beim Auslöser', async () => {
      dialogMocks();
      simulateInertOutsideOpenDialog();
      runAnimationFramesImmediately();
      renderWithI18n(<Page removeOnDelete={false} withTarget={false} />);
      await deleteWc(userEvent.setup());
      await waitFor(() => expect(document.querySelector('dialog[open]')).toBeNull());
      await waitFor(() => expect(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' })).toHaveFocus());
      expect(screen.getByRole('heading', { name: 'Seite' })).not.toHaveFocus();
    });
  });
});

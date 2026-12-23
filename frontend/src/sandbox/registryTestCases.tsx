import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, it as vitestIt, expect } from 'vitest';
import { createI18n } from '../i18n';
import { runAxe } from '../test/axe';
import { registry } from './registry';
import { FakeCategoryBackend } from './fakeCategoryBackend';
import { FakeProfileBackend } from './fakeProfileBackend';
import { FakeCheckBackend } from './fakeCheckBackend';
import { MemoryDraftStore } from '../features/checks/localDraft/LocalDraftStore';
import { registryTestGroups, renderRegistryScenarios } from './registryTestUtils';

afterEach(cleanup);
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });

export function registerRegistryTestCases(group: number): void {
  const groupedTests: Record<string, number> = {
    'renders every registered component scenario without runtime or axe violations': group,
    'covers reopen visibility and completed manager action with axe': 1,
    'covers check delete dialog counts, roles, not-found and server failures with axe': 1,
    'covers new-check page states with axe (cards, empty, loading, error)': 1,
    'covers excluded-unit summary scenario with axe': 1,
    'covers capture screen states with axe': 2,
    'sets and withdraws a Prüfmerkmal reason with the fake backend': 2,
    'covers overview structure, empty, long names and failure states with axe': 1,
    'covers summary without gaps, with gaps and completed view with axe': 1,
    'covers Prüfungsliste and Beginnen interaction scenarios with axe': 1,
    'covers profile scenarios including the persistent forbidden state with axe': 0,
    'covers the profile create form scenario with axe': 0,
    'covers profile rename scenarios with axe': 0,
    'covers profile detail scenarios with axe and exact quality-type error shape': 0,
    'covers release states and dialogs in the profile detail sandbox with axe': 0,
    'covers profile deletion count, empty, not-found and server-error dialogs with axe': 0,
    'covers released profile without delete action and the refused deletion dialog with axe': 0,
    'übt Setzen und Entfernen der Matrix mit Fake-Backend durch': 0,
    'covers quality-element-type rename scenarios with axe and a single h1': 0,
    'moves focus to the newly created list item when the last eligible type is used': 4,
    'maps the exact defaultQuantity range field error from the fake backend to the focused form field': 4,
    'covers the category assignment removal dialogs and reference conflict notices with axe': 3,
    'covers category deletion scenarios and reference conflict notices with axe': 3,
    'covers level field scenarios in the category detail sandbox with axe': 3,
    'covers delete action dialog, not-found, conflict, server error and pending scenarios with axe': 4,
    'covers mandant deletion count, empty, singular, error and pending scenarios with axe': 4,
    'covers check-element-type deletion sandbox scenarios and category reference notices with axe': 3,
    'shows the proven associate list response with a role label and axe-clean empty-free view': 4,
    'covers associate assignment scenarios with axe': 4,
  };
  const it = (name: string, fn: () => unknown | Promise<unknown>, timeout?: number): void => {
    if (groupedTests[name] === group) vitestIt(name, fn, timeout);
  };
  describe('Sandbox registry', () => {
  it('renders every registered component scenario without runtime or axe violations', async () => {
    await renderRegistryScenarios(registryTestGroups[group]);
  }, 30000);
  it('shows the proven associate list response with a role label and axe-clean empty-free view', async () => {
    await renderRegistryScenarios(['my-clients-associate']);
  });
  it('covers associate assignment scenarios with axe', async () => {
    await renderRegistryScenarios(['associates']);
  });
  it('covers reopen visibility and completed manager action with axe', async () => {
    const entry = registry.find(({ id }) => id === 'check-overview')!;
    for (const id of ['completed-manager', 'done']) {
      const scenario = entry.scenarios.find((candidate) => candidate.id === id)!;
      const checkBackend = new FakeCheckBackend();
      scenario.setup({ backend: new FakeCategoryBackend(), profileBackend: new FakeProfileBackend(), checkBackend,
        client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined, clearMarker: () => undefined,
        useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend: new FakeCategoryBackend(), profileBackend: new FakeProfileBackend(), checkBackend, client: 'Demo',
        log: () => undefined, go: () => undefined, initialMarker: undefined, clearMarker: () => undefined,
        useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: ['/'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByText('Abgeschlossen am');
      if (id === 'completed-manager') expect(view.getByRole('button', { name: 'Wieder öffnen' })).toBeInTheDocument();
      else expect(view.queryByRole('button', { name: 'Wieder öffnen' })).not.toBeInTheDocument();
      expect(await runAxe(view.container)).toEqual([]);
      view.unmount(); router.dispose();
    }
  });

  it('covers check delete dialog counts, roles, not-found and server failures with axe', async () => {
    const entry = registry.find(({ id }) => id === 'check-overview')!;
    const user = userEvent.setup();
    for (const id of ['delete-dialog', 'delete-dialog-manager', 'delete-one', 'delete-empty', 'delete-completed-inspector', 'delete-completed-manager', 'delete-404', 'delete-forbidden', 'delete-503']) {
      const current = entry.scenarios.find((scenario) => scenario.id === id)!;
      const backend = new FakeCategoryBackend(); const checkBackend = new FakeCheckBackend();
      current.setup({ backend, profileBackend: new FakeProfileBackend(), checkBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, profileBackend: new FakeProfileBackend(), checkBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: entry.render(current, control) }], { initialEntries: ['/my-clients/Demo/checks/demo-check'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { name: id.includes('completed') ? 'Standard – Version 3' : 'Standard – Version 3' });
      const trigger = view.queryByRole('button', { name: 'Prüfung ‚Standard‘ löschen' });
      if (id === 'delete-completed-inspector') expect(trigger).not.toBeInTheDocument();
      else expect(trigger).toBeInTheDocument();
      if (id.startsWith('delete-') && !id.includes('completed-inspector')) {
        await user.click(trigger!);
        const dialog = view.getByRole('dialog');
        if (id === 'delete-dialog' || id === 'delete-dialog-manager') expect(dialog).toHaveTextContent('mit 12 erfassten Bewertungen');
        if (id === 'delete-one') expect(dialog).toHaveTextContent('mit 1 erfassten Bewertung');
        if (id === 'delete-empty') expect(dialog).toHaveTextContent('ohne erfasste Bewertungen');
        if (id.startsWith('delete-') && ['delete-404', 'delete-forbidden', 'delete-503'].includes(id)) {
          await user.click(within(dialog).getByRole('button', { name: 'Prüfung löschen' }));
          await within(dialog).findByRole('alert');
        }
        expect(await runAxe(view.container), `check-overview/${id}`).toEqual([]);
      } else expect(await runAxe(view.container), `check-overview/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers new-check page states with axe (cards, empty, loading, error)', async () => {
    const entry = registry.find(({ id }) => id === 'new-check');
    expect(entry).toBeDefined();
    const expectations: Record<string, { cards?: number; text?: string }> = {
      two: { cards: 2 }, one: { cards: 1 }, many: { cards: 30 }, long: { cards: 1 },
      'empty-inspector': { text: 'Es ist noch kein Prüfprofil freigegeben.' }, 'empty-manager': { text: 'Zu den Prüfprofilen' },
      'load-error': { text: 'Erneut versuchen' }, slow: { text: 'Prüfprofile werden geladen…' },
    };
    for (const [id, expected] of Object.entries(expectations)) {
      const scenario = entry!.scenarios.find((item) => item.id === id);
      expect(scenario, id).toBeDefined();
      const control = { backend: new FakeCategoryBackend(), profileBackend: new FakeProfileBackend(), checkBackend: new FakeCheckBackend(), client: 'Demo',
        log: () => undefined, go: () => undefined, initialMarker: undefined, clearMarker: () => undefined,
        useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario!.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/my-clients/Demo/checks/new'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { level: 1, name: 'Neue Prüfung' });
      if (expected.cards !== undefined) await waitFor(() => expect(view.container.querySelectorAll('li.check-profile-card')).toHaveLength(expected.cards!));
      else await waitFor(() => expect(view.container.textContent).toContain(expected.text!));
      expect(await runAxe(view.container), `new-check/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
    const checks = registry.find(({ id }) => id === 'checks');
    expect(checks!.scenarios.map(({ id }) => id)).toEqual(['member', 'multiple', 'manager', 'load-error', 'forbidden', 'not-found']);
  }, 20000);

  it('covers excluded-unit summary scenario with axe', async () => {
    const entry = registry.find(({ id }) => id === 'check-summary')!;
    const scenario = entry.scenarios.find(({ id }) => id === 'excluded-unit-summary')!;
    const backend = new FakeCategoryBackend(); const checkBackend = new FakeCheckBackend();
    scenario.setup({ backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
    const control = { backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
    const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: ['/my-clients/Demo/checks/demo-check/summary'] });
    const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
    await view.findByText('1 Prüfobjekt komplett nicht bewertet: WC 2');
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount(); router.dispose();
  });

  it('covers capture screen states with axe', async () => {
    const entry = registry.find(({ id }) => id === 'check-capture')!;
    for (const id of ['unit-excluded-capture', 'unit-excluded-discarded', 'empty', 'standard', 'row-error', 'toast-success', 'local-hint', 'partial', 'reason-set', 'reasoned', 'item-reason-set', 'item-reason-withdrawn', 'item-reason-discarded', 'rating-not-rated', 'rating-reason-required', 'comment-collapsed', 'comment-open-with-text', 'comment-on-not-rated', 'comment-too-long', 'rating-everything-ok', 'above-quantity', 'below-values', 'completed', 'completed-during-entry', 'direct-completed', 'server-error', 'save-error', 'pending', 'unsent-three', 'offline', 'session-expired', 'rejected', 'completed-three', 'no-local-storage', 'resume-local']) {
      const current = entry.scenarios.find((scenario) => scenario.id === id)!;
      const backend = new FakeCategoryBackend(); const checkBackend = new FakeCheckBackend();
      const draftStore = new MemoryDraftStore();
      current.setup({ backend, checkBackend, draftStore, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, checkBackend, draftStore, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
       const router = createMemoryRouter([{ path: '*', element: entry.render(current, control) }], { initialEntries: ['/my-clients/Demo/checks/demo-check/units/WC%202/items/M%C3%BClleimer'] });
       const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
        await view.findByRole('heading', { name: ['server-error', 'pending'].includes(id) ? 'Prüfmerkmal erfassen' : 'WC 2: Mülleimer' });
        if (id !== 'pending') await waitFor(() => expect(view.container.querySelector('.check-capture__body')?.textContent).not.toContain('wird geladen'));
        if (id === 'unit-excluded-capture') {
          expect(view.getByLabelText('Menge (Stück)')).toBeDisabled();
          expect(view.getByRole('button', { name: 'Weiter' })).toBeEnabled();
        }
        if (id === 'unit-excluded-discarded') await view.findByText('WC 2 wurde inzwischen aus der Wertung genommen. 1 Eingabe wurde nicht übernommen.');
        if (id === 'standard') {
          const hint = view.getByText('Die Menge wird für die nächste Prüfung vorgeschlagen.');
          const quantity = view.getByRole('textbox', { name: 'Menge (Stück)' });
          expect(quantity.getAttribute('aria-describedby')).toContain(hint.id);
          expect(hint.compareDocumentPosition(quantity) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        }
        if (id === 'completed') expect(view.queryByText('Die Menge wird für die nächste Prüfung vorgeschlagen.')).not.toBeInTheDocument();
        if (id === 'completed-during-entry') {
         const quantity = view.getByRole('textbox', { name: 'Menge (Stück)' });
         await userEvent.clear(quantity); await userEvent.type(quantity, '4'); await userEvent.tab();
         await view.findByText('Diese Prüfung wurde abgeschlossen. Ihre letzten Eingaben wurden nicht übernommen.');
         await waitFor(() => expect(view.container.querySelector('h1')).toHaveFocus());
         expect(quantity).toHaveAttribute('readonly');
         expect(quantity).toHaveValue('4');
          expect(view.getByRole('link', { name: 'Zurück zur Prüfung' })).toBeInTheDocument();
          expect(checkBackend.quantityCalls).toHaveLength(1);
        }
        if (id === 'unsent-three') {
          await view.findByText('3 Änderungen noch nicht gesendet');
          expect(view.container.querySelector('.check-capture__status')).toHaveTextContent('Nur auf diesem Gerät gespeichert. Wird gesendet, sobald das Netz da ist.');
          expect(view.getByRole('button', { name: 'Jetzt senden' })).toBeInTheDocument();
        }
        if (id === 'item-reason-set') {
          expect(view.getByRole('button', { name: 'WC 2 Mülleimer nicht bewerten' })).toHaveAttribute('aria-pressed', 'true');
          expect(view.getByLabelText('Menge (Stück)')).toBeDisabled();
          expect(view.getByLabelText('Menge (Stück)')).toHaveValue('');
          expect(view.queryByRole('textbox', { name: 'bestückt, erfüllt, von 0' })).not.toBeInTheDocument();
          expect(view.getByRole('textbox', { name: 'bestückt, erfüllt, von 0', hidden: true })).toBeDisabled();
          expect(view.getAllByRole('link', { name: 'Weiter zur Zusammenfassung' }).length).toBeGreaterThan(0);
        }
        if (id === 'item-reason-withdrawn') {
          expect(view.getByRole('button', { name: 'WC 2 Mülleimer nicht bewerten' })).toHaveAttribute('aria-pressed', 'false');
          expect(view.getByLabelText('Menge (Stück)')).toBeEnabled();
        }
        if (id === 'item-reason-discarded') {
          await view.findByText('1 Eingabe wurde nicht übernommen, weil dieses Prüfmerkmal inzwischen begründet nicht bewertet ist.');
          expect(await draftStore.listByCheck('Demo', 'demo-check', 'sandbox')).toEqual([]);
          expect(checkBackend.quantityCalls).toHaveLength(1);
        }
        if (id === 'session-expired') {
          await view.findByText('Sitzung abgelaufen. Melden Sie sich an, die Eingaben bleiben erhalten.');
          expect(view.getByRole('link', { name: 'Anmelden' })).toHaveAttribute('href', '/login');
        }
        if (id === 'rejected') {
          await view.findByText('Höchstens 2 möglich, die Menge ist 2.', { selector: '#capture-rating-error-0' });
          expect(view.getByRole('textbox', { name: 'bestückt, erfüllt, von 2' })).toHaveValue('1');
          expect(await draftStore.listByCheck('Demo', 'demo-check', 'sandbox')).toHaveLength(1);
        }
        if (id === 'completed-three') await view.findByText('Diese Prüfung wurde abgeschlossen. 3 Eingaben wurden nicht übernommen.');
        if (id === 'no-local-storage') await view.findByText('Dieses Gerät kann Eingaben nicht lokal sichern. Bei Netzausfall gehen ungesendete Eingaben verloren.');
        if (id === 'resume-local') {
          await view.findByText('nur auf diesem Gerät gespeichert');
          expect(view.getByRole('textbox', { name: 'bestückt, erfüllt, von 2' })).toHaveValue('1');
        }
        if (id === 'local-hint') await view.findByText('nur auf diesem Gerät gespeichert');
         if (id === 'row-error') {
          const rating = view.getByRole('textbox', { name: 'bestückt, erfüllt, von 2' });
          await userEvent.type(rating, '3');
          await userEvent.tab();
          await view.findByText('Höchstens 2 möglich, die Menge ist 2.', { selector: '#capture-rating-error-0' });
          expect(rating.closest('.check-capture__rating')?.querySelector('.check-capture__rating-heading label')).toHaveTextContent('bestückt');
          expect(rating.closest('.check-capture__rating')?.querySelector('.check-capture__error')).toHaveTextContent('Höchstens 2 möglich, die Menge ist 2.');
         }
          if (id === 'rating-not-rated') {
           const row = view.container.querySelector('[data-quality="bestückt"]')!;
           expect(view.getByRole('button', { name: 'bestückt: nicht bewertet' })).toHaveAttribute('aria-pressed', 'true');
           expect(row.querySelector('input')).toBeDisabled();
           expect(view.container.querySelector('[data-quality="bestückt"] .check-capture__everything-ok')).toBeDisabled();
           expect(view.getByRole('textbox', { name: 'Begründung für bestückt' })).toHaveValue('Nicht zugänglich');
         }
         if (id === 'rating-reason-required') {
           const reasoned = view.getByRole('button', { name: 'bestückt: nicht bewertet' });
           await userEvent.click(reasoned);
           const field = view.getByRole('textbox', { name: 'Begründung für bestückt' });
           await userEvent.type(field, 'Nicht zugänglich');
           fireEvent.blur(field);
           await view.findByText('Begründung eintragen.');
           expect(field).toHaveAttribute('aria-invalid', 'true');
           expect(checkBackend.ratingNoteCalls).toHaveLength(1);
         }
         if (id === 'comment-collapsed') {
           const toggle = view.getByRole('button', { name: 'Kommentar zu bestückt' });
           expect(toggle).toHaveAttribute('aria-expanded', 'false');
           expect(view.queryByRole('textbox', { name: 'Kommentar (optional) zu bestückt' })).not.toBeInTheDocument();
           expect(await runAxe(view.container), 'check-capture/comment-collapsed eingeklappt').toEqual([]);
           await userEvent.click(toggle);
           expect(toggle).toHaveAttribute('aria-expanded', 'true');
           await waitFor(() => expect(view.getByRole('textbox', { name: 'Kommentar (optional) zu bestückt' })).toHaveFocus());
         }
         if (id === 'comment-open-with-text') {
           const toggle = view.getByRole('button', { name: 'Kommentar zu bestückt, Kommentar eingetragen' });
           expect(toggle).toHaveAttribute('aria-expanded', 'true');
           expect(view.getByRole('textbox', { name: 'Kommentar (optional) zu bestückt' })).toHaveValue('Spiegel gesprungen');
           await userEvent.click(toggle);
           expect(toggle).toHaveAttribute('aria-expanded', 'false');
           expect(toggle).toHaveFocus();
           expect(view.queryByRole('textbox', { name: 'Kommentar (optional) zu bestückt' })).not.toBeInTheDocument();
           expect(await runAxe(view.container), 'check-capture/comment-open-with-text eingeklappt').toEqual([]);
         }
         if (id === 'comment-on-not-rated') {
           await userEvent.click(view.getByRole('button', { name: 'bestückt: nicht bewertet' }));
           expect(await view.findByRole('textbox', { name: 'Begründung für bestückt' })).toHaveValue('Spiegel gesprungen');
           await waitFor(() => expect(checkBackend.ratingNoteCalls).toHaveLength(1));
           expect(checkBackend.ratingNoteCalls[0]).toMatchObject({ quality: 'bestückt', notRated: true, comment: 'Spiegel gesprungen' });
           await userEvent.click(view.getByRole('button', { name: 'bestückt: bewertet' }));
           expect(await view.findByRole('textbox', { name: 'Kommentar (optional) zu bestückt' })).toHaveValue('Spiegel gesprungen');
           await waitFor(() => expect(checkBackend.ratingNoteCalls).toHaveLength(2));
           expect(checkBackend.ratingNoteCalls[1]).toMatchObject({ quality: 'bestückt', notRated: false, comment: 'Spiegel gesprungen' });
         }
         if (id === 'comment-too-long') {
           await userEvent.click(view.getByRole('button', { name: 'Kommentar zu bestückt' }));
           const field = await view.findByRole('textbox', { name: 'Kommentar (optional) zu bestückt' });
           await userEvent.type(field, 'Spiegel gesprungen');
           await userEvent.tab();
           await view.findByText('Höchstens 500 Zeichen.', { selector: '.check-capture__error' });
           expect(field).toHaveAttribute('aria-invalid', 'true');
           expect(field).toHaveValue('Spiegel gesprungen');
           await waitFor(() => expect(field).toHaveFocus());
         }
         if (id === 'rating-everything-ok') {
           const row = view.container.querySelector('[data-quality="bestückt"]')!;
            await userEvent.click(row.querySelector('.check-capture__everything-ok') as HTMLButtonElement);
           await waitFor(() => expect(checkBackend.ratingCalls).toHaveLength(1));
           expect(checkBackend.ratingCalls[0]).toMatchObject({ quality: 'bestückt', value: 2 });
           expect(row.querySelector('[aria-pressed="true"]')).toHaveTextContent('bewertet');
         }
        if (id === 'toast-success') {
          const rating = view.getByRole('textbox', { name: 'bestückt, erfüllt, von 2' });
          await userEvent.type(rating, '1');
          await userEvent.tab();
          await waitFor(() => expect(view.container.querySelector('.check-capture__toast')).toBeInTheDocument());
          expect(view.container.querySelector('.check-capture__status')).toHaveTextContent('Gespeichert');
        }
       if (['completed', 'direct-completed'].includes(id)) {
          expect(view.container.querySelector('.check-capture__readonly')).toBeNull();
          expect(view.container.querySelector('.check-capture__progress')).toBeNull();
         expect(view.container.querySelector('#capture-quantity')).toHaveAttribute('readonly');
       }
       if (id === 'reasoned') expect(view.container).toHaveTextContent('Begründet nicht bewertet: Tür verschlossen');
      expect(await runAxe(view.container), `check-capture/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('sets and withdraws a Prüfmerkmal reason with the fake backend', async () => {
    const entry = registry.find(({ id }) => id === 'check-capture')!;
    const scenario = entry.scenarios.find(({ id }) => id === 'standard')!;
    const checkBackend = new FakeCheckBackend();
    scenario.setup({ backend: new FakeCategoryBackend(), checkBackend, draftStore: new MemoryDraftStore(), client: 'Demo',
      log: () => undefined, go: () => undefined, initialMarker: undefined, clearMarker: () => undefined,
      useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
    const control = { backend: new FakeCategoryBackend(), checkBackend, draftStore: new MemoryDraftStore(), client: 'Demo',
      log: () => undefined, go: () => undefined, initialMarker: undefined, clearMarker: () => undefined,
      useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
    const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], {
      initialEntries: ['/my-clients/Demo/checks/demo-check/units/WC%202/items/M%C3%BClleimer'],
    });
    const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
    const toggle = await view.findByRole('button', { name: 'WC 2 Mülleimer nicht bewerten' });
    await userEvent.click(toggle);
    const reason = await view.findByRole('textbox', { name: 'Begründung' });
    await userEvent.type(reason, 'Baustelle');
    fireEvent.blur(reason);
    await waitFor(() => expect(checkBackend.reasonCalls).toHaveLength(1));
    expect(checkBackend.quantityCalls).toHaveLength(0);
    expect(checkBackend.ratingCalls).toHaveLength(0);
    let updated = (await checkBackend.getStructure('Demo', 'demo-check')).units[0].items[0];
    expect(updated).toMatchObject({ quantity: null, reason: 'Baustelle' });
    expect(updated.ratings).toHaveLength(2);
    expect(updated.ratings.every((rating) => rating.value === null && rating.reasonLevel === 'ITEM' && rating.state === 'REASONED')).toBe(true);

    await view.findByText('Begründet nicht bewertet: Baustelle');
    await checkBackend.saveReason('Demo', 'demo-check', 'WC 2', 'Mülleimer', null);
    await waitFor(() => expect(checkBackend.reasonCalls).toHaveLength(2));
    expect(checkBackend.reasonCalls[1].reason).toBeNull();
    updated = (await checkBackend.getStructure('Demo', 'demo-check')).units[0].items[0];
    expect(updated).toMatchObject({ quantity: null, reason: null });
    expect(updated.ratings.every((rating) => rating.value === null && rating.reason === null && rating.reasonLevel === null && rating.state === 'MISSING')).toBe(true);
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount(); router.dispose();
  });

  it('covers overview structure, empty, long names and failure states with axe', async () => {
    const entry = registry.find(({ id }) => id === 'check-overview')!;
    for (const id of ['unit-excluded-action', 'unit-excluded-completed', 'structure', 'partial', 'done', 'many', 'manager', 'empty', 'long', 'check-not-found', 'server-error', 'slow']) {
      const current = entry.scenarios.find((item) => item.id === id)!;
      const backend = new FakeCategoryBackend(); const checkBackend = new FakeCheckBackend();
      current.setup({ backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined,
        cancelDiscard: () => undefined });
      const control = { backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined,
        cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: entry.render(current, control) }], { initialEntries: ['/my-clients/Demo/checks/demo-check'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { level: 1, name: id === 'check-not-found' || id === 'server-error' || id === 'slow' ? 'Prüfung' : 'Standard – Version 3' });
      if (['structure', 'partial', 'done', 'many', 'manager', 'unit-excluded-action', 'unit-excluded-completed'].includes(id)) await view.findByRole('heading', { level: 2, name: id === 'many' ? /^Prüfobjekt 1( \(.*\))?$/u : /^WC 2( \(.*\))?$/u });
      if (id === 'unit-excluded-action') {
        expect(await view.findByText('Nicht bewertet: Wiederverschmutzung')).toBeInTheDocument();
        const action = view.getByRole('button', { name: 'Wieder in die Wertung nehmen' });
        await userEvent.click(action);
        await waitFor(() => expect(view.queryByRole('button', { name: 'Wieder in die Wertung nehmen' })).not.toBeInTheDocument());
      }
      if (id === 'unit-excluded-completed') expect(view.queryByRole('button', { name: 'Wieder in die Wertung nehmen' })).not.toBeInTheDocument();
      if (id === 'done') expect(view.queryByText('Es fehlen keine Bewertungen.')).not.toBeInTheDocument();
      if (id === 'long') await view.findByRole('heading', { level: 2, name: /Prüfobjekt/ });
      if (id === 'manager') expect(await view.findByText('anna')).toBeInTheDocument();
      if (id === 'empty') await view.findByText('Diese Prüfung enthält keine bewertbaren Prüfobjekte.');
      if (id === 'check-not-found') await view.findByRole('alert');
      if (id === 'server-error') await view.findByRole('button', { name: 'Erneut versuchen' });
      expect(await runAxe(view.container), `check-overview/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers summary without gaps, with gaps and completed view with axe', async () => {
    const entry = registry.find(({ id }) => id === 'check-summary')!;
    for (const id of ['no-missing', 'with-missing', 'with-comments']) {
      const current = entry.scenarios.find((scenario) => scenario.id === id)!;
      const backend = new FakeCategoryBackend(); const checkBackend = new FakeCheckBackend();
      current.setup({ backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: entry.render(current, control) }], { initialEntries: ['/my-clients/Demo/checks/demo-check/summary'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { name: 'Prüfung abschließen' });
      if (id === 'with-comments') {
        await view.findByRole('heading', { name: 'Kommentare (1)' });
        expect(view.getByText('WC 2 / Mülleimer / bestückt: Spiegel gesprungen')).toBeInTheDocument();
      } else expect(view.queryByRole('heading', { name: /^Kommentare/u })).not.toBeInTheDocument();
      expect(await runAxe(view.container), `check-summary/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  });

  it('covers Prüfungsliste and Beginnen interaction scenarios with axe', async () => {
    const user = userEvent.setup();
    const checksEntry = registry.find(({ id }) => id === 'checks')!;
    for (const id of ['member', 'multiple', 'manager', 'load-error']) {
      const current = checksEntry.scenarios.find((item) => item.id === id)!;
      const backend = new FakeCategoryBackend(); const checkBackend = new FakeCheckBackend();
      current.setup({ backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }),
        openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }),
        openDiscard: () => undefined, cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: checksEntry.render(current, control) }], { initialEntries: ['/my-clients/Demo/checks'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { name: 'Prüfungen' });
      if (id === 'multiple') await view.findByText('2 Prüfungen');
      if (id === 'manager') await view.findByText('Erstellt von anna');
      if (id === 'load-error') await view.findByRole('alert');
      expect(await runAxe(view.container), `checks/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }

    const newEntry = registry.find(({ id }) => id === 'new-check')!;
    for (const id of ['two', 'begin-error']) {
      const current = newEntry.scenarios.find((item) => item.id === id)!;
      const backend = new FakeCategoryBackend(); const checkBackend = new FakeCheckBackend(); current.setup({ backend, checkBackend,
        client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined, clearMarker: () => undefined,
        useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, checkBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }),
        openDiscard: () => undefined, cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: newEntry.render(current, control) }], { initialEntries: ['/my-clients/Demo/checks/new'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      const start = await view.findByRole('button', { name: 'Mit Küche beginnen' });
      await user.click(start);
      if (id === 'two') {
        await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/Demo/checks/test-check-id'));
        expect(checkBackend.createCalls).toEqual([{ client: 'Demo', id: 'test-check-id', profile: 'Küche' }]);
      } else {
        expect(await view.findByRole('alert')).toHaveTextContent('Dieses Prüfprofil ist nicht freigegeben.');
      }
      expect(await runAxe(view.container)).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers profile scenarios including the persistent forbidden state with axe', async () => {
    const entry = registry.find(({ id }) => id === 'profiles');
    expect(entry).toBeDefined();
    for (const id of ['empty', 'three', 'many', 'duplicate', 'not-found', 'server-error', 'slow']) {
      const scenario = entry!.scenarios.find((item) => item.id === id);
      expect(scenario).toBeDefined();
      const backend = new FakeCategoryBackend();
      const profileBackend = new FakeProfileBackend();
      const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario!.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/my-clients/Demo/profiles'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { name: id === 'not-found' ? 'Dieser Mandant existiert nicht mehr.' : 'Prüfprofile' });
      if (id !== 'slow') await waitFor(() => expect(view.container.querySelector('[role=status]')?.textContent ?? '').not.toContain('werden geladen'));
      expect(await runAxe(view.container), `profiles/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers the profile create form scenario with axe', async () => {
    const entry = registry.find(({ id }) => id === 'profile-create');
    const scenario = entry?.scenarios.find(({ id }) => id === 'duplicate');
    expect(entry).toBeDefined();
    expect(scenario).toBeDefined();
    const backend = new FakeCategoryBackend();
    const profileBackend = new FakeProfileBackend();
    const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
    scenario!.setup(control);
    const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/my-clients/Demo/profiles/new'] });
    const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
    await view.findByRole('textbox', { name: 'Name' });
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount(); router.dispose();
  });

  it('covers profile rename scenarios with axe', async () => {
    const entry = registry.find(({ id }) => id === 'profile-rename');
    expect(entry).toBeDefined();
    for (const scenario of entry!.scenarios) {
      const backend = new FakeCategoryBackend();
      const profileBackend = new FakeProfileBackend();
      scenario.setup({ backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }),
        openDiscard: () => undefined, cancelDiscard: () => undefined });
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario, { backend, profileBackend, client: 'Demo', log: () => undefined,
        go: () => undefined, initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }),
        openDiscard: () => undefined, cancelDiscard: () => undefined }) }], { initialEntries: ['/my-clients/Demo/profiles/Standard/rename'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { name: scenario.id === 'profile-not-found' ? 'Dieses Prüfprofil existiert nicht mehr.'
        : scenario.id === 'not-found' ? 'Dieser Mandant existiert nicht mehr.' : scenario.id === 'forbidden' ? 'Keine Berechtigung' : 'Prüfprofil umbenennen' });
      if (scenario.id !== 'profile-not-found' && scenario.id !== 'forbidden' && scenario.id !== 'not-found') {
        await waitFor(() => expect(view.container.querySelector('[role=status]')?.textContent ?? '').not.toContain('werden geladen'));
      }
      expect(await runAxe(view.container), `profile-rename/${scenario.id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  });

  it('covers profile detail scenarios with axe and exact quality-type error shape', async () => {
    const entry = registry.find(({ id }) => id === 'profile-detail');
    expect(entry).toBeDefined();
    for (const scenario of entry!.scenarios) {
      const backend = new FakeCategoryBackend();
      const profileBackend = new FakeProfileBackend();
      scenario.setup({ backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }),
        openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
       const initialPath = scenario.id === 'matrix' || scenario.id.startsWith('matrix-') ? '/my-clients/Demo/profiles/Standard?tab=quality-elements'
            : scenario.id.startsWith('required-ratings-') ? '/my-clients/Demo/profiles/Standard?tab=required-ratings' : '/my-clients/Demo/profiles/Standard';
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario, control) }], { initialEntries: [initialPath] });
       const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
       if (scenario.id === 'required-ratings-loading') {
         await view.findByRole('heading', { name: 'Prüfprofil ‚Standard‘' });
         await view.findByRole('tab', { name: 'Notwendige Bewertungen' });
         expect(await view.findByText('Notwendige Bewertungen werden geladen…')).toBeInTheDocument();
       }
       await view.findByRole('heading', { name: scenario.id === 'forbidden' || scenario.id === 'required-ratings-forbidden' ? 'Keine Berechtigung'
         : scenario.id === 'profile-not-found' || scenario.id === 'required-ratings-profile-not-found' ? 'Dieses Prüfprofil existiert nicht mehr.' : 'Prüfprofil ‚Standard‘' });
       if (!['slow', 'matrix-slow', 'forbidden', 'profile-not-found', 'required-ratings-loading', 'required-ratings-forbidden', 'required-ratings-profile-not-found'].includes(scenario.id)) await waitFor(() => expect(view.container.querySelector('[role=status]')?.textContent ?? '').not.toContain('werden geladen'));
      expect(await runAxe(view.container), `profile-detail/${scenario.id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers release states and dialogs in the profile detail sandbox with axe', async () => {
    const entry = registry.find(({ id }) => id === 'profile-detail')!;
    const user = userEvent.setup();
    for (const id of ['release-not-released', 'release-released', 'release-schema-changed', 'release-profile-changed', 'release-both-changed',
      'release-unchanged', 'release-dialog', 'release-conflict', 'release-nothing-to-release', 'release-draft-changed', 'release-not-found', 'release-server-error']) {
      const scenario = entry.scenarios.find((item) => item.id === id)!;
      const backend = new FakeCategoryBackend(); const profileBackend = new FakeProfileBackend();
      scenario.setup({ backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined,
        initialMarker: undefined, clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }),
        openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: ['/my-clients/Demo/profiles/Standard'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { name: 'Freigabe' });
      if (id === 'release-released') await view.findByText('Aktuell freigegeben: Version 1 (am 10.12.2026, von anna)');
      if (id === 'release-schema-changed') {
        await view.findByText('Seit Version 1 geändert: Prüfschema');
        await view.findByText('Das Prüfschema gilt für alle Prüfprofile dieses Mandanten.');
      }
      if (id === 'release-profile-changed') await view.findByText('Seit Version 1 geändert: Prüfprofil');
      if (id === 'release-both-changed') await view.findByText('Seit Version 1 geändert: Prüfschema, Prüfprofil');
      if (id === 'release-unchanged') {
        await view.findByText('Keine Änderungen seit Version 1');
        expect(view.queryByRole('button', { name: 'Prüfprofil freigeben' })).not.toBeInTheDocument();
      }
      if (!['release-released', 'release-unchanged'].includes(id)) {
        const trigger = await view.findByRole('button', { name: 'Prüfprofil freigeben' });
        if (id !== 'release-not-released') {
          await user.click(trigger);
          const dialog = view.getByRole('dialog');
          if (id === 'release-dialog') expect(dialog).toHaveAttribute('open');
          else if (['release-conflict', 'release-nothing-to-release', 'release-draft-changed', 'release-not-found', 'release-server-error'].includes(id)) {
            await user.click(within(dialog).getByRole('button', { name: 'Prüfprofil freigeben' }));
            if (id === 'release-draft-changed') await within(dialog).findByText('Das Prüfprofil wurde inzwischen geändert. Prüfen Sie den aktuellen Stand und bestätigen Sie erneut.');
            else await within(dialog).findByRole('alert');
          }
        }
      }
      expect(await runAxe(view.container), `profile-detail/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers profile deletion count, empty, not-found and server-error dialogs with axe', async () => {
    const entry = registry.find(({ id }) => id === 'profile-detail')!;
    const user = userEvent.setup();
    for (const id of ['delete-profile-counts', 'delete-profile-singular', 'delete-profile-empty', 'delete-profile-not-found', 'delete-profile-server-error']) {
      const scenario = entry.scenarios.find((item) => item.id === id)!;
      const backend = new FakeCategoryBackend(); const profileBackend = new FakeProfileBackend();
      const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: ['/my-clients/Demo/profiles/Standard'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      const trigger = await view.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' });
      await user.click(trigger);
      const dialog = view.getByRole('dialog');
      if (id === 'delete-profile-counts') expect(dialog).toHaveTextContent('seine 2 Qualitätsmerkmale und seine 2 Qualitätsmerkmaltypen');
      if (id === 'delete-profile-singular') expect(dialog).toHaveTextContent('sein 1 Qualitätsmerkmal und sein 1 Qualitätsmerkmaltyp');
      if (id === 'delete-profile-empty') expect(dialog).toHaveTextContent('Das Prüfprofil wird endgültig entfernt.');
      await user.click(within(dialog).getByRole('button', { name: 'Prüfprofil löschen' }));
      if (id === 'delete-profile-not-found') expect(await within(dialog).findByText('Dieses Prüfprofil existiert nicht mehr.')).toBeInTheDocument();
      if (id === 'delete-profile-server-error') expect(await within(dialog).findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
      expect(await runAxe(view.container), `profile-detail/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers released profile without delete action and the refused deletion dialog with axe', async () => {
    const entry = registry.find(({ id }) => id === 'profile-detail')!;
    const user = userEvent.setup();
    for (const id of ['delete-profile-released', 'delete-profile-released-meanwhile']) {
      const scenario = entry.scenarios.find((item) => item.id === id)!;
      const backend = new FakeCategoryBackend(); const profileBackend = new FakeProfileBackend();
      const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: ['/my-clients/Demo/profiles/Standard'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      if (id === 'delete-profile-released') {
        expect(await view.findByText('Ein freigegebenes Prüfprofil kann nicht gelöscht werden. Es wird zusammen mit dem Mandanten vom Administrator entfernt.')).toBeInTheDocument();
        expect(view.queryByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' })).not.toBeInTheDocument();
      } else {
        await user.click(await view.findByRole('button', { name: 'Prüfprofil ‚Standard‘ löschen' }));
        const dialog = view.getByRole('dialog');
        const action = within(dialog).getByRole('button', { name: 'Prüfprofil löschen' });
        await user.click(action);
        expect(await within(dialog).findByRole('alert')).toHaveTextContent('Das Prüfprofil wurde inzwischen freigegeben und kann nicht gelöscht werden.');
        await waitFor(() => expect(action).toHaveFocus());
        expect(dialog).toHaveAttribute('open');
      }
      expect(await runAxe(view.container), `profile-detail/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  });

  it('übt Setzen und Entfernen der Matrix mit Fake-Backend durch', async () => {
    const entry = registry.find(({ id }) => id === 'profile-detail')!;
    const scenario = entry.scenarios.find(({ id }) => id === 'matrix')!;
    const backend = new FakeCategoryBackend(); const profileBackend = new FakeProfileBackend();
    scenario.setup({ backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
    profileBackend.replaceMatrix([{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }]);
    const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
    const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: ['/my-clients/Demo/profiles/Standard?tab=quality-elements'] });
    const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
    const box = await view.findByRole('checkbox', { name: 'Sanitär, Sauberkeit, krümelfrei' });
    const user = userEvent.setup();
    await user.click(box);
    await waitFor(() => expect(box).toBeChecked());
    await user.click(box);
    await waitFor(() => expect(box).not.toBeChecked());
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount(); router.dispose();
  });

  it('covers quality-element-type rename scenarios with axe and a single h1', async () => {
    const entry = registry.find(({ id }) => id === 'quality-element-type-rename');
    expect(entry).toBeDefined();
    for (const scenario of entry!.scenarios) {
      const backend = new FakeCategoryBackend(); const profileBackend = new FakeProfileBackend();
      const control = { backend, profileBackend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario, control) }], { initialEntries: ['/my-clients/Demo/profiles/Standard/quality-element-types/krümelfrei/rename'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('heading', { name: 'Qualitätsmerkmaltyp umbenennen' });
      if (scenario.id === 'forbidden') await view.findByText('Sie dürfen diese Seite nicht aufrufen.');
      if (scenario.id === 'not-found') await view.findByText('Dieser Mandant existiert nicht mehr.');
      if (scenario.id === 'profile-not-found') await view.findByText('Dieses Prüfprofil existiert nicht mehr.');
      if (scenario.id === 'type-not-found') await view.findByText('Dieser Qualitätsmerkmaltyp existiert nicht mehr.');
      expect(view.container.querySelectorAll('h1')).toHaveLength(1);
      expect(await runAxe(view.container), `quality-element-type-rename/${scenario.id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  });

  it('moves focus to the newly created list item when the last eligible type is used', async () => {
    const entry = registry.find(({ id }) => id === 'unit-under-test-detail');
    const scenario = entry?.scenarios.find(({ id }) => id === 'last-type');
    expect(entry).toBeDefined();
    expect(scenario).toBeDefined();
    const backend = new FakeCategoryBackend();
    const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
    scenario?.setup(control);
    const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/my-clients/Demo/units-under-test/WC'] });
    const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
    const user = userEvent.setup();
    const combo = await view.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await waitFor(() => expect(combo).not.toBeDisabled());
    await user.type(combo, 'Sauberkeit');
    await waitFor(() => expect(view.getByRole('option', { name: 'Sauberkeit (Stück)' })).toBeInTheDocument());
    await user.keyboard('{ArrowDown}{Enter}');
    await user.click(view.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    const item = await view.findByRole('listitem');
    const accessibleItem = within(item).getByRole('group', { name: 'Prüfmerkmal ‚Sauberkeit‘ (Stück), Neu angelegt' });
    await waitFor(() => expect(accessibleItem).toHaveFocus());
    expect(accessibleItem).toHaveAccessibleName('Prüfmerkmal ‚Sauberkeit‘ (Stück), Neu angelegt');
    expect(view.queryByRole('combobox', { name: 'Prüfmerkmaltyp' })).not.toBeInTheDocument();
    expect(view.getByText('Alle Prüfmerkmaltypen dieser Kategorie werden bereits verwendet.')).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();
  });

  it('maps the exact defaultQuantity range field error from the fake backend to the focused form field', async () => {
    const entry = registry.find(({ id }) => id === 'unit-under-test-detail')!;
    const scenario = entry.scenarios.find(({ id }) => id === 'decimal-range-error')!;
    const backend = new FakeCategoryBackend();
    const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
      clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
    scenario.setup(control);
    const router = createMemoryRouter([{ path: '*', element: entry.render(scenario, control) }], { initialEntries: ['/my-clients/Demo/units-under-test/WC'] });
    const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
    const user = userEvent.setup();
    const type = await view.findByRole('combobox', { name: 'Prüfmerkmaltyp' });
    await waitFor(() => expect(type).not.toBeDisabled());
    await user.click(type);
    await user.type(type, 'Sauberkeit');
    await waitFor(() => expect(view.container.querySelector('[role=option]')?.textContent).toBe('Sauberkeit (Stück)'));
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(type).toHaveValue('Sauberkeit (Stück)'));
    const field = view.getByLabelText('Standardmenge (optional)');
    await user.type(field, '12,5'); await user.click(view.getByRole('button', { name: 'Prüfmerkmal anlegen' }));
    expect(await view.findByText('Die Standardmenge muss eine Zahl größer als 0 und höchstens 1.000.000 sein, mit höchstens 6 Nachkommastellen.')).toBeInTheDocument();
    await waitFor(() => expect(field).toHaveFocus());
    expect(field).toHaveValue('12,5');
    expect(await runAxe(view.container)).toEqual([]);
    await expect(backend.createCheckElement('Demo', 'WC', 'Sauberkeit', 0)).rejects.toMatchObject({
      status: 422, code: 'VALIDATION_FAILED',
      fieldErrors: [{ field: 'defaultQuantity', code: 'DEFAULT_QUANTITY_OUT_OF_RANGE', params: { min: 0, max: 1_000_000, maxDecimals: 6 } }],
    });
    view.unmount(); router.dispose();
  });

  it('covers the category assignment removal dialogs and reference conflict notices with axe', async () => {
    const entry = registry.find(({ id }) => id === 'category-detail');
    expect(entry).toBeDefined();
    for (const id of ['remove-dialog', 'remove-block-two', 'remove-block-many', 'remove-profile-only', 'remove-not-found', 'remove-server-error']) {
      const scenario = entry!.scenarios.find((item) => item.id === id);
      expect(scenario).toBeDefined();
      const backend = new FakeCategoryBackend();
      Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
      Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
      const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario!.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/category'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      const trigger = await view.findByRole('button', { name: 'Zuordnung von ‚Sauberkeit‘ entfernen' });
      await userEvent.setup().click(trigger);
      if (id.startsWith('remove-block')) await userEvent.setup().click(await view.findByRole('button', { name: /^Zuordnung entfernen$/ }));
      expect(await runAxe(view.container), `category-detail/${id}`).toEqual([]);
      view.unmount();
    }
  }, 20000);

  it('covers category deletion scenarios and reference conflict notices with axe', async () => {
    const entry = registry.find(({ id }) => id === 'category-detail');
    expect(entry).toBeDefined();
    const user = userEvent.setup();
    for (const id of ['delete-ok', 'delete-with-assignments', 'delete-block-two', 'delete-block-many', 'delete-profile-mixed', 'delete-not-found', 'delete-server-error']) {
      const scenario = entry!.scenarios.find((item) => item.id === id);
      expect(scenario).toBeDefined();
      const backend = new FakeCategoryBackend();
      const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario!.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/category'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await user.click(await view.findByRole('button', { name: 'Kategorie ‚Sanitär‘ löschen' }));
      const dialog = await view.findByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: 'Kategorie ‚Sanitär‘ löschen?' })).toBeInTheDocument();
      if (id === 'delete-ok') expect(within(dialog).getByText('Die Kategorie wird endgültig entfernt. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
      if (id === 'delete-with-assignments') expect(within(dialog).getByText('Die Kategorie und die Zuordnung ihrer 2 Prüfmerkmaltypen werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
      if (id.startsWith('delete-block')) {
        await user.click(within(dialog).getByRole('button', { name: 'Kategorie löschen' }));
        const alert = await within(dialog).findByRole('alert');
        if (id === 'delete-block-two') expect(within(alert).getAllByRole('listitem')).toHaveLength(2);
        if (id === 'delete-block-many') {
          expect(within(alert).getAllByRole('listitem')).toHaveLength(10);
          expect(within(alert).getByText('… und 2 weitere')).toBeInTheDocument();
        }
        if (id === 'delete-profile-mixed') {
          expect(alert).toHaveTextContent('Betroffene Prüfprofile (2):');
          expect(within(alert).getByText('… und 1 weitere')).toBeInTheDocument();
        }
        expect(await runAxe(view.container), `category-detail/${id}`).toEqual([]);
      } else if (id === 'delete-not-found' || id === 'delete-server-error') {
        await user.click(within(dialog).getByRole('button', { name: 'Kategorie löschen' }));
        await within(dialog).findByRole('alert');
        expect(await runAxe(view.container), `category-detail/${id}`).toEqual([]);
      } else {
        expect(await runAxe(view.container), `category-detail/${id}`).toEqual([]);
      }
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers level field scenarios in the category detail sandbox with axe', async () => {
    const entry = registry.find(({ id }) => id === 'category-detail');
    expect(entry).toBeDefined();
    const user = userEvent.setup();
    const open = (id: string) => {
      const scenario = entry!.scenarios.find((item) => item.id === id);
      expect(scenario, id).toBeDefined();
      const backend = new FakeCategoryBackend();
      const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario!.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/category'] });
      return { router, view: render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>) };
    };

    const list = open('two-assignments');
    expect(await list.view.findByText('Ebene 2')).toBeInTheDocument();
    expect(list.view.getByText('Gewichtung 8')).toBeInTheDocument();
    expect(await runAxe(list.view.container), 'category-detail/two-assignments').toEqual([]);
    await user.click(list.view.getByRole('button', { name: 'Gewichtung und Ebene von ‚Sicherheit‘ ändern' }));
    const row = within(list.view.getAllByRole('listitem').find((item) => item.textContent?.includes('Sicherheit'))!);
    const editLevel = row.getByRole('spinbutton', { name: 'Ebene' });
    expect(editLevel).toHaveValue(2);
    await user.clear(editLevel); await user.type(editLevel, '12');
    await user.click(list.view.getByRole('button', { name: 'Gewichtung und Ebene speichern' }));
    expect(await row.findByText('Die Ebene muss eine ganze Zahl von 1 bis 10 sein.')).toBeInTheDocument();
    expect(await runAxe(list.view.container), 'category-detail/edit-level-error').toEqual([]);
    list.view.unmount(); list.router.dispose();

    for (const id of ['level-required', 'level-range']) {
      const { view, router } = open(id);
      await user.type(await view.findByRole('combobox', { name: 'Prüfmerkmaltyp' }), 'S');
      await user.keyboard('{ArrowDown}{Enter}');
      await user.type(view.getByRole('spinbutton', { name: 'Gewichtung' }), '4');
      const level = view.getByRole('spinbutton', { name: 'Ebene' });
      if (id === 'level-required') await user.clear(level);
      await user.click(view.getByRole('button', { name: 'Prüfmerkmaltyp zuordnen' }));
      expect(await view.findByText(id === 'level-required' ? 'Geben Sie eine Ebene an.' : 'Die Ebene muss eine ganze Zahl von 1 bis 10 sein.')).toBeInTheDocument();
      await waitFor(() => expect(level).toHaveFocus());
      expect(await runAxe(view.container), `category-detail/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 30000);

  it('covers delete action dialog, not-found, conflict, server error and pending scenarios with axe', async () => {
    const entry = registry.find(({ id }) => id === 'delete-entity-action');
    expect(entry).toBeDefined();
    for (const scenario of entry!.scenarios) {
      const backend = new FakeCategoryBackend(); scenario.setup({ backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined });
      const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario, control) }], { initialEntries: ['/'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      const user = userEvent.setup();
      await user.click(await view.findByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
      const dialog = await view.findByRole('dialog');
      if (!['delete-dialog', 'delete-empty'].includes(scenario.id)) await user.click(within(dialog).getByRole('button', { name: 'Prüfobjekt löschen' }));
      if (scenario.id === 'delete-pending') await waitFor(() => expect(dialog.querySelector('button.button--danger')).toBeDisabled());
       else if (scenario.id === 'delete-blocked') await within(dialog).findByText(/Betroffene Prüfobjekte/);
       else if (scenario.id === 'delete-counts') await within(dialog).findByText(/2 Kategorien, 1 Prüfmerkmaltyp, 5 Prüfobjekte/);
      else if (scenario.id === 'delete-not-found') await within(dialog).findByText('Dieses Prüfobjekt existiert nicht mehr.');
      else if (scenario.id === 'delete-server-error') await within(dialog).findByRole('alert');
      if (scenario.id === 'delete-dialog' || scenario.id === 'delete-empty') expect(within(dialog).getByRole('heading', { name: 'Prüfobjekt ‚WC‘ löschen?' })).toBeInTheDocument();
      if (scenario.id === 'delete-empty') expect(within(dialog).getByText('Das Prüfobjekt wird endgültig entfernt. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
      expect(await runAxe(view.container), `delete-entity-action/${scenario.id}`).toEqual([]);
      if (scenario.id === 'delete-pending') await waitFor(() => expect(dialog).not.toHaveAttribute('open'), { timeout: 3000 });
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers mandant deletion count, empty, singular, error and pending scenarios with axe', async () => {
    const entry = registry.find(({ id }) => id === 'client-rename-delete');
    expect(entry).toBeDefined();
    for (const scenario of entry!.scenarios) {
      const backend = new FakeCategoryBackend();
      const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario, control) }], { initialEntries: ['/clients/Klinik%20Nord/rename'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      const trigger = await view.findByRole('button', { name: 'Mandant ‚Klinik Nord‘ mit allen Daten löschen' });
      await userEvent.setup().click(trigger);
      const dialog = view.getByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: 'Mandant ‚Klinik Nord‘ mit allen Daten löschen?' })).toBeInTheDocument();
      if (scenario.id === 'delete-ok') expect(dialog).toHaveTextContent('2 Prüfprofile, davon 1 freigegebenes Prüfprofil, 5 Kategorien, 8 Prüfmerkmaltypen, 40 Prüfobjekte, 3 Prüfungen');
      if (scenario.id === 'delete-singular') expect(dialog).toHaveTextContent('1 Prüfprofil, davon 1 freigegebenes Prüfprofil, 1 Kategorie, 1 Prüfmerkmaltyp, 1 Prüfobjekt, 1 Prüfung');
      if (scenario.id === 'delete-empty') expect(dialog).toHaveTextContent('Der Mandant wird endgültig entfernt. Das lässt sich nicht rückgängig machen.');
      if (scenario.id !== 'delete-ok' && scenario.id !== 'delete-singular' && scenario.id !== 'delete-empty') await userEvent.setup().click(within(dialog).getByRole('button', { name: 'Mandant löschen' }));
      if (scenario.id === 'delete-not-found') await view.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' });
      if (scenario.id === 'delete-server-error') await within(dialog).findByRole('alert');
      if (scenario.id === 'delete-pending') await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Mandant wird gelöscht…' })).toBeDisabled());
      expect(await runAxe(view.container), `client-rename-delete/${scenario.id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);

  it('covers check-element-type deletion sandbox scenarios and category reference notices with axe', async () => {
    const entry = registry.find(({ id }) => id === 'check-element-type-edit');
    expect(entry).toBeDefined();
    const user = userEvent.setup();
    for (const id of ['delete-ok', 'delete-block-two', 'delete-block-many', 'delete-not-found', 'delete-server-error']) {
      const scenario = entry!.scenarios.find((item) => item.id === id);
      expect(scenario).toBeDefined();
      const backend = new FakeCategoryBackend();
      const control = { backend, client: 'Demo', log: () => undefined, go: () => undefined, initialMarker: undefined,
        clearMarker: () => undefined, useLeaveGuard: () => ({ state: 'unblocked' as const }), openDiscard: () => undefined, cancelDiscard: () => undefined };
      scenario!.setup(control);
      const router = createMemoryRouter([{ path: '*', element: entry!.render(scenario!, control) }], { initialEntries: ['/Fenster/edit'] });
      const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><RouterProvider router={router} /></I18nextProvider>);
      await view.findByRole('button', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen' });
      await user.click(view.getByRole('button', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen' }));
      const dialog = view.getByRole('dialog');
      expect(within(dialog).getByRole('heading', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen?' })).toBeInTheDocument();
      expect(within(dialog).getByText('Der Prüfmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
      if (id !== 'delete-ok') {
        await user.click(within(dialog).getByRole('button', { name: 'Prüfmerkmaltyp löschen' }));
        const alert = await within(dialog).findByRole('alert');
        if (id.startsWith('delete-block')) {
          expect(alert).toHaveTextContent(id === 'delete-block-two' ? 'Betroffene Kategorien (2):' : 'Betroffene Kategorien (12):');
          expect(within(alert).getAllByRole('listitem')).toHaveLength(id === 'delete-block-two' ? 2 : 10);
          if (id === 'delete-block-many') expect(within(alert).getByText('… und 2 weitere')).toBeInTheDocument();
        } else if (id === 'delete-not-found') expect(alert).toHaveTextContent('Dieser Prüfmerkmaltyp existiert nicht mehr.');
      }
      expect(await runAxe(view.container), `check-element-type-edit/${id}`).toEqual([]);
      view.unmount(); router.dispose();
    }
  }, 20000);
  });
}

import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { runAxe } from '../test/axe';
import { renderWithI18n } from '../test/render';
import { AccountMenu, type AccountMenuProps } from './AccountMenu';

function renderMenu(overrides: Partial<AccountMenuProps> = {}) {
  const props: AccountMenuProps = {
    username: 'maria.muster',
    canOpenAccount: true,
    accountActive: false,
    onLogout: vi.fn(),
    renderAccountLink: ({ className, ariaCurrent }) => <a href="/account" className={className} aria-current={ariaCurrent} onClick={(event) => event.preventDefault()}>Mein Konto</a>,
    ...overrides,
  };
  const view = renderWithI18n(<AccountMenu {...props} />);
  return { ...view, props };
}

describe('AccountMenu', () => {
  it.each(['mouse', 'Enter', 'Leertaste'] as const)('öffnet per %s, setzt Disclosure-Attribute und belässt den Fokus am Auslöser', async (method) => {
    const user = userEvent.setup();
    const { container } = renderMenu();
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    if (method === 'mouse') await user.click(trigger);
    else {
      trigger.focus();
      await user.keyboard(method === 'Enter' ? '{Enter}' : ' ');
    }
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', container.querySelector('.account-menu__panel')?.id);
    expect(trigger).toHaveFocus();
    expect(container.querySelector('.account-menu__identity')).toHaveTextContent('Angemeldet als maria.muster');
  });

  it('schließt mit Escape und stellt den Fokus auf den Auslöser zurück', async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    await user.click(trigger);
    await user.keyboard('{Escape}');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });

  it('schließt bei Klick außerhalb und wenn der Fokus den Disclosure-Bereich verlässt', async () => {
    const user = userEvent.setup();
    renderMenu();
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    await user.click(trigger);
    await user.click(document.body);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    await user.tab();
    await user.tab();
    await user.tab();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  });

  it('schließt bei Zeigerdruck außerhalb auch ohne Fokuswechsel (Browser, in denen Knöpfe beim Klick keinen Fokus erhalten)', async () => {
    const user = userEvent.setup();
    const { container } = renderMenu();
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    await user.click(trigger);
    expect(trigger).toHaveFocus();
    fireEvent.pointerDown(document.body);
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(container.querySelector('.account-menu__panel')).toHaveAttribute('hidden');
  });

  it('bleibt bei Zeigerdruck innerhalb des Kontomenüs offen', async () => {
    const user = userEvent.setup();
    const { container } = renderMenu();
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    await user.click(trigger);
    fireEvent.pointerDown(container.querySelector('.account-menu__identity') as Element);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  });

  it('schließt nach Auswahl von Mein Konto und übergibt den aktuellen Zustand', async () => {
    const user = userEvent.setup();
    renderMenu({ accountActive: true });
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    await user.click(trigger);
    const link = screen.getByRole('link', { name: 'Mein Konto' });
    expect(link).toHaveAttribute('aria-current', 'page');
    await user.click(link);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveAttribute('aria-current', 'page');
  });

  it('ruft Abmelden bei Doppelklick während pending genau einmal auf und schließt', async () => {
    let finish!: () => void;
    const onLogout = vi.fn(() => new Promise<void>((resolve) => { finish = resolve; }));
    const user = userEvent.setup();
    renderMenu({ onLogout });
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    await user.click(trigger);
    const logout = screen.getByRole('button', { name: 'Abmelden' });
    await user.dblClick(logout);
    expect(onLogout).toHaveBeenCalledOnce();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    finish();
    await waitFor(() => expect(logout).toBeEnabled());
  });

  it('zeigt bei ausstehendem Passwortwechsel kein Mein Konto und markiert aktuelle Seite', async () => {
    const user = userEvent.setup();
    renderMenu({ canOpenAccount: false, accountActive: true });
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    expect(trigger).toHaveAttribute('aria-current', 'page');
    await user.click(trigger);
    expect(screen.queryByRole('link', { name: 'Mein Konto' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abmelden' })).toBeInTheDocument();
    expect(document.querySelector('.account-menu__identity')).toHaveTextContent('Angemeldet als maria.muster');
  });

  it('enthält den Anmeldenamen im zugänglichen Namen, kürzt nur visuell und blendet Symbole aus', () => {
    const username = 'benutzername'.repeat(12);
    const { container } = renderMenu({ username });
    const trigger = screen.getByRole('button', { name: new RegExp(username) });
    expect(trigger).toHaveTextContent(username);
    expect(container.querySelector('.account-menu__username')).toHaveClass('account-menu__username');
    expect([...container.querySelectorAll('svg')].every((icon) => icon.getAttribute('aria-hidden') === 'true' && icon.getAttribute('focusable') === 'false')).toBe(true);
  });

  it('besteht axe im geöffneten Zustand', async () => {
    const { container } = renderMenu({ defaultOpen: true });
    expect(await runAxe(container)).toEqual([]);
  });

  it('schließt per Escape auch bei direktem Tastaturereignis', () => {
    const { container } = renderMenu({ defaultOpen: true });
    const trigger = screen.getByRole('button', { name: /maria\.muster/ });
    fireEvent.keyDown(container.querySelector('.account-menu__panel')!, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(trigger).toHaveFocus();
  });
});

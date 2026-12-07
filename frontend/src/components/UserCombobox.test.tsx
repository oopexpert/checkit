import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { runAxe } from '../test/axe';
import { renderWithI18n } from '../test/render';
import { UserCombobox, type UserComboboxProps } from './UserCombobox';

const baseProps: UserComboboxProps = {
  label: 'Benutzer',
  hint: 'Wählen Sie einen Anmeldenamen.',
  options: ['anna', 'bernd'],
  state: 'ready',
  value: '',
  onChange: vi.fn(),
  retry: vi.fn(),
};

describe('UserCombobox', () => {
  it('filtert und wählt per Tastatur, verknüpft ARIA-Zustände und behält den Fokus', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { container } = renderWithI18n(<UserCombobox {...baseProps} onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Benutzer' });
    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls');
    expect(input).toHaveAttribute('aria-describedby');
    await user.type(input, 'be');
    expect(screen.getByRole('option', { name: 'bernd' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'anna' })).not.toBeInTheDocument();
    await user.keyboard('{ArrowDown}{Home}{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('bernd');
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(await runAxe(container)).toEqual([]);
  });

  it('unterstützt End, Escape und leere Treffer ohne Kennungen', async () => {
    const user = userEvent.setup();
    renderWithI18n(<UserCombobox {...baseProps} />);
    const input = screen.getByRole('combobox', { name: 'Benutzer' });
    await user.click(input);
    await user.keyboard('{End}');
    expect(input).toHaveAttribute('aria-activedescendant', expect.stringContaining('option-1'));
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    await user.type(input, 'nobody');
    expect(screen.getByRole('status')).toHaveTextContent('Kein passender Benutzer gefunden');
    expect(document.body.textContent).not.toMatch(/\b(?:id|kennung)\b/i);
  });

  it('wählt per Zeiger, ohne den Fokus aus dem Feld zu verlieren', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithI18n(<UserCombobox {...baseProps} onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Benutzer' });
    await user.click(input);
    await user.click(screen.getByRole('option', { name: 'anna' }));
    expect(onChange).toHaveBeenCalledWith('anna');
    expect(input).toHaveFocus();
  });

  it('zeigt Laden und erlaubt den erneuten Aufruf per Tastatur auch bei geschlossenem Popup', async () => {
    const retry = vi.fn();
    const user = userEvent.setup();
    const { rerender } = renderWithI18n(<UserCombobox {...baseProps} state="loading" />);
    await user.click(screen.getByRole('combobox', { name: 'Benutzer' }));
    expect(screen.getByRole('status')).toHaveTextContent('Benutzer werden geladen…');
    rerender(<UserCombobox {...baseProps} state="error" retry={retry} />);
    await user.click(screen.getByRole('combobox', { name: 'Benutzer' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    await user.tab();
    const retryButton = screen.getByRole('button', { name: 'Erneut versuchen' });
    expect(retryButton).toHaveFocus();
    expect(screen.getByRole('combobox', { name: 'Benutzer' })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    await user.keyboard('{Enter}');
    expect(retry).toHaveBeenCalledOnce();
  });

  it('verknüpft Hinweis und Feldfehler in der richtigen Reihenfolge', () => {
    renderWithI18n(<UserCombobox {...baseProps} error="Wählen Sie einen Benutzer aus." />);
    const input = screen.getByRole('combobox', { name: 'Benutzer' });
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(describedBy.split(' ')).toHaveLength(2);
    expect(document.getElementById(describedBy.split(' ')[0])).toHaveTextContent('Wählen Sie einen Anmeldenamen.');
    expect(document.getElementById(describedBy.split(' ')[1])).toHaveTextContent('Wählen Sie einen Benutzer aus.');
  });
});

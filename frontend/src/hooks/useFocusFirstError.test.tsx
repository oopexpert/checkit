import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { describe, expect, it } from 'vitest';
import { useFocusFirstError } from './useFocusFirstError';

function FocusHarness({ disabled = false }: { disabled?: boolean }) {
  const first = useRef<HTMLInputElement>(null);
  const second = useRef<HTMLInputElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const focusFirstError = useFocusFirstError([first, second], submit);
  return <>
    <input ref={first} aria-label="Erstes Feld" />
    <input ref={second} aria-label="Zweites Feld" />
    <button ref={submit} disabled={disabled} onClick={() => focusFirstError([false, true])}>Fokus Fehlerfeld</button>
    <button onClick={() => focusFirstError([])}>Fokus Auslöser</button>
  </>;
}

describe('useFocusFirstError', () => {
  it('fokussiert erstes Fehlerfeld in Feldreihenfolge, sonst den Auslöser', async () => {
    render(<FocusHarness />);
    await userEvent.click(screen.getByRole('button', { name: 'Fokus Fehlerfeld' }));
    expect(screen.getByLabelText('Zweites Feld')).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Fokus Auslöser' }));
    expect(screen.getByRole('button', { name: 'Fokus Fehlerfeld' })).toHaveFocus();
  });

  it('stellt den Fokus nach dem Rendern des deaktivierten Wartetriggers wieder her', async () => {
    const { rerender } = render(<FocusHarness />);
    const submit = screen.getByRole('button', { name: 'Fokus Fehlerfeld' });
    submit.focus();
    rerender(<FocusHarness disabled />);
    rerender(<FocusHarness />);
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    expect(screen.getByRole('button', { name: 'Fokus Fehlerfeld' })).toHaveFocus();
  });
});

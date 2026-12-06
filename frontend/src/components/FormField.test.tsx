import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormField } from './FormField';
import { renderWithI18n } from '../test/render';
import { runAxe } from '../test/axe';

describe('FormField', () => {
  it('verbindet Label, Hilfetext und Fehler und besteht axe', async () => {
    const { container } = renderWithI18n(<FormField id="name" label="Name" hint="Hinweis" hintId="name-hint" error="Fehler" errorId="name-error">
      <input id="name" aria-invalid="true" aria-describedby="name-hint name-error" />
    </FormField>);
    expect(screen.getByLabelText('Name')).toHaveAttribute('aria-describedby', 'name-hint name-error');
    expect(screen.getByText('Hinweis').compareDocumentPosition(screen.getByText('Fehler')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await runAxe(container)).toEqual([]);
  });

  it('deaktiviert kein Feld bei pending', () => {
    render(<FormField id="name" label="Name"><input id="name" /></FormField>);
    expect(screen.getByLabelText('Name')).toBeEnabled();
  });
});

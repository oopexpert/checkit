import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithI18n } from '../test/render';
import { ReferenceConflictNotice } from './ReferenceConflictNotice';

describe('ReferenceConflictNotice', () => {
  it('zeigt Namen in API-Reihenfolge, Anzahl, weitere und Hinweis innerhalb des Alerts', () => {
    renderWithI18n(<ReferenceConflictNotice intro="Betroffene Prüfobjekte (12):"
      references={[{ kind: 'UNIT_UNDER_TEST', name: 'Ähre'.repeat(20) }, { kind: 'UNIT_UNDER_TEST', name: 'WC' }]}
      total={12} hint="Entfernen Sie zuerst diese Prüfmerkmale." />);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('Betroffene Prüfobjekte (12):')).toBeInTheDocument();
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Ähre'.repeat(20), 'WC']);
    expect(within(alert).getByText('… und 10 weitere')).toBeInTheDocument();
    expect(within(alert).getByText('Entfernen Sie zuerst diese Prüfmerkmale.')).toBeInTheDocument();
    expect(alert.querySelector('li')).toHaveAttribute('style', 'overflow-wrap: anywhere;');
  });
});

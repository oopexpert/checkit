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

  it('gruppiert Prüfobjekte und Prüfprofile mit eigenem Zähler je Art', () => {
    renderWithI18n(<ReferenceConflictNotice intro="Betroffene Prüfobjekte (2):"
      references={[{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'PROFILE', name: 'Standard' }]}
      total={2} totals={{ UNIT_UNDER_TEST: 1, PROFILE: 1 }} introsByKind={{ UNIT_UNDER_TEST: 'Betroffene Prüfobjekte (1):', PROFILE: 'Betroffenes Prüfprofil (1):' }}
      hint="Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen." />);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('Betroffene Prüfobjekte (1):')).toBeInTheDocument();
    expect(within(alert).getByText('Betroffenes Prüfprofil (1):')).toBeInTheDocument();
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['WC', 'Standard']);
    expect(within(alert).getByText('Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.')).toBeInTheDocument();
  });

  it('zeigt Prüfprofile auch ohne totals mit passender Einleitung und Kürzung', () => {
    renderWithI18n(<ReferenceConflictNotice intro="Betroffene Prüfobjekte (12):"
      references={[{ kind: 'PROFILE', name: 'Standard' }]} total={12}
      introsByKind={{ PROFILE: 'Betroffene Prüfprofile (12):' }} hint="Hinweis" />);
    const alert = screen.getByRole('alert');
    expect(within(alert).getByText('Betroffene Prüfprofile (12):')).toBeInTheDocument();
    expect(within(alert).getByText('… und 11 weitere')).toBeInTheDocument();
  });

  it('hält die E2-Einzelart-Einleitung und den Hinweis unverändert', () => {
    renderWithI18n(<ReferenceConflictNotice intro="Betroffene Prüfobjekte (2):"
      references={[{ kind: 'UNIT_UNDER_TEST', name: 'WC' }]} total={2} hint="Entfernen Sie zuerst diese Prüfmerkmale." />);
    expect(screen.getByRole('alert')).toHaveTextContent('Betroffene Prüfobjekte (2):');
    expect(screen.getByRole('alert')).toHaveTextContent('Entfernen Sie zuerst diese Prüfmerkmale.');
  });
});

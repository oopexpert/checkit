import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LegalFooter } from './LegalFooter';
import { renderWithI18n } from '../test/render';

describe('LegalFooter', () => {
  it('bietet genau einen Impressumslink ohne Navigationsbereich (Pflichtwechsel des Passworts hat keine Navigation)', () => {
    renderWithI18n(<MemoryRouter initialEntries={['/login']}><LegalFooter /></MemoryRouter>);

    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute('href', '/impressum');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('markiert den Link auf der Impressumsseite als aktuell', () => {
    renderWithI18n(<MemoryRouter initialEntries={['/impressum']}><LegalFooter /></MemoryRouter>);

    expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute('aria-current', 'page');
  });
});

import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LegalFooter } from './LegalFooter';
import { createI18n } from '../i18n';
import { renderWithI18n } from '../test/render';

describe('LegalFooter', () => {
  it('bietet Impressum und Online-Doku ohne Navigationsbereich (Pflichtwechsel des Passworts hat keine Navigation)', () => {
    renderWithI18n(<MemoryRouter initialEntries={['/login']}><LegalFooter /></MemoryRouter>);

    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute('href', '/impressum');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('verlinkt die Online-Doku als normalen Link in neuem Tab und sagt das im Namen an', () => {
    renderWithI18n(<MemoryRouter initialEntries={['/login']}><LegalFooter /></MemoryRouter>);

    const link = screen.getByRole('link', { name: 'Online-Doku (öffnet in neuem Tab)' });
    expect(link).toHaveAttribute('href', '/hilfe/index.html');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
    expect(link).not.toHaveAttribute('aria-current');
  });

  it('verlinkt in englischer Oberflaeche auf die englische Online-Doku', () => {
    renderWithI18n(<MemoryRouter initialEntries={['/login']}><LegalFooter /></MemoryRouter>, {
      i18n: createI18n({}, { language: 'en' }),
    });

    const link = screen.getByRole('link', { name: 'Online documentation (opens in a new tab)' });
    expect(link).toHaveAttribute('href', '/hilfe/en/index.html');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
  });

  it('markiert den Link auf der Impressumsseite als aktuell, die Online-Doku nie', () => {
    renderWithI18n(<MemoryRouter initialEntries={['/impressum']}><LegalFooter /></MemoryRouter>);

    expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: /Online-Doku/ })).not.toHaveAttribute('aria-current');
  });
});

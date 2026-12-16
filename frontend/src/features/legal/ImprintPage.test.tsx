import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ImprintPage } from './ImprintPage';
import { provider } from '../../legal/provider';
import { runAxe } from '../../test/axe';
import { renderWithI18n } from '../../test/render';

describe('ImprintPage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('zeigt die zentralen Anbieterangaben und den E-Mail-Link', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { container } = renderWithI18n(<MemoryRouter initialEntries={['/impressum']}><ImprintPage /></MemoryRouter>);

    expect(screen.getByRole('heading', { level: 1, name: 'Impressum' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Angaben gemäß § 5 DDG' })).toBeInTheDocument();
    expect(screen.getByText(provider.name)).toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === 'DD' && element.textContent === `${provider.street}${provider.postalCode} ${provider.city}`)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: provider.email })).toHaveAttribute('href', `mailto:${provider.email}`);
    await waitFor(() => expect(document.title).toBe('Impressum – CheckIt'));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(await runAxe(container)).toEqual([]);
  });

  it('bietet beim Direktaufruf (keine vorige Seite) den Link zur Startseite an', () => {
    renderWithI18n(<MemoryRouter initialEntries={['/impressum']}><ImprintPage /></MemoryRouter>);

    expect(screen.getByRole('link', { name: 'Zur Startseite' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: 'Zurück' })).toBeNull();
  });
});

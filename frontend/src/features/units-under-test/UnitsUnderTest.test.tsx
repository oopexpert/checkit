import { cleanup, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { UnitsUnderTest, type UnitsUnderTestDeps } from './UnitsUnderTestPage';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function deps(overrides: Partial<UnitsUnderTestDeps> = {}): UnitsUnderTestDeps {
  return { client: 'Acme', canonicalClient: 'Acme', membership: 'manager', load: async () => ({ client: { name: 'Acme' }, unitsUnderTest: [] }),
    clearMarker: () => undefined, ...overrides };
}
describe('UnitsUnderTest', () => {
  it('shows empty state, fixed create action and context', async () => {
    renderWithI18n(<MemoryRouter><UnitsUnderTest deps={deps()} /></MemoryRouter>);
    expect(await screen.findByText(/Noch keine Prüfobjekte\./)).toBeInTheDocument();
    expect(screen.getByText('Acme')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Prüfobjekt anlegen' })).toHaveAttribute('href', '/my-clients/Acme/units-under-test/new');
    expect(await runAxe(document.body)).toEqual([]);
  });
  it('lists names with human-readable category and marks/focuses a newly created result case-insensitively', async () => {
    const clearMarker = vi.fn();
    renderWithI18n(<MemoryRouter><UnitsUnderTest deps={deps({ initialMarker: 'RAUM', clearMarker, load: async () => ({ client: { name: 'Acme' }, unitsUnderTest: [{ name: 'Raum', category: 'Büro', version: 0 }] }) })} /></MemoryRouter>);
    const cell = await screen.findByRole('cell', { name: 'Raum Neu angelegt' });
    await waitFor(() => expect(cell).toHaveFocus());
    expect(screen.getByRole('cell', { name: 'Büro' })).toBeInTheDocument();
    expect(clearMarker).toHaveBeenCalled();
    expect(screen.getByText('1 Prüfobjekt')).toBeInTheDocument();
  });
  it('hides data retrieval for a forbidden member', async () => {
    const load = vi.fn(); renderWithI18n(<MemoryRouter><UnitsUnderTest deps={deps({ membership: 'forbidden', load })} /></MemoryRouter>);
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(load).not.toHaveBeenCalled();
  });
});

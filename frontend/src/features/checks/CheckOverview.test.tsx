import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client';
import type { CheckStructure } from '../../api/checks';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { CheckOverview, type CheckOverviewDeps } from './CheckOverviewPlaceholder';

const structure: CheckStructure = {
  check: 'internal-check', profile: 'Standard', releaseNumber: 3, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
  units: [
    { name: 'WC 2', category: 'Sanitär', items: [{ checkElementType: 'Mülleimer', unit: 'Stück', defaultQuantity: 2, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'bestückt', value: null, state: 'MISSING' }, { qualityElementType: 'geleert', value: null, state: 'MISSING' }] }] },
    { name: 'Flur EG', category: 'Flur', items: [{ checkElementType: 'Boden', unit: 'm²', defaultQuantity: null, quantity: null, reason: null,
      ratings: [{ qualityElementType: 'sichtbar sauber', value: null, state: 'MISSING' }] }] },
  ],
  summary: { total: 3, rated: 0, missing: 3, reasonedItems: 0, zeroQuantityItems: 0 }, counts: { units: 2, items: 2, ratings: 3 },
};

function renderOverview(load: CheckOverviewDeps['load'], role: CheckOverviewDeps['role'] = 'INSPECTOR') {
  return renderWithI18n(<MemoryRouter><CheckOverview deps={{ client: 'Acme', canonicalClient: 'Acme', check: 'private-id', membership: 'member', role, load }} /></MemoryRouter>);
}

describe('CheckOverview', () => {
  it('zeigt gelieferte Struktur, Kopf, Bezugswortzähler und Fortschritt ohne technische Kennungen', async () => {
    const view = renderOverview(async () => structure);
    const heading = await screen.findByRole('heading', { level: 1, name: 'Standard – Version 3' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getAllByRole('heading')).toHaveLength(3);
    expect(screen.getByText('2 Prüfobjekte, 2 Prüfmerkmale, 3 Bewertungen')).toBeInTheDocument();
    expect(screen.getByText('Offen')).toBeInTheDocument();
    expect(screen.getByText('Standardmenge 2')).toBeInTheDocument();
    expect(screen.getByText('2 Bewertungen')).toBeInTheDocument();
    expect(screen.getByText('0 von 3 bewertet')).toBeInTheDocument();
    expect(screen.getByText('3 Bewertungen fehlen')).toBeInTheDocument();
    expect(view.container.querySelectorAll('.check-overview__ratings')).toHaveLength(2);
    expect(view.container.querySelector('.check-overview__ratings')).toHaveTextContent('fehlend');
    expect(screen.getByRole('progressbar', { name: 'Fortschritt der Prüfung' })).toHaveAttribute('value', '0');
    expect(screen.getAllByRole('heading', { level: 2 }).map((node) => node.textContent)).toEqual(['WC 2', 'Flur EG']);
    expect(view.container.textContent).not.toContain('private-id');
    expect(screen.getByRole('link', { name: 'Zur Mandantenübersicht' })).toHaveAttribute('href', '/my-clients/Acme/checks');
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt den Ersteller nur dem Manager und filtert Teilbegriffe ohne die Gesamtsummen zu verlieren', async () => {
    const managerData = { ...structure, createdBy: 'anna', units: [...structure.units, { name: 'WC 10', category: 'Sanitär', items: [] }], counts: { units: 3, items: 2, ratings: 3 } };
    const manager = renderOverview(async () => managerData, 'MANAGER');
    expect(await screen.findByText('anna')).toBeInTheDocument();
    const search = screen.getByRole('searchbox', { name: 'Prüfobjekt suchen' });
    await userEvent.type(search, 'wc sani');
    expect(screen.getByText(/2 von 3 Prüfobjekten/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'WC 2' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 2, name: 'Flur EG' })).not.toBeInTheDocument();
    await userEvent.clear(search);
    await userEvent.type(search, 'nicht da');
    expect(screen.getByText('Kein Prüfobjekt entspricht der Suche.')).toBeInTheDocument();
    expect(screen.getByText(/0 von 3 Prüfobjekten/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Suche zurücksetzen' }));
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
    expect(await runAxe(manager.container)).toEqual([]);
    manager.unmount();

    const inspector = renderOverview(async () => managerData);
    await screen.findByRole('heading', { name: 'Standard – Version 3' });
    expect(screen.queryByText('anna')).not.toBeInTheDocument();
    inspector.unmount();
  });

  it('zeigt Reserveladen, 404 ohne Leck und Serverfehler mit Wiederholung', async () => {
    let resolve!: (value: CheckStructure) => void;
    const loading = renderOverview(() => new Promise((done) => { resolve = done; }));
    expect(await screen.findByText('Prüfung wird geladen…')).toBeInTheDocument();
    await resolve(structure);
    expect(await screen.findByText('0 von 3 bewertet')).toBeInTheDocument();
    loading.unmount();

    const missing = renderOverview(async () => { throw new ApiError(404, 'CHECK_NOT_FOUND'); });
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Prüfung existiert nicht oder ist nicht zugänglich.');
    expect(screen.queryByText('private-id')).not.toBeInTheDocument();
    expect(await runAxe(missing.container)).toEqual([]);
    missing.unmount();

    let attempt = 0;
    const failed = renderOverview(async () => { attempt += 1; if (attempt === 1) throw new ApiError(503, 'SERVICE_UNAVAILABLE'); return structure; });
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('0 von 3 bewertet')).toBeInTheDocument();
    expect(attempt).toBe(2);
    expect(await runAxe(failed.container)).toEqual([]);
  });

  it('behält lange Namen vollständig und zeigt den strukturellen Leerzustand', async () => {
    const longName = 'Prüfobjekt '.repeat(10);
    const long = renderOverview(async () => ({ ...structure, units: [{ name: longName, category: 'Sanitär', items: [] }] }));
    expect(await screen.findByRole('heading', { level: 2, name: longName.trim() })).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Prüfobjekte' })).getAllByRole('listitem')).toHaveLength(1);
    long.unmount();
    const empty = renderOverview(async () => ({ ...structure, units: [], counts: { units: 0, items: 0, ratings: 0 }, summary: { ...structure.summary, total: 0 } }));
    expect(await screen.findByText('Diese Prüfung enthält keine bewertbaren Prüfobjekte.')).toBeInTheDocument();
    empty.unmount();
  });

  it('zeigt alle 200 Prüfobjekte ohne Kürzung oder erneute Sortierung', async () => {
    const units = Array.from({ length: 200 }, (_, index) => ({
      name: `Prüfobjekt ${String(index + 1).padStart(3, '0')}`,
      category: 'Bereich',
      items: [{ checkElementType: 'Merkmal '.repeat(12), unit: '', defaultQuantity: null, quantity: null, reason: null,
        ratings: [{ qualityElementType: 'sichtbar sauber', value: null, state: 'MISSING' }] }],
    }));
    const view = renderOverview(async () => ({ ...structure, units, counts: { units: 200, items: 200, ratings: 200 },
      summary: { total: 200, rated: 0, missing: 200, reasonedItems: 0, zeroQuantityItems: 0 } }));
    expect(await screen.findByText(/200 Prüfobjekte/)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(200);
    expect(screen.getAllByText(/sichtbar sauber: fehlend/u)).toHaveLength(200);
    expect(screen.getByRole('heading', { level: 2, name: 'Prüfobjekt 001' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Prüfobjekt 200' })).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
    view.unmount();
  });
});

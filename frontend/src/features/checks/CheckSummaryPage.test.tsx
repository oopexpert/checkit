import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import type { CheckStructure } from '../../api/checks';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { CheckSummary, type CheckSummaryDeps } from './CheckSummaryPage';
import { PageHeading } from '../../components/PageHeading';

const sample: CheckStructure = {
  check: 'private-check', profile: 'Standard', releaseNumber: 1, createdAt: '2026-12-10T12:00:00Z', state: 'OPEN',
  units: [], counts: { units: 1, items: 1, ratings: 4 },
  summary: { total: 4, rated: 0, recorded: 0, missing: 4, reasonedItems: 2, notRatedRatings: 0, missingRatings: [
    { unit: 'WC 1', checkElementType: 'Mülleimer', qualityElementType: 'bestückt' },
    { unit: 'WC 1', checkElementType: 'Mülleimer', qualityElementType: 'geleert' },
    { unit: 'WC 1', checkElementType: 'Boden', qualityElementType: 'sauber' },
    { unit: 'Flur', checkElementType: 'Boden', qualityElementType: 'sauber' },
  ] },
};
function renderPage(overrides: Partial<CheckSummaryDeps> = {}) {
  const deps: CheckSummaryDeps = { client: 'Acme', canonicalClient: 'Acme', check: 'private-check', membership: 'member', role: 'INSPECTOR', load: async () => sample,
    complete: async () => ({ ...sample, state: 'COMPLETED', completedAt: '2026-12-10T13:00:00Z' }), ...overrides };
  return renderWithI18n(<MemoryRouter initialEntries={['/my-clients/Acme/checks/private-check/summary']}><Routes>
    <Route path="/my-clients/:client/checks/:check/summary" element={<CheckSummary deps={deps} />} />
    <Route path="/my-clients/:client/checks/:check" element={<PageHeading focusOnMount>Ansicht</PageHeading>} />
    <Route path="/my-clients/:client/checks" element={<PageHeading focusOnMount>Prüfungen</PageHeading>} />
    <Route path="/my-clients/:client/checks/:check/units/:unit/items/:item" element={<PageHeading focusOnMount>Erfassung</PageHeading>} />
  </Routes></MemoryRouter>);
}

describe('CheckSummary', () => {
  it('Wortlaut, Einzahl, vollständige Liste, Links und keine IDs', async () => {
    const view = renderPage();
    await screen.findByText('4 Bewertungen fehlen.');
    expect(screen.getByText('2 Prüfmerkmale wurden begründet nicht bewertet.')).toBeInTheDocument();
    expect(screen.queryByText(/Menge 0/u)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'WC 1: Mülleimer, bestückt' })).toHaveAttribute('href', '/my-clients/Acme/checks/private-check/units/WC%201/items/M%C3%BClleimer');
    expect(screen.getAllByRole('link', { name: /sauber/u })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Fehlende ausfüllen' })).toHaveAttribute('href', '/my-clients/Acme/checks/private-check/units/WC%201/items/M%C3%BClleimer');
    expect(view.container.textContent).not.toContain('private-check');
    expect(screen.getByRole('link', { name: 'Zu den Prüfungen' })).toHaveAttribute('href', '/my-clients/Acme/checks');
    expectBackLinkBeforeHeading('Zu den Prüfungen', 'Prüfung abschließen');
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt begründet nicht bewertete Zeilen getrennt von fehlenden Bewertungen', async () => {
    renderPage({ load: async () => ({ ...sample, summary: { ...sample.summary, missing: 2, notRatedRatings: 2,
      missingRatings: sample.summary.missingRatings.slice(0, 2) } }) });
    await screen.findByText('2 Bewertungen fehlen.');
    expect(screen.getByText('2 Zeilen wurden begründet nicht bewertet.')).toBeInTheDocument();
  });

  it('zeigt den Abschnitt Kommentare nur bei n größer 0, nur für bewertete Zeilen, als reinen Text in Strukturreihenfolge', async () => {
    const rating = (quality: string, value: number | null, state: string, comment: string | null, reasonLevel: 'RATING' | null = null) =>
      ({ qualityElementType: quality, value, state, reason: reasonLevel ? comment : null, reasonLevel, comment });
    const structure: CheckStructure = { ...sample, units: [
      { name: 'WC 1', category: 'Sanitär', items: [{ checkElementType: 'Spiegel', unit: 'Stück', defaultQuantity: 2, quantity: 2, reason: null, ratings: [
        rating('Sauberkeit', 2, 'RATED', 'Spiegel <b>gesprungen</b>'),
        rating('Geruch', null, 'MISSING', '  nur Kommentar, kein Wert '),
        rating('Glanz', null, 'REASONED', 'Nicht zugänglich', 'RATING'),
        rating('Zustand', 2, 'RATED', null),
        rating('Rand', 2, 'RATED', '   '),
      ] }] },
      { name: 'Flur', category: 'Flur', items: [{ checkElementType: 'Boden', unit: 'm²', defaultQuantity: 1, quantity: 1, reason: null,
        ratings: [rating('sauber', 1, 'RATED', 'Fleck im Eck')] }] },
    ] };
    const view = renderPage({ load: async () => structure });
    const heading = await screen.findByRole('heading', { name: 'Kommentare (3)' });
    const entries = within(heading.closest('section') as HTMLElement).getAllByRole('listitem').map((entry) => entry.textContent);
    expect(entries).toEqual([
      'WC 1 / Spiegel / Sauberkeit: Spiegel <b>gesprungen</b>',
      'WC 1 / Spiegel / Geruch: nur Kommentar, kein Wert',
      'Flur / Boden / sauber: Fleck im Eck',
    ]);
    expect(view.container.querySelector('.check-summary__comments b')).toBeNull();
    expect(view.container.textContent).not.toContain('Nicht zugänglich');
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt ohne Kommentare keinen Abschnitt und keinen Zähler 0', async () => {
    renderPage();
    await screen.findByText('4 Bewertungen fehlen.');
    expect(screen.queryByRole('heading', { name: /Kommentare/u })).not.toBeInTheDocument();
    expect(screen.queryByText(/Kommentare \(/u)).not.toBeInTheDocument();
  });
  it('zeigt komplett nicht bewertete Prüfobjekte mit Namen separat und lässt Abschlussaktion für fehlende Bewertungen unverändert', async () => {
    renderPage({ load: async () => ({ ...sample, summary: { ...sample.summary, excludedUnits: 2, excludedUnitNames: ['WC 2', 'WC 10'] } }) });
    expect(await screen.findByText('2 Prüfobjekte komplett nicht bewertet: WC 2, WC 10')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Übersicht der ausgeschlossenen Prüfobjekte öffnen' })).toHaveAttribute('href', '/my-clients/Acme/checks/private-check');
    expect(screen.getByRole('button', { name: 'Mit 4 fehlenden Bewertungen abschließen' })).toBeInTheDocument();
  });

  it('sendet bei Doppelklick nur einmal und fokussiert nach Abschluss die Überschrift', async () => {
    let resolve!: (value: CheckStructure) => void;
    const complete = vi.fn(() => new Promise<CheckStructure>((done) => { resolve = done; }));
    renderPage({ complete });
    const action = await screen.findByRole('button', { name: 'Mit 4 fehlenden Bewertungen abschließen' });
    await userEvent.dblClick(action);
    expect(complete).toHaveBeenCalledTimes(1);
    await resolve({ ...sample, state: 'COMPLETED', completedAt: '2026-12-10T13:00:00Z' });
    const heading = await screen.findByRole('heading', { name: 'Ansicht' });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('503 hält die Seite und den Fokus auf dem Auslöser', async () => {
    renderPage({ complete: async () => { throw new ApiError(503, 'SERVICE_UNAVAILABLE'); } });
    const action = await screen.findByRole('button', { name: /abschließen/u });
    fireEvent.focus(action);
    await userEvent.click(action);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await waitFor(() => expect(action).toHaveFocus());
  });

  it('meldet bereits abgeschlossen und bietet den nächsten Schritt an', async () => {
    renderPage({ complete: async () => { throw new ApiError(409, 'CHECK_COMPLETED'); } });
    await userEvent.click(await screen.findByRole('button', { name: /abschließen/u }));
    expect(await screen.findByText('Diese Prüfung wurde bereits abgeschlossen.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Prüfung ansehen' })).toHaveAttribute('href', '/my-clients/Acme/checks/private-check');
  });

  it('404 CHECK_NOT_FOUND zeigt den Link zur Prüfungsliste', async () => {
    renderPage({ load: async () => { throw new ApiError(404, 'CHECK_NOT_FOUND'); } });
    expect(await screen.findByRole('alert')).toHaveTextContent('Diese Prüfung existiert nicht mehr.');
    expect(screen.getByRole('link', { name: 'Zur Prüfungsliste' })).toHaveAttribute('href', '/my-clients/Acme/checks');
    expectBackLinkBeforeHeading('Zur Prüfungsliste', 'Prüfung abschließen');
  });

  it('ist ohne jede Bewertung abschließbar und listet alle fehlenden Bewertungen', async () => {
    const noRatings = { ...sample, summary: { ...sample.summary, total: 30, missing: 30, reasonedItems: 0, missingRatings: Array.from({ length: 30 }, (_, index) => ({ unit: `WC ${index + 1}`, checkElementType: 'Boden', qualityElementType: 'sauber' })) } };
    renderPage({ load: async () => noRatings });
    expect(await screen.findByText('30 Bewertungen fehlen.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /sauber/u })).toHaveLength(30);
    expect(screen.getByRole('button', { name: 'Mit 30 fehlenden Bewertungen abschließen' })).toBeInTheDocument();
  });

  it('zeigt Einzahl und die primäre Abschlussaktion ohne Lücken', async () => {
    const oneMissing = { ...sample, summary: { ...sample.summary, missing: 1, missingRatings: [sample.summary.missingRatings[0]!] } };
    const noMissing = { ...sample, summary: { ...sample.summary, missing: 0, missingRatings: [] } };
    const singular = renderPage({ load: async () => oneMissing });
    expect(await screen.findByText('1 Bewertung fehlt.')).toBeInTheDocument();
    singular.unmount();
    renderPage({ load: async () => noMissing });
    expect(await screen.findByText('Es fehlen keine Bewertungen.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prüfung abschließen' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Fehlende ausfüllen' })).not.toBeInTheDocument();
  });

  it('zeigt Einzahl und leitet Direktaufruf abgeschlossener Prüfung zur Übersicht um', async () => {
    const completed = { ...sample, state: 'COMPLETED' as const, summary: { ...sample.summary, missing: 1,
      missingRatings: [{ unit: 'WC', checkElementType: 'Boden', qualityElementType: 'sauber' }] } };
    renderPage({ load: async () => completed });
    expect(await screen.findByRole('heading', { name: 'Ansicht' })).toBeInTheDocument();
  });
});

import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { RequiredRatingsPanel, type RequiredRatingsPanelDeps } from './RequiredRatingsPanel';
import type { RequiredRatings } from '../../api/requiredRatings';

const preview: RequiredRatings = { profile: { name: 'Standard' }, total: 2, groups: [
  { unitUnderTest: 'WC 1', category: 'Sanitär', ratings: [
    { checkElementType: 'Sauberkeit', unit: 'm²', qualityElementType: 'sichtbar sauber', defaultQuantity: 12.5 },
    { checkElementType: 'Geruch', unit: null, qualityElementType: 'geruchsfrei', defaultQuantity: null },
  ] },
], uncoveredUnitsUnderTest: [{ name: 'Ähre', category: 'Leer' }] };

function renderPanel(overrides: Partial<RequiredRatingsPanelDeps> = {}) {
  const deps: RequiredRatingsPanelDeps = { data: preview, loading: false, failed: false, hasQualityElements: true,
    retry: vi.fn(), onChooseElements: vi.fn(), ...overrides };
  return { deps, ...renderWithI18n(<RequiredRatingsPanel deps={deps} />) };
}

describe('RequiredRatingsPanel', () => {
  it('zeigt Bezugswörter, gruppiert, mit Einheit, Standardmenge und zugänglichem Fehlwert ohne wiederholte Panelüberschrift', async () => {
    const { container } = renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent('2 notwendige Bewertungen für 2 Prüfobjekte');
    expect(screen.getByRole('heading', { level: 2, name: 'WC 1' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Notwendige Bewertungen' })).not.toBeInTheDocument();
    expect(screen.getByText('Kategorie: Sanitär')).toBeInTheDocument();
    expect(screen.getByText('Sauberkeit (m²)')).toBeInTheDocument();
    expect(screen.getByText('Standardmenge 12,5')).toBeInTheDocument();
    expect(screen.getByText('Geruch')).toBeInTheDocument();
    expect(screen.getByText('ohne Standardmenge')).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt nicht abgedeckte Prüfobjekte mit Erklärung, Alle abgedeckt und keine Prüfobjekte', () => {
    const { rerender } = renderWithI18n(<RequiredRatingsPanel deps={{ ...baseDeps(), data: { ...preview, total: 0, groups: [] } }} />);
    expect(screen.getByRole('heading', { name: 'Nicht abgedeckte Prüfobjekte (1)' })).toBeInTheDocument();
    expect(screen.getByText('Für diese Prüfobjekte verlangt das Prüfprofil keine Bewertung.')).toBeInTheDocument();
    expect(screen.getByText('Ähre')).toBeInTheDocument();
    rerender(<RequiredRatingsPanel deps={{ ...baseDeps(), data: { ...preview, uncoveredUnitsUnderTest: [] } }} />);
    expect(screen.getByText('Alle Prüfobjekte sind abgedeckt.')).toBeInTheDocument();
    rerender(<RequiredRatingsPanel deps={{ ...baseDeps(), data: { ...preview, total: 0, groups: [], uncoveredUnitsUnderTest: [] } }} />);
    expect(screen.getByText('Das Prüfschema hat noch keine Prüfobjekte.')).toBeInTheDocument();
  });

  it('bietet beim Profil ohne Qualitätsmerkmale den Wechsel zu Qualitätsmerkmalen', async () => {
    const user = userEvent.setup();
    const deps = baseDeps();
    const { container } = renderWithI18n(<main><RequiredRatingsPanel deps={{ ...deps, hasQualityElements: false, data: { ...preview, total: 0, groups: [] } }} /></main>);
    expect(screen.getByText('Dieses Prüfprofil verlangt noch keine Bewertungen.')).toBeInTheDocument();
    expect(screen.queryByText(/0 notwendige Bewertungen/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmale auswählen' }));
    expect(deps.onChooseElements).toHaveBeenCalledOnce();
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Laden, wiederholbare sichere Meldung bei 503 und vollständig lange sowie 200 Gruppen', async () => {
    const { rerender } = renderPanel({ loading: true, data: undefined });
    expect(screen.getByRole('status')).toHaveTextContent('Notwendige Bewertungen werden geladen…');
    const retry = vi.fn();
    rerender(<RequiredRatingsPanel deps={{ ...baseDeps(), failed: true, data: undefined, retry }} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(retry).toHaveBeenCalledOnce();
    const longName = 'Prüfobjekt '.repeat(10);
    const data: RequiredRatings = { ...preview, total: 200, groups: Array.from({ length: 200 }, (_, index) => ({
      unitUnderTest: `${index} ${longName}`, category: 'Sanitär', ratings: [{ checkElementType: 'Sauberkeit', unit: null, qualityElementType: 'sichtbar sauber', defaultQuantity: null }],
    })) };
    rerender(<RequiredRatingsPanel deps={{ ...baseDeps(), data }} />);
    await waitFor(() => expect(document.querySelectorAll('.required-ratings__group h2')).toHaveLength(200));
    expect(document.querySelectorAll('.required-ratings__group h2')[199]?.textContent).toContain(`199 ${longName.trim()}`);
  });

  it('verwendet auch bei genau einer erforderlichen Bewertung die Einzahl', () => {
    renderPanel({ data: { ...preview, total: 1, groups: [preview.groups[0]], uncoveredUnitsUnderTest: [] } });
    expect(screen.getByText('1 notwendige Bewertung für 1 Prüfobjekt')).toBeInTheDocument();
  });

  it('fasst notwendige Bewertungen für jedes abgedeckte Prüfobjekt zusammen', () => {
    renderPanel({ data: { ...preview, total: 4, groups: [preview.groups[0], { ...preview.groups[0], unitUnderTest: 'WC 2' }], uncoveredUnitsUnderTest: [] } });
    expect(screen.getByText('4 notwendige Bewertungen für 2 Prüfobjekte')).toBeInTheDocument();
  });
});

function baseDeps(): RequiredRatingsPanelDeps {
  return { data: preview, loading: false, failed: false, hasQualityElements: true,
    retry: vi.fn(), onChooseElements: vi.fn() };
}

import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { QualityElementMatrix, type QualityElementMatrixDeps } from './QualityElementMatrix';
import type { QualityElementMatrix as MatrixData } from '../../api/qualityElements';

const matrix: MatrixData = { profile: { name: 'Standard' }, qualityElementTypes: ['sichtbar sauber', 'krümelfrei'], categories: [
  { name: 'Sanitär', rows: [{ checkElementType: 'Geruch', unit: '', selected: ['krümelfrei'] }, { checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] },
  { name: 'Flur', rows: [] },
] };

function makeDeps(overrides: Partial<QualityElementMatrixDeps> = {}): QualityElementMatrixDeps {
  return { client: 'Demo', profile: 'Standard', data: matrix, loading: false, failed: false, retry: vi.fn(),
    set: vi.fn().mockResolvedValue({}), remove: vi.fn().mockResolvedValue(undefined), reload: vi.fn().mockResolvedValue(matrix),
    onReloaded: vi.fn(), onChanged: vi.fn(), onGone: vi.fn(), onForbidden: vi.fn(), onChooseTypes: vi.fn(), ...overrides };
}

afterEach(() => vi.restoreAllMocks());

describe('QualityElementMatrix', () => {
  it('sortiert Zeilen und Spalten, benennt die Checkbox vollständig und besteht axe', async () => {
    const { container } = renderMatrix(makeDeps());
    expect(screen.getByRole('table', { name: 'Prüfmerkmaltypen und Qualitätsmerkmale für Sanitär' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Sanitär, Sauberkeit, krümelfrei' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Sanitär, Geruch, krümelfrei' })).toBeChecked();
    expect([...container.querySelectorAll('tbody th[scope=row]')].map((node) => node.textContent)).toEqual(['Geruch', 'Sauberkeit (Stück)']);
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt alle drei Leerzustände mit erklärter Folgeaktion und Link', async () => {
    const noRows = makeDeps({ data: { ...matrix, categories: [{ name: 'Sanitär', rows: [] }] } });
    const { rerender } = renderMatrix(noRows);
    expect(screen.getByText('Dieser Kategorie ist noch kein Prüfmerkmaltyp zugeordnet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kategorie ‚Sanitär‘ öffnen' })).toHaveAttribute('href', '/my-clients/Demo/categories/Sanit%C3%A4r');
    expect(await runAxe(document.body)).toEqual([]);
    rerender(<MemoryRouter><QualityElementMatrix deps={makeDeps({ data: { ...matrix, qualityElementTypes: [] } })} /></MemoryRouter>);
    expect(screen.getByText('Legen Sie zuerst Qualitätsmerkmaltypen an.')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Qualitätsmerkmaltypen' }));
    expect(noRows.onChooseTypes).not.toHaveBeenCalled();
    rerender(<MemoryRouter><QualityElementMatrix deps={makeDeps({ onChooseTypes: noRows.onChooseTypes, data: { ...matrix, qualityElementTypes: [] } })} /></MemoryRouter>);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Qualitätsmerkmaltypen' }));
    expect(noRows.onChooseTypes).toHaveBeenCalledOnce();
    rerender(<MemoryRouter><QualityElementMatrix deps={makeDeps({ data: { ...matrix, categories: [] } })} /></MemoryRouter>);
    expect(screen.getByText('Das Prüfschema hat noch keine Kategorien.')).toBeInTheDocument();
  });

  it('zeigt den Leerzustand ohne Kategorien', () => {
    renderMatrix(makeDeps({ data: { ...matrix, categories: [] } }));
    expect(screen.getByText('Das Prüfschema hat noch keine Kategorien.')).toBeInTheDocument();
  });

  it('zeigt Laden und einen wiederholbaren Ladefehler', async () => {
    const retry = vi.fn();
    const { rerender } = renderMatrix(makeDeps({ loading: true, data: undefined }));
    expect(screen.getByRole('status')).toHaveTextContent('Qualitätsmerkmale werden geladen…');
    rerender(<MemoryRouter><QualityElementMatrix deps={makeDeps({ failed: true, data: undefined, retry })} /></MemoryRouter>);
    expect(screen.getByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it('speichert Setzen und Entfernen genau einmal, hält Fokus, aktualisiert Zähler und kündigt Zustand an', async () => {
    const user = userEvent.setup();
    const deps = makeDeps();
    renderMatrix(deps);
    const box = screen.getByRole('checkbox', { name: 'Sanitär, Sauberkeit, sichtbar sauber' });
    await user.click(box);
    await waitFor(() => expect(deps.set).toHaveBeenCalledOnce());
    expect(box).toBeChecked();
    expect(box).toHaveFocus();
    expect(deps.onChanged).toHaveBeenCalledWith('Sanitär', 'Sauberkeit', 'sichtbar sauber', true);
    expect(screen.getAllByText('Gesetzt').length).toBeGreaterThan(0);
    await user.click(box);
    await waitFor(() => expect(deps.remove).toHaveBeenCalledOnce());
    expect(box).not.toBeChecked();
    expect(box).toHaveFocus();
    expect(deps.onChanged).toHaveBeenLastCalledWith('Sanitär', 'Sauberkeit', 'sichtbar sauber', false);
    expect(screen.getAllByText('Nicht gesetzt').length).toBeGreaterThan(0);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('verhindert einen zweiten Aufruf derselben Zelle und stellt Checkbox nicht disabled', async () => {
    let resolve!: (value: unknown) => void;
    const deps = makeDeps({ set: vi.fn(() => new Promise((done) => { resolve = done; })) });
    renderMatrix(deps);
    const box = screen.getByRole('checkbox', { name: 'Sanitär, Sauberkeit, sichtbar sauber' });
    fireEvent.click(box); fireEvent.click(box);
    await waitFor(() => expect(deps.set).toHaveBeenCalledOnce());
    expect(box).not.toBeDisabled();
    expect(box.closest('td')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getAllByText('Wird gespeichert…').length).toBeGreaterThan(0);
    resolve({});
    await waitFor(() => expect(box).toBeChecked());
    await waitFor(() => expect(box).toHaveFocus());
  });

  it.each([
    [409, 'QUALITY_ELEMENT_ALREADY_EXISTS', 'Dieses Qualitätsmerkmal war bereits gesetzt. Die Matrix wurde aktualisiert.', { categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: ['sichtbar sauber'] }] }] }],
    [404, 'QUALITY_ELEMENT_NOT_FOUND', 'Dieses Qualitätsmerkmal existiert nicht mehr. Die Matrix wurde aktualisiert.', { categories: [{ name: 'Sanitär', rows: [{ checkElementType: 'Sauberkeit', unit: 'Stück', selected: [] }] }] }],
    [422, 'VALIDATION_FAILED', 'Die Matrix hat sich geändert und wurde aktualisiert.', { fieldErrors: [{ field: 'checkElementType', code: 'CATEGORY_TYPE_UNKNOWN' }] }],
  ])('%s aktualisiert Matrix und Hinweis und erhält Fokus', async (status, code, message, updated) => {
    const fresh = { ...matrix, ...updated } as MatrixData;
    const deps = makeDeps({ set: vi.fn().mockRejectedValue(new ApiError(status as number, code as string, (updated as { fieldErrors?: Array<{ field: string; code: string }> }).fieldErrors ?? [])), reload: vi.fn().mockResolvedValue(fresh) });
    renderMatrix(deps);
    const box = screen.getByRole('checkbox', { name: 'Sanitär, Sauberkeit, sichtbar sauber' });
    await userEvent.setup().click(box);
    expect(await screen.findByRole('alert')).toHaveTextContent(message as string);
    await waitFor(() => expect(box).toHaveFocus());
    expect(deps.reload).toHaveBeenCalledOnce();
    expect(deps.onReloaded).toHaveBeenCalledWith(fresh);
  });

  it('meldet 503 nahe der Matrix und lässt Zustand sowie Fokus unverändert', async () => {
    const deps = makeDeps({ set: vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE')) });
    renderMatrix(deps);
    const box = screen.getByRole('checkbox', { name: 'Sanitär, Sauberkeit, sichtbar sauber' });
    await userEvent.setup().click(box);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    expect(box).not.toBeChecked();
    expect(box).toHaveFocus();
  });

  it('enthält lange Texte und viele Checkboxen ohne inhaltsseitige Kürzung', async () => {
    const long = 'Ä'.repeat(100);
    const data = { ...matrix, qualityElementTypes: Array.from({ length: 8 }, (_, index) => `Merkmal ${index}`), categories: Array.from({ length: 10 }, (_, index) => ({ name: `Kategorie ${index}`, rows: Array.from({ length: 10 }, (_, row) => ({ checkElementType: `${long}${row}`, unit: 'Stück', selected: [] })) })) };
    const { container } = renderMatrix(makeDeps({ data }));
    expect(screen.getAllByRole('checkbox')).toHaveLength(800);
    expect(screen.getAllByText(`${long}0 (Stück)`)).toHaveLength(10);
    expect(await runAxe(container)).toEqual([]);
  });

  it('übergibt Forbidden an den Seitencontainer', async () => {
    const deps = makeDeps({ set: vi.fn().mockRejectedValue(new ApiError(403, 'FORBIDDEN')) });
    renderMatrix(deps);
    await userEvent.setup().click(screen.getByRole('checkbox', { name: 'Sanitär, Sauberkeit, sichtbar sauber' }));
    await waitFor(() => expect(deps.onForbidden).toHaveBeenCalledOnce());
  });
});

function renderMatrix(deps: QualityElementMatrixDeps) {
  return renderWithI18n(<MemoryRouter><QualityElementMatrix deps={deps} /></MemoryRouter>);
}

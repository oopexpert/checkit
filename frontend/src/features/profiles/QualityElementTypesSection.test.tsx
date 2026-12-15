import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { QualityElementTypesSection, type QualityElementTypesSectionDeps } from './QualityElementTypesSection';

function makeDeps(overrides: Partial<QualityElementTypesSectionDeps> = {}): QualityElementTypesSectionDeps {
  return { client: 'Ähre & Co', profile: 'Standard', types: [], loading: false, failed: false,
    load: vi.fn().mockResolvedValue({ qualityElementTypes: [] }), retry: vi.fn(),
    create: vi.fn().mockImplementation(async (_client, _profile, name) => ({ name: name.trim(), version: 0 })),
    remove: vi.fn().mockResolvedValue(undefined),
    onChanged: vi.fn(), onGone: vi.fn(), useLeaveGuard: () => ({ state: 'unblocked' }), ...overrides };
}

afterEach(() => vi.restoreAllMocks());
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });

describe('QualityElementTypesSection', () => {
  it('zeigt Namen sortiert, den Bezugswort-Zähler und die erklärten Leerzustände', async () => {
    const deps = makeDeps({ types: [{ name: 'Zebra', version: 0 }, { name: 'Ähre', version: 0 }] });
    const { container } = renderSection(deps);
    expect(screen.getByRole('heading', { name: 'Qualitätsmerkmaltypen (2)' })).toBeInTheDocument();
    expect([...container.querySelectorAll('.quality-element-types__name')].map((node) => node.textContent)).toEqual(['Ähre', 'Zebra']);
    expect(await runAxe(container)).toEqual([]);

    const empty = makeDeps();
    const view = renderSection(empty);
    expect(screen.getByText('Dieses Prüfprofil hat noch keinen Qualitätsmerkmaltyp.')).toBeInTheDocument();
    expect(screen.getByText(/Eine Richtung, in der Qualität bewertet wird/)).toBeInTheDocument();
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('legt an, fokussiert das leere Feld und markiert den Eintrag bis zur Folgeaktion', async () => {
    const user = userEvent.setup();
    const deps = makeDeps();
    const { container } = renderSection(deps);
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, ' Krümelfrei ');
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp anlegen' }));
    expect(await screen.findByText('Krümelfrei')).toBeInTheDocument();
    expect(screen.getByText('Neu angelegt')).toBeInTheDocument();
    await waitFor(() => expect(input).toHaveValue(''));
    await waitFor(() => expect(input).toHaveFocus());
    expect(deps.onChanged).toHaveBeenCalledWith([{ name: 'Krümelfrei', version: 0 }]);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt 409 NAME_TAKEN am Feld, erhält Eingabe und fokussiert das Feld', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({ create: vi.fn().mockRejectedValue(new ApiError(409, 'QUALITY_ELEMENT_TYPE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }])) });
    renderSection(deps);
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, 'KRÜMELFREI');
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp anlegen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveValue('KRÜMELFREI');
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input.getAttribute('aria-describedby')).toContain('quality-element-type-name-error');
  });

  it.each([
    ['NAME_REQUIRED', 'Namen eingeben.'],
    ['NAME_TOO_LONG', 'Der Name darf höchstens 100 Zeichen lang sein.'],
    ['NAME_INVALID', 'Der Name darf weder / noch \\ noch Steuerzeichen enthalten.'],
  ])('zeigt %s als verständlichen Feldfehler und bewahrt die Eingabe', async (code, message) => {
    const user = userEvent.setup();
    const deps = makeDeps({ create: vi.fn().mockRejectedValue(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code, params: code === 'NAME_TOO_LONG' ? { max: 100 } : undefined }])) });
    renderSection(deps);
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, 'ungültige Eingabe');
    if (code === 'NAME_REQUIRED') await user.clear(input);
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp anlegen' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('blockiert Doppelklick während des laufenden POST', async () => {
    const user = userEvent.setup();
    let resolve!: (value: { name: string; version: number }) => void;
    const deps = makeDeps({ create: vi.fn(() => new Promise<{ name: string; version: number }>((done) => { resolve = done; })) });
    renderSection(deps);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Glänzend');
    const button = screen.getByRole('button', { name: 'Qualitätsmerkmaltyp anlegen' });
    fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(deps.create).toHaveBeenCalledTimes(1));
    resolve({ name: 'Glänzend', version: 0 });
    expect(await screen.findByText('Glänzend')).toBeInTheDocument();
  });

  it('zeigt Ladefehler mit erneut versuchen und erhält die Eingabe', async () => {
    const user = userEvent.setup();
    const retry = vi.fn();
    const deps = makeDeps({ failed: true, retry });
    renderSection(deps);
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, 'bleibt');
    await user.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(retry).toHaveBeenCalledOnce();
    expect(input).toHaveValue('bleibt');
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('zeigt bei 503 beim Anlegen ein Banner, erhält Eingabe und Fokus', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({ create: vi.fn().mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE')) });
    renderSection(deps);
    const input = screen.getByRole('textbox', { name: 'Name' });
    await user.type(input, 'bleibt erhalten');
    const submit = screen.getByRole('button', { name: 'Qualitätsmerkmaltyp anlegen' });
    await user.click(submit);
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    expect(input).toHaveValue('bleibt erhalten');
    expect(submit).toHaveFocus();
  });

  it('meldet ein gelöschtes Profil beim Anlegen an die Detailseite', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({ create: vi.fn().mockRejectedValue(new ApiError(404, 'PROFILE_NOT_FOUND')) as QualityElementTypesSectionDeps['create'] });
    renderSection(deps);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Glänzend');
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp anlegen' }));
    await waitFor(() => expect(deps.onGone).toHaveBeenCalledOnce());
  });

  it('bricht 200 Einträge und sehr lange Namen um', async () => {
    const longName = 'Ä'.repeat(100);
    const deps = makeDeps({ types: Array.from({ length: 200 }, (_, index) => ({ name: index === 0 ? longName : `Typ ${index}`, version: 0 })) });
    const { container } = renderSection(deps);
    expect(screen.getByRole('heading', { name: 'Qualitätsmerkmaltypen (200)' })).toBeInTheDocument();
    expect(screen.getByText(longName)).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('markiert den umbenannten Typ mit Text und fokussiert den Eintrag', async () => {
    const clearRenameMarker = vi.fn();
    const deps = makeDeps({ types: [{ name: 'Ähre', version: 1 }], renamedType: 'Ähre', clearRenameMarker });
    renderSection(deps);
    const marker = await screen.findByText('Umbenannt');
    expect(marker).toBeInTheDocument();
    await waitFor(() => expect(marker.closest('.quality-element-types__name')).toHaveFocus());
    expect(clearRenameMarker).toHaveBeenCalledOnce();
  });

  it('behält den Fokusmarker während eines erneuten Ladens der Typenliste', async () => {
    const clearRenameMarker = vi.fn();
    const renamedType = 'Ähre';
    let updateTypes!: (types: QualityElementTypesSectionDeps['types']) => void;
    function ReloadableSection() {
      const [types, setTypes] = useState<QualityElementTypesSectionDeps['types']>([{ name: renamedType, version: 1 }]);
      updateTypes = setTypes;
      return <MemoryRouter><div className="profile-detail"><h1 tabIndex={-1}>Prüfprofil</h1>
        <QualityElementTypesSection deps={makeDeps({ types, loading: types === undefined, renamedType, clearRenameMarker })} />
      </div></MemoryRouter>;
    }
    renderWithI18n(<ReloadableSection />);
    const marker = await screen.findByText('Umbenannt');
    const markerElement = marker.closest('.quality-element-types__name');
    await waitFor(() => expect(markerElement).toHaveFocus());

    act(() => updateTypes(undefined));
    act(() => updateTypes([{ name: renamedType, version: 2 }]));

    await waitFor(() => expect(screen.getByText('Umbenannt').closest('.quality-element-types__name')).toHaveFocus());
  });

  it('stellt den Fokus nach einem weiteren Ladezyklus wieder her, wenn eine Zwischenantwort den Typ ausblendet', async () => {
    const renamedType = 'Ähre';
    let updateTypes!: (types: QualityElementTypesSectionDeps['types']) => void;
    function ReloadableSection() {
      const [types, setTypes] = useState<QualityElementTypesSectionDeps['types']>([{ name: renamedType, version: 1 }]);
      updateTypes = setTypes;
      return <MemoryRouter><div className="profile-detail"><h1 tabIndex={-1}>Prüfprofil</h1>
        <QualityElementTypesSection deps={makeDeps({ types, renamedType })} />
      </div></MemoryRouter>;
    }
    renderWithI18n(<ReloadableSection />);
    const marker = await screen.findByText('Umbenannt');
    await waitFor(() => expect(marker.closest('.quality-element-types__name')).toHaveFocus());

    act(() => updateTypes([]));
    await waitFor(() => expect(screen.queryByText('Umbenannt')).not.toBeInTheDocument());
    expect(document.activeElement).toBe(document.body);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      updateTypes([{ name: renamedType, version: 2 }]);
    });

    await waitFor(() => expect(screen.getByText('Umbenannt').closest('.quality-element-types__name')).toHaveFocus());
  });

  it('überschreibt beim erneuten Laden keinen Dialogfokus', async () => {
    const renamedType = 'Ähre';
    let updateTypes!: (types: QualityElementTypesSectionDeps['types']) => void;
    function ReloadableSection() {
      const [types, setTypes] = useState<QualityElementTypesSectionDeps['types']>([{ name: renamedType, version: 1 }]);
      updateTypes = setTypes;
      return <MemoryRouter><div className="profile-detail"><h1 tabIndex={-1}>Prüfprofil</h1>
        <QualityElementTypesSection deps={makeDeps({ types, renamedType })} />
        <button type="button">Sicherer Dialogfokus</button>
      </div></MemoryRouter>;
    }
    renderWithI18n(<ReloadableSection />);
    const marker = await screen.findByText('Umbenannt');
    await waitFor(() => expect(marker.closest('.quality-element-types__name')).toHaveFocus());

    act(() => updateTypes([]));
    await waitFor(() => expect(screen.queryByText('Umbenannt')).not.toBeInTheDocument());
    const dialogAction = screen.getByRole('button', { name: 'Sicherer Dialogfokus' });
    dialogAction.focus();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      updateTypes([{ name: renamedType, version: 2 }]);
    });

    await waitFor(() => expect(screen.getByText('Umbenannt')).toBeInTheDocument());
    expect(dialogAction).toHaveFocus();
  });

  it('löscht nach gezielter Bestätigung, aktualisiert den Zähler und fokussiert die h1', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({ types: [{ name: 'krümelfrei', version: 0 }, { name: 'sauber', version: 0 }] });
    const view = renderSection(deps);
    const heading = view.container.querySelector('h1')!;
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp ‚krümelfrei‘ löschen' }));
    const dialog = screen.getByRole('dialog', { name: 'Qualitätsmerkmaltyp ‚krümelfrei‘ löschen?' });
    expect(within(dialog).getByText('Der Qualitätsmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Abbrechen' })).toHaveFocus());
    fireEvent(dialog, new Event('cancel', { bubbles: false, cancelable: true }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp ‚krümelfrei‘ löschen' })).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp ‚krümelfrei‘ löschen' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Qualitätsmerkmaltyp löschen' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Qualitätsmerkmaltypen (1)' })).toBeInTheDocument());
    await waitFor(() => expect(heading).toHaveFocus());
    expect(deps.remove).toHaveBeenCalledOnce();
    expect(deps.onChanged).toHaveBeenCalledWith([{ name: 'sauber', version: 0 }]);
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('zeigt die Qualitätsmerkmal-Blockade sortiert mit Anzahl und lässt Wiederholung zu', async () => {
    const user = userEvent.setup();
    const remove = vi.fn().mockRejectedValueOnce(new ApiError(409, 'QUALITY_ELEMENT_TYPE_IN_USE', [], 'slice', {
      total: 12, references: ['Sanitär / Sauberkeit', ...Array.from({ length: 9 }, (_, index) => `Sanitär / Merkmal ${index + 1}`)]
        .map((name) => ({ kind: 'QUALITY_ELEMENT', name })),
    })).mockResolvedValueOnce(undefined);
    const deps = makeDeps({ types: [{ name: 'Sauberkeit', version: 0 }], remove });
    const view = renderSection(deps);
    const trigger = screen.getByRole('button', { name: 'Qualitätsmerkmaltyp ‚Sauberkeit‘ löschen' });
    await user.click(trigger);
    let dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Qualitätsmerkmaltyp löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Der Qualitätsmerkmaltyp kann nicht gelöscht werden, weil Qualitätsmerkmale ihn noch verwenden. Betroffene Qualitätsmerkmale (12):');
    expect(within(alert).getAllByRole('listitem')).toHaveLength(10);
    expect(within(alert).getByText('Sanitär / Sauberkeit')).toBeInTheDocument();
    expect(alert).toHaveTextContent('… und 2 weitere');
    expect(alert).toHaveTextContent('Entfernen Sie zuerst diese Qualitätsmerkmale im Tab ‚Qualitätsmerkmale‘.');
    expect(alert).not.toHaveTextContent('id');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Qualitätsmerkmaltyp löschen' })).toHaveFocus());
    await user.click(within(dialog).getByRole('button', { name: 'Qualitätsmerkmaltyp löschen' }));
    await waitFor(() => expect(deps.onChanged).toHaveBeenCalledWith([]));
    expect(await runAxe(view.container)).toEqual([]);
  });

  it('hält QUALITY_ELEMENT_TYPE_NOT_FOUND im Dialog und lädt beim Schließen neu', async () => {
    const user = userEvent.setup(); const onGone = vi.fn();
    const deps = makeDeps({ types: [{ name: 'Sauberkeit', version: 0 }], onGone,
      remove: vi.fn().mockRejectedValue(new ApiError(404, 'QUALITY_ELEMENT_TYPE_NOT_FOUND')) });
    renderSection(deps);
    await user.click(screen.getByRole('button', { name: 'Qualitätsmerkmaltyp ‚Sauberkeit‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Qualitätsmerkmaltyp löschen' }));
    expect(await within(dialog).findByText('Dieser Qualitätsmerkmaltyp existiert nicht mehr.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(onGone).toHaveBeenCalledOnce());
  });

  it('fragt beim Verlassen mit nicht gesendeter Eingabe nach', async () => {
    const user = userEvent.setup();
    const deps = makeDeps({ useLeaveGuard: () => ({ state: 'blocked', reset: vi.fn(), proceed: vi.fn() }) });
    renderSection(deps);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Nicht gesendet');
    expect(screen.getByRole('dialog', { name: 'Eingaben verwerfen?' })).toBeInTheDocument();
    expect(screen.getByText('Der eingegebene Qualitätsmerkmaltyp geht verloren.')).toBeInTheDocument();
  });
});

function renderSection(deps: QualityElementTypesSectionDeps) {
  const router = createMemoryRouter([{ path: '*', element: <div className="profile-detail"><h1 tabIndex={-1}>Prüfprofil</h1><QualityElementTypesSection deps={deps} /></div> }], { initialEntries: ['/my-clients/Demo/profiles/Standard'] });
  return renderWithI18n(<RouterProvider router={router} />);
}

import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { createCategory } from '../../api/categories';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { CategoryCreatePage } from './CategoryCreatePage';

vi.mock('../../api/categories', () => ({ createCategory: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

function renderPage() {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/categories/new', element: <CategoryCreatePage /> },
    { path: '/my-clients/:client/categories', element: <h1>Kategorienliste</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/categories/new'] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('CategoryCreatePage', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
  });
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt Feldhilfe, Pflichtfehler mit Fokus sowie Haupt- und Nebenaktion', async () => {
    const { container } = renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.getByText('Höchstens 100 Zeichen, ohne „/“ und „\\“. Groß- und Kleinschreibung unterscheidet Kategorien nicht.')).toBeInTheDocument();
    expect(input).not.toHaveAttribute('maxlength');
    await userEvent.click(screen.getByRole('button', { name: 'Kategorie anlegen' }));
    expect(await screen.findByText('Namen eingeben.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(createCategory).not.toHaveBeenCalled();
    expect(screen.getByRole('link', { name: 'Abbrechen' })).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt bei einer Prüfer-Mitgliedschaft keine Berechtigung und kein Formular', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
    expect(createCategory).not.toHaveBeenCalled();
  });

  it('zeigt bei einem nicht mehr vorhandenen Mandanten die Meldung und den Rückweg', async () => {
    vi.mocked(fetchMyClient).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND', [], 'req-not-found'));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
    expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
    expect(createCategory).not.toHaveBeenCalled();
  });

  it.each([
    ['NAME_REQUIRED', 'Namen eingeben.'],
    ['NAME_TOO_LONG', 'Der Name darf höchstens 100 Zeichen lang sein.'],
    ['NAME_INVALID', 'Der Name darf weder / noch \\ noch Steuerzeichen enthalten.'],
    ['NAME_RESERVED', 'Dieser Name ist reserviert. Bitte wählen Sie einen anderen Namen.'],
  ])('übersetzt realen 422-Feldcode %s mit Eingabeerhalt und Fokus', async (code, message) => {
    vi.mocked(createCategory).mockRejectedValue(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'req-category'));
    renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'Ungültiger Name');
    await userEvent.click(screen.getByRole('button', { name: 'Kategorie anlegen' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveValue('Ungültiger Name');
    expect(input).toHaveFocus();
  });

  it('zeigt 409-Duplikat am Feld und behandelt 503 als fokussiertes Banner', async () => {
    vi.mocked(createCategory).mockRejectedValueOnce(new ApiError(409, 'CATEGORY_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'req-409'))
      .mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE', [], 'req-503'));
    renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'BÜRO');
    await userEvent.click(screen.getByRole('button', { name: 'Kategorie anlegen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveValue('BÜRO');
    expect(input).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Kategorie anlegen' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kategorie anlegen' })).toHaveFocus();
    expect(input).toHaveValue('BÜRO');
  });

  it('verhindert Doppelklick und kehrt nach Erfolg mit newlyCreated zurück', async () => {
    let resolve!: (value: { name: string; version: number }) => void;
    vi.mocked(createCategory).mockReturnValue(new Promise((done) => { resolve = done; }));
    const { router } = renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'Ähre & Co');
    const submit = screen.getByRole('button', { name: 'Kategorie anlegen' });
    fireEvent.click(submit); fireEvent.click(submit);
    expect(createCategory).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ name: 'Ähre & Co', version: 1 }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/%C3%84hre%20%26%20Co/categories'));
    expect(createCategory).toHaveBeenCalledWith('Ähre & Co', 'Ähre & Co');
    expect(router.state.location.state).toEqual({ newlyCreated: 'Ähre & Co' });
  });

  it('fragt bei Eingabe vor dem Verwerfen nach, Escape bearbeitet weiter', async () => {
    renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'Neue Kategorie');
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Eingaben verwerfen?');
    expect(dialog).toHaveTextContent('Die Angaben für die neue Kategorie gehen verloren.');
    expect(screen.getByRole('button', { name: 'Weiter bearbeiten' })).toHaveFocus();
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveFocus());
    expect(input).toHaveValue('Neue Kategorie');
  });
});

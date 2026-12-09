import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { createProfile } from '../../api/profiles';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { ProfileCreatePage } from './ProfileCreatePage';

vi.mock('../../api/profiles', () => ({ createProfile: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

function renderPage() {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/profiles/new', element: <ProfileCreatePage /> },
    { path: '/my-clients/:client/profiles', element: <h1>Prüfprofilliste</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: ['/my-clients/%C3%84hre%20%26%20Co/profiles/new'] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('ProfileCreatePage', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
  });
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt Feldhilfe samt Prüfschema, kein Schemafeld und Pflichtfehler mit Fokus', async () => {
    const { container } = renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await waitFor(() => expect(input).toHaveFocus());
    expect(screen.getByText(/Höchstens 100 Zeichen, ohne „\/“ und „\\“\./)).toHaveTextContent('Das Prüfprofil gehört zum Prüfschema von ‚Ähre & Co‘ und lässt sich später nicht einem anderen Prüfschema zuordnen.');
    expect(screen.queryByLabelText(/Prüfschema/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Prüfprofil anlegen' }));
    expect(await screen.findByText('Namen eingeben.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(createProfile).not.toHaveBeenCalled();
    expect(await runAxe(container)).toEqual([]);
  });

  it.each([
    ['NAME_REQUIRED', 'Namen eingeben.'],
    ['NAME_TOO_LONG', 'Der Name darf höchstens 100 Zeichen lang sein.'],
    ['NAME_INVALID', 'Der Name darf weder / noch \\ noch Steuerzeichen enthalten.'],
    ['NAME_RESERVED', 'Dieser Name ist reserviert. Bitte wählen Sie einen anderen Namen.'],
  ])('übersetzt den API-Feldfehler %s mit Eingabeerhalt', async (code, message) => {
    vi.mocked(createProfile).mockRejectedValue(new ApiError(422, 'VALIDATION_FAILED', [{ field: 'name', code }], 'req-profile'));
    renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    expect(document.title).toBe('Prüfprofil anlegen – Ähre & Co – CheckIt');
    await userEvent.type(input, 'Ungültiger Name');
    await userEvent.click(screen.getByRole('button', { name: 'Prüfprofil anlegen' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveValue('Ungültiger Name');
    expect(input).toHaveFocus();
  });

  it('zeigt 409 NAME_TAKEN am Feld und fokussiert bei 503 die Aktion', async () => {
    vi.mocked(createProfile).mockRejectedValueOnce(new ApiError(409, 'PROFILE_ALREADY_EXISTS', [{ field: 'name', code: 'NAME_TAKEN' }], 'req-409'))
      .mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE', [], 'req-503'));
    renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'Standard');
    await userEvent.click(screen.getByRole('button', { name: 'Prüfprofil anlegen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveValue('Standard');
    expect(input).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Prüfprofil anlegen' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Prüfprofil anlegen' })).toHaveFocus();
  });

  it('verhindert Doppelklick und kehrt mit newlyCreated zurück', async () => {
    let resolve!: (value: { name: string; version: number }) => void;
    vi.mocked(createProfile).mockReturnValue(new Promise((done) => { resolve = done; }));
    const { router } = renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'Ähre & Co Profil');
    const submit = screen.getByRole('button', { name: 'Prüfprofil anlegen' });
    fireEvent.click(submit); fireEvent.click(submit);
    expect(createProfile).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ name: 'Ähre & Co Profil', version: 0 }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/my-clients/%C3%84hre%20%26%20Co/profiles'));
    expect(router.state.location.state).toEqual({ newlyCreated: 'Ähre & Co Profil' });
  });

  it('fragt vor dem Verwerfen nach und fokussiert die sichere Aktion', async () => {
    renderPage();
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.type(input, 'Neues Profil');
    await userEvent.click(screen.getByRole('link', { name: 'Abbrechen' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Eingaben verwerfen?');
    expect(dialog).toHaveTextContent('Die Angaben für das neue Prüfprofil gehen verloren.');
    expect(screen.getByRole('button', { name: 'Weiter bearbeiten' })).toHaveFocus();
    fireEvent(dialog, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Abbrechen' })).toHaveFocus());
    expect(input).toHaveValue('Neues Profil');
  });
});

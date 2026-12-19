import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import type { AssociateAssignmentBackend } from './useAssociateAssignmentData';
import type { AssociateList } from '../../api/assignments';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { AssociatesPage } from './AssociatesPage';

const emptyList = (name = 'Ähre & Co'): AssociateList => ({ client: { name }, associates: [] });
const candidateUsers = { users: [{ username: 'berta' }, { username: 'anna' }] };

function renderPage(dataBackend: AssociateAssignmentBackend, client = 'Ähre & Co') {
  const router = createMemoryRouter([{ path: '/clients/:client/associates', element: <AssociatesPage deps={{ backend: dataBackend }} /> }], {
    initialEntries: [`/clients/${encodeURIComponent(client)}/associates`],
  });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

function backend(overrides: Partial<AssociateAssignmentBackend> = {}): AssociateAssignmentBackend {
  return {
    list: vi.fn().mockResolvedValue(emptyList()),
    candidates: vi.fn().mockResolvedValue(candidateUsers),
    assign: vi.fn().mockResolvedValue({ username: 'anna' }),
    ...overrides,
  };
}

async function selectUser(username = 'anna') {
  const input = await screen.findByRole('combobox', { name: 'Benutzer' });
  await userEvent.type(input, username);
  await userEvent.keyboard('{ArrowDown}{Enter}');
  expect(input).toHaveValue(username);
  return input;
}

describe('AssociatesPage', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('zeigt Fokus, Titel, Leerzustand, Hilfetext und Auswahl ohne Kennungen', async () => {
    const data = backend();
    const { container } = renderPage(data);
    const heading = await screen.findByRole('heading', { name: 'Zugehörige von Ähre & Co' });
    await waitFor(() => expect(heading).toHaveFocus());
    expectBackLinkBeforeHeading('Zur Mandantenliste', 'Zugehörige von Ähre & Co');
    expect(document.title).toBe('Zugehörige von Ähre & Co – CheckIt');
    expect(screen.getByText('0 Zugehörige')).toBeInTheDocument();
    expect(screen.getByText('Diesem Mandanten sind noch keine Zugehörigen zugeordnet.')).toBeInTheDocument();
    expect(screen.getByText('Wählen Sie oben einen Benutzer aus, um ihn als Zugehörigen zuzuordnen.')).toBeInTheDocument();
    expect(screen.getByText('Manager gehören automatisch zum Mandanten.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zugehörigen zuordnen' })).toBeEnabled();
    expect(container.textContent).not.toMatch(/security_admin|role|reader|leserolle|[0-9a-f]{8}-[0-9a-f]{4}/i);
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt deutsch sortierte Anmeldenamen und Zahlbezug in Einzahl und Mehrzahl', async () => {
    const list = { client: { name: 'Ähre & Co' }, associates: [{ username: 'Zora' }, { username: 'anna' }] };
    const { unmount } = renderPage(backend({ list: vi.fn().mockResolvedValue(list) }));
    expect(await screen.findByText('2 Zugehörige')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.querySelector('.entity-row__name')?.textContent)).toEqual(['anna', 'Zora']);
    unmount();
    renderPage(backend({ list: vi.fn().mockResolvedValue({ client: { name: 'Ähre & Co' }, associates: [{ username: 'anna' }] }) }));
    expect(await screen.findByText('1 Zugehöriger')).toBeInTheDocument();
  });

  it('ordnet zu, kennzeichnet die Zeile assistiv und visuell, leert das Feld und behält Fokus und Formularposition', async () => {
    let names: string[] = [];
    const list = vi.fn().mockImplementation(async () => ({ client: { name: 'Ähre & Co' }, associates: names.map((username) => ({ username })) }));
    const assign = vi.fn().mockImplementation(async (_client, username: string) => { names = [...names, username]; return { username }; });
    const data = backend({ list, assign });
    renderPage(data);
    const input = await selectUser();
    const form = input.closest('form')!;
    const initialIndex = Array.from(form.parentElement!.children).indexOf(form);
    await userEvent.click(screen.getByRole('button', { name: 'Zugehörigen zuordnen' }));
    const marker = await screen.findByText('Neu zugeordnet');
    const row = marker.closest('li')!;
    expect(row.querySelector('.entity-row__name')).toHaveTextContent('anna');
    expect(marker).toBeInTheDocument();
    expect(screen.getByText('anna wurde neu zugeordnet.')).toBeInTheDocument();
    await waitFor(() => expect(input).toHaveValue(''));
    await waitFor(() => expect(input).toHaveFocus());
    expect(form.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(Array.from(form.parentElement!.children).indexOf(form)).toBe(initialIndex);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await runAxe(document.body)).toEqual([]);
    await userEvent.type(input, 'b');
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(screen.queryByText('Neu zugeordnet')).not.toBeInTheDocument();
  });

  it('zeigt Pflichtfehler am Auswahlfeld, setzt Fokus dorthin und sendet nichts', async () => {
    const assign = vi.fn();
    renderPage(backend({ assign }));
    const input = await screen.findByRole('combobox', { name: 'Benutzer' });
    await userEvent.click(screen.getByRole('button', { name: 'Zugehörigen zuordnen' }));
    expect(await screen.findByText('Wählen Sie einen Benutzer aus.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', expect.stringContaining('error'));
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([
    [422, 'USERNAME_REQUIRED', 'Wählen Sie einen Benutzer aus.'],
    [409, 'ADMINISTRATOR_CANNOT_ASSOCIATE', 'anna ist Administrator und kann nicht Zugehöriger eines Mandanten sein.'],
    [409, 'ASSOCIATE_VIA_MANAGER', 'anna ist Manager dieses Mandanten und gehört deshalb bereits dazu.'],
    [409, 'ASSIGNMENT_ALREADY_EXISTS', 'anna ist bereits Zugehöriger dieses Mandanten.'],
  ])('zeigt %s %s als verständlichen Feldfehler und hält die Auswahl', async (status, code, message) => {
    const assign = vi.fn().mockRejectedValue(new ApiError(status,
      code === 'USERNAME_REQUIRED' ? 'VALIDATION_FAILED' : code, [{ field: 'username', code }]));
    const { list } = backend();
    renderPage(backend({ list, assign }));
    const input = await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Zugehörigen zuordnen' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveValue('anna');
    if (['ASSOCIATE_VIA_MANAGER', 'ASSIGNMENT_ALREADY_EXISTS'].includes(code)) {
      await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
    }
  });

  it('verhindert eine doppelte Anfrage bei Doppelklick', async () => {
    let resolveAssignment!: (value: { username: string }) => void;
    const assign = vi.fn().mockReturnValue(new Promise<{ username: string }>((resolve) => { resolveAssignment = resolve; }));
    const list = vi.fn().mockResolvedValueOnce(emptyList()).mockResolvedValue({ client: { name: 'Ähre & Co' }, associates: [{ username: 'anna' }] });
    const data = backend({ assign, list });
    renderPage(data);
    await selectUser();
    const button = screen.getByRole('button', { name: 'Zugehörigen zuordnen' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(assign).toHaveBeenCalledTimes(1);
    await act(async () => { resolveAssignment({ username: 'anna' }); });
    expect(await screen.findByText('Neu zugeordnet')).toBeInTheDocument();
  });

  it('zeigt Fehler beim Laden von Liste oder Auswahl mit Erneut versuchen', async () => {
    const list = vi.fn().mockRejectedValueOnce(new Error('private')).mockResolvedValue(emptyList());
    const listView = renderPage(backend({ list }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('0 Zugehörige')).toBeInTheDocument();
    listView.unmount();

    const candidates = vi.fn().mockRejectedValueOnce(new Error('private')).mockResolvedValue(candidateUsers);
    const candidateView = renderPage(backend({ candidates }));
    const input = await screen.findByRole('combobox', { name: 'Benutzer' });
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen. Versuchen Sie es später erneut.');
    await userEvent.click(screen.getByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('0 Zugehörige')).toBeInTheDocument();
    expect(input).toBeEnabled();
    candidateView.unmount();
  });

  it('ordnet den realen Top-Level-Code USERNAME_UNKNOWN am Feld zu', async () => {
    const list = vi.fn().mockResolvedValue(emptyList());
    const assign = vi.fn().mockRejectedValue(new ApiError(422, 'USERNAME_UNKNOWN'));
    renderPage(backend({ list, assign }));
    const input = await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Zugehörigen zuordnen' }));
    expect(await screen.findByText('Dieser Benutzer existiert nicht mehr.')).toBeInTheDocument();
    expect(input).toHaveFocus();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(list).toHaveBeenCalledTimes(2));
  });

  it('zeigt bei fehlendem Mandanten den Rückweg zur Mandantenliste', async () => {
    const missing = () => Promise.reject(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage(backend({ list: missing }));
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Mandantenliste' })).toHaveAttribute('href', '/clients');
  });

  it('zeigt bei CLIENT_NOT_FOUND nach dem Zuordnen den Rückweg', async () => {
    const assign = vi.fn().mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage(backend({ assign }));
    await selectUser();
    await userEvent.click(screen.getByRole('button', { name: 'Zugehörigen zuordnen' }));
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Mandantenliste' })).toHaveAttribute('href', '/clients');
  });
});

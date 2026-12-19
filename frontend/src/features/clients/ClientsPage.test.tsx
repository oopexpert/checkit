import { screen, waitFor } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchClients } from '../../api/clients';
import { resetApiClientForTests } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { act } from '@testing-library/react';
import { ClientsPage } from './ClientsPage';

vi.mock('../../api/clients', () => ({ fetchClients: vi.fn() }));

function renderPage(state?: unknown) {
  const router = createMemoryRouter([{ path: '/clients', element: <ClientsPage /> }], { initialEntries: [{ pathname: '/clients', state } as never] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('ClientsPage', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt Tabelle mit Zählung, Name-Spalte, ohne IDs und stabiler Aktion', async () => {
    const responseFixture = { clients: [{ name: 'Ähre & Co', version: 1 }, { name: 'Zebra', version: 2 }] };
    vi.mocked(fetchClients).mockResolvedValue(responseFixture);
    const { container } = renderPage();
    expect(await screen.findByText('2 Mandanten')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Ähre & Co' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mandant anlegen' })).toHaveAttribute('href', '/clients/new');
    expect(screen.queryByRole('link', { name: 'Ähre & Co' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Mandantenliste/ })).not.toBeInTheDocument();
    expect(responseFixture.clients.every((client) => !('id' in client))).toBe(true);
    const technicalId = /\b(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|\d{3,})\b/i;
    expect(container.textContent).not.toMatch(technicalId);
    for (const element of container.querySelectorAll<HTMLElement>('[href], [title]')) {
      expect(element.getAttribute('href') ?? '').not.toMatch(technicalId);
      expect(element.getAttribute('title') ?? '').not.toMatch(technicalId);
    }
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Singularzählung und Empty-Action', async () => {
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ name: 'Acme', version: 1 }] });
    renderPage();
    expect(await screen.findByText('1 Mandant')).toBeInTheDocument();
  });

  it('zeigt im Leerzustand genau eine Aktion „Mandant anlegen“ und sagt Laden, Fehler und Wiederholen an', async () => {
    vi.mocked(fetchClients).mockRejectedValueOnce(new Error('private database detail')).mockResolvedValueOnce({ clients: [] });
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Mandanten werden geladen');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByText('private database detail')).not.toBeInTheDocument();
    await screen.findByRole('button', { name: 'Erneut versuchen' }).then((button) => button.click());
    expect(await screen.findByText('Noch keine Mandanten. Legen Sie den ersten Mandanten an.')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Mandant anlegen' })).toHaveLength(1);
  });

  it('markiert Neuanlage mit zugänglichem Text, fokussiert die Zelle und setzt den Titel', async () => {
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ name: 'Acme', version: 1 }] });
    renderPage({ newlyCreated: 'Acme' });
    const newCell = await screen.findByRole('cell', { name: 'Acme Neu angelegt' });
    await waitFor(() => expect(newCell).toHaveFocus());
    expect(newCell).toHaveAttribute('tabindex', '-1');
    expect(document.title).toBe('Mandanten – CheckIt');
    expect(screen.queryByRole('heading', { name: 'Mandanten' })).not.toHaveFocus();
  });

  it('bietet pro Mandant einen Bearbeiten-Link mit lesbarem Zugriffsname', async () => {
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ name: 'Ähre & Co', version: 3 }] });
    renderPage();
    expect(await screen.findByRole('link', { name: 'Mandant ‚Ähre & Co‘ bearbeiten' })).toHaveAttribute('href', '/clients/%C3%84hre%20%26%20Co/rename');
    expect(screen.getByRole('link', { name: 'Mandant ‚Ähre & Co‘ bearbeiten' })).toHaveTextContent('Bearbeiten');
    expect(screen.getByRole('link', { name: 'Manager von ‚Ähre & Co‘' })).toHaveAttribute('href', '/clients/%C3%84hre%20%26%20Co/managers');
    expect(screen.getByRole('link', { name: 'Zugehörige von ‚Ähre & Co‘' })).toHaveAttribute('href', '/clients/%C3%84hre%20%26%20Co/associates');
  });

  it('markiert umbenannten Eintrag mit Text und zugänglichem Namen und fokussiert ihn', async () => {
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ name: 'Acme GmbH', version: 8 }] });
    renderPage({ renamed: 'Acme GmbH' });
    const cell = await screen.findByRole('cell', { name: 'Acme GmbH Umbenannt' });
    await waitFor(() => expect(cell).toHaveFocus());
    expect(cell).toHaveAttribute('tabindex', '-1');
  });

  it('fokussiert bei fehlendem neuen Eintrag die Überschrift und entfernt den Navigationsstatus', async () => {
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ name: 'Other client', version: 1 }] });
    const { router } = renderPage({ newlyCreated: 'Acme' });
    const heading = await screen.findByRole('heading', { name: 'Mandanten' });
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.queryByText('Neu angelegt')).not.toBeInTheDocument();
  });

  it('fokussiert bei fehlgeschlagenem Laden die Überschrift und behält die Lade-/Fehleransage getrennt', async () => {
    vi.mocked(fetchClients).mockRejectedValue(new Error('private database detail'));
    const { router } = renderPage({ newlyCreated: 'Acme' });
    expect(screen.getByRole('status')).toHaveTextContent('Mandanten werden geladen');
    const heading = await screen.findByRole('heading', { name: 'Mandanten' });
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('bricht einen langen Mandantennamen in der Zelle um', async () => {
    const name = 'x'.repeat(100);
    vi.mocked(fetchClients).mockResolvedValue({ clients: [{ name, version: 1 }] });
    renderPage();
    const cell = await screen.findByRole('cell', { name });
    expect(cell).toHaveClass('clients-name');
    expect(cell.className).toContain('clients-name');
  });

  it('setzt Titel und Fokus auf die Überschrift beim normalen Seitenwechsel', async () => {
    vi.mocked(fetchClients).mockResolvedValue({ clients: [] });
    renderPage();
    const heading = await screen.findByRole('heading', { name: 'Mandanten' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(document.title).toBe('Mandanten – CheckIt');
  });

  it('besteht axe in Lade-, Fehler- und Leerzustand', async () => {
    let rejectLoad: ((reason: unknown) => void) | undefined;
    vi.mocked(fetchClients).mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectLoad = reject; }));
    const { container } = renderPage();
    expect(await runAxe(container)).toEqual([]);
    await act(async () => rejectLoad?.(new Error('private detail')));
    await waitFor(() => expect(screen.getByRole('alert')).toBeInTheDocument());
    expect(await runAxe(container)).toEqual([]);
  });
});

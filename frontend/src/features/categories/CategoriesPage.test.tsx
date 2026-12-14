import { act, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, resetApiClientForTests } from '../../api/client';
import { fetchCategories } from '../../api/categories';
import { fetchMyClient } from '../../api/myClients';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { CategoriesPage } from './CategoriesPage';

vi.mock('../../api/categories', () => ({ fetchCategories: vi.fn() }));
vi.mock('../../api/myClients', () => ({ fetchMyClient: vi.fn() }));

function renderPage(state?: unknown) {
  const router = createMemoryRouter([
    { path: '/my-clients/:client/categories', element: <CategoriesPage /> },
    { path: '/my-clients/:client', element: <h1>Mandantenübersicht</h1> },
    { path: '/my-clients', element: <h1>Meine Mandanten</h1> },
  ], { initialEntries: [{ pathname: '/my-clients/%C3%84hre%20%26%20Co/categories', state } as never] });
  return { router, ...renderWithI18n(<main><RouterProvider router={router} /></main>) };
}

describe('CategoriesPage', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt Laden, leeren Zustand, Aktion, Mandantenkontext und Bereich-Rückweg', async () => {
    let resolve!: (value: { client: { name: string }; categories: [] }) => void;
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockReturnValue(new Promise((done) => { resolve = done; }));
    const { container, unmount } = renderPage();
    expect(await screen.findByText('Kategorien werden geladen…')).toBeInTheDocument();
    await act(async () => resolve({ client: { name: 'Ähre & Co' }, categories: [] }));
    const heading = await screen.findByRole('heading', { name: 'Kategorien' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByText('Noch keine Kategorien.', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('Legen Sie die erste Kategorie an.', { exact: false })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Kategorie anlegen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/categories/new');
    expect(screen.getByRole('link', { name: 'Zur Mandantenübersicht' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co');
    expectBackLinkBeforeHeading('Zur Mandantenübersicht', 'Kategorien');
    expect(document.title).toBe('Kategorien von Ähre & Co – CheckIt');
    expect(screen.queryByText('0 Kategorien')).not.toBeInTheDocument();
    expect(screen.getAllByRole('heading', { name: 'Kategorien' })).toHaveLength(1);
    expect(await runAxe(container)).toEqual([]);
    unmount();
  });

  it('zeigt Tabelle und Singular-/Pluralzählung ohne IDs und bricht lange Namen um', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Kanonischer Mandant', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockResolvedValue({ client: { name: 'Kanonischer Mandant' }, categories: [
      { name: 'Zebra', version: 1 }, { name: 'Ähre', version: 2 }, { name: 'x'.repeat(100), version: 3 },
    ] });
    const { container, unmount } = renderPage();
    expect(await screen.findByText('3 Kategorien')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ähre' })).toHaveAttribute('href', '/my-clients/Kanonischer%20Mandant/categories/%C3%84hre');
    expect(screen.getByRole('link', { name: 'Kategorie ‚Ähre‘ umbenennen' })).toHaveAttribute('href', '/my-clients/Kanonischer%20Mandant/categories/%C3%84hre/rename');
    expect(screen.getByRole('cell', { name: 'x'.repeat(100) })).toHaveClass('clients-name');
    expect(container.textContent).not.toMatch(/\b(?:id|version)\b/i);
    expect(await runAxe(container)).toEqual([]);
    unmount();
    vi.mocked(fetchCategories).mockResolvedValueOnce({ client: { name: 'Kanonischer Mandant' }, categories: [{ name: 'Einzeln', version: 1 }] });
    const single = renderPage();
    expect(await screen.findByText('1 Kategorie')).toBeInTheDocument();
    single.unmount();
  });

  it('markiert und fokussiert neu angelegte Kategorien; fokussiert h1 als Fallback und entfernt State', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockResolvedValue({ client: { name: 'Ähre & Co' }, categories: [{ name: 'Öl & Wasser', version: 1 }] });
    const { router, unmount } = renderPage({ newlyCreated: 'Öl & Wasser' });
    const cell = await screen.findByRole('cell', { name: 'Öl & Wasser Neu angelegt' });
    await waitFor(() => expect(cell).toHaveFocus());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(await waitFor(() => router.state.location.state)).toBeNull();
    unmount();

    vi.mocked(fetchCategories).mockResolvedValueOnce({ client: { name: 'Ähre & Co' }, categories: [{ name: 'Andere', version: 2 }] });
    const fallback = renderPage({ newlyCreated: 'Fehlt' });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Kategorien' })).toHaveFocus());
    expect(screen.queryByText('Neu angelegt')).not.toBeInTheDocument();
    fallback.unmount();
  });

  it('markiert umbenannte Kategorie mit Text und fokussiert den Eintrag', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockResolvedValue({ client: { name: 'Ähre & Co' }, categories: [{ name: 'BÜRO', version: 1 }] });
    const { router } = renderPage({ renamed: 'BÜRO' });
    const cell = await screen.findByRole('cell', { name: 'BÜRO Umbenannt' });
    await waitFor(() => expect(cell).toHaveFocus());
    expect(await waitFor(() => router.state.location.state)).toBeNull();
    // Regression (Rauchtest US-2.18): Nach dem Loeschen des Router-States darf die Beschriftung nicht auf 'Neu angelegt' zurueckfallen.
    expect(screen.getByRole('cell', { name: 'BÜRO Umbenannt' })).toBeInTheDocument();
    expect(screen.queryByText('Neu angelegt')).not.toBeInTheDocument();
  });

  it('zeigt Ladenfehler mit Wiederholen und 404-Rückweg', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE')).mockResolvedValueOnce({ client: { name: 'Ähre & Co' }, categories: [] });
    const first = renderPage();
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await screen.findByRole('button', { name: 'Erneut versuchen' }).then((button) => button.click());
    expect(await screen.findByText('Noch keine Kategorien.', { exact: false })).toBeInTheDocument();
    expect(fetchCategories).toHaveBeenCalledWith('Ähre & Co');
    first.unmount();

    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'MANAGER' });
    vi.mocked(fetchCategories).mockRejectedValue(new ApiError(404, 'CLIENT_NOT_FOUND'));
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
  });

  it('verweigert Prüfern die Seite bevor Kategorien geladen werden', async () => {
    vi.mocked(fetchMyClient).mockResolvedValue({ name: 'Ähre & Co', role: 'INSPECTOR' });
    renderPage();
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(fetchCategories).not.toHaveBeenCalled();
    expect(screen.queryByRole('link', { name: 'Kategorie anlegen' })).not.toBeInTheDocument();
  });
});

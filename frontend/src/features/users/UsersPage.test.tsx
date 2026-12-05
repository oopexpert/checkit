import { screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchUsers } from '../../api/users';
import { resetApiClientForTests } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { UsersPage } from './UsersPage';

vi.mock('../../api/users', () => ({ fetchUsers: vi.fn() }));
vi.mock('../../components/AppFrame', () => ({ AppFrame: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

function renderPage(state?: unknown) {
  const router = createMemoryRouter([{ path: '/users', element: <UsersPage /> }], { initialEntries: [{ pathname: '/users', state } as never] });
  return { router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('UsersPage', () => {
  afterEach(() => { vi.resetAllMocks(); resetApiClientForTests(); });

  it('zeigt Tabelle mit Zählung, Eigenmarkierung, Zusatzüberschrift ohne Wiederholung und stabilem Anlege-Link', async () => {
    vi.mocked(fetchUsers).mockResolvedValue({ users: [
      { username: 'admin', passwordChangeRequired: false, self: true },
      { username: 'anna', passwordChangeRequired: true, self: false },
    ] });
    renderPage();
    expect(await screen.findByText('2 Benutzer')).toBeInTheDocument();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Anmeldename' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'admin (Sie)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Benutzer' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /Benutzerliste/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Benutzer anlegen' })).toHaveAttribute('href', '/users/new');
    expect(screen.getByRole('link', { name: 'anna' })).toHaveAttribute('href', '/users/anna');
  });

  it('sagt Laden, Fehler und Leerzustand an und bietet erneuten Versuch', async () => {
    vi.mocked(fetchUsers).mockRejectedValueOnce(new Error('raw backend text')).mockResolvedValueOnce({ users: [] }).mockResolvedValue({ users: [] });
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Benutzer werden geladen');
    await screen.findByRole('alert');
    expect(screen.queryByText('raw backend text')).not.toBeInTheDocument();
    await screen.findByRole('button', { name: 'Erneut versuchen' }).then((button) => button.click());
    expect(await screen.findByText('Es sind noch keine Benutzer vorhanden.')).toBeInTheDocument();
  });

  it('markiert Neuanlage mit Text und fokussiert die Seitenüberschrift auch bei langem Anmeldenamen', async () => {
    const username = 'a'.repeat(200);
    vi.mocked(fetchUsers).mockResolvedValue({ users: [{ username, passwordChangeRequired: true, self: false }] });
    renderPage({ newlyCreated: username });
    expect(await screen.findByText('Neu angelegt')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Benutzer' })).toHaveFocus();
    expect(screen.getByText(username).closest('td')).toBeInTheDocument();
  });

  it('trennt den Statuszusatz im Zelltext und zugänglichen Zeilennamen vom Anmeldenamen', async () => {
    vi.mocked(fetchUsers).mockResolvedValue({ users: [{ username: 'anna', passwordChangeRequired: true, self: false }] });
    renderPage({ newlyCreated: 'anna' });
    await screen.findByText('Neu angelegt');
    expect(screen.getByRole('cell')).toHaveTextContent('anna Neu angelegt');
    expect(screen.getByRole('cell', { name: 'anna Neu angelegt' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'anna' })).toHaveAttribute('href', '/users/anna');
  });
});

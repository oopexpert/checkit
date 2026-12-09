import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { FakeProfileBackend } from '../../sandbox/fakeProfileBackend';
import { ProfileRename, type ProfileRenameDeps } from './ProfileRenamePage';

function renderRename(backend = profileBackend()) {
  const onRenamed = vi.fn(); const onCancel = vi.fn();
  const deps: ProfileRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard',
    load: (client, profile) => backend.get(client, profile), rename: (client, profile, name, version) => backend.rename(client, profile, name, version),
    onRenamed, onCancel, useLeaveGuard: () => ({ state: 'unblocked' }) };
  const router = createMemoryRouter([{ path: '*', element: <ProfileRename deps={deps} /> }], { initialEntries: ['/my-clients/Demo/profiles/Standard/rename'] });
  return { onRenamed, onCancel, backend, router, ...renderWithI18n(<RouterProvider router={router} />) };
}

function profileBackend() {
  const backend = new FakeProfileBackend(); backend.replace(['Standard']); return backend;
}

describe('ProfileRename', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('lädt vorbelegt und meldet den fokussierten Eintrag', async () => {
    const backend = new FakeProfileBackend(); backend.replace(['Standard']);
    const { onRenamed, container } = renderRename(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    expect(input).toHaveValue('Standard');
    await userEvent.clear(input); await userEvent.type(input, 'STANDARD');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith('STANDARD'));
    expect(await runAxe(container)).toEqual([]);
  });

  it('verhindert Doppelklick', async () => {
    const backend = new FakeProfileBackend(); backend.replace(['Standard']); backend.delayMs = 20;
    const rename = vi.fn((client: string, profile: string, name: string, version: number) => backend.rename(client, profile, name, version));
    const deps: ProfileRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard',
      load: (client, profile) => backend.get(client, profile), rename, onRenamed: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <ProfileRename deps={deps} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu');
    const button = screen.getByRole('button', { name: 'Umbenennen' });
    fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(rename).toHaveBeenCalledTimes(1));
  });

  it('kehrt bei unverändertem Namen ohne API-Aufruf zurück und behandelt 503 fokussiert', async () => {
    const backend = new FakeProfileBackend(); backend.replace(['Standard']);
    const rename = vi.fn();
    const onCancel = vi.fn();
    const deps: ProfileRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard',
      load: (client, profile) => backend.get(client, profile), rename, onRenamed: vi.fn(), onCancel };
    const router = createMemoryRouter([{ path: '*', element: <ProfileRename deps={deps} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(onCancel).toHaveBeenCalledOnce(); expect(rename).not.toHaveBeenCalled();

    document.body.innerHTML = '';
    const failing = new FakeProfileBackend(); failing.replace(['Standard']); failing.setFailures({ rename: 503 });
    const view = renderRename(failing);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Umbenennen' })).toHaveFocus();
    expect(input).toHaveValue('Neu');
    view.unmount();
  });

  it('zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus', async () => {
    const backend = new FakeProfileBackend(); backend.replace(['Standard', 'Küche']);
    const { backend: fake } = renderRename(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'KÜCHE');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveValue('KÜCHE'); expect(input).toHaveFocus();
    expect(await fake.get('Demo', 'Standard')).toEqual({ name: 'Standard', version: 0 });
  });

  it('zeigt Versionskonflikt und lädt den aktuellen Stand neu', async () => {
    const backend = new FakeProfileBackend(); backend.replace(['Standard']);
    const { onRenamed } = renderRename(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' });
    await userEvent.clear(input); await userEvent.type(input, 'Neu'); backend.changeBetweenRenameRequests();
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Zwischenzeitlich geändert, bitte neu laden.')).toBeInTheDocument();
    expect(input).toHaveValue('Neu');
    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    await waitFor(() => expect(input).toHaveValue('Standard'));
    expect(onRenamed).not.toHaveBeenCalled();
  });

  it('zeigt Prüfprofil-404 mit Rückweg', async () => {
    const missing: ProfileRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard',
      load: async () => { throw new ApiError(404, 'PROFILE_NOT_FOUND'); }, rename: vi.fn(), onRenamed: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <ProfileRename deps={missing} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByRole('heading', { name: 'Dieses Prüfprofil existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zur Prüfprofilliste' })).toHaveAttribute('href', '/my-clients/Demo/profiles');
  });
});

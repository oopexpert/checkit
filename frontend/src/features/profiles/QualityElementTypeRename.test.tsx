import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { FakeProfileBackend } from '../../sandbox/fakeProfileBackend';
import { QualityElementTypeRename, type QualityElementTypeRenameDeps } from './QualityElementTypeRenamePage';

function renderRename(backend = createBackend()) {
  const onRenamed = vi.fn(); const onCancel = vi.fn();
  const deps: QualityElementTypeRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard', qualityElementType: 'krümelfrei',
    load: (client, profile, type) => backend.getQualityType(client, profile, type),
    rename: (client, profile, type, name, version) => backend.renameQualityType(client, profile, type, name, version),
    onRenamed, onCancel, useLeaveGuard: () => ({ state: 'unblocked' }) };
  const router = createMemoryRouter([{ path: '*', element: <QualityElementTypeRename deps={deps} /> }], { initialEntries: ['/my-clients/Demo/profiles/Standard/quality-element-types/krümelfrei/rename'] });
  return { onRenamed, onCancel, backend, router, ...renderWithI18n(<RouterProvider router={router} />) };
}

function createBackend() { const backend = new FakeProfileBackend(); backend.replace(['Standard']); backend.replaceQualityTypes(['krümelfrei', 'sauber']); return backend; }

describe('QualityElementTypeRename', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('lädt vorbelegt, hat eine stabile h1 und meldet das Ergebnis zurück', async () => {
    const backend = createBackend();
    const { onRenamed, container } = renderRename(backend);
    const heading = await screen.findByRole('heading', { name: 'Qualitätsmerkmaltyp umbenennen' });
    const input = await screen.findByRole('textbox', { name: 'Name' });
    expect(container.querySelectorAll('h1')).toHaveLength(1);
    expect(input).toHaveValue('krümelfrei');
    await userEvent.clear(input); await userEvent.type(input, 'Krümelfrei');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    await waitFor(() => expect(onRenamed).toHaveBeenCalledWith('Krümelfrei'));
    expect(heading).toBeInTheDocument();
    expect(await runAxe(container)).toEqual([]);
  });

  it('verhindert Doppelklick', async () => {
    const backend = createBackend(); backend.delayMs = 20;
    const rename = vi.fn((client: string, profile: string, type: string, name: string, version: number) => backend.renameQualityType(client, profile, type, name, version));
    const deps: QualityElementTypeRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard', qualityElementType: 'krümelfrei',
      load: (client, profile, type) => backend.getQualityType(client, profile, type), rename, onRenamed: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <QualityElementTypeRename deps={deps} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    const input = await screen.findByRole('textbox', { name: 'Name' }); await userEvent.clear(input); await userEvent.type(input, 'neu');
    const button = screen.getByRole('button', { name: 'Umbenennen' }); fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(rename).toHaveBeenCalledTimes(1));
  });

  it('kehrt bei unverändertem Namen ohne API-Aufruf zurück und meldet 503 mit Fokus', async () => {
    const backend = createBackend(); const rename = vi.fn(); const onCancel = vi.fn();
    const deps: QualityElementTypeRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard', qualityElementType: 'krümelfrei',
      load: (client, profile, type) => backend.getQualityType(client, profile, type), rename, onRenamed: vi.fn(), onCancel };
    const router = createMemoryRouter([{ path: '*', element: <QualityElementTypeRename deps={deps} /> }], { initialEntries: ['/rename'] });
    renderWithI18n(<RouterProvider router={router} />);
    await screen.findByRole('textbox', { name: 'Name' }); await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(onCancel).toHaveBeenCalledOnce(); expect(rename).not.toHaveBeenCalled();

    const failing = createBackend(); failing.setQualityFailures({ rename: 503 });
    document.body.innerHTML = '';
    const failedView = renderRename(failing);
    const input = await screen.findByRole('textbox', { name: 'Name' }); await userEvent.clear(input); await userEvent.type(input, 'bleibt');
    const submit = screen.getByRole('button', { name: 'Umbenennen' }); await userEvent.click(submit);
    expect(await screen.findByRole('alert')).toBeInTheDocument(); expect(submit).toHaveFocus(); expect(input).toHaveValue('bleibt');
    failedView.unmount();
  });

  it('zeigt Duplikatfehler mit erhaltenem Wert und Eingabefokus', async () => {
    const { backend, container } = renderRename();
    const input = await screen.findByRole('textbox', { name: 'Name' }); await userEvent.clear(input); await userEvent.type(input, 'SAUBER');
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(input).toHaveValue('SAUBER'); expect(input).toHaveFocus();
    expect(await backend.getQualityType('Demo', 'Standard', 'krümelfrei')).toEqual({ name: 'krümelfrei', version: 0 });
    expect(await runAxe(container)).toEqual([]);
  });

  it('zeigt Versionskonflikt und lädt den aktuellen Stand neu', async () => {
    const backend = createBackend(); const { onRenamed } = renderRename(backend);
    const input = await screen.findByRole('textbox', { name: 'Name' }); await userEvent.clear(input); await userEvent.type(input, 'Neu'); backend.changeQualityTypeBetweenRenameRequests();
    await userEvent.click(screen.getByRole('button', { name: 'Umbenennen' }));
    expect(await screen.findByText('Zwischenzeitlich geändert, bitte neu laden.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('krümelfrei')); expect(onRenamed).not.toHaveBeenCalled();
  });

  it('zeigt Typ-404 mit Rückweg und einen Ladefehler mit stabiler Überschrift', async () => {
    const missing: QualityElementTypeRenameDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', profile: 'Standard', qualityElementType: 'krümelfrei',
      load: async () => { throw new ApiError(404, 'QUALITY_ELEMENT_TYPE_NOT_FOUND'); }, rename: vi.fn(), onRenamed: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <QualityElementTypeRename deps={missing} /> }], { initialEntries: ['/rename'] });
    const { container } = renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByText('Dieser Qualitätsmerkmaltyp existiert nicht mehr.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Zurück zum Prüfprofil' })).toHaveAttribute('href', '/my-clients/Demo/profiles/Standard');
    expect(container.querySelectorAll('h1')).toHaveLength(1);
  });
});

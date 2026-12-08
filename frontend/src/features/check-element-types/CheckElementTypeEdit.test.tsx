import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth/AuthProvider';
import { resetApiClientForTests } from '../../api/client';
import { createI18n } from '../../i18n';
import { FakeCategoryBackend } from '../../sandbox/fakeCategoryBackend';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { I18nextProvider } from 'react-i18next';
import { createTestRouter } from '../../router';
import { CheckElementTypeEdit, type CheckElementTypeEditDeps } from './CheckElementTypeEditPage';

Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function(this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function(this: HTMLDialogElement) { this.removeAttribute('open'); } });

function renderEdit(backend = new FakeCategoryBackend(), scenario = 'standard-edit') {
  backend.replaceCheckElementTypes(scenario === 'duplicate-edit' ? ['Fenster', 'Küche'] : ['Fenster'], 'Stück');
  const deps: CheckElementTypeEditDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'manager', type: 'Fenster',
    loadType: (client, type) => backend.getCheckElementType(client, scenario === 'type-not-found' ? 'missing' : type),
    deleteType: (client, type) => backend.deleteCheckElementType(client, type),
    updateType: (client, type, value) => {
      if (scenario === 'duplicate-edit') return backend.updateCheckElementType(client, type, { ...value, name: 'Küche' });
      if (scenario === 'version-edit') backend.changeCheckElementTypeBetweenRequests(type);
      if (scenario === 'unit-too-long-edit') return backend.updateCheckElementType(client, type, { ...value, unit: 'x'.repeat(21) });
      return backend.updateCheckElementType(client, type, value);
    }, onUpdated: vi.fn(), onDeleted: vi.fn(), onGone: vi.fn(), onCancel: vi.fn(),
    useLeaveGuard: (dirty) => dirty ? { state: 'blocked', reset: vi.fn(), proceed: vi.fn() } : { state: 'unblocked' } };
  const router = createMemoryRouter([{ path: '*', element: <CheckElementTypeEdit deps={deps} /> }], { initialEntries: ['/my-clients/Demo/check-element-types/Fenster/edit'] });
  return { deps, router, ...renderWithI18n(<RouterProvider router={router} />) };
}

describe('CheckElementTypeEdit', () => {
  it('updates unit and name, clears the unit and navigates to the changed marker', async () => {
    const backend = new FakeCategoryBackend(); const view = renderEdit(backend);
    expect(await screen.findByLabelText('Einheit')).toHaveValue('Stück');
    fireEvent.change(screen.getByLabelText('Einheit'), { target: { value: 'm²' } });
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    await waitFor(() => expect(view.deps.onUpdated).toHaveBeenCalledWith('Fenster'));
    expect(await backend.getCheckElementType('Demo', 'Fenster')).toMatchObject({ unit: 'm²', version: 1 }); view.unmount();
  });
  it('keeps form values and focuses mapped field errors', async () => {
    const backend = new FakeCategoryBackend(); backend.replaceCheckElementTypes(['Fenster', 'Küche']); const view = renderEdit(backend, 'duplicate-edit');
    await screen.findByLabelText('Name'); fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Küche' } });
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    expect(await screen.findByText('Dieser Name ist bereits vergeben.')).toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('Küche'); await waitFor(() => expect(screen.getByLabelText('Name')).toHaveFocus()); view.unmount();
  });
  it('shows version conflict without discarding input and reloads current data', async () => {
    const view = renderEdit(new FakeCategoryBackend(), 'version-edit'); await screen.findByLabelText('Name');
    fireEvent.change(screen.getByLabelText('Einheit'), { target: { value: 'm²' } }); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    expect(await screen.findByText('Zwischenzeitlich geändert, bitte neu laden.')).toBeInTheDocument(); expect(screen.getByLabelText('Einheit')).toHaveValue('m²');
    fireEvent.click(screen.getByRole('button', { name: 'Neu laden' })); await waitFor(() => expect(screen.getByLabelText('Einheit')).toHaveValue('Stück')); view.unmount();
  });
  it('does not load for inspectors and reports removed types with list link', async () => {
    const loadType = vi.fn(); const deps: CheckElementTypeEditDeps = { client: 'Demo', canonicalClient: 'Demo', membership: 'forbidden', type: 'Fenster',
      loadType, updateType: vi.fn(), deleteType: vi.fn(), onUpdated: vi.fn(), onDeleted: vi.fn(), onGone: vi.fn(), onCancel: vi.fn() };
    const router = createMemoryRouter([{ path: '*', element: <CheckElementTypeEdit deps={deps} /> }]); renderWithI18n(<RouterProvider router={router} />);
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument(); expect(loadType).not.toHaveBeenCalled();
    const missing = renderEdit(new FakeCategoryBackend(), 'type-not-found');
    expect(await screen.findByText('Dieser Prüfmerkmaltyp existiert nicht mehr.')).toBeInTheDocument(); expect(screen.getByRole('link', { name: 'Zur Prüfmerkmaltypenliste' })).toBeInTheDocument();
    expect(await runAxe(missing.container)).toEqual([]); missing.unmount();
  });
});

afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

function renderConnectedEdit(fetchMock: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('fetch', fetchMock);
  const router = createTestRouter(['/my-clients/Acme/check-element-types/Fenster/edit']);
  const view = renderWithI18n(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>);
  return { router, ...view };
}

function connectedFetch(deleteResponse: () => Response) {
  let types = [{ name: 'Fenster', unit: 'Stück', version: 0 }];
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
    if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
    if (url.endsWith('/check-element-types/Fenster') && init?.method === 'DELETE') {
      const response = deleteResponse();
      if (response.status === 204) types = [];
      return response;
    }
    if (url.endsWith('/check-element-types/Fenster')) return new Response(JSON.stringify(types[0] ?? { status: 404, code: 'CHECK_ELEMENT_TYPE_NOT_FOUND' }), { status: types.length ? 200 : 404 });
    if (url === '/api/clients/Acme/check-element-types') return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: types }), { status: 200 });
    return new Response('', { status: 404 });
  });
}

describe('CheckElementTypeEdit deletion integration', () => {
  it('dialog nennt den Typ und löscht genau einmal trotz geänderter Felder; Navigation ersetzt ohne State und fokussiert die Listen-h1', async () => {
    const user = userEvent.setup(); const fetchMock = connectedFetch(() => new Response(null, { status: 204 }));
    const { router } = renderConnectedEdit(fetchMock);
    const nameField = await screen.findByLabelText('Name');
    await user.clear(nameField); await user.type(nameField, 'Geänderter Name');
    const trigger = await screen.findByRole('button', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen' });
    expect(trigger.closest('form')).toBeNull();
    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen?' })).toBeInTheDocument();
    expect(within(dialog).getByText('Der Prüfmerkmaltyp wird endgültig entfernt. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Prüfmerkmaltyp löschen' }));
    const heading = await screen.findByRole('heading', { name: 'Prüfmerkmaltypen' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(router.state.location.pathname).toBe('/my-clients/Acme/check-element-types');
    expect(router.state.location.state).toBeNull();
    expect(fetchMock.mock.calls.filter(([url, init]) => String(url).endsWith('/check-element-types/Fenster') && init?.method === 'DELETE')).toHaveLength(1);
    expect(fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/check-element-types/Fenster') && init?.method === 'DELETE')?.[1]).toMatchObject({ body: undefined });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    router.dispose();
  });

  it('Blockade nennt Kategorien, fokussiert Dialogaktion, lässt Wiederholung zu und löscht nach Auflösung', async () => {
    const user = userEvent.setup(); let blocked = true;
    const fetchMock = connectedFetch(() => blocked
      ? new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'CHECK_ELEMENT_TYPE_IN_USE', requestId: '12345678', references: [{ kind: 'CATEGORY', name: 'Küche' }, { kind: 'CATEGORY', name: 'Sanitär' }], total: 2 }), { status: 409 })
      : new Response(null, { status: 204 }));
    const { router } = renderConnectedEdit(fetchMock);
    const trigger = await screen.findByRole('button', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen' });
    await user.click(trigger); let dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfmerkmaltyp löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Betroffene Kategorien (2):');
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Küche', 'Sanitär']);
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Prüfmerkmaltyp löschen' })).toHaveFocus());
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await user.click(screen.getByRole('button', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    blocked = false;
    await user.click(within(dialog).getByRole('button', { name: 'Prüfmerkmaltyp löschen' }));
    const heading = await screen.findByRole('heading', { name: 'Prüfmerkmaltypen' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(2);
    router.dispose();
  });

  it('404 bleibt im Dialog mit Meldung offen', async () => {
    const user = userEvent.setup(); const fetchMock = connectedFetch(() => new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'CHECK_ELEMENT_TYPE_NOT_FOUND', requestId: '12345678' }), { status: 404 }));
    const { router } = renderConnectedEdit(fetchMock);
    await user.click(await screen.findByRole('button', { name: 'Prüfmerkmaltyp ‚Fenster‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Prüfmerkmaltyp löschen' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Dieser Prüfmerkmaltyp existiert nicht mehr.');
    expect(dialog).toHaveAttribute('open');
    router.dispose();
  });
});

import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { AuthProvider } from '../../auth/AuthProvider';
import { createI18n } from '../../i18n';
import { I18nextProvider } from 'react-i18next';
import { renderWithI18n } from '../../test/render';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { runAxe } from '../../test/axe';
import { createTestRouter } from '../../router';

const assignmentList = { client: { name: 'Ähre & Co' }, category: { name: 'Sanitär' }, checkElementTypes: [{ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 5, version: 0 }] };

function renderDetail(initialPath = '/my-clients/%C3%84hre%20%26%20Co/categories/Sanit%C3%A4r') {
  const router = createTestRouter([initialPath]);
  return { router, ...renderWithI18n(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>) };
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetApiClientForTests(); });

describe('CategoryDetailPage', () => {
  it('lädt mit Router-State, zeigt Kategorie und erreicht Umbenennen', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/%C3%84hre%20%26%20Co') return new Response(JSON.stringify({ name: 'Ähre & Co', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify(assignmentList), { status: 200 });
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Ähre & Co' }, checkElementTypes: [{ name: 'Sauberkeit', unit: 'Stück', version: 0 }] }), { status: 200 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    const { router } = renderDetail();
    const heading = await screen.findByRole('heading', { name: 'Kategorie ‚Sanitär‘' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(await screen.findByText('Gewichtung 5')).toBeInTheDocument();
    expect(document.title).toBe('Kategorie Sanitär – Ähre & Co – CheckIt');
    expect(fetch).toHaveBeenCalledWith('/api/clients/%C3%84hre%20%26%20Co/categories/Sanit%C3%A4r/check-element-types', expect.any(Object));
    expect(screen.getByRole('link', { name: 'Umbenennen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/categories/Sanit%C3%A4r/rename');
    router.dispose();
  });

  it('Prüfer und Administrator sehen Forbidden', async () => {
    for (const role of ['INSPECTOR', 'ADMINISTRATOR']) {
      const fetch = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'user', passwordChangeRequired: false, permissions: { manageUsers: role === 'ADMINISTRATOR', manageClients: role === 'ADMINISTRATOR', myClients: role === 'INSPECTOR' } } }), { status: 200 });
        if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role }), { status: 200 });
        return new Response(JSON.stringify({ status: 403, code: 'FORBIDDEN' }), { status: 403 });
      });
      vi.stubGlobal('fetch', fetch);
      const { router } = renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
      expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
      expect(fetch.mock.calls.some(([input]) => String(input).includes('/categories/Sanit%C3%A4r/check-element-types'))).toBe(false);
      router.dispose(); cleanup(); vi.unstubAllGlobals(); resetApiClientForTests();
    }
  });

  it('Kategorie nicht mehr vorhanden', async () => {
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.includes('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ status: 404, code: 'CATEGORY_NOT_FOUND' }), { status: 404 });
      return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
    });
    vi.stubGlobal('fetch', fetch);
    renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    const heading = await screen.findByRole('heading', { name: 'Diese Kategorie existiert nicht mehr.' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('link', { name: 'Zurück zu den Kategorien' })).toHaveAttribute('href', '/my-clients/Acme/categories');
    expectBackLinkBeforeHeading('Zurück zu den Kategorien', 'Diese Kategorie existiert nicht mehr.');
  });

  it('Rückweg fokussiert h1', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.includes('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      if (url.endsWith('/check-element-types')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [{ name: 'Sauberkeit', unit: 'Stück', version: 0 }] }), { status: 200 });
      if (url === '/api/clients/Acme/categories') return new Response(JSON.stringify({ client: { name: 'Acme' }, categories: [{ name: 'Sanitär', version: 0 }] }), { status: 200 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    const { router } = renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    await screen.findByRole('heading', { name: 'Kategorie ‚Sanitär‘' });
    await user.click(screen.getByRole('link', { name: 'Zurück zu den Kategorien' }));
    const heading = await screen.findByRole('heading', { name: 'Kategorien' });
    await waitFor(() => expect(heading).toHaveFocus());
    router.dispose();
  });

  it('verdrahtet Entfernen mit DELETE auf der Zuordnungsroute ohne Version', async () => {
    const user = userEvent.setup();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/check-element-types/Sauberkeit') && init?.method === 'DELETE') return new Response(null, { status: 204 });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) {
        return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      }
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    await user.click(await screen.findByRole('button', { name: 'Zuordnung von ‚Sauberkeit‘ entfernen' }));
    await user.click(screen.getByRole('button', { name: /^Zuordnung entfernen$/ }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Prüfmerkmaltypen (0)' })).toBeInTheDocument());
    expect(fetch.mock.calls.some(([input, init]) => String(input).endsWith('/categories/Sanit%C3%A4r/check-element-types/Sauberkeit')
      && init?.method === 'DELETE' && init.body === undefined)).toBe(true);
  });

  it('verdrahtet Ändern mit PUT auf die Zuordnungsroute mit Gewichtung, Ebene und Version und zeigt die Antwort', async () => {
    const user = userEvent.setup();
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/check-element-types/Sauberkeit') && init?.method === 'PUT') {
        return new Response(JSON.stringify({ name: 'Sauberkeit', unit: 'Stück', importance: 5, level: 2, version: 1 }), { status: 200 });
      }
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    expect(await screen.findByText('Ebene 5')).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Gewichtung und Ebene von ‚Sauberkeit‘ ändern' }));
    const level = within(screen.getByRole('listitem')).getByRole('spinbutton', { name: 'Ebene' });
    await user.clear(level); await user.type(level, '2');
    await user.click(screen.getByRole('button', { name: 'Gewichtung und Ebene speichern' }));
    expect(await screen.findByText('Ebene 2')).toBeInTheDocument();
    const put = fetch.mock.calls.find(([input, init]) => String(input).endsWith('/categories/Sanit%C3%A4r/check-element-types/Sauberkeit') && init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toEqual({ importance: 5, level: 2, version: 0 });
  });

  it('Löschdialog nennt Kategorie und Zuordnungen', async () => {
    const user = userEvent.setup();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    await user.click(await screen.findByRole('button', { name: 'Kategorie ‚Sanitär‘ löschen' }));
    let dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('heading', { name: 'Kategorie ‚Sanitär‘ löschen?' })).toBeInTheDocument();
    expect(within(dialog).getByText('Die Kategorie und die Zuordnung ihres 1 Prüfmerkmaltyps werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
  });

  it('Löschen navigiert ersetzend zur Liste ohne State und fokussiert die h1', async () => {
    const user = userEvent.setup();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    let categories = [{ name: 'Sanitär', version: 0 }];
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
      if (url === '/api/clients/Acme/categories/Sanit%C3%A4r' && init?.method === 'DELETE') { categories = []; return new Response(null, { status: 204 }); }
      if (url === '/api/clients/Acme/categories') return new Response(JSON.stringify({ client: { name: 'Acme' }, categories }), { status: 200 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    const { router } = renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    await user.click(await screen.findByRole('button', { name: 'Kategorie ‚Sanitär‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Die Kategorie und die Zuordnung ihres 1 Prüfmerkmaltyps werden endgültig entfernt. Die Prüfmerkmaltypen selbst bleiben erhalten. Das lässt sich nicht rückgängig machen.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Kategorie löschen' }));
    const heading = await screen.findByRole('heading', { name: 'Kategorien' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(router.state.location.pathname).toBe('/my-clients/Acme/categories');
    expect(router.state.location.state).toBeNull();
    expect(screen.queryByRole('link', { name: 'Sanitär' })).not.toBeInTheDocument();
    expect(fetch.mock.calls.filter(([input, init]) => String(input).includes('/categories/Sanit%C3%A4r') && init?.method === 'DELETE')).toHaveLength(1);
    expect(fetch.mock.calls.find(([input, init]) => String(input).includes('/categories/Sanit%C3%A4r') && init?.method === 'DELETE')?.[1]).toMatchObject({ body: undefined });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    router.dispose();
  });

  it('Blockade nennt Prüfobjekte und erlaubt Wiederholung', async () => {
    const user = userEvent.setup();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    let blocked = true;
    let deletes = 0;
    const conflict = { type: 'about:blank', status: 409, code: 'CATEGORY_IN_USE', requestId: '12345678', references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'UNIT_UNDER_TEST', name: 'Waschbecken' }], total: 2 };
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r') && init?.method === 'DELETE') {
        deletes++;
        if (blocked) return new Response(JSON.stringify(conflict), { status: 409 });
        return new Response(null, { status: 204 });
      }
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    await user.click(await screen.findByRole('button', { name: 'Kategorie ‚Sanitär‘ löschen' }));
    let dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Kategorie löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Betroffene Prüfobjekte (2):');
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['WC', 'Waschbecken']);
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Kategorie löschen' })).toHaveFocus());
    expect(await screen.findByText('Gewichtung 5')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await user.click(screen.getByRole('button', { name: 'Kategorie ‚Sanitär‘ löschen' }));
    dialog = screen.getByRole('dialog');
    expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
    blocked = false;
    await user.click(within(dialog).getByRole('button', { name: 'Kategorie löschen' }));
    await screen.findByRole('heading', { name: 'Kategorien' });
    expect(deletes).toBe(2);
  });

  it('gruppiert Prüfobjekt und Prüfprofil bei Kategorieblockade nach Referenzart', async () => {
    const user = userEvent.setup();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r') && init?.method === 'DELETE') return new Response(JSON.stringify({ type: 'about:blank', status: 409, code: 'CATEGORY_IN_USE', requestId: 'ref', references: [{ kind: 'UNIT_UNDER_TEST', name: 'WC' }, { kind: 'PROFILE', name: 'Standard' }], total: 2, totals: { UNIT_UNDER_TEST: 1, PROFILE: 1 } }), { status: 409 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    await user.click(await screen.findByRole('button', { name: 'Kategorie ‚Sanitär‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Kategorie löschen' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Betroffene Prüfobjekte (1):');
    expect(alert).toHaveTextContent('Betroffenes Prüfprofil (1):');
    expect(within(alert).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['WC', 'Standard']);
    expect(alert).toHaveTextContent('Entfernen Sie zuerst diese Qualitätsmerkmale in den Prüfprofilen.');
    expect(await runAxe(dialog)).toEqual([]);
  });

  it('404 im Löschdialog hält ihn offen und lädt beim Schließen neu', async () => {
    const user = userEvent.setup();
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });
    const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/session') return new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } }), { status: 200 });
      if (url === '/api/my/clients/Acme') return new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return new Response(JSON.stringify({ ...assignmentList, client: { name: 'Acme' } }), { status: 200 });
      if (url.endsWith('/check-element-types') && !url.includes('/categories/')) return new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 });
      if (url.endsWith('/categories/Sanit%C3%A4r') && init?.method === 'DELETE') return new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'CATEGORY_NOT_FOUND', requestId: '12345678' }), { status: 404 });
      return new Response('', { status: 404 });
    });
    vi.stubGlobal('fetch', fetch);
    renderDetail('/my-clients/Acme/categories/Sanit%C3%A4r');
    await user.click(await screen.findByRole('button', { name: 'Kategorie ‚Sanitär‘ löschen' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Kategorie löschen' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Diese Kategorie existiert nicht mehr.');
    expect(dialog).toHaveAttribute('open');
    await user.click(within(dialog).getByRole('button', { name: 'Abbrechen' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});

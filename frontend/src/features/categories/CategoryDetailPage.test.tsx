import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { AuthProvider } from '../../auth/AuthProvider';
import { createI18n } from '../../i18n';
import { I18nextProvider } from 'react-i18next';
import { renderWithI18n } from '../../test/render';
import { createTestRouter } from '../../router';

const assignmentList = { client: { name: 'Ähre & Co' }, category: { name: 'Sanitär' }, checkElementTypes: [{ name: 'Sauberkeit', unit: 'Stück', importance: 5, version: 0 }] };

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
});

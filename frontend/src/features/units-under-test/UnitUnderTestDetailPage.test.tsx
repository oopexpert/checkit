import { cleanup, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { AuthProvider } from '../../auth/AuthProvider';
import { I18nextProvider } from 'react-i18next';
import { createI18n } from '../../i18n';
import { createTestRouter } from '../../router';
import { renderWithI18n } from '../../test/render';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';

const session = { authenticated: true, sessionExpired: false, csrfToken: 'csrf', user: { username: 'manager', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: true } } };
const list = { client: { name: 'Ähre & Co' }, unitUnderTest: { name: 'WC', category: { name: 'Sanitär' } }, checkElements: [] };
function renderDetail(path = '/my-clients/%C3%84hre%20%26%20Co/units-under-test/WC', fetcher: typeof fetch) {
  vi.stubGlobal('fetch', fetcher);
  const router = createTestRouter([path]);
  return { router, ...renderWithI18n(<I18nextProvider i18n={createI18n({}, { language: 'de' })}><AuthProvider><RouterProvider router={router} /></AuthProvider></I18nextProvider>) };
}
function reply(value: unknown, status = 200) { return new Response(JSON.stringify(value), { status }); }

afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetApiClientForTests(); });
Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', ''); } });
Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open'); } });

describe('UnitUnderTestDetailPage', () => {
  it('lädt mit Router-State, zeigt Prüfobjekt und erreicht Umbenennen', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return reply(session);
      if (url === '/api/my/clients/%C3%84hre%20%26%20Co') return reply({ name: 'Ähre & Co', role: 'MANAGER' });
      if (url.endsWith('/units-under-test/WC/check-elements')) return reply(list);
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return reply({ client: { name: 'Ähre & Co' }, category: { name: 'Sanitär' }, checkElementTypes: [] });
      return reply({ status: 404, code: 'NOT_FOUND' }, 404);
    });
    const { router } = renderDetail(undefined, fetcher);
    const heading = await screen.findByRole('heading', { name: 'Prüfobjekt ‚WC‘' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(await screen.findByRole('link', { name: 'Sanitär' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/categories/Sanit%C3%A4r');
    expect(screen.getByRole('link', { name: 'Umbenennen' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/units-under-test/WC/rename');
    expect(await screen.findByRole('link', { name: 'Zurück zu den Prüfobjekten' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co/units-under-test');
    expectBackLinkBeforeHeading('Zurück zu den Prüfobjekten', 'Prüfobjekt ‚WC‘');
    expect(document.title).toBe('Prüfobjekt WC – Ähre & Co – CheckIt');
    const calls = fetcher.mock.calls.map(([url]) => String(url));
    const listIndex = calls.findIndex((url) => url.endsWith('/units-under-test/WC/check-elements'));
    const typesIndex = calls.findIndex((url) => url.endsWith('/categories/Sanit%C3%A4r/check-element-types'));
    expect(listIndex).toBeGreaterThan(-1); expect(typesIndex).toBeGreaterThan(listIndex);
    router.dispose();
  });

  it('Prüfer und Administrator sehen Forbidden', async () => {
    for (const role of ['INSPECTOR', 'ADMINISTRATOR']) {
      const fetcher = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/auth/session') return reply({ ...session, user: { ...session.user, permissions: { manageUsers: role === 'ADMINISTRATOR', manageClients: role === 'ADMINISTRATOR', myClients: role === 'INSPECTOR' } } });
        if (url === '/api/my/clients/Acme') return reply({ name: 'Acme', role });
        return reply({ status: 403, code: 'FORBIDDEN' }, 403);
      });
      const { router } = renderDetail('/my-clients/Acme/units-under-test/WC', fetcher);
      expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
      expect(fetcher.mock.calls.some(([input]) => String(input).includes('/check-elements'))).toBe(false);
      router.dispose(); cleanup(); vi.unstubAllGlobals(); resetApiClientForTests();
    }
  });

  it('Prüfobjekt nicht mehr vorhanden', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return reply(session);
      if (url === '/api/my/clients/Acme') return reply({ name: 'Acme', role: 'MANAGER' });
      if (url.endsWith('/check-elements')) return reply({ status: 404, code: 'UNIT_UNDER_TEST_NOT_FOUND' }, 404);
      return reply({}, 404);
    });
    renderDetail('/my-clients/Acme/units-under-test/WC', fetcher);
    const heading = await screen.findByRole('heading', { name: 'Dieses Prüfobjekt existiert nicht mehr.' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByRole('link', { name: 'Zur Prüfobjektliste' })).toHaveAttribute('href', '/my-clients/Acme/units-under-test');
  });

  it('Rückweg fokussiert h1', async () => {
    const user = userEvent.setup();
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return reply(session);
      if (url === '/api/my/clients/Acme') return reply({ name: 'Acme', role: 'MANAGER' });
      if (url.endsWith('/units-under-test/WC/check-elements')) return reply({ ...list, client: { name: 'Acme' } });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return reply({ client: { name: 'Acme' }, category: { name: 'Sanitär' }, checkElementTypes: [] });
      if (url === '/api/clients/Acme/units-under-test') return reply({ client: { name: 'Acme' }, unitsUnderTest: [] });
      return reply({}, 404);
    });
    const { router } = renderDetail('/my-clients/Acme/units-under-test/WC', fetcher);
    await screen.findByRole('heading', { name: 'Prüfobjekt ‚WC‘' });
    await user.click(screen.getByRole('link', { name: 'Zurück zu den Prüfobjekten' }));
    const heading = await screen.findByRole('heading', { name: 'Prüfobjekte' });
    await waitFor(() => expect(heading).toHaveFocus());
    router.dispose();
  });

  it('zeigt die Prüfmerkmalzahl im Löschdialog und lässt sie bei null weg', async () => {
    for (const [elements, expected] of [[[{ checkElementType: 'Sauberkeit', unit: 'Stück', defaultQuantity: 1, version: 0 }], 'Das Prüfobjekt und sein 1 Prüfmerkmal werden endgültig entfernt. Das lässt sich nicht rückgängig machen.'],
      [[], 'Das Prüfobjekt wird endgültig entfernt. Das lässt sich nicht rückgängig machen.']] as const) {
      const fetcher = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === '/api/auth/session') return reply(session);
        if (url === '/api/my/clients/Acme') return reply({ name: 'Acme', role: 'MANAGER' });
        if (url.endsWith('/check-elements')) return reply({ ...list, client: { name: 'Acme' }, checkElements: elements });
        if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return reply({ client: { name: 'Acme' }, category: { name: 'Sanitär' }, checkElementTypes: [] });
        return reply({}, 404);
      });
      renderDetail('/my-clients/Acme/units-under-test/WC', fetcher);
      await screen.findByRole('heading', { name: 'Prüfobjekt ‚WC‘' });
      await userEvent.setup().click(await screen.findByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
      expect(screen.getByRole('dialog')).toContainElement(screen.getByRole('heading', { name: 'Prüfobjekt ‚WC‘ löschen?' }));
      await waitFor(() => expect(screen.getByText(expected)).toBeInTheDocument());
      cleanup(); vi.unstubAllGlobals(); resetApiClientForTests();
    }
  });

  it('Löschen navigiert ersetzend zur Liste ohne State und fokussiert die h1', async () => {
    const fetcher = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === '/api/auth/session') return reply(session);
      if (url === '/api/my/clients/Acme') return reply({ name: 'Acme', role: 'MANAGER' });
      if (url.endsWith('/units-under-test/WC/check-elements')) return reply({ ...list, client: { name: 'Acme' }, checkElements: [] });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) return reply({ client: { name: 'Acme' }, category: { name: 'Sanitär' }, checkElementTypes: [] });
      if (url === '/api/clients/Acme/units-under-test/WC' && init?.method === 'DELETE') return new Response(null, { status: 204 });
      if (url === '/api/clients/Acme/units-under-test') return reply({ client: { name: 'Acme' }, unitsUnderTest: [] });
      return reply({}, 404);
    });
    const { router } = renderDetail('/my-clients/Acme/units-under-test/WC', fetcher);
    await screen.findByRole('heading', { name: 'Prüfobjekt ‚WC‘' });
    await screen.findByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' }));
    await user.click(screen.getByRole('button', { name: 'Prüfobjekt löschen' }));
    const heading = await screen.findByRole('heading', { name: 'Prüfobjekte' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(router.state.historyAction).toBe('REPLACE');
    expect(router.state.location.state).toBeNull();
    expect(fetcher.mock.calls.filter(([, init]) => init?.method === 'DELETE')).toHaveLength(1);
    expect(fetcher.mock.calls.find(([, init]) => init?.method === 'DELETE')?.[1]?.body).toBeUndefined();
    expect(await screen.findByText('Noch keine Prüfobjekte. Legen Sie das erste Prüfobjekt an.')).toBeInTheDocument();
    router.dispose();
  });

  it('zeichnet Aktionen unter dem Ladehinweis erst nach den Typen und verschiebt sie danach nicht mehr (Layout stabil)', async () => {
    let releaseTypes: () => void = () => undefined;
    const typesGate = new Promise<void>((resolve) => { releaseTypes = resolve; });
    const element = { checkElementType: 'Sauberkeit', unit: 'Stück', defaultQuantity: 3, version: 0 };
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === '/api/auth/session') return reply(session);
      if (url === '/api/my/clients/Acme') return reply({ name: 'Acme', role: 'MANAGER' });
      if (url.endsWith('/units-under-test/WC/check-elements')) return reply({ ...list, client: { name: 'Acme' }, checkElements: [element] });
      if (url.endsWith('/categories/Sanit%C3%A4r/check-element-types')) {
        await typesGate;
        return reply({ client: { name: 'Acme' }, category: { name: 'Sanitär' }, checkElementTypes: [{ name: 'Sauberkeit', unit: 'Stück', importance: 1, level: 5, version: 0 }, { name: 'Sicherheit', unit: 'm²', importance: 1, level: 5, version: 0 }] });
      }
      return reply({}, 404);
    });
    const { router } = renderDetail('/my-clients/Acme/units-under-test/WC', fetcher);
    const heading = await screen.findByRole('heading', { name: 'Prüfobjekt ‚WC‘' });
    await screen.findByRole('heading', { name: 'Prüfmerkmale (1)' });
    await waitFor(() => expect(fetcher.mock.calls.some(([url]) => String(url).endsWith('/check-element-types'))).toBe(true));
    // Typen fehlen noch: nur ein Ladehinweis, keine Aktion, die sich beim Eintreffen verschieben koennte.
    expect(screen.getByRole('status')).toHaveTextContent('Prüfmerkmaltypen werden geladen');
    expect(screen.queryByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Prüfmerkmal ‚Sauberkeit‘ entfernen' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(heading).toBeInTheDocument();

    releaseTypes();
    const remove = await screen.findByRole('button', { name: 'Prüfmerkmal ‚Sauberkeit‘ entfernen' });
    const del = await screen.findByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' });
    const combo = screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Prüfobjekt ‚WC‘' })).toBe(heading);
    // Ein weiterer Render (Eingabe) laesst dieselben Knoten stehen: nichts wird neu aufgebaut oder verschoben.
    await userEvent.setup().type(screen.getByLabelText('Standardmenge (optional)'), '2');
    expect(screen.getByRole('button', { name: 'Prüfmerkmal ‚Sauberkeit‘ entfernen' })).toBe(remove);
    expect(screen.getByRole('button', { name: 'Prüfobjekt ‚WC‘ löschen' })).toBe(del);
    expect(screen.getByRole('combobox', { name: 'Prüfmerkmaltyp' })).toBe(combo);
    router.dispose();
  });
});

import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider, type RouteObject } from 'react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from './api/client';
import { AuthProvider } from './auth/AuthProvider';
import { createI18n } from './i18n';
import { runAxe } from './test/axe';
import { provider } from './legal/provider';
import { createTestRouter, routes } from './router';

const sessionResponse = (authenticated: boolean, passwordChangeRequired = false, manageUsers = true, manageClients = true, myClients = false) => new Response(JSON.stringify({
  authenticated,
  sessionExpired: false,
  csrfToken: 'csrf',
  ...(authenticated ? { user: { username: 'admin', passwordChangeRequired, permissions: { manageUsers, manageClients, myClients } } } : {}),
}), { status: 200 });

function renderProductionRoutes(initialEntries: string[], authenticated = false, passwordChangeRequired = false, manageUsers = true, extraRoute?: RouteObject, manageClients = true, myClients = false, memberRole: 'MANAGER' | 'INSPECTOR' | 'ASSOCIATE' = 'MANAGER') {
  vi.stubGlobal('fetch', vi.fn().mockImplementation((url: string) => {
    if (url === '/api/auth/session') return Promise.resolve(sessionResponse(authenticated, passwordChangeRequired, manageUsers, manageClients, myClients));
    if (url === '/api/clients/Acme') return Promise.resolve(new Response(JSON.stringify({ name: 'Acme', version: 1 }), { status: 200 }));
    if (url === '/api/clients/Acme/managers') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, managers: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/associates') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, associates: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/associate-candidates') return Promise.resolve(new Response(JSON.stringify({ users: [] }), { status: 200 }));
    if (url === '/api/my/clients') return Promise.resolve(new Response(JSON.stringify({ clients: [] }), { status: 200 }));
    if (url === '/api/my/clients/Acme') return Promise.resolve(new Response(JSON.stringify({ name: 'Acme', role: memberRole }), { status: 200 }));
    if (url === '/api/clients/Acme/manager-candidates') return Promise.resolve(new Response(JSON.stringify({ users: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/inspectors') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, inspectors: [] }), { status: 200 }));
     if (url === '/api/clients/Acme/categories') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, categories: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/check-element-types') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, checkElementTypes: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/units-under-test') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, unitsUnderTest: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/profiles') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, profiles: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/checkable-profiles') return Promise.resolve(new Response(JSON.stringify({ profiles: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/profiles/Standard') return Promise.resolve(new Response(JSON.stringify({ name: 'Standard', version: 0 }), { status: 200 }));
    if (url === '/api/clients/Acme/profiles/Standard/quality-element-types') return Promise.resolve(new Response(JSON.stringify({ profile: { name: 'Standard' }, qualityElementTypes: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/categories') return Promise.resolve(new Response(JSON.stringify({ client: { name: 'Acme' }, categories: [] }), { status: 200 }));
    if (url === '/api/clients/Acme/inspector-candidates') return Promise.resolve(new Response(JSON.stringify({ users: [] }), { status: 200 }));
    if (url === '/api/users') return Promise.resolve(new Response(JSON.stringify({ users: [] }), { status: 200 }));
    if (url === '/api/policies') return Promise.resolve(new Response(JSON.stringify({ username: { minLength: 3, maxLength: 64, pattern: '.*' }, password: { minLength: 12, maxLength: 128 } }), { status: 200 }));
    return Promise.resolve(new Response('', { status: 404 }));
  }));
  const router = createTestRouter(initialEntries, extraRoute);
  const result = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}>
    <AuthProvider><RouterProvider router={router} /></AuthProvider>
  </I18nextProvider>);
  return { router, ...result };
}

describe('Produktive Routentabelle', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetApiClientForTests();
  });

  it('Layout-Routen: Aufbau der produktiven Tabelle', () => {
    const siteLayout = routes[0];
    const pageRoutes = siteLayout.children ?? [];
    const authenticatedLayout = pageRoutes.find((route) => route.children?.some((child) => child.index));
    expect(authenticatedLayout).toBeDefined();
    const children = authenticatedLayout?.children ?? [];
    expect(children.find((route) => route.index)?.path).toBeUndefined();
    expect(children.map((route) => route.path).filter(Boolean)).toEqual(['account']);
    const protectedLayouts = children.filter((route) => route.children);
    const usersLayout = protectedLayouts.find((route) => route.children?.some((child) => child.path === 'users'));
    const clientsLayout = protectedLayouts.find((route) => route.children?.some((child) => child.path === 'clients'));
    expect(usersLayout?.children?.map((route) => route.path)).toEqual(['users', 'users/new', 'users/:username']);
    expect(clientsLayout?.children?.map((route) => route.path)).toEqual(['clients', 'clients/new', 'clients/:client/rename', 'clients/:client/managers', 'clients/:client/associates']);
    const memberLayout = protectedLayouts.find((route) => route.children?.some((child) => child.path === 'my-clients'));
    expect(memberLayout?.children?.map((route) => route.path)).toEqual(['my-clients', 'my-clients/:client', 'my-clients/:client/inspectors', 'my-clients/:client/categories', 'my-clients/:client/categories/new', 'my-clients/:client/categories/:category', 'my-clients/:client/check-element-types', 'my-clients/:client/check-element-types/new', 'my-clients/:client/check-element-types/:type/edit', 'my-clients/:client/units-under-test', 'my-clients/:client/units-under-test/new', 'my-clients/:client/units-under-test/:unit', 'my-clients/:client/units-under-test/:unit/rename', 'my-clients/:client/categories/:category/rename', 'my-clients/:client/profiles', 'my-clients/:client/profiles/new', 'my-clients/:client/profiles/:profile/rename', 'my-clients/:client/profiles/:profile/quality-element-types/:qualityElementType/rename', 'my-clients/:client/profiles/:profile', 'my-clients/:client/checks', 'my-clients/:client/checks/new', 'my-clients/:client/checks/:check/summary', 'my-clients/:client/checks/:check', 'my-clients/:client/checks/:check/units/:unit/items/:item']);
    expect(pageRoutes.filter((route) => ['/password', '/login', '/status', '/impressum', '/forbidden', '*'].includes(route.path ?? '')).map((route) => route.path))
      .toEqual(['/password', '/login', '/status', '/impressum', '/forbidden', '*']);
    expect(siteLayout.children?.some((route) => route.path === '/impressum')).toBe(true);
  });

  it.each(['/', '/account', '/users', '/users/new', '/users/anna', '/clients', '/clients/new'])('leitet %s anonym mit Rueckkehrziel um', async (path) => {
    const { router } = renderProductionRoutes([path]);
    await screen.findByRole('heading', { name: 'Anmelden' });
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({ from: path });
    await waitFor(() => expect(document.title).toBe('Anmelden – CheckIt'));
  });

  it.each(['/', '/account', '/users', '/users/new', '/users/anna'])('leitet %s bei ausstehendem Passwortwechsel nach /password um', async (path) => {
    const { router } = renderProductionRoutes([path], true, true);
    await screen.findByRole('heading', { name: 'Neues Passwort festlegen' });
    expect(router.state.location.pathname).toBe('/password');
    await waitFor(() => expect(document.title).toBe('Neues Passwort festlegen – CheckIt'));
  });

  it.each(['/users', '/users/new', '/users/anna'])('zeigt fuer %s ohne manageUsers die Forbidden-Seite an derselben Adresse', async (path) => {
    const { router } = renderProductionRoutes([path], true, false, false);
    const heading = await screen.findByRole('heading', { name: 'Keine Berechtigung' });
    expect(router.state.location.pathname).toBe(path);
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it.each(['/clients', '/clients/new', '/clients/Acme/rename', '/clients/Acme/managers', '/clients/Acme/associates'])('zeigt fuer %s ohne manageClients die Forbidden-Seite an derselben Adresse', async (path) => {
    const { router } = renderProductionRoutes([path], true, false, true, undefined, false);
    const heading = await screen.findByRole('heading', { name: 'Keine Berechtigung' });
    expect(router.state.location.pathname).toBe(path);
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('schuetzt Meine Mandanten ohne myClients und bietet die Navigation nur mit diesem Recht', async () => {
    const forbidden = renderProductionRoutes(['/my-clients'], true, false, false, undefined, false, false);
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(forbidden.router.state.location.pathname).toBe('/my-clients');
    forbidden.unmount();

    renderProductionRoutes(['/my-clients'], true, false, false, undefined, false, true);
    expect(await screen.findByRole('heading', { name: 'Meine Mandanten' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('link', { name: 'Mandanten' })).not.toBeInTheDocument();
  });

  it('verweigert Administratoren ohne Mandantenrecht den direkten Prüfprofilaufruf', async () => {
    const { router } = renderProductionRoutes(['/my-clients/Acme/profiles/Standard'], true, false, true, undefined, true, false);
    expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients/Acme/profiles/Standard');
    expect(screen.queryByRole('link', { name: 'Prüfprofile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Prüfprofil anlegen' })).not.toBeInTheDocument();
  });

  it('verweigert Administratoren ohne Mandantenrecht den Direktaufruf von Prüfungen und Neue Prüfung', async () => {
    for (const path of ['/my-clients/Acme/checks', '/my-clients/Acme/checks/new']) {
      const { router, unmount } = renderProductionRoutes([path], true, false, true, undefined, true, false);
      expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
      expect(screen.queryByRole('link', { name: 'Neue Prüfung' })).not.toBeInTheDocument();
      unmount();
    }
  });

  it('lässt Mitglieder Prüfungen und Neue Prüfung erreichen', async () => {
    for (const [path, headingName, title] of [
      ['/my-clients/Acme/checks', 'Prüfungen', 'Prüfungen von Acme – CheckIt'],
      ['/my-clients/Acme/checks/new', 'Neue Prüfung', 'Neue Prüfung – Acme – CheckIt'],
    ]) {
      const { router, unmount } = renderProductionRoutes([path], true, false, false, undefined, false, true);
      expect(await screen.findByRole('heading', { name: headingName })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
      await waitFor(() => expect(document.title).toBe(title));
      unmount();
    }
  });

  it('Administrator sieht Mandanten, nicht Meine Mandanten', async () => {
    renderProductionRoutes(['/'], true, false, true, undefined, true, false);
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(screen.getByRole('link', { name: 'Mandanten' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Meine Mandanten' })).not.toBeInTheDocument();
  });

  it('Prüfer ohne Fachnavigation erhält kein leeres nav, aber den Logo-Link zur Startseite', async () => {
    renderProductionRoutes(['/account'], true, false, false, undefined, false, false);
    await screen.findByRole('heading', { name: 'Mein Konto' });
    expect(screen.queryByRole('navigation', { name: 'Hauptnavigation' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CheckIt – zur Startseite' })).toHaveAttribute('href', '/');
  });

  it('laesst Benutzer mit Recht die geschuetzten Seiten erreichen', async () => {
    for (const [path, headingName, title] of [
      ['/', 'Willkommen bei CheckIt', 'Start - CheckIt'],
      ['/account', 'Mein Konto', 'Mein Konto – CheckIt'],
      ['/users', 'Benutzer', 'Benutzer – CheckIt'],
      ['/users/new', 'Benutzer anlegen', 'Benutzer anlegen – CheckIt'],
      ['/users/anna', 'Benutzer', 'Benutzerdetail – CheckIt'],
      ['/clients', 'Mandanten', 'Mandanten – CheckIt'],
      ['/clients/new', 'Mandant anlegen', 'Mandant anlegen – CheckIt'],
      ['/clients/Acme/rename', 'Mandant bearbeiten', 'Mandant bearbeiten – CheckIt'],
      ['/clients/Acme/managers', 'Manager von Acme', 'Manager von Acme – CheckIt'],
      ['/clients/Acme/associates', 'Zugehörige von Acme', 'Zugehörige von Acme – CheckIt'],
    ]) {
      const { router } = renderProductionRoutes([path], true, false, true);
      await screen.findByRole('heading', { name: headingName });
      expect(router.state.location.pathname).toBe(path);
      await waitFor(() => expect(document.title).toBe(title));
      router.dispose();
      cleanup();
    }
  });

  it('lässt einen Manager den Prüferbereich erreichen', async () => {
    const { router } = renderProductionRoutes(['/my-clients/Acme/inspectors'], true, false, false, undefined, false, true);
    expect(await screen.findByRole('heading', { name: 'Prüfer von Acme' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients/Acme/inspectors');
  });

  it('schützt den Prüferbereich zusätzlich mit der Mandantenrolle Manager', async () => {
    const manager = renderProductionRoutes(['/my-clients/Acme/inspectors'], true, false, false, undefined, false, true);
    expect(await screen.findByRole('heading', { name: 'Prüfer von Acme' })).toBeInTheDocument();
    expect(await screen.findByText('0 Personen mit Prüfrecht')).toBeInTheDocument();
    manager.unmount();

  });

  it('Zugehöriger sieht Meine Mandanten ohne Bereichsnavigation und wird bei Bereichsadressen abgewiesen', async () => {
    const list = renderProductionRoutes(['/my-clients'], true, false, false, undefined, false, true, 'ASSOCIATE');
    expect(await list.findByRole('heading', { name: 'Meine Mandanten' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mandanten' })).not.toBeInTheDocument();
    list.unmount();

    const overview = renderProductionRoutes(['/my-clients/Acme'], true, false, false, undefined, false, true, 'ASSOCIATE');
    expect(await screen.findByRole('heading', { name: 'Acme' })).toBeInTheDocument();
    expect(screen.queryByText('Zugehöriger')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Für Zugehörige gibt es hier keine Bereiche.');
    expect(screen.queryByRole('navigation', { name: 'Mandantenbereiche' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Meine Mandanten' }).some((link) => link.getAttribute('href') === '/my-clients')).toBe(true);
    overview.unmount();

    for (const path of ['/my-clients/Acme/checks', '/my-clients/Acme/profiles/Standard']) {
      const { router } = renderProductionRoutes([path], true, false, false, undefined, false, true, 'ASSOCIATE');
      expect(await screen.findByRole('heading', { name: 'Keine Berechtigung' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
      expect(screen.queryByRole('link', { name: 'Prüfungen' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Prüfprofil anlegen' })).not.toBeInTheDocument();
      router.dispose();
      cleanup();
    }
  });

  it('lässt Manager Kategorienliste und Formular unter dem Mandantenlayout erreichen', async () => {
    for (const [path, headingName, title] of [
      ['/my-clients/Acme/categories', 'Kategorien', 'Kategorien von Acme – CheckIt'],
      ['/my-clients/Acme/categories/new', 'Kategorie anlegen', 'Kategorie anlegen – Acme – CheckIt'],
      ['/my-clients/Acme/categories/Sanitär', 'Kategorie ‚Sanitär‘', 'Kategorie Sanitär – Acme – CheckIt'],
      ['/my-clients/Acme/units-under-test', 'Prüfobjekte', 'Prüfobjekte von Acme – CheckIt'],
      ['/my-clients/Acme/units-under-test/new', 'Prüfobjekt anlegen', 'Prüfobjekt anlegen – Acme – CheckIt'],
      ['/my-clients/Acme/units-under-test/WC', 'Prüfobjekt ‚WC‘', 'Prüfobjekt WC – Acme – CheckIt'],
      ['/my-clients/Acme/profiles', 'Prüfprofile', 'Prüfprofile von Acme – CheckIt'],
      ['/my-clients/Acme/profiles/new', 'Prüfprofil anlegen', 'Prüfprofil anlegen – Acme – CheckIt'],
      ['/my-clients/Acme/profiles/Standard/rename', 'Prüfprofil umbenennen', 'Prüfprofil umbenennen – Acme – CheckIt'],
      ['/my-clients/Acme/profiles/Standard', 'Prüfprofil ‚Standard‘', 'Prüfprofil Standard – Acme – CheckIt'],
    ]) {
      const { router } = renderProductionRoutes([path], true, false, false, undefined, false, true);
      expect(await screen.findByRole('heading', { name: headingName }), path).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
      await waitFor(() => expect(document.title).toBe(title));
      router.dispose();
      cleanup();
    }
  });

  it('reserviert categories/new und units-under-test/new vor Detailrouten', async () => {
    const { router } = renderProductionRoutes(['/my-clients/Acme/categories/new'], true, false, false, undefined, false, true);
    expect(await screen.findByRole('heading', { name: 'Kategorie anlegen' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients/Acme/categories/new');
    router.dispose();
    const createUnit = renderProductionRoutes(['/my-clients/Acme/units-under-test/new'], true, false, false, undefined, false, true);
    expect(await screen.findByRole('heading', { name: 'Prüfobjekt anlegen' })).toBeInTheDocument();
    expect(createUnit.router.state.location.pathname).toBe('/my-clients/Acme/units-under-test/new');
  });

  it('reserviert profiles/new vor einer späteren Profildetailroute', async () => {
    const { router } = renderProductionRoutes(['/my-clients/Acme/profiles/new'], true, false, false, undefined, false, true);
    expect(await screen.findByRole('heading', { name: 'Prüfprofil anlegen' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients/Acme/profiles/new');
  });

  it('reserviert profiles/new vor der Detailroute', () => {
    const root = routes[0].children?.find((route) => route.children?.some((child) => child.index));
    const memberLayout = root?.children?.find((route) => route.children?.some((child) => child.path === 'my-clients'));
    const paths = memberLayout?.children?.map((route) => route.path) ?? [];
    expect(paths.indexOf('my-clients/:client/profiles/new')).toBeLessThan(paths.indexOf('my-clients/:client/profiles/:profile'));
  });

  it('Testroute unter der Benutzerverwaltung erbt Anmeldung, Passwortwechsel und Recht', async () => {
    const extraRoute: RouteObject = { path: 'users/inherited-test', element: <h1>Inherited test route</h1> };
    const anonymous = renderProductionRoutes(['/users/inherited-test'], false, false, false, extraRoute);
    await screen.findByRole('heading', { name: 'Anmelden' });
    expect(anonymous.router.state.location.state).toEqual({ from: '/users/inherited-test' });
    anonymous.unmount();

    const requiredChange = renderProductionRoutes(['/users/inherited-test'], true, true, true, extraRoute);
    await screen.findByRole('heading', { name: 'Neues Passwort festlegen' });
    expect(requiredChange.router.state.location.pathname).toBe('/password');
    requiredChange.unmount();

    const forbidden = renderProductionRoutes(['/users/inherited-test'], true, false, false, extraRoute);
    await screen.findByRole('heading', { name: 'Keine Berechtigung' });
    expect(forbidden.router.state.location.pathname).toBe('/users/inherited-test');
    forbidden.unmount();

    renderProductionRoutes(['/users/inherited-test'], true, false, true, extraRoute);
    expect(await screen.findByRole('heading', { name: 'Inherited test route' })).toBeInTheDocument();
  });

  it.each([
    ['Start', '/', 'Willkommen bei CheckIt'],
    ['Forbidden', '/users', 'Keine Berechtigung'],
    ['404', '/missing', 'Seite nicht gefunden'],
  ])('genau ein Rahmen, eine Hauptregion und eine h1 auf %s (axe)', async (_name, path, headingName) => {
    const { container } = renderProductionRoutes([path], true, false, path !== '/users');
    await screen.findByRole('heading', { name: headingName });
    if (path === '/missing') await waitFor(() => expect(document.title).toBe('Seite nicht gefunden – CheckIt'));
    const heading = screen.getByRole('heading', { name: headingName });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(await runAxe(container)).toEqual([]);
  });

  it('führt das Logo von /account auf / und fokussiert die neue h1', async () => {
    const user = userEvent.setup();
    const { router } = renderProductionRoutes(['/account'], true);
    await screen.findByRole('heading', { name: 'Mein Konto' });
    await user.click(screen.getByRole('link', { name: 'CheckIt – zur Startseite' }));
    const heading = await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(heading).toHaveFocus();
    expect(router.state.location.pathname).toBe('/');
    expect(screen.getByRole('link', { name: 'CheckIt – zur Startseite' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('banner')).toHaveLength(1);
    expect(screen.getAllByRole('main')).toHaveLength(1);
  });

  it.each([
    ['/login', false, false],
    ['/status', false, false],
    ['/password', true, true],
    ['/forbidden', true, false],
    ['/not-found', false, false],
    ['/impressum', false, false],
    ['/account', true, false],
  ])('zeigt auf %s genau einen Fussbereich mit einem Impressumslink', async (path, authenticated, passwordChangeRequired) => {
    renderProductionRoutes([path], authenticated, passwordChangeRequired);
    await screen.findByRole('contentinfo');
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getAllByRole('link', { name: 'Impressum' })).toHaveLength(1);
    expect(within(footer).getByRole('link', { name: 'Impressum' })).toHaveAttribute('href', '/impressum');
  });

  it('zeigt auch auf einer verweigerten geschuetzten Route genau einen Fussbereich', async () => {
    renderProductionRoutes(['/users'], true, false, false);
    await screen.findByRole('heading', { name: 'Keine Berechtigung' });
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    expect(within(screen.getByRole('contentinfo')).getAllByRole('link', { name: 'Impressum' })).toHaveLength(1);
  });


  it('stellt das öffentliche Impressum auch angemeldet im AppFrame dar', async () => {
    const user = userEvent.setup();
    const { router } = renderProductionRoutes(['/account'], true);
    await screen.findByRole('heading', { name: 'Mein Konto' });
    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Impressum' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Impressum' });
    expect(router.state.location.pathname).toBe('/impressum');
    expect(heading).toHaveFocus();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    await router.navigate(-1);
    expect(await screen.findByRole('heading', { name: 'Mein Konto' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/account');
  });

  it('erreicht das Impressum anonym über den Footer ohne Umleitung zur Anmeldung', async () => {
    const user = userEvent.setup();
    const { router } = renderProductionRoutes(['/login']);
    await screen.findByRole('heading', { name: 'Anmelden' });
    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Impressum' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Impressum' });
    expect(router.state.location.pathname).toBe('/impressum');
    expect(heading).toHaveFocus();
    expect(screen.getByText(provider.name)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: provider.email })).toHaveAttribute('href', `mailto:${provider.email}`);
    expect(screen.queryByRole('heading', { name: 'Anmelden' })).not.toBeInTheDocument();
  });

  it('stellt das Impressum anonym direkt bereit und bleibt auf /impressum', async () => {
    const { router } = renderProductionRoutes(['/impressum']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Impressum' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/impressum');
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Impressum' })).toHaveAttribute('aria-current', 'page');
  });

  it('fuehrt anonym vom Impressum mit "Zurück" wieder zur Anmeldung', async () => {
    const user = userEvent.setup();
    const { router } = renderProductionRoutes(['/login']);
    await screen.findByRole('heading', { name: 'Anmelden' });
    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Impressum' }));
    await screen.findByRole('heading', { level: 1, name: 'Impressum' });
    expect(screen.queryByRole('link', { name: 'Zur Startseite' })).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Zurück' }));
    expect(await screen.findByRole('heading', { name: 'Anmelden' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('fuehrt angemeldet vom Impressum mit "Zurück" auf die vorige Seite', async () => {
    const user = userEvent.setup();
    const { router } = renderProductionRoutes(['/account'], true);
    await screen.findByRole('heading', { name: 'Mein Konto' });
    await user.click(within(screen.getByRole('contentinfo')).getByRole('link', { name: 'Impressum' }));
    await screen.findByRole('heading', { level: 1, name: 'Impressum' });
    await user.click(screen.getByRole('link', { name: 'Zurück' }));
    expect(await screen.findByRole('heading', { name: 'Mein Konto' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/account');
  });

  it('bietet beim anonymen Direktaufruf "Zur Startseite" an und landet bei der Anmeldung', async () => {
    const user = userEvent.setup();
    const { router } = renderProductionRoutes(['/impressum']);
    await screen.findByRole('heading', { level: 1, name: 'Impressum' });
    expect(screen.queryByRole('link', { name: 'Zurück' })).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Zur Startseite' }));
    expect(await screen.findByRole('heading', { name: 'Anmelden' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('stellt ein angemeldetes Impressum direkt mit Kopfzeile und Footer bereit', async () => {
    renderProductionRoutes(['/impressum'], true);
    await screen.findByRole('heading', { level: 1, name: 'Impressum' });
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
  });

  it('rendert Seiten-ohne-Route im Seitenrahmen mit genau einem Footer', async () => {
    renderProductionRoutes(['/not-found']);
    await screen.findByRole('heading', { name: 'Seite nicht gefunden' });
    expect(screen.getAllByRole('contentinfo')).toHaveLength(1);
    expect(within(screen.getByRole('contentinfo')).getAllByRole('link', { name: 'Impressum' })).toHaveLength(1);
  });

  async function openAccountFromMyClients() {
    const user = userEvent.setup();
    const rendered = renderProductionRoutes(['/my-clients'], true, false, false, undefined, false, true);
    await screen.findByRole('heading', { name: 'Meine Mandanten' });
    await user.click(screen.getByRole('button', { name: /admin/ }));
    await user.click(screen.getByRole('link', { name: 'Mein Konto' }));
    await screen.findByRole('heading', { level: 1, name: 'Mein Konto' });
    return { user, ...rendered };
  }

  it('US-K1.1 AC1: fuehrt von Mein Konto mit "Zurück" auf die Seite, von der das Kontomenue geoeffnet wurde', async () => {
    const { user, router } = await openAccountFromMyClients();
    expect(router.state.location.pathname).toBe('/account');
    const link = screen.getByRole('link', { name: 'Zurück' });
    expect(link.compareDocumentPosition(screen.getByRole('heading', { level: 1, name: 'Mein Konto' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Zur Startseite' })).toBeNull();
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: 'Mein Konto' })).toHaveFocus());

    await user.click(link);

    expect(await screen.findByRole('heading', { level: 1, name: 'Meine Mandanten' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients');
  });

  it('US-K1.1 AC2: bietet beim Direktaufruf von /account "Zur Startseite" an und fuehrt zu /', async () => {
    const user = userEvent.setup();
    const { router, container } = renderProductionRoutes(['/account'], true);
    const heading = await screen.findByRole('heading', { level: 1, name: 'Mein Konto' });
    expect(screen.queryByRole('link', { name: 'Zurück' })).toBeNull();
    const link = screen.getByRole('link', { name: 'Zur Startseite' });
    expect(link).toHaveAttribute('href', '/');
    expect(link.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(heading).toHaveFocus());
    expect(await runAxe(container)).toEqual([]);

    await user.click(link);

    expect(await screen.findByRole('heading', { level: 1, name: 'Willkommen bei CheckIt' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
  });

  it('US-K1.1: ein Klick auf Mein Konto im Kontomenue auf /account aendert den Verlaufseintrag nicht (weiter "Zur Startseite")', async () => {
    const user = userEvent.setup();
    const { router } = renderProductionRoutes(['/account'], true);
    await screen.findByRole('heading', { level: 1, name: 'Mein Konto' });
    expect(router.state.location.key).toBe('default');
    await user.click(screen.getByRole('button', { name: /admin/ }));
    await user.click(screen.getByRole('link', { name: 'Mein Konto' }));

    expect(router.state.location.pathname).toBe('/account');
    expect(router.state.location.key).toBe('default');
    expect(screen.getByRole('link', { name: 'Zur Startseite' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: 'Zurück' })).toBeNull();
    expect(screen.getByRole('button', { name: /admin/ })).toHaveAttribute('aria-expanded', 'false');
  });

  it('US-K1.1: ein Klick auf Mein Konto von einer anderen Seite navigiert weiter normal (neuer Eintrag)', async () => {
    const { router } = await openAccountFromMyClients();
    expect(router.state.location.pathname).toBe('/account');
    expect(router.state.location.key).not.toBe('default');
    expect(router.state.historyAction).toBe('PUSH');
    expect(screen.getByRole('link', { name: 'Zurück' })).toBeInTheDocument();
  });

  it('US-K1.1 AC4: Sprachwechsel auf Mein Konto erzeugt keinen Verlaufseintrag, "Back" fuehrt weiter auf die Seite davor', async () => {
    const { user, router } = await openAccountFromMyClients();
    const before = router.state.historyAction;

    await user.click(screen.getByRole('radio', { name: 'English' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'My account' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/account');
    expect(router.state.historyAction).toBe(before);
    expect(screen.queryByRole('link', { name: 'Zurück' })).toBeNull();

    await user.click(screen.getByRole('link', { name: 'Back' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'My clients' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/my-clients');
  });
});

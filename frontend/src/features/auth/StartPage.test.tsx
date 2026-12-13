import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import type { RecentChange } from '../../api/myClients';
import { AuthProvider } from '../../auth/AuthProvider';
import { createI18n } from '../../i18n';
import { createTestRouter } from '../../router';
import { runAxe } from '../../test/axe';

const intro = 'CheckIt macht die Qualität Ihrer Reinigung prüfbar: Prüfschemata festlegen, Prüfungen durchführen, Ergebnisse auswerten.';
const authenticatedSession = (myClients = false) => new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf',
  user: { username: myClients ? 'anna' : 'admin', passwordChangeRequired: false, permissions: { manageUsers: !myClients, manageClients: !myClients, myClients } } }), { status: 200 });

function renderStartPage(myClients = false, responseItems: RecentChange[] = []) {
  const fetchMock = vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(input);
    if (url === '/api/auth/session') return Promise.resolve(authenticatedSession(myClients));
    if (url === '/api/my/recent-changes') return Promise.resolve(new Response(JSON.stringify({ items: responseItems }), { status: 200 }));
    if (url === '/api/my/clients') return Promise.resolve(new Response(JSON.stringify({ clients: [{ name: 'Klinik', role: 'MANAGER' }] }), { status: 200 }));
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
  const router = createTestRouter(['/']);
  const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}>
    <AuthProvider><RouterProvider router={router} /></AuthProvider>
  </I18nextProvider>);
  return { ...view, router, fetchMock };
}

describe('StartPage', () => {
  afterEach(() => { vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('zeigt Willkommensüberschrift, Satz und Grafik', async () => {
    renderStartPage();
    const heading = await screen.findByRole('heading', { name: 'Willkommen bei CheckIt', level: 1 });
    expect(await screen.findByText(intro)).toBeInTheDocument();
    expect(document.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
    await waitFor(() => expect(heading).toHaveFocus());
    await waitFor(() => expect(document.title).toBe('Start - CheckIt'));
    expect(screen.getByRole('link', { name: 'CheckIt – zur Startseite' })).toHaveAttribute('aria-current', 'page');
  });

  it('blendet die Grafik für Screenreader aus', async () => {
    renderStartPage();
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    const illustration = document.querySelector('svg');
    expect(illustration).toHaveAttribute('aria-hidden', 'true');
    expect(illustration).toHaveAttribute('focusable', 'false');
    expect(illustration?.querySelector('title')).toBeNull();
    expect(illustration?.textContent?.trim()).toBe('');
  });

  it('besteht axe ohne Barrierefreiheitsverstöße', async () => {
    const { container } = renderStartPage();
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    expect(await runAxe(container)).toEqual([]);
  });

  it('Administrator hat weder Abschnitt noch Recent-Changes-Abruf', async () => {
    const { fetchMock } = renderStartPage();
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.anything());
    expect(screen.queryByRole('heading', { name: 'Zuletzt bearbeitet' })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalledWith('/api/my/recent-changes', expect.anything());
  });

  it('Manager sieht Einträge unter dem Hero und der Fokus bleibt auf der h1', async () => {
    const items: RecentChange[] = [{ kind: 'CATEGORY', name: 'Sanitär', clientName: 'Klinik', updatedAt: '2026-12-08T13:40:12.345Z', updatedBy: 'anna' }];
    const { fetchMock } = renderStartPage(true, items);
    const h1 = await screen.findByRole('heading', { name: 'Willkommen bei CheckIt', level: 1 });
    const section = await screen.findByRole('region', { name: 'Zuletzt bearbeitet' });
    expect(h1.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(h1).toHaveFocus());
    expect(fetchMock).toHaveBeenCalledWith('/api/my/recent-changes', expect.anything());
  });

  it('Prüfer mit myClients und leerer Antwort sieht keinen Abschnitt', async () => {
    renderStartPage(true, []);
    await screen.findByRole('heading', { name: 'Willkommen bei CheckIt' });
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Zuletzt bearbeitet' })).not.toBeInTheDocument());
  });
});

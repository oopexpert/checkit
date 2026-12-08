import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetApiClientForTests } from '../../api/client';
import { AuthProvider } from '../../auth/AuthProvider';
import { createI18n } from '../../i18n';
import { createTestRouter } from '../../router';
import { runAxe } from '../../test/axe';

const intro = 'CheckIt macht die Qualität Ihrer Reinigung prüfbar: Prüfschemata festlegen, Prüfungen durchführen, Ergebnisse auswerten.';
const authenticatedSession = () => new Response(JSON.stringify({ authenticated: true, sessionExpired: false, csrfToken: 'csrf',
  user: { username: 'admin', passwordChangeRequired: false, permissions: { manageUsers: true, manageClients: true, myClients: false } } }), { status: 200 });

function renderStartPage() {
  vi.stubGlobal('fetch', vi.fn().mockImplementation(authenticatedSession));
  const router = createTestRouter(['/']);
  const view = render(<I18nextProvider i18n={createI18n({}, { language: 'de' })}>
    <AuthProvider><RouterProvider router={router} /></AuthProvider>
  </I18nextProvider>);
  return { ...view, router };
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
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('aria-current', 'page');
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
});

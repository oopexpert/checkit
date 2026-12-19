import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router';
import { resetApiClientForTests } from '../../api/client';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';
import { expectBackLinkBeforeHeading } from '../../test/expectBackLinkBeforeHeading';
import { ClientOverviewPage } from './ClientOverviewPage';
import { areasForRole, clientAreas } from './clientAreas';
function renderPage(name = 'Acme') {
  return renderWithI18n(<main><MemoryRouter initialEntries={[`/my-clients/${encodeURIComponent(name)}`]}><Routes>
    <Route path="/my-clients/:client" element={<ClientOverviewPage />} />
  </Routes></MemoryRouter></main>);
}

describe('ClientOverviewPage', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('zeigt den kanonischen Namen, Rolle, passenden Bereichshinweis und Rücklink', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ name: 'Ähre', role: 'MANAGER' }), { status: 200 })));
    renderPage('aehre');
    const heading = await screen.findByRole('heading', { name: 'Ähre' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.getByText('Manager').closest('p')).toHaveClass('client-overview-role');
    expect(screen.getByRole('link', { name: 'Prüfer' })).toHaveAttribute('href', '/my-clients/%C3%84hre/inspectors');
    expect(screen.getByRole('link', { name: 'Kategorien' })).toHaveAttribute('href', '/my-clients/%C3%84hre/categories');
    expect(screen.getByRole('link', { name: 'Prüfmerkmaltypen' })).toHaveAttribute('href', '/my-clients/%C3%84hre/check-element-types');
    expect(screen.getByRole('link', { name: 'Prüfobjekte' })).toHaveAttribute('href', '/my-clients/%C3%84hre/units-under-test');
    expect(screen.getByRole('link', { name: 'Prüfprofile' })).toHaveAttribute('href', '/my-clients/%C3%84hre/profiles');
    expect(screen.queryByRole('link', { name: 'Prüfprofile' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
    expectBackLinkBeforeHeading('Meine Mandanten', 'Ähre');
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('filtert Registryeinträge nach Rolle', () => {
    expect(areasForRole(clientAreas, 'MANAGER')).toEqual(clientAreas);
    expect(areasForRole(clientAreas, 'MANAGER').map(({ titleKey }) => titleKey)).toEqual(['checks.areaTitle', 'inspectors.areaTitle', 'categories.areaTitle', 'checkElementTypes.areaTitle', 'unitsUnderTest.areaTitle', 'profiles.areaTitle']);
    expect(areasForRole(clientAreas, 'INSPECTOR').map(({ titleKey }) => titleKey)).toEqual(['checks.areaTitle']);
    expect(areasForRole(clientAreas, 'INSPECTOR').some(({ titleKey }) => titleKey === 'profiles.areaTitle')).toBe(false);
    expect(areasForRole(clientAreas, 'ASSOCIATE')).toEqual([]);
  });

  it('zeigt Zugehörigen den Hinweis ohne Bereiche und den Rücklink', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ name: 'Acme', role: 'ASSOCIATE' }), { status: 200 })));
    renderPage();
    const heading = await screen.findByRole('heading', { name: 'Acme' });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(screen.queryByText('Zugehöriger')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Für Zugehörige gibt es hier keine Bereiche.');
    expect(screen.queryByRole('navigation', { name: 'Mandantenbereiche' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Prüfungen' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('zeigt dem Prüfer nur den Bereich Prüfungen und dem Manager zusätzlich die Verwaltung; bei 404 den Rückweg', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ name: 'Acme', role: 'INSPECTOR' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'Acme', role: 'MANAGER' }), { status: 200 }))
      .mockResolvedValue(new Response(JSON.stringify({ type: 'about:blank', status: 404, code: 'CLIENT_NOT_FOUND', requestId: 'req' }), { status: 404 })));
    const view = renderPage();
    expect(await screen.findByRole('link', { name: 'Prüfungen' })).toHaveAttribute('href', '/my-clients/Acme/checks');
    expect(screen.getByText('Prüfer').closest('p')).toHaveClass('client-overview-role');
    expect(screen.queryByText('Für Prüfer gibt es hier noch keine Bereiche.')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Prüfprofile' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Prüfer' })).not.toBeInTheDocument();
    view.unmount();
    renderPage();
    expect(await screen.findByRole('link', { name: 'Prüfungen' })).toHaveAttribute('href', '/my-clients/Acme/checks');
    expect(screen.getByRole('link', { name: 'Prüfprofile' })).toBeInTheDocument();
    cleanup();
    renderWithI18n(<main><MemoryRouter initialEntries={['/my-clients/Acme']}><Routes><Route path="/my-clients/:client" element={<ClientOverviewPage />} /></Routes></MemoryRouter></main>);
    expect(await screen.findByRole('heading', { name: 'Dieser Mandant existiert nicht mehr.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Meine Mandanten' })).toHaveAttribute('href', '/my-clients');
    expect(await runAxe(document.body)).toEqual([]);
  });
});

import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { resetApiClientForTests } from '../../api/client';
import { MyClientsPage } from './MyClientsPage';
import { renderWithI18n } from '../../test/render';
import { runAxe } from '../../test/axe';

const clients = [{ name: 'Ähre & Co', role: 'MANAGER' }, { name: 'Zweiter', role: 'INSPECTOR' }, { name: 'Dritter', role: 'ASSOCIATE' }];
function renderPage() { return renderWithI18n(<main><MemoryRouter><MyClientsPage /></MemoryRouter></main>); }

describe('MyClientsPage', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); resetApiClientForTests(); });

  it('zeigt Laden, Anzahl, Rollen als Text, keine IDs und ausschließlich Übersichtslinks mit h1-Fokus', async () => {
    let resolve!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((done) => { resolve = done; })));
    renderPage();
    expect(screen.getByRole('status')).toHaveTextContent('Mandanten werden geladen');
    await waitFor(() => expect(resolve).toBeDefined());
    resolve(new Response(JSON.stringify({ clients }), { status: 200 }));
    const heading = await screen.findByRole('heading', { name: 'Meine Mandanten' });
    expect(heading).toHaveFocus();
    expect(screen.getByText('3 Mandanten')).toBeInTheDocument();
    expect(screen.getByText('Manager')).toBeInTheDocument();
    expect(screen.getByText('Prüfer')).toBeInTheDocument();
    expect(screen.getByText('Zugehöriger')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ähre & Co' })).toHaveAttribute('href', '/my-clients/%C3%84hre%20%26%20Co');
    expect(screen.getAllByRole('link')).toHaveLength(3);
    expect(document.body.textContent).not.toMatch(/\b(id|uuid)\b/i);
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('pluralisiert einen Mandanten und zeigt den erklärenden Leerzustand', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ clients: [clients[0]] }), { status: 200 })));
    renderPage();
    expect(await screen.findByText('1 Mandant')).toBeInTheDocument();
    cleanup(); resetApiClientForTests();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ clients: [] }), { status: 200 })));
    renderPage();
    expect(await screen.findByText('Ihnen ist noch kein Mandant zugeordnet. Der Administrator ordnet Sie zu.')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(await runAxe(document.body)).toEqual([]);
  });

  it('zeigt einen sicheren Fehler und lädt nach Erneut versuchen erneut', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ type: 'about:blank', status: 503, code: 'SERVICE_UNAVAILABLE', requestId: 'req' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ clients }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Die Aktion ist fehlgeschlagen.');
    await userEvent.click(await screen.findByRole('button', { name: 'Erneut versuchen' }));
    expect(await screen.findByText('3 Mandanten')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

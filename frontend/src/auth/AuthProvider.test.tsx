import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthProvider';
import { resetApiClientForTests } from '../api/client';

function StateOutput() {
  const { state, refresh, authenticate } = useAuth();
  return <><output data-expired={state.status === 'anonymous' ? state.sessionExpired : false}>{state.status === 'authenticated' ? state.user.username : state.status}</output>
    <button onClick={() => void refresh()}>refresh</button>
    <button onClick={() => authenticate({ username: 'anna', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: false } })}>authenticate</button></>;
}

const response = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

describe('AuthProvider', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetApiClientForTests();
  });

  it('wechselt loading zu anonymous nach GET /api/auth/session', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ authenticated: false, sessionExpired: false, csrfToken: 'x' }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><StateOutput /></AuthProvider>);
    expect(screen.getByText('loading')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
    expect(screen.getByText('anonymous')).toHaveAttribute('data-expired', 'false');
    expect(fetchMock).toHaveBeenCalledWith('/api/auth/session', expect.objectContaining({ method: 'GET' }));
  });

  it('liefert authenticated user und refresh zieht den Sitzungszustand erneut', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ authenticated: true, sessionExpired: false, csrfToken: 'x', user: {
        username: 'security_admin', passwordChangeRequired: true, permissions: { manageUsers: false, manageClients: false, myClients: false },
      } }))
      .mockResolvedValueOnce(response({ authenticated: false, sessionExpired: true, csrfToken: 'y' }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><StateOutput /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('security_admin')).toBeInTheDocument());
    await act(async () => screen.getByRole('button', { name: 'refresh' }).click());
    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('laedt Session nach pageshow aus dem Back-Forward-Cache neu', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ authenticated: false, sessionExpired: false, csrfToken: 'x' }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><StateOutput /></AuthProvider>);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await act(async () => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it('zeigt einen Ablaufstatus nur, wenn zuvor eine Sitzung bestand', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ authenticated: true, sessionExpired: false, csrfToken: 'x', user: {
        username: 'admin', passwordChangeRequired: false, permissions: { manageUsers: false, manageClients: false, myClients: false },
      } }))
      .mockResolvedValueOnce(response({ authenticated: false, sessionExpired: true, csrfToken: 'y' }));
    vi.stubGlobal('fetch', fetchMock);
    render(<AuthProvider><StateOutput /></AuthProvider>);
    await waitFor(() => expect(screen.getByText('admin')).toBeInTheDocument());
    await act(async () => screen.getByRole('button', { name: 'refresh' }).click());
    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
    expect(screen.getByText('anonymous')).toHaveAttribute('data-expired', 'true');
  });

  it('meldet einen Wechsel zu authenticated für lokal wartende Eingaben', async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ authenticated: false, sessionExpired: false, csrfToken: 'x' }));
    vi.stubGlobal('fetch', fetchMock);
    const changed = vi.fn();
    window.addEventListener('checkit:session-changed', changed);
    try {
      render(<AuthProvider><StateOutput /></AuthProvider>);
      await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
      await act(async () => screen.getByRole('button', { name: 'authenticate' }).click());
      await waitFor(() => expect(changed).toHaveBeenCalledOnce());
    } finally { window.removeEventListener('checkit:session-changed', changed); }
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { getHealth, HEALTH_TIMEOUT_MS } from './health';
import { dbDownBody, htmlResponse, jsonResponse, okBody } from '../test/fakes';

function stubFetch(impl: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('getHealth', () => {
  afterEach(() => vi.useRealTimers());

  it('ruft die relative Adresse /api/health ohne Cache ab', async () => {
    const fetchMock = stubFetch(async () => jsonResponse(okBody));
    await getHealth();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/health');
    expect(init?.cache).toBe('no-store');
  });

  it('liefert reachable bei 200 mit gueltigem Koerper', async () => {
    stubFetch(async () => jsonResponse(okBody));
    await expect(getHealth()).resolves.toEqual({
      kind: 'reachable',
      overall: 'ok',
      backend: 'ok',
      database: 'ok',
    });
  });

  it('liefert reachable bei 503 mit gueltigem Koerper', async () => {
    stubFetch(async () => jsonResponse(dbDownBody, 503));
    await expect(getHealth()).resolves.toEqual({
      kind: 'reachable',
      overall: 'error',
      backend: 'ok',
      database: 'unreachable',
    });
  });

  it.each([
    ['Netzwerkfehler', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['502 mit HTML', async () => htmlResponse(502)],
    ['504 mit HTML', async () => htmlResponse(504)],
    ['200 mit HTML', async () => new Response('<html></html>', { status: 200 })],
    ['leere Antwort', async () => new Response('', { status: 200 })],
    ['500 mit gueltigem Koerper', async () => jsonResponse(okBody, 500)],
    ['unbekannter Statuswert', async () => jsonResponse({ status: 'degraded', components: okBody.components })],
    ['unbekannter Komponentenwert', async () => jsonResponse({ status: 'ok', components: { backend: 'ok', database: 'slow' } })],
    ['fehlende Komponenten', async () => jsonResponse({ status: 'ok' })],
    ['JSON null', async () => jsonResponse(null)],
  ])('liefert unreachable bei %s', async (_name, impl) => {
    stubFetch(impl);
    await expect(getHealth()).resolves.toEqual({ kind: 'unreachable' });
  });

  it('liefert unreachable nach Zeitueberschreitung', async () => {
    vi.useFakeTimers();
    stubFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const result = getHealth();
    await vi.advanceTimersByTimeAsync(HEALTH_TIMEOUT_MS);
    await expect(result).resolves.toEqual({ kind: 'unreachable' });
  });

  it('bricht den Abruf ab, wenn das uebergebene Signal ausloest', async () => {
    const controller = new AbortController();
    stubFetch(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
        }),
    );
    const result = getHealth(controller.signal);
    controller.abort();
    await expect(result).resolves.toEqual({ kind: 'unreachable' });
  });
});

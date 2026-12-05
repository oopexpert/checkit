export type ComponentState = 'ok' | 'unreachable';

export type HealthView =
  | {
      kind: 'reachable';
      overall: 'ok' | 'error';
      backend: ComponentState;
      database: ComponentState;
    }
  | { kind: 'unreachable' };

export const HEALTH_TIMEOUT_MS = 8000;

const unreachable: HealthView = { kind: 'unreachable' };

function isComponentState(value: unknown): value is ComponentState {
  return value === 'ok' || value === 'unreachable';
}

function parseBody(body: unknown): HealthView {
  if (typeof body !== 'object' || body === null) return unreachable;
  const { status, components } = body as { status?: unknown; components?: unknown };
  if (status !== 'ok' && status !== 'error') return unreachable;
  if (typeof components !== 'object' || components === null) return unreachable;
  const { backend, database } = components as { backend?: unknown; database?: unknown };
  if (!isComponentState(backend) || !isComponentState(database)) return unreachable;
  return { kind: 'reachable', overall: status, backend, database };
}

/**
 * Ruft den Systemstatus ab. Wirft nie: Netzwerkfehler, Zeitueberschreitung und jede Antwort,
 * die nicht dem Statusformat entspricht (z. B. 502/504 mit HTML), ergeben `{ kind: 'unreachable' }`.
 * Status 200 und 503 mit gueltigem Koerper ergeben `reachable`.
 */
export async function getHealth(signal?: AbortSignal): Promise<HealthView> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  const timer = setTimeout(abort, HEALTH_TIMEOUT_MS);

  try {
    const response = await fetch('/api/health', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    if (response.status !== 200 && response.status !== 503) return unreachable;
    return parseBody(await response.json());
  } catch {
    return unreachable;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

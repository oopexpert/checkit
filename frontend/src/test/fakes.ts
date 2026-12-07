/** Hilfen zum Ersetzen von `fetch` in Tests. */

export interface HealthBody {
  status: 'ok' | 'error';
  components: { backend: 'ok' | 'unreachable'; database: 'ok' | 'unreachable' };
}

export interface PermissionFake {
  manageUsers: boolean;
  manageClients: boolean;
  myClients: boolean;
}

export const noManagementPermissions: PermissionFake = { manageUsers: false, manageClients: false, myClients: false };

export const okBody: HealthBody = { status: 'ok', components: { backend: 'ok', database: 'ok' } };
export const dbDownBody: HealthBody = {
  status: 'error',
  components: { backend: 'ok', database: 'unreachable' },
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function htmlResponse(status: number): Response {
  return new Response('<html><body>Bad Gateway</body></html>', {
    status,
    headers: { 'Content-Type': 'text/html' },
  });
}

/** Ein Abruf, der erst auf Anforderung beantwortet wird. */
export function deferredFetch() {
  let resolve!: (response: Response) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<Response>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

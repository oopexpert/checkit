export interface ApiFieldError {
  field: string;
  code: string;
  params?: Record<string, string | number>;
}

export interface ApiReference { kind: string; name: string }
export interface ApiReferenceConflict { references: ApiReference[]; total: number; totals?: Record<string, number> }
export type ApiCounts = Record<string, number>;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fieldErrors: ApiFieldError[] = [],
    readonly requestId?: string,
    readonly conflict?: ApiReferenceConflict,
    readonly counts?: ApiCounts,
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

interface ProblemBody {
  status?: unknown;
  code?: unknown;
  fieldErrors?: unknown;
  requestId?: unknown;
  references?: unknown;
  total?: unknown;
  totals?: unknown;
  counts?: unknown;
}

let csrfToken: string | undefined;
const REQUEST_TIMEOUT_MS = 10_000;

function parseFieldErrors(value: unknown): ApiFieldError[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): ApiFieldError[] => {
    if (typeof item !== 'object' || item === null) return [];
    const field = 'field' in item ? item.field : undefined;
    const code = 'code' in item ? item.code : undefined;
    if (typeof field !== 'string' || typeof code !== 'string') return [];
    const params = 'params' in item && typeof item.params === 'object' && item.params !== null
      ? item.params as Record<string, string | number>
      : undefined;
    return [{ field, code, params }];
  });
}

function parseReferenceConflict(references: unknown, total: unknown, totals: unknown): ApiReferenceConflict | undefined {
  if (!Array.isArray(references)) return undefined;
  const parsed = references.flatMap((item): ApiReference[] => {
    if (typeof item !== 'object' || item === null || !('name' in item) || typeof item.name !== 'string') return [];
    return [{ kind: 'kind' in item && typeof item.kind === 'string' ? item.kind : '', name: item.name }];
  });
  const count = typeof total === 'number' && Number.isInteger(total) && total >= 0 ? total : parsed.length;
  const parsedTotals = parseCounts(totals);
  return { references: parsed, total: count, ...(parsedTotals ? { totals: parsedTotals } : {}) };
}

function parseCounts(value: unknown): ApiCounts | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const entries = Object.entries(value);
  if (entries.some(([, count]) => typeof count !== 'number' || !Number.isFinite(count) || !Number.isInteger(count) || count < 0)) return undefined;
  return Object.fromEntries(entries) as ApiCounts;
}

async function responseError(response: Response): Promise<ApiError> {
  try {
    const body = await response.json() as ProblemBody;
    return new ApiError(
      response.status,
      typeof body.code === 'string' ? body.code : 'INTERNAL_ERROR',
      parseFieldErrors(body.fieldErrors),
      typeof body.requestId === 'string' ? body.requestId : undefined,
      parseReferenceConflict(body.references, body.total, body.totals),
      parseCounts(body.counts),
    );
  } catch {
    return new ApiError(response.status, 'BACKEND_UNREACHABLE');
  }
}

async function send<T>(path: string, method: string, body?: unknown, allowCsrfBootstrap = true): Promise<T> {
  if (method !== 'GET' && !csrfToken && allowCsrfBootstrap) {
    await getSession();
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && csrfToken) headers['X-CSRF-Token'] = csrfToken;

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(0, 'BACKEND_UNREACHABLE');
  }

  if (!response.ok) {
    const error = await responseError(response);
    if (error.status === 401 && error.code === 'SESSION_EXPIRED') window.dispatchEvent(new CustomEvent('checkit:session-expired'));
    if (error.code === 'CSRF_INVALID' && allowCsrfBootstrap) {
      try {
        await getSession();
      } catch {
        // Keep the original problem: the form gives the user a safe retry action.
      }
    }
    throw error;
  }
  if (response.status === 204) return undefined as T;

  let result: T;
  try {
    result = await response.json() as T;
  } catch {
    throw new ApiError(response.status, 'BACKEND_UNREACHABLE');
  }
  if (typeof result === 'object' && result !== null && 'csrfToken' in result
    && typeof result.csrfToken === 'string') {
    csrfToken = result.csrfToken;
  }
  return result;
}

export function getJson<T>(path: string): Promise<T> {
  return send<T>(path, 'GET');
}

export function postJson<T>(path: string, body: unknown): Promise<T> {
  return send<T>(path, 'POST', body);
}

export function putJson<T>(path: string, body: unknown): Promise<T> {
  return send<T>(path, 'PUT', body);
}

export function deleteJson<T>(path: string): Promise<T> {
  return send<T>(path, 'DELETE');
}

export async function getSession<T>(): Promise<T> {
  const session = await send<T & { csrfToken?: string }>('/api/auth/session', 'GET', undefined, false);
  if (typeof session.csrfToken === 'string') csrfToken = session.csrfToken;
  return session;
}

export function resetApiClientForTests(): void {
  csrfToken = undefined;
}

/**
 * Typed fetch client.
 *
 * Two behaviours live here so no feature has to reimplement them:
 *  - **401 → refresh once → retry.** Concurrent 401s share one refresh request
 *    rather than each firing their own, which would rotate the refresh token
 *    several times in parallel and trip the reuse detector on the server.
 *  - **402 → one handler.** A plan limit or locked feature is reported through
 *    the single hook below; features never check limits themselves.
 *
 * The access token is held in memory only. Putting it in localStorage would make
 * it readable by any injected script; the long-lived credential stays in an
 * httpOnly cookie the browser attaches automatically.
 */

const API_BASE = import.meta.env.VITE_API_URL ?? '/api';

/**
 * Where the API lives, for the handful of things that must be a real browser
 * navigation rather than a fetch. Google sign-in is the only one today: the user
 * has to leave for accounts.google.com and come back, which `fetch` cannot do —
 * and following the redirect with XHR would strip the state cookie the callback
 * needs.
 */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export interface ApiErrorBody {
  error?: string;
  message?: string;
  /** Field-keyed messages from the zod validation pipe. */
  fields?: Record<string, string>;
  [key: string]: unknown;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
  }

  get code(): string | undefined {
    return this.body.error;
  }

  get fields(): Record<string, string> | undefined {
    return this.body.fields;
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;

/** Called when refresh fails — the app clears its session and routes to /login. */
let onSessionExpired: (() => void) | null = null;
/** Called on any 402 — the app shows the limit message from here. */
let onPaymentRequired: ((body: ApiErrorBody) => void) | null = null;

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function onSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler;
}

export function onPaymentRequiredHandler(handler: (body: ApiErrorBody) => void): void {
  onPaymentRequired = handler;
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Internal: prevents a refreshed request from recursing forever. */
  _retried?: boolean;
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204) return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

/**
 * Exchanges the refresh cookie for a new access token. At most one runs at a time.
 *
 * Single-flight is not an optimisation, it is correctness: the server rotates the
 * refresh token on every use and treats a second use of the same token as theft.
 * Two concurrent refreshes — which React StrictMode produces on every mount by
 * double-invoking effects — would look exactly like a stolen cookie and destroy
 * the user's session. Everything that refreshes must go through this function.
 */
export async function refreshSession(): Promise<SessionRefresh | null> {
  const ok = await refreshAccessToken();
  return ok ? lastRefresh : null;
}

interface SessionRefresh {
  user: unknown;
  organizations: unknown;
  accessToken: string;
  expiresIn: number;
}

let lastRefresh: SessionRefresh | null = null;

async function refreshAccessToken(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const response = await fetch(`${API_BASE}/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
        });

        if (response.ok) {
          const data = (await response.json()) as SessionRefresh;
          accessToken = data.accessToken;
          lastRefresh = data;
          return true;
        }

        const body = ((await parseBody(response)) ?? {}) as ApiErrorBody;
        if (response.status === 401 && body.error === 'REFRESH_RACE' && attempt === 0) {
          // Another browser tab rotated the shared cookie. Give its Set-Cookie
          // response time to land, then retry with the replacement cookie.
          await new Promise<void>((resolve) => globalThis.setTimeout(resolve, 150));
          continue;
        }

        lastRefresh = null;
        return false;
      }
      return false;
    } catch {
      lastRefresh = null;
      return false;
    } finally {
      // Cleared in a microtask so every caller awaiting this promise sees the
      // same result before a new refresh can start.
      queueMicrotask(() => {
        refreshInFlight = null;
      });
    }
  })();

  return refreshInFlight;
}

export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, _retried, ...rest } = options;

  const response = await fetch(`${API_BASE}${path}`, {
    ...rest,
    // Always send cookies: the refresh token rides along and the server ignores
    // it everywhere except /auth/refresh and /auth/logout.
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (response.ok) return (await parseBody(response)) as T;

  const errorBody = ((await parseBody(response)) ?? {}) as ApiErrorBody;

  if (response.status === 401 && !_retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return apiFetch<T>(path, { ...options, _retried: true });

    accessToken = null;
    onSessionExpired?.();
  }

  // Entitlement wall. Handled centrally so no feature has to know about plans.
  if (response.status === 402) onPaymentRequired?.(errorBody);

  throw new ApiError(response.status, errorBody);
}

export const api = {
  get: <T>(path: string) => apiFetch<T>(path),
  post: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => apiFetch<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string) => apiFetch<T>(path, { method: 'DELETE' }),
};

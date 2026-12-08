import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch, refreshSession, setAccessToken, ApiError } from './api';

/**
 * These guard one specific production failure: the API rotates the refresh token
 * on every use and treats a second use of the same token as theft. If the client
 * ever issues two refreshes at once — which React StrictMode causes by
 * double-invoking effects, and two open tabs cause naturally — the server sees a
 * replay and destroys the user's session.
 */

const originalFetch = globalThis.fetch;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  setAccessToken(null);
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('refresh single-flight', () => {
  it('collapses concurrent refreshes into one network call', async () => {
    let refreshCalls = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        refreshCalls++;
        // Resolve on a later tick so both callers are genuinely in flight.
        await new Promise((resolve) => setTimeout(resolve, 10));
        return jsonResponse(200, {
          user: { id: 'u1', email: 'a@example.com', name: 'Alex' },
          organizations: [],
          accessToken: 'fresh-token',
          expiresIn: 900,
        });
      }
      throw new Error(`unexpected request to ${url}`);
    }) as typeof fetch;

    const [first, second] = await Promise.all([refreshSession(), refreshSession()]);

    expect(refreshCalls).toBe(1);
    expect(first?.accessToken).toBe('fresh-token');
    expect(second?.accessToken).toBe('fresh-token');
  });

  it('retries the original request once after refreshing, without a second refresh', async () => {
    let refreshCalls = 0;
    let protectedCalls = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url.endsWith('/auth/refresh')) {
        refreshCalls++;
        return jsonResponse(200, {
          user: { id: 'u1', email: 'a@example.com', name: 'Alex' },
          organizations: [],
          accessToken: 'fresh-token',
          expiresIn: 900,
        });
      }

      protectedCalls++;
      // Expired on the first attempt, fine once the token has been refreshed.
      if (protectedCalls === 1) return jsonResponse(401, { error: 'TOKEN_INVALID' });
      return jsonResponse(200, { ok: true });
    }) as typeof fetch;

    const result = await apiFetch<{ ok: boolean }>('/organizations/acme/members');

    expect(result).toEqual({ ok: true });
    expect(refreshCalls).toBe(1);
    expect(protectedCalls).toBe(2);
  });

  it('retries a refresh race instead of signing the tab out', async () => {
    let refreshCalls = 0;
    globalThis.fetch = vi.fn(async () => {
      refreshCalls += 1;
      if (refreshCalls === 1) return jsonResponse(401, { error: 'REFRESH_RACE' });
      return jsonResponse(200, {
        user: { id: 'u1', email: 'a@example.com', name: 'Alex' },
        organizations: [],
        accessToken: 'replacement-token',
        expiresIn: 900,
      });
    }) as typeof fetch;

    await expect(refreshSession()).resolves.toMatchObject({ accessToken: 'replacement-token' });
    expect(refreshCalls).toBe(2);
  });

  it('gives up rather than looping when the refresh itself fails', async () => {
    let refreshCalls = 0;

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/refresh')) {
        refreshCalls++;
        return jsonResponse(401, { error: 'REFRESH_INVALID' });
      }
      return jsonResponse(401, { error: 'TOKEN_INVALID', message: 'Session expired.' });
    }) as typeof fetch;

    await expect(apiFetch('/auth/me')).rejects.toBeInstanceOf(ApiError);
    expect(refreshCalls).toBe(1);
  });
});

describe('error surfacing', () => {
  it('exposes field-level messages so forms can attach them to inputs', async () => {
    globalThis.fetch = vi.fn(async () =>
      jsonResponse(400, {
        error: 'VALIDATION_FAILED',
        message: 'Some fields need attention.',
        fields: { email: 'This email is already registered.' },
      }),
    ) as typeof fetch;

    const error: unknown = await apiFetch('/auth/register', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );

    expect(error).toBeInstanceOf(ApiError);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(400);
    expect(apiError.code).toBe('VALIDATION_FAILED');
    expect(apiError.fields?.email).toBe('This email is already registered.');
  });
});

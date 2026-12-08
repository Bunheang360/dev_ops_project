import { randomUUID, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { getRequestId, REQUEST_ID_HEADER } from './context';
import { HttpException, UnauthorizedException } from './errors';
import { Logger } from './logger';
import { internalDuration, internalRequests } from './metrics';
import type { MembershipResolver } from './guards';
import type { RequestMembership } from './types';

export const INTERNAL_TOKEN_HEADER = 'x-internal-token';

/**
 * Guards `/internal/*` routes — the service-to-service API.
 *
 * Two layers keep these routes private: the gateway never forwards `/internal`,
 * and every call must carry the shared `INTERNAL_API_TOKEN`. The second layer
 * matters because inside the Docker network every container can reach every
 * other one directly.
 */
export function requireInternal(token: string): RequestHandler {
  const expected = Buffer.from(token);

  return (req, _res, next) => {
    const presented = Buffer.from(String(req.headers[INTERNAL_TOKEN_HEADER] ?? ''));
    const ok = presented.length === expected.length && timingSafeEqual(presented, expected);

    if (!ok) {
      throw new UnauthorizedException({
        error: 'INTERNAL_ONLY',
        message: 'This endpoint is only reachable by other WorkSync services.',
      });
    }

    next();
  };
}

/** Errors from a dependency that are meaningful to the original caller, passed through as-is. */
const PASS_THROUGH = new Set([400, 402, 404, 409, 410]);

export interface InternalClientOptions {
  /** Name of the service being called — used in logs, metrics and error messages. */
  target: string;
  baseUrl: string;
  token: string;
  timeoutMs?: number;
}

/**
 * HTTP client for calling another WorkSync service.
 *
 *  - Sends the shared internal token and the current request id, so the callee's
 *    log lines join the same trace in Loki.
 *  - Times out (default 5s) instead of hanging a user's request forever.
 *  - Records `internal_client_requests_total{target,status}` for Grafana.
 *  - Translates failures: a 404/409/402 from the dependency is passed through
 *    unchanged (it describes the user's request); a crash, timeout or refused
 *    connection becomes `503 UPSTREAM_UNAVAILABLE` naming the dependency.
 */
export class InternalClient {
  private readonly logger: Logger;

  constructor(private readonly options: InternalClientOptions) {
    this.logger = new Logger(`InternalClient:${options.target}`);
  }

  get target(): string {
    return this.options.target;
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const stop = internalDuration.startTimer({ target: this.options.target });
    let outcome = 'error';

    try {
      const response = await fetch(`${this.options.baseUrl}${path}`, {
        method,
        headers: {
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          [INTERNAL_TOKEN_HEADER]: this.options.token,
          [REQUEST_ID_HEADER]: getRequestId() ?? randomUUID(),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 5000),
      });

      outcome = String(response.status);
      const text = await response.text();
      let data: unknown = null;
      if (text) {
        try {
          data = JSON.parse(text);
        } catch {
          data = { message: text };
        }
      }

      if (response.ok) return data as T;

      if (PASS_THROUGH.has(response.status)) {
        throw new HttpException(
          (data as Record<string, unknown>) ?? { message: 'Request failed' },
          response.status,
        );
      }

      this.logger.error(
        `${method} ${this.options.target}${path} answered ${response.status}: ${text.slice(0, 300)}`,
      );
      throw this.unavailable();
    } catch (error) {
      if (error instanceof HttpException) throw error;

      outcome = (error as Error).name === 'TimeoutError' ? 'timeout' : 'unreachable';
      this.logger.error(
        `${method} ${this.options.target}${path} failed (${outcome}): ${(error as Error).message}`,
      );
      throw this.unavailable();
    } finally {
      internalRequests.inc({ target: this.options.target, status: outcome });
      stop();
    }
  }

  get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }

  post<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('POST', path, body ?? {});
  }

  patch<T>(path: string, body?: unknown): Promise<T> {
    return this.request<T>('PATCH', path, body ?? {});
  }

  delete<T>(path: string): Promise<T> {
    return this.request<T>('DELETE', path);
  }

  /** Like `get`, but a 404 from the dependency resolves to null. */
  async find<T>(path: string): Promise<T | null> {
    try {
      return await this.get<T>(path);
    } catch (error) {
      if (error instanceof HttpException && error.status === 404) return null;
      throw error;
    }
  }

  /**
   * Fire-and-forget: for side effects the user's request must not wait on or
   * fail because of (notifications, mail, cache invalidation). Failures are
   * logged and counted, never thrown.
   */
  notify(method: 'POST' | 'DELETE', path: string, body?: unknown): void {
    this.request(method, path, body).catch(() => undefined);
  }

  private unavailable(): HttpException {
    return new HttpException(
      {
        error: 'UPSTREAM_UNAVAILABLE',
        message: `The ${this.options.target} is not responding. Try again in a moment.`,
        upstream: this.options.target,
      },
      503,
    );
  }
}

/** `requireOrg` resolver for every service except organization-service. */
export function remoteMembershipResolver(organizations: InternalClient): MembershipResolver {
  return (orgSlug, userId) =>
    organizations.find<RequestMembership>(
      `/internal/memberships/resolve?orgSlug=${encodeURIComponent(orgSlug)}&userId=${encodeURIComponent(userId)}`,
    );
}

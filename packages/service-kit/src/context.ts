import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { RequestHandler } from 'express';

/**
 * Per-request context, carried through every `await` by AsyncLocalStorage.
 *
 * Its one job is the request id. nginx stamps `X-Request-Id` on every request
 * entering the system; each service reads it here, logs it on every line, and
 * forwards it on every internal call (see InternalClient). One id therefore
 * follows a click through the gateway and every service it touched, which is
 * what makes "find this error in Loki" possible.
 */
interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const REQUEST_ID_HEADER = 'x-request-id';

/** Accepts an upstream id only if it looks like one — never echo arbitrary input into logs. */
function sanitize(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return /^[A-Za-z0-9._:-]{8,128}$/.test(value) ? value : undefined;
}

export function requestContext(): RequestHandler {
  return (req, res, next) => {
    const requestId = sanitize(req.headers[REQUEST_ID_HEADER]) ?? randomUUID();
    res.setHeader('X-Request-Id', requestId);
    storage.run({ requestId }, () => next());
  };
}

export function getRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

/** Runs `fn` with a request id bound — for work started outside an HTTP request. */
export function withRequestId<T>(requestId: string, fn: () => T): T {
  return storage.run({ requestId }, fn);
}

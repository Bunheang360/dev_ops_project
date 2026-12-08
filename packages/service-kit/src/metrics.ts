import type { Request, RequestHandler, Response } from 'express';
import client from 'prom-client';

/**
 * Prometheus metrics. Each service exposes `GET /metrics` on its own port (never
 * through the gateway); Prometheus scrapes it every 15s.
 *
 *  - `http_requests_total` / `http_request_duration_seconds` — request rate,
 *    error rate (status label) and latency percentiles, per route.
 *  - `internal_client_requests_total` / `..._duration_seconds` — every
 *    service-to-service call, labelled by target, so a slow or failing
 *    dependency shows up on the caller's dashboard as well as its own.
 *  - Node.js default metrics — process CPU, resident memory, heap, event-loop lag.
 *
 * The `service` label is added to every series by `initMetrics`.
 */
export const registry = new client.Registry();

const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'HTTP requests handled, by method, route and status code.',
  labelNames: ['method', 'route', 'status'] as const,
  registers: [registry],
});

const httpDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request latency in seconds, by method, route and status code.',
  labelNames: ['method', 'route', 'status'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

export const internalRequests = new client.Counter({
  name: 'internal_client_requests_total',
  help: 'Calls this service made to another service, by target and outcome.',
  labelNames: ['target', 'status'] as const,
  registers: [registry],
});

export const internalDuration = new client.Histogram({
  name: 'internal_client_request_duration_seconds',
  help: 'Latency of calls this service made to another service, by target.',
  labelNames: ['target'] as const,
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [registry],
});

let initialized = false;

export function initMetrics(service: string): void {
  if (initialized) return;
  initialized = true;
  registry.setDefaultLabels({ service });
  client.collectDefaultMetrics({ register: registry });
}

/**
 * The route *pattern* (`/api/organizations/:orgSlug/projects/:projectId`), never
 * the raw URL. Raw URLs contain ids, and one time series per id would grow without
 * bound until Prometheus falls over.
 */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

function routeLabel(req: Request, res: Response): string {
  const pattern = (req.route as { path?: string } | undefined)?.path;
  if (!pattern) return res.statusCode === 404 ? 'unmatched' : 'other';

  // `baseUrl` is the concrete mount path (it contains the real slug and ids), so
  // collapse those back into placeholders before using it as a label.
  const base = req.baseUrl
    .replace(/\/organizations\/[^/]+/, '/organizations/:orgSlug')
    .replace(/\/invitations\/[^/]+/, '/invitations/:token')
    .replace(UUID, ':id');
  return `${base}${pattern === '/' ? '' : pattern}` || '/';
}

export function metricsMiddleware(): RequestHandler {
  return (req, res, next) => {
    if (req.path === '/metrics') {
      next();
      return;
    }

    const stop = httpDuration.startTimer();
    res.on('finish', () => {
      const labels = {
        method: req.method,
        route: routeLabel(req, res),
        status: String(res.statusCode),
      };
      httpRequests.inc(labels);
      stop(labels);
    });
    next();
  };
}

export const metricsHandler: RequestHandler = async (_req, res) => {
  res.setHeader('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

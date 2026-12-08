import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { requestContext } from './context';
import { errorHandler, notFoundHandler } from './errors';
import { httpLogger } from './logger';
import { metricsHandler, metricsMiddleware } from './metrics';

export interface ServiceAppOptions {
  service: string;
  corsOrigins: string[];
  /** Global per-IP limit. Defaults to 120 requests a minute, as the monolith had. */
  rateLimitPerMinute?: number;
}

/**
 * The common front half of every service. Order matters:
 *
 *   request id → access log → metrics → /metrics → security headers → CORS →
 *   cookies → JSON body → rate limit → (service routers) → 404 → error handler
 *
 * Request id first so every later log line carries it; metrics before the
 * routers so even rejected requests are counted.
 */
export function createServiceApp(options: ServiceAppOptions): Express {
  const app = express();
  app.disable('x-powered-by');
  // Behind the nginx gateway: req.ip comes from X-Forwarded-For, one hop.
  app.set('trust proxy', 1);

  app.use(requestContext());
  app.use(httpLogger());
  app.use(metricsMiddleware());
  app.get('/metrics', metricsHandler);

  app.use(helmet());
  app.use(
    cors({
      origin: options.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));

  app.use(
    rateLimit({
      windowMs: 60_000,
      limit: options.rateLimitPerMinute ?? 120,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      // Service-to-service traffic all comes from a handful of container IPs and
      // is already authenticated by the internal token.
      skip: (req) => req.path.startsWith('/internal') || req.path.startsWith('/api/health'),
      handler: (_req, res) => {
        res.status(429).json(tooManyRequests);
      },
    }),
  );

  return app;
}

/** Mounts the 404 and error handlers. Call after every router is registered. */
export function finalizeApp(app: Express): Express {
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

const tooManyRequests = {
  statusCode: 429,
  error: 'RATE_LIMITED',
  message: 'Too many requests. Wait a moment and try again.',
};

/** A tighter per-route limit, e.g. `throttle(5, 15 * 60_000)` on forgot-password. */
export function throttle(limit: number, windowMs: number): RequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json(tooManyRequests);
    },
  });
}

/** `GET /api/health` — 200 when the service and its database answer, 503 otherwise. */
export function healthRouter(service: string, check: () => Promise<unknown>): Router {
  const router = Router();
  router.get('/', async (_req, res) => {
    try {
      await check();
      res.json({ status: 'ok', service, at: new Date().toISOString() });
    } catch (error) {
      res.status(503).json({ status: 'down', service, reason: (error as Error).message });
    }
  });
  return router;
}

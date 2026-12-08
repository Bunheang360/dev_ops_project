import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import pino, { type Logger as PinoLogger, type LoggerOptions } from 'pino';
import { pinoHttp } from 'pino-http';
import { getRequestId } from './context';

/**
 * Structured JSON logging. Every line is one JSON object on stdout carrying
 * `service`, `level`, `time`, and — inside a request — `request_id`. Docker
 * captures stdout, Grafana Alloy ships it to Loki, and Loki can then answer
 * "show every line from every service for request X".
 *
 * Nothing writes log files: in a container, stdout *is* the log.
 */
function options(service: string): LoggerOptions {
  return {
    level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
    base: { service },
    timestamp: pino.stdTimeFunctions.isoTime,
    formatters: { level: (label) => ({ level: label }) },
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'req.headers["x-internal-token"]'],
      remove: true,
    },
  };
}

let root: PinoLogger = pino(options(process.env.SERVICE_NAME ?? 'service'));

/** Called once at startup so every line is labelled with the service's name. */
export function initLogger(service: string): PinoLogger {
  root = pino(options(service));
  return root;
}

export function getRootLogger(): PinoLogger {
  return root;
}

/**
 * Drop-in for the NestJS `Logger` the monolith used (`new Logger('TasksService')`),
 * so ported code keeps its log calls unchanged. Adds the class name as `context`
 * and the current request id.
 */
export class Logger {
  constructor(private readonly context: string) {}

  private fields(): Record<string, unknown> {
    const requestId = getRequestId();
    return requestId ? { context: this.context, request_id: requestId } : { context: this.context };
  }

  log(message: string): void {
    root.info(this.fields(), message);
  }

  debug(message: string): void {
    root.debug(this.fields(), message);
  }

  warn(message: string): void {
    root.warn(this.fields(), message);
  }

  error(message: string, trace?: unknown): void {
    root.error({ ...this.fields(), ...(trace ? { stack: String(trace) } : {}) }, message);
  }
}

/**
 * One access-log line per request: method, route, status and duration, at a level
 * that matches the outcome (5xx → error, 4xx → warn). Health and metrics probes
 * are skipped — Prometheus scrapes every few seconds and would drown everything.
 */
export function httpLogger() {
  return pinoHttp({
    logger: root,
    genReqId: (_req: IncomingMessage) => getRequestId() ?? randomUUID(),
    customAttributeKeys: { responseTime: 'duration_ms' },
    // Top-level, so Alloy lifts it into Loki and one id finds the whole request.
    customProps: (req) => ({ request_id: (req as IncomingMessage & { id?: unknown }).id }),
    customLogLevel: (_req, res, err) =>
      err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
    autoLogging: {
      ignore: (req) => {
        const url = req.url ?? '';
        return url === '/metrics' || url.startsWith('/api/health');
      },
    },
    serializers: {
      req: (req: { method: string; url: string }) => ({ method: req.method, url: req.url }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  });
}

import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Logger } from './logger';

/**
 * HTTP errors with the same constructor shape the old NestJS exceptions had, so
 * the business logic ported from the monolith throws exactly what it threw before
 * and the frontend sees byte-identical error bodies.
 *
 *  - `new NotFoundException({ error: 'X', message: '…' })` responds with that
 *    object as the body, unchanged.
 *  - `new NotFoundException('text')` responds with
 *    `{ statusCode, message: 'text', error: 'Not Found' }`.
 */
export const HttpStatus = {
  OK: 200,
  CREATED: 201,
  ACCEPTED: 202,
  NO_CONTENT: 204,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  PAYMENT_REQUIRED: 402,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  GONE: 410,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  BAD_GATEWAY: 502,
  SERVICE_UNAVAILABLE: 503,
} as const;

export type ErrorBody = Record<string, unknown>;

const REASONS: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  410: 'Gone',
  429: 'Too Many Requests',
  500: 'Internal Server Error',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
};

export class HttpException extends Error {
  readonly body: ErrorBody;

  constructor(
    response: string | ErrorBody,
    readonly status: number,
  ) {
    super(
      typeof response === 'string'
        ? response
        : String(response.message ?? REASONS[status] ?? 'Request failed'),
    );
    this.name = new.target.name;
    this.body =
      typeof response === 'string'
        ? { statusCode: status, message: response, error: REASONS[status] ?? 'Error' }
        : response;
  }

  getStatus(): number {
    return this.status;
  }

  getResponse(): ErrorBody {
    return this.body;
  }

  /** Same property name NestJS exceptions used, so assertions on `.response` keep working. */
  get response(): ErrorBody {
    return this.body;
  }
}

export class BadRequestException extends HttpException {
  constructor(response: string | ErrorBody = 'Bad Request') {
    super(response, HttpStatus.BAD_REQUEST);
  }
}

export class UnauthorizedException extends HttpException {
  constructor(response: string | ErrorBody = 'Unauthorized') {
    super(response, HttpStatus.UNAUTHORIZED);
  }
}

export class ForbiddenException extends HttpException {
  constructor(response: string | ErrorBody = 'Forbidden') {
    super(response, HttpStatus.FORBIDDEN);
  }
}

export class NotFoundException extends HttpException {
  constructor(response: string | ErrorBody = 'Not Found') {
    super(response, HttpStatus.NOT_FOUND);
  }
}

export class ConflictException extends HttpException {
  constructor(response: string | ErrorBody = 'Conflict') {
    super(response, HttpStatus.CONFLICT);
  }
}

export class GoneException extends HttpException {
  constructor(response: string | ErrorBody = 'Gone') {
    super(response, HttpStatus.GONE);
  }
}

export class ServiceUnavailableException extends HttpException {
  constructor(response: string | ErrorBody = 'Service Unavailable') {
    super(response, HttpStatus.SERVICE_UNAVAILABLE);
  }
}

const logger = new Logger('ErrorHandler');

/** Mounted after every router: anything nothing matched is a 404 in the Nest shape. */
export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    statusCode: 404,
    message: `Cannot ${req.method} ${req.originalUrl.split('?')[0]}`,
    error: 'Not Found',
  });
};

/**
 * The one place an error becomes a response. Known HTTP errors pass their body
 * through untouched; anything else is logged with its stack and answered with a
 * generic 500, so internals never leak to the browser.
 */
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof HttpException) {
    if (err.status >= 500) {
      logger.error(`${req.method} ${req.originalUrl} failed: ${err.message}`);
    }
    res.status(err.status).json(err.body);
    return;
  }

  // body-parser rejects malformed JSON and oversized bodies with a `status`.
  const status = typeof err?.status === 'number' ? err.status : undefined;
  if (status && status >= 400 && status < 500) {
    res.status(status).json({
      statusCode: status,
      error: err.type === 'entity.parse.failed' ? 'INVALID_JSON' : (REASONS[status] ?? 'Error'),
      message:
        err.type === 'entity.parse.failed'
          ? 'The request body is not valid JSON.'
          : (err.message ?? 'Bad request'),
    });
    return;
  }

  logger.error(`${req.method} ${req.originalUrl} crashed`, err instanceof Error ? err.stack : err);
  res.status(500).json({ statusCode: 500, message: 'Internal server error' });
};

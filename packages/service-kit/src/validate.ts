import type { RequestHandler } from 'express';
import type { ZodSchema } from 'zod';
import { BadRequestException } from './errors';

/**
 * Validates `req.body` against a zod schema from `@worksync/shared` — the same
 * schema the React form uses, so client and server cannot disagree about what a
 * valid payload is. On success `req.body` is replaced with the parsed value
 * (defaults applied, unknown keys stripped).
 *
 * Errors are keyed by field so the form can show each message next to its input.
 */
export function validate<T>(schema: ZodSchema<T>): RequestHandler {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body ?? {});

    if (!result.success) {
      const fields: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const field = issue.path.join('.') || '_';
        if (!fields[field]) fields[field] = issue.message;
      }

      throw new BadRequestException({
        error: 'VALIDATION_FAILED',
        message: 'Some fields need attention.',
        fields,
      });
    }

    req.body = result.data;
    next();
  };
}

import { z, type ZodRawShape } from 'zod';

/**
 * Settings every service reads. Each service extends this with its own keys and
 * parses once at startup, so a missing secret stops the container immediately
 * with a readable message instead of failing at the first request.
 */
export const baseEnvShape = {
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive(),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).optional(),
  DATABASE_URL: z.string().url('DATABASE_URL must be a Postgres connection string'),
  /** Same value in every service: they all verify the access tokens auth-service signs. */
  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  /** Shared secret for `/internal/*` service-to-service calls. */
  INTERNAL_API_TOKEN: z.string().min(16, 'INTERNAL_API_TOKEN must be at least 16 characters'),
  /** Comma-separated browser origins allowed to call with credentials. */
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:8080'),
};

export function parseEnv<T extends ZodRawShape>(
  shape: T,
  raw: Record<string, unknown> = process.env,
): z.infer<z.ZodObject<T>> {
  const parsed = z.object(shape).safeParse(raw);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }

  return parsed.data;
}

export function splitOrigins(value: string): string[] {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

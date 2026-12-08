import { baseEnvShape, parseEnv } from '@worksync/service-kit';
import { z } from 'zod';

export const envShape = {
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(4003),

  AUTH_SERVICE_URL: z.string().url().default('http://localhost:4001'),
  ORGANIZATION_SERVICE_URL: z.string().url().default('http://localhost:4002'),
  DOCUMENT_SERVICE_URL: z.string().url().default('http://localhost:4004'),
  NOTIFICATION_SERVICE_URL: z.string().url().default('http://localhost:4005'),
};

export type Env = ReturnType<typeof loadEnv>;

export function loadEnv(raw: Record<string, unknown> = process.env) {
  return parseEnv(envShape, raw);
}

import { baseEnvShape, parseEnv } from '@worksync/service-kit';
import { z } from 'zod';

export const envShape = {
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(4004),
  ORGANIZATION_SERVICE_URL: z.string().url().default('http://localhost:4002'),
  PROJECT_SERVICE_URL: z.string().url().default('http://localhost:4003'),
};

export type Env = ReturnType<typeof loadEnv>;

export function loadEnv(raw: Record<string, unknown> = process.env) {
  return parseEnv(envShape, raw);
}

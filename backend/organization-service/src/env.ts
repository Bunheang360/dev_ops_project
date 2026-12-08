import { baseEnvShape, parseEnv } from '@worksync/service-kit';
import { PLAN_IDS } from '@worksync/shared';
import { z } from 'zod';

export const envShape = {
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(4002),
  APP_URL: z.string().url().default('http://localhost:8080'),
  INVITE_TTL_DAYS: z.coerce.number().int().positive().default(7),
  /**
   * Plan given to every new workspace. There is no billing in this project, so
   * this is how a demo gets the docs feature (PRO and above) switched on.
   */
  DEFAULT_ORG_PLAN: z.enum(PLAN_IDS).default('FREE'),

  AUTH_SERVICE_URL: z.string().url().default('http://localhost:4001'),
  PROJECT_SERVICE_URL: z.string().url().default('http://localhost:4003'),
  NOTIFICATION_SERVICE_URL: z.string().url().default('http://localhost:4005'),
};

export type Env = ReturnType<typeof loadEnv>;

export function loadEnv(raw: Record<string, unknown> = process.env) {
  return parseEnv(envShape, raw);
}

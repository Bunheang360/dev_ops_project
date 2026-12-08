import { baseEnvShape, parseEnv } from '@worksync/service-kit';
import { z } from 'zod';

export const envShape = {
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(4001),

  JWT_ACCESS_TTL: z.string().default('15m'),
  JWT_REFRESH_SECRET: z.string().min(32, 'JWT_REFRESH_SECRET must be at least 32 characters'),
  REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(30),
  /** Parent domain for the refresh cookie when the app and API are on different subdomains. */
  COOKIE_DOMAIN: z.string().optional(),
  /**
   * Whether cookies carry the Secure flag (HTTPS only). Defaults to true in
   * production. Set to "false" only for a demo served over plain HTTP — browsers
   * refuse Secure cookies on http://, so nobody could stay signed in.
   */
  COOKIE_SECURE: z.enum(['true', 'false']).optional(),

  /** Where the browser app lives — used to build links in email and Google redirects. */
  APP_URL: z.string().url().default('http://localhost:8080'),

  /** Optional: without these the Google button is hidden and /auth/google reports unavailable. */
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().default('http://localhost:8080/api/auth/google/callback'),

  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().positive().default(48),

  ORGANIZATION_SERVICE_URL: z.string().url().default('http://localhost:4002'),
  PROJECT_SERVICE_URL: z.string().url().default('http://localhost:4003'),
  NOTIFICATION_SERVICE_URL: z.string().url().default('http://localhost:4005'),
};

export type Env = ReturnType<typeof loadEnv>;

export function loadEnv(raw: Record<string, unknown> = process.env) {
  return parseEnv(envShape, raw);
}

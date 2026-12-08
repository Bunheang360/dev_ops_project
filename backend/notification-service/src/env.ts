import { baseEnvShape, parseEnv } from '@worksync/service-kit';
import { z } from 'zod';

export const envShape = {
  ...baseEnvShape,
  PORT: z.coerce.number().int().positive().default(4005),
  APP_URL: z.string().url().default('http://localhost:8080'),

  /**
   * Transactional email (Resend). Optional: without a key every message — with
   * its links — is written to the log instead, so invite, reset and verification
   * flows work end to end with no provider account.
   */
  RESEND_API_KEY: z.string().startsWith('re_').optional(),
  MAIL_FROM: z.string().default('WorkSync <onboarding@resend.dev>'),
  MAIL_REPLY_TO: z.string().email().optional(),

  INVITE_TTL_DAYS: z.coerce.number().int().positive().default(7),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().positive().default(48),

  ORGANIZATION_SERVICE_URL: z.string().url().default('http://localhost:4002'),
  PROJECT_SERVICE_URL: z.string().url().default('http://localhost:4003'),
};

export type Env = ReturnType<typeof loadEnv>;

export function loadEnv(raw: Record<string, unknown> = process.env) {
  return parseEnv(envShape, raw);
}

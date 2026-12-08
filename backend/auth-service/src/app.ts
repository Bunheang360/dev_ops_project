import type { Express } from 'express';
import {
  InternalClient,
  MailClient,
  createServiceApp,
  finalizeApp,
  healthRouter,
  requireAuth,
  requireInternal,
  splitOrigins,
} from '@worksync/service-kit';
import { AuthService } from './auth.service';
import { CredentialsService } from './credentials.service';
import type { PrismaClient } from './db';
import type { Env } from './env';
import { GoogleService } from './google.service';
import { authRoutes } from './routes/auth.routes';
import { googleRoutes } from './routes/google.routes';
import { internalRoutes } from './routes/internal.routes';
import { TokenService } from './token.service';

export const SERVICE_NAME = 'auth-service';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  /** Overridable in tests; defaults to real HTTP clients built from env. */
  clients?: {
    organizations: InternalClient;
    projects: InternalClient;
    notifications: InternalClient;
  };
}

export function createClients(env: Env) {
  const shared = { token: env.INTERNAL_API_TOKEN };
  return {
    organizations: new InternalClient({
      ...shared,
      target: 'organization-service',
      baseUrl: env.ORGANIZATION_SERVICE_URL,
    }),
    projects: new InternalClient({
      ...shared,
      target: 'project-service',
      baseUrl: env.PROJECT_SERVICE_URL,
    }),
    notifications: new InternalClient({
      ...shared,
      target: 'notification-service',
      baseUrl: env.NOTIFICATION_SERVICE_URL,
    }),
  };
}

/** Builds the Express app. Kept separate from `server.ts` so tests can drive it with supertest. */
export function createApp({ env, prisma, clients = createClients(env) }: AppDeps): Express {
  const mail = new MailClient(clients.notifications);
  const auth = new AuthService(prisma, clients.organizations);
  const tokens = new TokenService(prisma, env, mail);
  const credentials = new CredentialsService(prisma, env, mail, auth, tokens, clients.projects);
  const google = new GoogleService(env);

  /**
   * auth-service owns the User table, so unlike the other services it also checks
   * the token's session version: after a password change, old access tokens stop
   * working here immediately.
   */
  const authenticate = requireAuth({
    secret: env.JWT_ACCESS_SECRET,
    verifySession: async (payload) => {
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, name: true, sessionVersion: true },
      });
      if (!user || user.sessionVersion !== payload.sv) return null;
      return { id: user.id, email: user.email, name: user.name };
    },
  });

  const app = createServiceApp({
    service: SERVICE_NAME,
    corsOrigins: splitOrigins(env.CORS_ORIGINS),
  });

  app.use(
    '/api/health',
    healthRouter(SERVICE_NAME, () => prisma.$queryRaw`SELECT 1`),
  );
  app.use('/internal', requireInternal(env.INTERNAL_API_TOKEN), internalRoutes(auth));
  app.use('/api/auth/google', googleRoutes({ google, auth, tokens, mail, config: env }));
  app.use(
    '/api/auth',
    authRoutes({ auth, tokens, credentials, google, mail, requireAuth: authenticate }),
  );

  return finalizeApp(app);
}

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
import type { PrismaClient } from './db';
import type { Env } from './env';
import { OrganizationsService } from './organizations.service';
import { People } from './people';
import { internalRoutes, invitationRoutes, organizationRoutes } from './routes';

export const SERVICE_NAME = 'organization-service';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  clients?: { auth: InternalClient; projects: InternalClient; notifications: InternalClient };
}

export function createClients(env: Env) {
  const shared = { token: env.INTERNAL_API_TOKEN };
  return {
    auth: new InternalClient({ ...shared, target: 'auth-service', baseUrl: env.AUTH_SERVICE_URL }),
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

export function createApp({ env, prisma, clients = createClients(env) }: AppDeps): Express {
  const organizations = new OrganizationsService(
    prisma,
    env,
    new People(clients.auth),
    new MailClient(clients.notifications),
    clients.projects,
  );
  const authenticate = requireAuth({ secret: env.JWT_ACCESS_SECRET });

  const app = createServiceApp({
    service: SERVICE_NAME,
    corsOrigins: splitOrigins(env.CORS_ORIGINS),
  });

  app.use(
    '/api/health',
    healthRouter(SERVICE_NAME, () => prisma.$queryRaw`SELECT 1`),
  );
  app.use('/internal', requireInternal(env.INTERNAL_API_TOKEN), internalRoutes(organizations));
  app.use('/api/invitations', invitationRoutes(organizations, authenticate));
  app.use('/api/organizations/:orgSlug', organizationRoutes(organizations, authenticate));

  return finalizeApp(app);
}

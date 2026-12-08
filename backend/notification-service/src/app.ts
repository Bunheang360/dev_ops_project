import type { Express } from 'express';
import {
  InternalClient,
  createServiceApp,
  finalizeApp,
  healthRouter,
  remoteMembershipResolver,
  requireAuth,
  requireInternal,
  splitOrigins,
} from '@worksync/service-kit';
import type { PrismaClient } from './db';
import type { Env } from './env';
import { MailService } from './mail.service';
import { NotificationsService } from './notifications.service';
import { internalRoutes, notificationRoutes } from './routes';

export const SERVICE_NAME = 'notification-service';

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  clients?: { organizations: InternalClient; projects: InternalClient };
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
  };
}

export function createApp({ env, prisma, clients = createClients(env) }: AppDeps): Express {
  const notifications = new NotificationsService(prisma, clients.projects);
  const mail = new MailService(env);

  const app = createServiceApp({
    service: SERVICE_NAME,
    corsOrigins: splitOrigins(env.CORS_ORIGINS),
  });

  app.use(
    '/api/health',
    healthRouter(SERVICE_NAME, () => prisma.$queryRaw`SELECT 1`),
  );
  app.use(
    '/internal',
    requireInternal(env.INTERNAL_API_TOKEN),
    internalRoutes(notifications, mail),
  );
  app.use(
    '/api/organizations/:orgSlug/notifications',
    notificationRoutes(
      notifications,
      requireAuth({ secret: env.JWT_ACCESS_SECRET }),
      remoteMembershipResolver(clients.organizations),
    ),
  );

  return finalizeApp(app);
}

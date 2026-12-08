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
  type ProjectResolver,
  type RequestProject,
} from '@worksync/service-kit';
import type { PrismaClient } from './db';
import { DocumentsService } from './documents.service';
import type { Env } from './env';
import { documentRoutes, internalRoutes } from './routes';

export const SERVICE_NAME = 'document-service';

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

/** Asks project-service whether the project exists inside the caller's organization. */
export function remoteProjectResolver(projects: InternalClient): ProjectResolver {
  return (projectId, organizationId) =>
    projects.find<RequestProject>(
      `/internal/projects/${encodeURIComponent(projectId)}?organizationId=${encodeURIComponent(organizationId)}`,
    );
}

export function createApp({ env, prisma, clients = createClients(env) }: AppDeps): Express {
  const documents = new DocumentsService(prisma);

  const app = createServiceApp({
    service: SERVICE_NAME,
    corsOrigins: splitOrigins(env.CORS_ORIGINS),
  });

  app.use(
    '/api/health',
    healthRouter(SERVICE_NAME, () => prisma.$queryRaw`SELECT 1`),
  );
  app.use('/internal', requireInternal(env.INTERNAL_API_TOKEN), internalRoutes(documents));
  app.use(
    '/api/organizations/:orgSlug/projects/:projectId/document',
    documentRoutes(
      documents,
      requireAuth({ secret: env.JWT_ACCESS_SECRET }),
      remoteMembershipResolver(clients.organizations),
      remoteProjectResolver(clients.projects),
    ),
  );

  return finalizeApp(app);
}

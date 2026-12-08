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
  type RequestMembership,
} from '@worksync/service-kit';
import { AnalyticsService } from './analytics.service';
import { ColumnsService } from './columns.service';
import { CommentsService } from './comments.service';
import { DashboardService } from './dashboard.service';
import type { PrismaClient } from './db';
import { Directory } from './directory';
import type { Env } from './env';
import { LabelsService } from './labels.service';
import { Notifier } from './notifier';
import { Presenter } from './presenter';
import { ProjectsService } from './projects.service';
import { Realtime } from './realtime';
import { internalRoutes, workspaceRoutes } from './routes';
import { TasksService } from './tasks.service';

export const SERVICE_NAME = 'project-service';

export interface Clients {
  auth: InternalClient;
  organizations: InternalClient;
  documents: InternalClient;
  notifications: InternalClient;
}

export interface AppDeps {
  env: Env;
  prisma: PrismaClient;
  clients?: Clients;
  realtime?: Realtime;
}

export function createClients(env: Env): Clients {
  const shared = { token: env.INTERNAL_API_TOKEN };
  return {
    auth: new InternalClient({ ...shared, target: 'auth-service', baseUrl: env.AUTH_SERVICE_URL }),
    organizations: new InternalClient({
      ...shared,
      target: 'organization-service',
      baseUrl: env.ORGANIZATION_SERVICE_URL,
    }),
    documents: new InternalClient({
      ...shared,
      target: 'document-service',
      baseUrl: env.DOCUMENT_SERVICE_URL,
    }),
    notifications: new InternalClient({
      ...shared,
      target: 'notification-service',
      baseUrl: env.NOTIFICATION_SERVICE_URL,
    }),
  };
}

/**
 * A socket may join a project's room only if the user is a member of the
 * organization that owns it — the same tenancy rule `requireOrg` enforces on HTTP.
 */
export function projectRoomAccess(prisma: PrismaClient, organizations: InternalClient) {
  return async (userId: string, projectId: string): Promise<boolean> => {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { organizationId: true },
    });
    if (!project) return false;
    const membership = await organizations.find<RequestMembership>(
      `/internal/memberships/resolve?organizationId=${project.organizationId}&userId=${encodeURIComponent(userId)}`,
    );
    return Boolean(membership);
  };
}

export function createApp({
  env,
  prisma,
  clients = createClients(env),
  realtime = new Realtime(),
}: AppDeps): Express {
  const directory = new Directory(clients.auth, clients.organizations);
  const presenter = new Presenter(directory);
  const notifier = new Notifier(prisma, directory, clients.notifications);

  const projects = new ProjectsService(prisma, presenter, clients.documents, clients.notifications);
  const services = {
    projects,
    tasks: new TasksService(prisma, directory, presenter, realtime, notifier),
    columns: new ColumnsService(prisma, realtime),
    comments: new CommentsService(prisma, presenter, realtime, notifier),
    labels: new LabelsService(prisma),
    analytics: new AnalyticsService(prisma, directory),
    dashboard: new DashboardService(prisma, directory),
  };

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
    internalRoutes(prisma, projects, realtime),
  );
  app.use(
    '/api/organizations/:orgSlug',
    workspaceRoutes(
      services,
      requireAuth({ secret: env.JWT_ACCESS_SECRET }),
      remoteMembershipResolver(clients.organizations),
    ),
  );

  return finalizeApp(app);
}

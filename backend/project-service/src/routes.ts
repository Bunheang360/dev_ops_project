import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  createColumnSchema,
  createCommentSchema,
  createLabelSchema,
  createProjectSchema,
  createTaskSchema,
  moveColumnSchema,
  moveTaskSchema,
  updateColumnSchema,
  updateLabelSchema,
  updateProjectSchema,
  updateTaskSchema,
  type CreateColumnInput,
  type CreateCommentInput,
  type CreateLabelInput,
  type CreateProjectInput,
  type CreateTaskInput,
  type MoveColumnInput,
  type MoveTaskInput,
  type ServerEventName,
  type UpdateColumnInput,
  type UpdateLabelInput,
  type UpdateProjectInput,
  type UpdateTaskInput,
} from '@worksync/shared';
import {
  NotFoundException,
  currentMembership,
  currentProject,
  currentUser,
  param,
  requireOrg,
  requireProject,
  requireRole,
  validate,
  type MembershipResolver,
} from '@worksync/service-kit';
import type { AnalyticsService } from './analytics.service';
import type { ColumnsService } from './columns.service';
import type { CommentsService } from './comments.service';
import type { DashboardService } from './dashboard.service';
import type { PrismaClient } from './db';
import type { LabelsService } from './labels.service';
import type { ProjectsService } from './projects.service';
import type { Realtime } from './realtime';
import type { TasksService } from './tasks.service';

export interface Services {
  projects: ProjectsService;
  tasks: TasksService;
  columns: ColumnsService;
  comments: CommentsService;
  labels: LabelsService;
  analytics: AnalyticsService;
  dashboard: DashboardService;
}

/**
 * `/api/organizations/:orgSlug/{dashboard,projects…}`.
 *
 * Every route runs requireAuth → requireOrg (asks organization-service) and,
 * under `/projects/:projectId`, requireProject (local lookup scoped to the org)
 * before any role check — a user without permission should hear that, not be
 * told a project exists.
 */
export function workspaceRoutes(
  services: Services,
  requireAuth: RequestHandler,
  resolveMembership: MembershipResolver,
): Router {
  const { projects, tasks, columns, comments, labels, analytics, dashboard } = services;

  const workspace = Router({ mergeParams: true });
  workspace.use(requireAuth, requireOrg(resolveMembership));

  workspace.get('/dashboard', async (req, res) => {
    res.json(await dashboard.get(currentMembership(req)));
  });

  /* --------------------------------- projects -------------------------------- */

  workspace.get('/projects', async (req, res) => {
    res.json(await projects.list(currentMembership(req)));
  });

  workspace.post(
    '/projects',
    requireRole('MEMBER'),
    validate(createProjectSchema),
    async (req, res) => {
      res
        .status(201)
        .json(
          await projects.create(
            currentMembership(req),
            currentUser(req).id,
            req.body as CreateProjectInput,
          ),
        );
    },
  );

  const project = Router({ mergeParams: true });
  workspace.use(
    '/projects/:projectId',
    requireProject((projectId, organizationId) =>
      projects.findInOrganization(projectId, organizationId),
    ),
    project,
  );

  project.get('/', async (req, res) => {
    res.json(await projects.get(currentProject(req)));
  });

  project.get('/board', async (req, res) => {
    res.json(await projects.board(currentProject(req)));
  });

  project.patch('/', requireRole('MEMBER'), validate(updateProjectSchema), async (req, res) => {
    res.json(await projects.update(currentProject(req), req.body as UpdateProjectInput));
  });

  project.delete('/', requireRole('ADMIN'), async (req, res) => {
    await projects.remove(currentProject(req));
    res.status(204).end();
  });

  project.get('/analytics', async (req, res) => {
    res.json(await analytics.get(currentProject(req)));
  });

  /* --------------------------------- columns --------------------------------- */

  project.post(
    '/columns',
    requireRole('MEMBER'),
    validate(createColumnSchema),
    async (req, res) => {
      res
        .status(201)
        .json(
          await columns.create(
            currentProject(req),
            currentUser(req).id,
            req.body as CreateColumnInput,
          ),
        );
    },
  );

  project.patch(
    '/columns/:columnId',
    requireRole('MEMBER'),
    validate(updateColumnSchema),
    async (req, res) => {
      res.json(
        await columns.update(
          currentProject(req),
          currentUser(req).id,
          param(req, 'columnId'),
          req.body as UpdateColumnInput,
        ),
      );
    },
  );

  project.post(
    '/columns/:columnId/move',
    requireRole('MEMBER'),
    validate(moveColumnSchema),
    async (req, res) => {
      res
        .status(201)
        .json(
          await columns.move(
            currentProject(req),
            currentUser(req).id,
            param(req, 'columnId'),
            req.body as MoveColumnInput,
          ),
        );
    },
  );

  project.delete('/columns/:columnId', requireRole('ADMIN'), async (req, res) => {
    await columns.remove(currentProject(req), currentUser(req).id, param(req, 'columnId'));
    res.status(204).end();
  });

  /* ---------------------------------- tasks ---------------------------------- */

  project.get('/tasks/:taskId', async (req, res) => {
    res.json(await tasks.get(currentProject(req), param(req, 'taskId')));
  });

  project.post('/tasks', requireRole('MEMBER'), validate(createTaskSchema), async (req, res) => {
    res
      .status(201)
      .json(
        await tasks.create(
          currentMembership(req),
          currentProject(req),
          currentUser(req),
          req.body as CreateTaskInput,
        ),
      );
  });

  project.patch(
    '/tasks/:taskId',
    requireRole('MEMBER'),
    validate(updateTaskSchema),
    async (req, res) => {
      res.json(
        await tasks.update(
          currentMembership(req),
          currentProject(req),
          currentUser(req),
          param(req, 'taskId'),
          req.body as UpdateTaskInput,
        ),
      );
    },
  );

  project.post(
    '/tasks/:taskId/move',
    requireRole('MEMBER'),
    validate(moveTaskSchema),
    async (req, res) => {
      res
        .status(201)
        .json(
          await tasks.move(
            currentProject(req),
            currentUser(req).id,
            param(req, 'taskId'),
            req.body as MoveTaskInput,
          ),
        );
    },
  );

  project.delete('/tasks/:taskId', requireRole('MEMBER'), async (req, res) => {
    await tasks.remove(currentProject(req), currentUser(req).id, param(req, 'taskId'));
    res.status(204).end();
  });

  /* --------------------------------- comments -------------------------------- */

  project.get('/tasks/:taskId/comments', async (req, res) => {
    res.json(await comments.list(currentProject(req), param(req, 'taskId')));
  });

  project.post(
    '/tasks/:taskId/comments',
    requireRole('MEMBER'),
    validate(createCommentSchema),
    async (req, res) => {
      res
        .status(201)
        .json(
          await comments.create(
            currentProject(req),
            param(req, 'taskId'),
            currentUser(req),
            req.body as CreateCommentInput,
          ),
        );
    },
  );

  // Author-or-admin is checked inside the service, against the comment row.
  project.delete('/tasks/:taskId/comments/:commentId', async (req, res) => {
    await comments.remove(
      currentProject(req),
      currentMembership(req),
      currentUser(req).id,
      param(req, 'taskId'),
      param(req, 'commentId'),
    );
    res.status(204).end();
  });

  /* ---------------------------------- labels --------------------------------- */

  project.get('/labels', async (req, res) => {
    res.json(await labels.list(currentProject(req)));
  });

  project.post('/labels', requireRole('MEMBER'), validate(createLabelSchema), async (req, res) => {
    res.status(201).json(await labels.create(currentProject(req), req.body as CreateLabelInput));
  });

  project.patch(
    '/labels/:labelId',
    requireRole('MEMBER'),
    validate(updateLabelSchema),
    async (req, res) => {
      res.json(
        await labels.update(
          currentProject(req),
          param(req, 'labelId'),
          req.body as UpdateLabelInput,
        ),
      );
    },
  );

  project.delete('/labels/:labelId', requireRole('ADMIN'), async (req, res) => {
    await labels.remove(currentProject(req), param(req, 'labelId'));
    res.status(204).end();
  });

  return workspace;
}

const pushSchema = z.object({
  event: z.string().min(1),
  payload: z.unknown(),
  actorId: z.string().uuid(),
});
const removedSchema = z.object({ userId: z.string().uuid() });

/** `/internal/*` — the API other services call. */
export function internalRoutes(
  prisma: PrismaClient,
  projects: ProjectsService,
  realtime: Realtime,
): Router {
  const router = Router();

  /** document-service: does this project exist in this organization? */
  router.get('/projects/:projectId', async (req, res) => {
    const organizationId =
      typeof req.query.organizationId === 'string' ? req.query.organizationId : '';
    const project = organizationId
      ? await projects.findInOrganization(param(req, 'projectId'), organizationId)
      : null;
    if (!project) {
      throw new NotFoundException({ error: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }
    res.json(project);
  });

  /** notification-service: deliver a live event to one user's open tabs. */
  router.post('/realtime/users/:userId', validate(pushSchema), (req, res) => {
    const body = req.body as z.infer<typeof pushSchema>;
    realtime.broadcastToUser(
      param(req, 'userId'),
      body.event as ServerEventName,
      body.payload,
      body.actorId,
    );
    res.status(202).json({ delivered: true });
  });

  /** auth-service: the user changed or reset their password — close their sockets. */
  router.post('/realtime/users/:userId/disconnect', (req, res) => {
    res.json({ disconnected: realtime.disconnectUser(param(req, 'userId')) });
  });

  /**
   * organization-service: a member left or was removed. Their task assignments go
   * (the cascade the monolith's foreign key did) and their sockets leave every
   * project room in that organization.
   */
  router.post(
    '/organizations/:organizationId/members/:memberId/removed',
    validate(removedSchema),
    async (req, res) => {
      const organizationId = param(req, 'organizationId');
      const { count } = await prisma.taskAssignee.deleteMany({
        where: { memberId: param(req, 'memberId') },
      });
      const projectIds = (
        await prisma.project.findMany({ where: { organizationId }, select: { id: true } })
      ).map((project) => project.id);
      await realtime.revokeAccess((req.body as z.infer<typeof removedSchema>).userId, projectIds);
      res.json({ unassigned: count });
    },
  );

  return router;
}

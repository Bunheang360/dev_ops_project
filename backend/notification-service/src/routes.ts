import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  NotFoundException,
  currentMembership,
  currentUser,
  param,
  requireOrg,
  validate,
  type MembershipResolver,
} from '@worksync/service-kit';
import type { MailService } from './mail.service';
import type { NotificationsService, NotifyInput } from './notifications.service';

/** `/api/organizations/:orgSlug/notifications` — the signed-in user's inbox in one workspace. */
export function notificationRoutes(
  notifications: NotificationsService,
  requireAuth: RequestHandler,
  resolveMembership: MembershipResolver,
): Router {
  const router = Router({ mergeParams: true });
  router.use(requireAuth, requireOrg(resolveMembership));

  router.get('/', async (req, res) => {
    res.json(await notifications.list(currentMembership(req).organizationId, currentUser(req).id));
  });

  router.patch('/:notificationId/read', async (req, res) => {
    res.json(
      await notifications.markRead(
        currentMembership(req).organizationId,
        currentUser(req).id,
        param(req, 'notificationId'),
      ),
    );
  });

  router.post('/read-all', async (req, res) => {
    res
      .status(201)
      .json(
        await notifications.markAllRead(currentMembership(req).organizationId, currentUser(req).id),
      );
  });

  return router;
}

const notifySchema = z.object({
  organizationId: z.string().uuid(),
  projectId: z.string().uuid(),
  taskId: z.string().uuid(),
  type: z.enum(['TASK_ASSIGNED', 'COMMENT_ADDED']),
  recipientIds: z.array(z.string().uuid()).max(500),
  actor: z.object({ id: z.string().uuid(), name: z.string(), avatarUrl: z.string().nullable() }),
  project: z.object({ id: z.string().uuid(), name: z.string() }),
  task: z.object({ id: z.string().uuid(), key: z.string(), title: z.string() }),
});

/** Template name in the URL → MailService method. */
const TEMPLATES = {
  welcome: 'sendWelcome',
  'email-verification': 'sendEmailVerification',
  'password-reset': 'sendPasswordReset',
  'password-changed': 'sendPasswordChanged',
  'email-change-requested': 'sendEmailChangeRequested',
  'email-changed': 'sendEmailChanged',
  'suspicious-activity': 'sendSuspiciousActivity',
  'oauth-linked': 'sendOauthLinked',
  invitation: 'sendInvitation',
} as const satisfies Record<string, keyof MailService>;

const mailParamsSchema = z.object({ to: z.string().email() }).passthrough();

/**
 * `/internal/*`
 *  - `POST /notifications` — from project-service when a task is assigned or commented on.
 *  - `DELETE /projects/:projectId` — from project-service when a project is deleted.
 *  - `POST /mail/:template` — from auth-service and organization-service.
 */
export function internalRoutes(notifications: NotificationsService, mail: MailService): Router {
  const router = Router();

  router.post('/notifications', validate(notifySchema), async (req, res) => {
    res.status(201).json(await notifications.notify(req.body as NotifyInput));
  });

  router.delete('/projects/:projectId', async (req, res) => {
    res.json(await notifications.deleteForProject(param(req, 'projectId')));
  });

  router.get('/mail/status', (_req, res) => {
    res.json({ configured: mail.configured });
  });

  router.post('/mail/:template', validate(mailParamsSchema), async (req, res) => {
    const template = param(req, 'template');
    const method = TEMPLATES[template as keyof typeof TEMPLATES];
    if (!method) {
      throw new NotFoundException({
        error: 'TEMPLATE_UNKNOWN',
        message: `No template ${template}`,
      });
    }
    // MailService resolves even when delivery fails, so this is always 202.
    await (mail[method] as (params: unknown) => Promise<void>).call(mail, req.body);
    res.status(202).json({ accepted: true });
  });

  return router;
}

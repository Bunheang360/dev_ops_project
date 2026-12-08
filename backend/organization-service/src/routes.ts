import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import {
  inviteSchema,
  updateMemberRoleSchema,
  type InviteInput,
  type UpdateMemberRoleInput,
} from '@worksync/shared';
import {
  NotFoundException,
  currentMembership,
  currentUser,
  param,
  requireOrg,
  requireRole,
  throttle,
  validate,
} from '@worksync/service-kit';
import type { OrganizationsService } from './organizations.service';

/**
 * `/api/organizations/:orgSlug` — the workspace itself, its members and its
 * invitations. Middleware order on every route: requireAuth → requireOrg
 * (tenancy) → requireRole (permission).
 *
 * The gateway sends `/projects`, `/dashboard` and `/notifications` under the same
 * prefix to other services; only what is left lands here.
 */
export function organizationRoutes(
  organizations: OrganizationsService,
  requireAuth: RequestHandler,
): Router {
  const router = Router({ mergeParams: true });
  router.use(
    requireAuth,
    requireOrg((slug, userId) => organizations.resolveMembership(slug, userId)),
  );

  router.get('/', async (req, res) => {
    res.json(await organizations.get(currentMembership(req)));
  });

  router.get('/members', async (req, res) => {
    res.json(await organizations.listMembers(currentMembership(req)));
  });

  router.get('/invitations', requireRole('ADMIN'), async (req, res) => {
    res.json(await organizations.listInvitations(currentMembership(req)));
  });

  // The seat check is inside the service: a viewer invitation spends a guest seat
  // and anything else a member seat, which is only known once the body is read.
  router.post('/invitations', requireRole('ADMIN'), validate(inviteSchema), async (req, res) => {
    res
      .status(201)
      .json(
        await organizations.invite(
          currentMembership(req),
          currentUser(req),
          req.body as InviteInput,
        ),
      );
  });

  router.delete('/invitations/:invitationId', requireRole('ADMIN'), async (req, res) => {
    await organizations.revokeInvitation(currentMembership(req), param(req, 'invitationId'));
    res.status(204).end();
  });

  router.patch(
    '/members/:memberId',
    requireRole('ADMIN'),
    validate(updateMemberRoleSchema),
    async (req, res) => {
      res.json(
        await organizations.updateMemberRole(
          currentMembership(req),
          param(req, 'memberId'),
          (req.body as UpdateMemberRoleInput).role,
        ),
      );
    },
  );

  router.delete('/members/:memberId', requireRole('ADMIN'), async (req, res) => {
    await organizations.removeMember(
      currentMembership(req),
      param(req, 'memberId'),
      currentUser(req).id,
    );
    res.status(204).end();
  });

  /** Leaving is a member's own decision, so it needs no elevated role. */
  router.post('/leave', async (req, res) => {
    await organizations.leave(currentMembership(req), currentUser(req).id);
    res.status(204).end();
  });

  return router;
}

/**
 * `/api/invitations/:token` — keyed by token, not slug: the invitee is not a
 * member yet. The token itself is the authorization.
 */
export function invitationRoutes(
  organizations: OrganizationsService,
  requireAuth: RequestHandler,
): Router {
  const router = Router();

  // Public so the accept screen can say "Alex invited you to Acme" before sign-in.
  // Rate limited because it confirms whether a token is valid.
  router.get('/:token', throttle(20, 60_000), async (req, res) => {
    res.json(await organizations.describeInvitation(param(req, 'token')));
  });

  router.post('/:token/accept', requireAuth, async (req, res) => {
    res.json(await organizations.acceptInvitation(param(req, 'token'), currentUser(req)));
  });

  return router;
}

const createOrganizationSchema = z.object({
  name: z.string().trim().min(1).max(80),
  ownerUserId: z.string().uuid(),
});
const consumeInvitationSchema = z.object({
  userId: z.string().uuid(),
  email: z.string().email(),
});
const membersBatchSchema = z.object({
  organizationId: z.string().uuid(),
  memberIds: z.array(z.string().uuid()).max(500),
});

/** `/internal/*` — the API other services call. */
export function internalRoutes(organizations: OrganizationsService): Router {
  const router = Router();

  /** Every org-scoped request in project/document/notification-service passes through here. */
  router.get('/memberships/resolve', async (req, res) => {
    const orgSlug = typeof req.query.orgSlug === 'string' ? req.query.orgSlug : '';
    const organizationId =
      typeof req.query.organizationId === 'string' ? req.query.organizationId : '';
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';
    const uuid = /^[0-9a-f-]{36}$/i;

    let membership = null;
    if (userId && uuid.test(userId)) {
      if (orgSlug) membership = await organizations.resolveMembership(orgSlug, userId);
      else if (uuid.test(organizationId)) {
        membership = await organizations.resolveMembershipById(organizationId, userId);
      }
    }
    if (!membership) {
      throw new NotFoundException({ error: 'NOT_A_MEMBER', message: 'No such membership.' });
    }
    res.json(membership);
  });

  router.get('/users/:userId/memberships', async (req, res) => {
    res.json(await organizations.membershipsForUser(param(req, 'userId')));
  });

  router.post('/organizations', validate(createOrganizationSchema), async (req, res) => {
    const body = req.body as z.infer<typeof createOrganizationSchema>;
    res.status(201).json(await organizations.createOrganization(body.name, body.ownerUserId));
  });

  router.get('/invitations/:token', async (req, res) => {
    res.json(await organizations.invitationForSignup(param(req, 'token')));
  });

  router.post(
    '/invitations/:token/register',
    validate(consumeInvitationSchema),
    async (req, res) => {
      const body = req.body as z.infer<typeof consumeInvitationSchema>;
      res.json(
        await organizations.consumeInvitationForNewUser(
          param(req, 'token'),
          body.userId,
          body.email,
        ),
      );
    },
  );

  router.post('/members/batch', validate(membersBatchSchema), async (req, res) => {
    const body = req.body as z.infer<typeof membersBatchSchema>;
    res.json(await organizations.membersBatch(body.organizationId, body.memberIds));
  });

  return router;
}

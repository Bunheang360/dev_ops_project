import { randomBytes } from 'node:crypto';
import type { InviteInput, LimitKey, PlanId, Role } from '@worksync/shared';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  assertWithinLimit,
  hashToken,
  isUnlimitedFor,
  type InternalClient,
  type MailClient,
  type RequestMembership,
  type RequestUser,
} from '@worksync/service-kit';
import { Prisma, type PrismaClient } from './db';
import type { Env } from './env';
import { People } from './people';

type Store = PrismaClient | Prisma.TransactionClient;

const INVITATION_INVALID = {
  error: 'INVITATION_INVALID',
  message: 'This invitation link is no longer valid. Ask for a new one.',
};
const INVITATION_EXPIRED = {
  error: 'INVITATION_EXPIRED',
  message: 'This invitation has expired. Ask for a new one.',
};

export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: Pick<Env, 'APP_URL' | 'INVITE_TTL_DAYS' | 'DEFAULT_ORG_PLAN'>,
    private readonly people: People,
    private readonly mail: MailClient,
    /** project-service: told when someone leaves, so it can drop their assignments and live sockets. */
    private readonly projects: InternalClient,
  ) {}

  /* ------------------------------ public API ------------------------------ */

  async get(membership: RequestMembership) {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: membership.organizationId },
      select: {
        id: true,
        name: true,
        slug: true,
        plan: true,
        createdAt: true,
        _count: { select: { members: true } },
      },
    });

    const { _count, ...rest } = organization;
    return { ...rest, memberCount: _count.members, yourRole: membership.role };
  }

  async listMembers(membership: RequestMembership) {
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId: membership.organizationId },
      select: { id: true, role: true, createdAt: true, userId: true },
      orderBy: [{ role: 'desc' }, { createdAt: 'asc' }],
    });

    const profiles = await this.people.byId(members.map((member) => member.userId));

    return members.map((member) => ({
      id: member.id,
      role: member.role,
      joinedAt: member.createdAt,
      user: People.pick(profiles, member.userId),
    }));
  }

  async listInvitations(membership: RequestMembership) {
    const invitations = await this.prisma.invitation.findMany({
      where: { organizationId: membership.organizationId, status: 'PENDING' },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
        invitedById: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const profiles = await this.people.byId(invitations.map((i) => i.invitedById));
    return invitations.map(({ invitedById, ...invitation }) => ({
      ...invitation,
      invitedBy: { name: People.pick(profiles, invitedById).name },
    }));
  }

  async invite(membership: RequestMembership, inviter: RequestUser, input: InviteInput) {
    // Viewers are free guests; everyone else takes a member seat.
    const quotaKey: LimitKey = input.role === 'VIEWER' ? 'guests' : 'members';
    // The database stores only a hash. The plaintext leaves twice: in the email,
    // and once to the admin who sent it, so the link can be handed over directly
    // when no mail relay is configured (local dev, a classroom demo).
    const token = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + this.config.INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);

    // Asking auth-service happens before the transaction — no network call
    // should hold a serializable transaction open.
    const existingUser = await this.people.findByEmail(input.email);

    const invitation = await this.prisma.$transaction(
      async (tx) => {
        if (existingUser) {
          const existingMember = await tx.organizationMember.findFirst({
            where: { organizationId: membership.organizationId, userId: existingUser.id },
            select: { id: true },
          });
          if (existingMember) {
            throw new ConflictException({
              error: 'ALREADY_MEMBER',
              message: 'That person is already in this workspace.',
              fields: { email: 'Already a member of this workspace.' },
            });
          }
        }

        const prior = await tx.invitation.findUnique({
          where: {
            organizationId_email: { organizationId: membership.organizationId, email: input.email },
          },
          select: { status: true, role: true, expiresAt: true },
        });
        // Re-sending a live invitation for the same kind of seat spends nothing new.
        const alreadyConsumesSeat =
          prior?.status === 'PENDING' &&
          prior.expiresAt > new Date() &&
          (prior.role === 'VIEWER') === (input.role === 'VIEWER');

        if (!alreadyConsumesSeat) {
          await this.assertSeatAvailable(tx, membership.organizationId, membership.plan, quotaKey);
        }

        return tx.invitation.upsert({
          where: {
            organizationId_email: { organizationId: membership.organizationId, email: input.email },
          },
          create: {
            organizationId: membership.organizationId,
            email: input.email,
            role: input.role,
            tokenHash,
            expiresAt,
            invitedById: inviter.id,
          },
          update: {
            role: input.role,
            tokenHash,
            expiresAt,
            status: 'PENDING',
            acceptedAt: null,
            invitedById: inviter.id,
          },
          select: { id: true, email: true, role: true, expiresAt: true, createdAt: true },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: membership.organizationId },
      select: { name: true },
    });

    const acceptUrl = `${this.config.APP_URL}/invite/${token}`;
    await this.mail.sendInvitation({
      to: input.email,
      organizationName: organization.name,
      inviterName: inviter.name,
      acceptUrl,
    });

    return { ...invitation, acceptUrl };
  }

  async revokeInvitation(membership: RequestMembership, invitationId: string) {
    const result = await this.prisma.invitation.updateMany({
      where: { id: invitationId, organizationId: membership.organizationId, status: 'PENDING' },
      data: { status: 'REVOKED' },
    });

    if (result.count === 0) {
      throw new NotFoundException({
        error: 'INVITATION_NOT_FOUND',
        message: 'That invitation no longer exists.',
      });
    }
  }

  /** Details for the accept-invite screen, before the user commits to joining. */
  async describeInvitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        invitedById: true,
        organization: { select: { name: true, slug: true } },
      },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new NotFoundException(INVITATION_INVALID);
    }
    if (invitation.expiresAt < new Date()) {
      throw new BadRequestException(INVITATION_EXPIRED);
    }

    const [existingUser, inviters] = await Promise.all([
      this.people.findByEmail(invitation.email),
      this.people.byId([invitation.invitedById]),
    ]);

    return {
      email: invitation.email,
      role: invitation.role,
      organizationName: invitation.organization.name,
      organizationSlug: invitation.organization.slug,
      invitedByName: People.pick(inviters, invitation.invitedById).name,
      /** Tells the client whether to show a sign-in form or a create-account form. */
      requiresSignup: !existingUser,
    };
  }

  /** Accepts an invitation for an existing, signed-in user. */
  async acceptInvitation(token: string, user: RequestUser) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        email: true,
        role: true,
        status: true,
        expiresAt: true,
        organizationId: true,
        organization: { select: { slug: true, name: true } },
      },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new NotFoundException(INVITATION_INVALID);
    }

    if (invitation.expiresAt < new Date()) {
      await this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: 'EXPIRED' },
      });
      throw new BadRequestException(INVITATION_EXPIRED);
    }

    // Letting a different account claim the invitation would hand a seat to
    // whoever forwarded the email.
    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException({
        error: 'INVITATION_EMAIL_MISMATCH',
        message: `This invitation was sent to ${invitation.email}. Sign in with that address to accept it.`,
      });
    }

    await this.prisma.$transaction([
      this.prisma.organizationMember.upsert({
        where: {
          userId_organizationId: { userId: user.id, organizationId: invitation.organizationId },
        },
        create: {
          userId: user.id,
          organizationId: invitation.organizationId,
          role: invitation.role,
        },
        update: {},
      }),
      this.prisma.invitation.update({
        where: { id: invitation.id },
        data: { status: 'ACCEPTED', acceptedAt: new Date() },
      }),
    ]);

    return {
      organizationSlug: invitation.organization.slug,
      organizationName: invitation.organization.name,
      role: invitation.role,
    };
  }

  async updateMemberRole(membership: RequestMembership, memberId: string, role: Role) {
    const updated = await this.prisma.$transaction(async (tx) => {
      // Serialises role changes per organization so two admins cannot both
      // demote the last two owners at once.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${membership.organizationId}))`;
      const target = await tx.organizationMember.findFirst({
        where: { id: memberId, organizationId: membership.organizationId },
        select: { id: true, role: true, userId: true },
      });

      if (!target) {
        throw new NotFoundException({
          error: 'MEMBER_NOT_FOUND',
          message: 'That person is not in this workspace.',
        });
      }
      if ((target.role === 'OWNER' || role === 'OWNER') && membership.role !== 'OWNER') {
        throw new ForbiddenException({
          error: 'OWNER_ONLY',
          message: 'Only the workspace owner can change owner roles.',
        });
      }
      if (target.role === 'OWNER' && role !== 'OWNER') {
        await this.assertNotLastOwner(membership.organizationId, tx);
      }

      // Moving across the viewer line spends a different kind of seat.
      if ((target.role === 'VIEWER') !== (role === 'VIEWER')) {
        const quotaKey: LimitKey = role === 'VIEWER' ? 'guests' : 'members';
        await this.assertSeatAvailable(tx, membership.organizationId, membership.plan, quotaKey);
      }

      return tx.organizationMember.update({
        where: { id: target.id },
        data: { role },
        select: { id: true, role: true, userId: true },
      });
    });

    const profiles = await this.people.byId([updated.userId]);
    return { id: updated.id, role: updated.role, user: People.pick(profiles, updated.userId) };
  }

  async removeMember(membership: RequestMembership, memberId: string, actingUserId: string) {
    const removed = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${membership.organizationId}))`;
      const target = await tx.organizationMember.findFirst({
        where: { id: memberId, organizationId: membership.organizationId },
        select: { id: true, role: true, userId: true },
      });

      if (!target) {
        throw new NotFoundException({
          error: 'MEMBER_NOT_FOUND',
          message: 'That person is not in this workspace.',
        });
      }
      if (target.userId === actingUserId) {
        throw new BadRequestException({
          error: 'CANNOT_REMOVE_SELF',
          message: 'Use "Leave workspace" to remove yourself.',
        });
      }
      if (target.role === 'OWNER' && membership.role !== 'OWNER') {
        throw new ForbiddenException({
          error: 'OWNER_ONLY',
          message: 'Only the workspace owner can remove another owner.',
        });
      }
      if (target.role === 'OWNER') await this.assertNotLastOwner(membership.organizationId, tx);

      await tx.organizationMember.delete({ where: { id: target.id } });
      return target;
    });

    this.announceRemoval(membership.organizationId, removed.id, removed.userId);
  }

  async leave(membership: RequestMembership, userId: string) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${membership.organizationId}))`;
      if (membership.role === 'OWNER') {
        await this.assertNotLastOwner(membership.organizationId, tx);
      }
      await tx.organizationMember.deleteMany({
        where: { organizationId: membership.organizationId, userId },
      });
    });

    this.announceRemoval(membership.organizationId, membership.memberId, userId);
  }

  /**
   * In the monolith, deleting a member cascaded into their task assignments and
   * the realtime gateway kicked them out of project rooms. Those now live in
   * project-service, so it is told over HTTP. Fire-and-forget: the membership is
   * already gone, which is what the security boundary depends on — every other
   * service re-checks membership on each request.
   */
  private announceRemoval(organizationId: string, memberId: string, userId: string): void {
    this.projects.notify(
      'POST',
      `/internal/organizations/${organizationId}/members/${memberId}/removed`,
      { userId },
    );
  }

  /* ---------------------------- internal API ---------------------------- */

  /** The membership check behind every other service's `requireOrg`. */
  async resolveMembership(orgSlug: string, userId: string): Promise<RequestMembership | null> {
    return this.findMembership({ userId, organization: { slug: orgSlug } });
  }

  /** Same check keyed by organization id — project-service's socket room check has no slug. */
  async resolveMembershipById(
    organizationId: string,
    userId: string,
  ): Promise<RequestMembership | null> {
    return this.findMembership({ userId, organizationId });
  }

  private async findMembership(
    where: Prisma.OrganizationMemberWhereInput,
  ): Promise<RequestMembership | null> {
    const membership = await this.prisma.organizationMember.findFirst({
      where,
      select: {
        id: true,
        role: true,
        organization: { select: { id: true, slug: true, plan: true } },
      },
    });
    if (!membership) return null;

    return {
      organizationId: membership.organization.id,
      organizationSlug: membership.organization.slug,
      role: membership.role as Role,
      plan: membership.organization.plan as PlanId,
      memberId: membership.id,
    };
  }

  /** Every workspace a user belongs to — auth-service returns this on login and refresh. */
  async membershipsForUser(userId: string) {
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId },
      select: {
        role: true,
        organization: {
          select: {
            id: true,
            name: true,
            slug: true,
            plan: true,
            _count: { select: { members: true } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return memberships.map((m) => ({
      id: m.organization.id,
      name: m.organization.name,
      slug: m.organization.slug,
      plan: m.organization.plan,
      role: m.role,
      memberCount: m.organization._count.members,
    }));
  }

  /** Creates a workspace with its creator as OWNER — called by auth-service at signup. */
  async createOrganization(name: string, ownerUserId: string) {
    const slug = await this.uniqueSlug(name);
    return this.prisma.organization.create({
      data: {
        name,
        slug,
        plan: this.config.DEFAULT_ORG_PLAN,
        members: { create: { userId: ownerUserId, role: 'OWNER' } },
      },
      select: { id: true, name: true, slug: true, plan: true },
    });
  }

  /** Validates an invitation before auth-service creates the invitee's account. */
  async invitationForSignup(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        email: true,
        status: true,
        expiresAt: true,
        organizationId: true,
        organization: { select: { slug: true } },
      },
    });

    if (!invitation || invitation.status !== 'PENDING') {
      throw new NotFoundException(INVITATION_INVALID);
    }
    if (invitation.expiresAt <= new Date()) {
      throw new BadRequestException(INVITATION_EXPIRED);
    }

    return {
      id: invitation.id,
      email: invitation.email,
      organizationId: invitation.organizationId,
      organizationSlug: invitation.organization.slug,
    };
  }

  /**
   * Second half of invite-signup: auth-service has just created the account; this
   * adds the membership and consumes the invitation in one serializable
   * transaction, so the same link can never be used twice.
   */
  async consumeInvitationForNewUser(token: string, userId: string, email: string) {
    const tokenHash = hashToken(token);

    return this.prisma.$transaction(
      async (tx) => {
        const invitation = await tx.invitation.findUnique({
          where: { tokenHash },
          select: {
            id: true,
            email: true,
            role: true,
            status: true,
            expiresAt: true,
            organizationId: true,
            organization: { select: { slug: true } },
          },
        });
        const now = new Date();

        if (!invitation || invitation.status !== 'PENDING') {
          throw new NotFoundException(INVITATION_INVALID);
        }
        if (invitation.expiresAt <= now) {
          throw new BadRequestException(INVITATION_EXPIRED);
        }
        if (invitation.email.toLowerCase() !== email.toLowerCase()) {
          throw new ForbiddenException({
            error: 'INVITATION_EMAIL_MISMATCH',
            message: `This invitation was sent to ${invitation.email}.`,
          });
        }

        await tx.organizationMember.create({
          data: { userId, organizationId: invitation.organizationId, role: invitation.role },
        });

        const consumed = await tx.invitation.updateMany({
          where: { id: invitation.id, status: 'PENDING', expiresAt: { gt: now } },
          data: { status: 'ACCEPTED', acceptedAt: now },
        });
        if (consumed.count !== 1) {
          throw new ConflictException({
            error: 'INVITATION_INVALID',
            message: 'This invitation was already used. Ask for a new one.',
          });
        }

        return { organizationSlug: invitation.organization.slug };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  }

  /**
   * Members by id, with their profile — project-service uses this for assignee
   * names and to check that an assignee really belongs to the organization.
   */
  async membersBatch(organizationId: string, memberIds: string[]) {
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId, id: { in: [...new Set(memberIds)] } },
      select: { id: true, userId: true, role: true },
    });

    const profiles = await this.people.byId(members.map((member) => member.userId));
    return members.map((member) => ({
      ...member,
      user: People.pick(profiles, member.userId),
    }));
  }

  /* ------------------------------- helpers ------------------------------- */

  /**
   * Seats count pending invitations as well as members: an invitation is a seat
   * already promised. Viewers are guests and counted separately.
   */
  private async assertSeatAvailable(
    store: Store,
    organizationId: string,
    plan: PlanId,
    key: 'members' | 'guests',
  ): Promise<void> {
    if (isUnlimitedFor(plan, key)) return;

    const roleFilter =
      key === 'guests' ? { equals: 'VIEWER' as const } : { not: 'VIEWER' as const };
    const [members, pending] = await Promise.all([
      store.organizationMember.count({ where: { organizationId, role: roleFilter } }),
      store.invitation.count({
        where: {
          organizationId,
          status: 'PENDING',
          expiresAt: { gt: new Date() },
          role: roleFilter,
        },
      }),
    ]);

    assertWithinLimit(plan, key, members + pending);
  }

  /** An organization with no owner has nobody who can manage it, so the last owner stays. */
  private async assertNotLastOwner(organizationId: string, store: Store): Promise<void> {
    const owners = await store.organizationMember.count({
      where: { organizationId, role: 'OWNER' },
    });

    if (owners <= 1) {
      throw new BadRequestException({
        error: 'LAST_OWNER',
        message:
          'This workspace needs at least one owner. Make someone else an owner first, then try again.',
      });
    }
  }

  /** Slugifies a workspace name and appends a suffix until it is unique. */
  private async uniqueSlug(name: string): Promise<string> {
    const base =
      name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 40) || 'workspace';

    let candidate = base;
    for (let attempt = 0; attempt < 25; attempt++) {
      const taken = await this.prisma.organization.findUnique({
        where: { slug: candidate },
        select: { id: true },
      });
      if (!taken) return candidate;
      candidate = `${base}-${randomBytes(2).toString('hex')}`;
    }

    throw new BadRequestException({
      error: 'SLUG_UNAVAILABLE',
      message: 'Could not create a workspace address. Try a different name.',
    });
  }
}

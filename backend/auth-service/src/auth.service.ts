import * as argon2 from 'argon2';
import { randomBytes } from 'node:crypto';
import type { LoginInput, RegisterInput } from '@worksync/shared';
import {
  ConflictException,
  InternalClient,
  Logger,
  NotFoundException,
  UnauthorizedException,
  type RequestUser,
} from '@worksync/service-kit';
import type { PrismaClient } from './db';

/**
 * Argon2id parameters. Deliberately above the library defaults: 19 MiB of memory
 * and 2 passes is the OWASP baseline, which makes GPU-parallel cracking expensive
 * while staying well under 100ms per hash on a small server.
 */
const ARGON_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
};

/**
 * A pre-computed hash of a throwaway value. Used to burn the same CPU time when an
 * email does not exist as when it does — otherwise the response time alone tells an
 * attacker which addresses are registered.
 */
let dummyHash: string | null = null;

export interface Membership {
  id: string;
  name: string;
  slug: string;
  plan: string;
  role: string;
  memberCount: number;
}

interface InvitationSummary {
  id: string;
  email: string;
  organizationId: string;
  organizationSlug: string;
}

export class AuthService {
  private readonly logger = new Logger('AuthService');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly organizations: InternalClient,
  ) {}

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, ARGON_OPTIONS);
  }

  /**
   * Creates the user, then asks organization-service to create their first
   * workspace with them as OWNER.
   *
   * In the monolith both rows were written in one transaction. Across two
   * databases that is impossible, so this is a two-step saga with compensation:
   * if the workspace cannot be created, the user row is deleted again, so a
   * failed signup never leaves an account that has nowhere to work.
   */
  async register(input: RegisterInput): Promise<RequestUser> {
    const existing = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException({
        error: 'EMAIL_TAKEN',
        message: 'An account with this email already exists.',
        fields: { email: 'This email is already registered. Try signing in instead.' },
      });
    }

    const passwordHash = await this.hashPassword(input.password);
    const user = await this.prisma.user.create({
      data: { email: input.email, name: input.name, passwordHash },
      select: { id: true, email: true, name: true },
    });

    await this.createFirstWorkspace(user.id, input.organizationName);
    return user;
  }

  private async createFirstWorkspace(userId: string, name: string): Promise<void> {
    try {
      await this.organizations.post('/internal/organizations', { name, ownerUserId: userId });
    } catch (error) {
      this.logger.warn(`Workspace creation failed; rolling back user ${userId}`);
      await this.prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
      throw error;
    }
  }

  /**
   * Account creation for someone arriving from an invitation link. The invitation
   * supplies the email — the client cannot choose it — and no new workspace is
   * created. Same saga shape as `register`: user first, then organization-service
   * consumes the invitation and adds the membership; a failure there deletes the
   * user again.
   */
  async registerFromInvitation(token: string, name: string, password: string) {
    const invitation = await this.organizations.get<InvitationSummary>(
      `/internal/invitations/${encodeURIComponent(token)}`,
    );

    const existing = await this.prisma.user.findUnique({
      where: { email: invitation.email },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException({
        error: 'EMAIL_TAKEN',
        message: 'You already have an account. Sign in to accept this invitation.',
      });
    }

    const passwordHash = await this.hashPassword(password);
    const user = await this.prisma.user.create({
      // Arriving through the emailed link proves the mailbox.
      data: { email: invitation.email, name, passwordHash, emailVerified: true },
      select: { id: true, email: true, name: true },
    });

    try {
      await this.organizations.post(`/internal/invitations/${encodeURIComponent(token)}/register`, {
        userId: user.id,
        email: user.email,
      });
    } catch (error) {
      await this.prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
      throw error;
    }

    return { user, organizationSlug: invitation.organizationSlug };
  }

  /**
   * Finds, links or creates the WorkSync account behind a verified Google identity.
   *
   *  1. The Google subject is already linked — signing in, nothing to decide.
   *  2. The subject is new but the address matches an existing account. The two
   *     are linked. Safe *only* because Google asserted the address is verified
   *     (the caller rejects unverified ones before reaching here).
   *  3. Neither exists — a new user plus their first workspace.
   */
  async resolveGoogleUser(identity: {
    subject: string;
    email: string;
    name: string;
    picture?: string;
  }): Promise<{
    user: RequestUser;
    outcome: 'signed-in' | 'linked' | 'created';
    organizationName?: string;
  }> {
    const linkedAccount = await this.prisma.oAuthAccount.findUnique({
      where: {
        provider_providerAccountId: { provider: 'GOOGLE', providerAccountId: identity.subject },
      },
      select: { id: true, user: { select: { id: true, email: true, name: true } } },
    });

    if (linkedAccount) {
      await this.prisma.oAuthAccount.update({
        where: { id: linkedAccount.id },
        data: { lastUsedAt: new Date(), email: identity.email },
      });
      return { user: linkedAccount.user, outcome: 'signed-in' };
    }

    const existing = await this.prisma.user.findUnique({
      where: { email: identity.email },
      select: { id: true, email: true, name: true },
    });

    if (existing) {
      await this.prisma.$transaction([
        this.prisma.oAuthAccount.create({
          data: {
            userId: existing.id,
            provider: 'GOOGLE',
            providerAccountId: identity.subject,
            email: identity.email,
            lastUsedAt: new Date(),
          },
        }),
        this.prisma.user.update({
          where: { id: existing.id },
          data: { emailVerified: true },
        }),
      ]);

      return { user: existing, outcome: 'linked' };
    }

    const organizationName = `${identity.name.split(' ')[0] || 'My'}'s Workspace`;

    const user = await this.prisma.user.create({
      data: {
        email: identity.email,
        name: identity.name,
        avatarUrl: identity.picture,
        emailVerified: true,
        oauthAccounts: {
          create: {
            provider: 'GOOGLE',
            providerAccountId: identity.subject,
            email: identity.email,
            lastUsedAt: new Date(),
          },
        },
      },
      select: { id: true, email: true, name: true },
    });

    await this.createFirstWorkspace(user.id, organizationName);
    return { user, outcome: 'created', organizationName };
  }

  async validateCredentials(input: LoginInput): Promise<RequestUser> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
      select: { id: true, email: true, name: true, passwordHash: true },
    });

    // A null hash (Google-only account) is handled on the same branch as "no such
    // user", and burns the same CPU, so login cannot reveal how someone signed up.
    if (!user?.passwordHash) {
      dummyHash ??= await this.hashPassword(randomBytes(24).toString('hex'));
      await argon2.verify(dummyHash, input.password).catch(() => false);
      throw this.invalidCredentials();
    }

    const valid = await argon2.verify(user.passwordHash, input.password).catch(() => false);
    if (!valid) throw this.invalidCredentials();

    return { id: user.id, email: user.email, name: user.name };
  }

  private invalidCredentials(): UnauthorizedException {
    return new UnauthorizedException({
      error: 'INVALID_CREDENTIALS',
      message:
        'That email and password combination is not right. If you signed up with Google, use Continue with Google.',
    });
  }

  async findUserById(id: string): Promise<RequestUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, email: true, name: true },
    });
    if (!user)
      throw new UnauthorizedException({ error: 'USER_NOT_FOUND', message: 'Sign in again.' });
    return user;
  }

  /**
   * Every workspace the user belongs to, for the workspace switcher. Memberships
   * live in organization-service, so this is a service-to-service call on every
   * login, refresh and `/auth/me`.
   */
  async listMemberships(userId: string): Promise<Membership[]> {
    return this.organizations.get<Membership[]>(
      `/internal/users/${encodeURIComponent(userId)}/memberships`,
    );
  }

  async describeSecurity(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        emailVerified: true,
        passwordHash: true,
        oauthAccounts: { select: { provider: true, email: true, createdAt: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException({ error: 'USER_NOT_FOUND', message: 'Sign in again.' });
    }

    return {
      emailVerified: user.emailVerified,
      hasPassword: Boolean(user.passwordHash),
      providers: user.oauthAccounts.map((account) => ({
        provider: account.provider,
        email: account.email,
        linkedAt: account.createdAt,
      })),
    };
  }

  /**
   * Removes a federated identity — but never the last way into the account. A
   * Google-created user has no password; unlinking would lock them out of a
   * workspace they own. They must set a password first.
   */
  async unlinkProvider(userId: string, provider: 'GOOGLE'): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        passwordHash: true,
        oauthAccounts: { select: { id: true, provider: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException({ error: 'USER_NOT_FOUND', message: 'Sign in again.' });
    }

    const target = user.oauthAccounts.filter((account) => account.provider === provider);

    if (target.length === 0) {
      throw new NotFoundException({
        error: 'PROVIDER_NOT_LINKED',
        message: 'That sign-in method is not linked to your account.',
      });
    }

    const remainingMethods =
      (user.passwordHash ? 1 : 0) + (user.oauthAccounts.length - target.length);

    if (remainingMethods === 0) {
      throw new ConflictException({
        error: 'LAST_SIGN_IN_METHOD',
        message: 'Set a password first — this is currently the only way to sign in.',
      });
    }

    await this.prisma.oAuthAccount.deleteMany({ where: { userId, provider } });
  }

  /* -------------------- internal API for other services -------------------- */

  /** Public profile fields for a set of users — names and avatars for member lists, comments, activity. */
  async profiles(ids: string[]) {
    if (ids.length === 0) return [];
    return this.prisma.user.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, name: true, email: true, avatarUrl: true },
    });
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, avatarUrl: true },
    });
  }
}

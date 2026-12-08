import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Logger,
  UnauthorizedException,
  type InternalClient,
  type MailClient,
} from '@worksync/service-kit';
import type { AuthService } from './auth.service';
import type { PrismaClient } from './db';
import type { Env } from './env';
import type { TokenService } from './token.service';

/**
 * Password recovery and email verification.
 *
 * Kept out of AuthService, which answers "who is this request", because these
 * flows answer "prove you still control the mailbox" — a different question with
 * a different threat model. The rules they share:
 *
 *  - Tokens are 32 random bytes, delivered once by email and stored only as a
 *    SHA-256 hash, exactly like invitations and refresh tokens.
 *  - Requesting a reset never reveals whether the address is registered. The
 *    endpoint returns the same response and does the same work either way.
 *  - Issuing a new token invalidates the previous unused ones. Two live reset
 *    links for one account doubles the window an intercepted email is useful in,
 *    and nobody legitimately needs the older one once they have asked again.
 *  - Consuming a reset signs every session out. A reset is what someone does
 *    when they suspect they have lost control of the account; leaving the
 *    attacker's refresh cookie alive would make it theatre.
 */
export type CredentialsConfig = Pick<
  Env,
  'APP_URL' | 'PASSWORD_RESET_TTL_MINUTES' | 'EMAIL_VERIFICATION_TTL_HOURS'
>;

export class CredentialsService {
  private readonly logger = new Logger('CredentialsService');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: CredentialsConfig,
    private readonly mail: MailClient,
    private readonly auth: AuthService,
    private readonly tokens: TokenService,
    /** project-service hosts the Socket.IO server; it drops a user's live sockets on request. */
    private readonly projects: InternalClient,
  ) {}

  /** Closes every open socket the user has, so a revoked session stops receiving live updates. */
  private disconnectSockets(userId: string): void {
    this.projects.notify(
      'POST',
      `/internal/realtime/users/${encodeURIComponent(userId)}/disconnect`,
    );
  }

  private static hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private static mint(): { token: string; tokenHash: string } {
    const token = randomBytes(32).toString('base64url');
    return { token, tokenHash: CredentialsService.hash(token) };
  }

  private get appUrl(): string {
    return this.config.APP_URL;
  }

  /* ------------------------------- reset ------------------------------- */

  /**
   * Always resolves, whatever the address. The caller returns 204 unconditionally
   * — the presence or absence of an account must not be observable here, and
   * that includes through an error, a delay, or a different status code.
   */
  async requestPasswordReset(email: string, ip?: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, name: true },
    });

    if (!user) {
      this.logger.debug(`Password reset requested for an address with no account.`);
      return;
    }

    const { token, tokenHash } = CredentialsService.mint();
    const ttlMinutes = this.config.PASSWORD_RESET_TTL_MINUTES;

    await this.prisma.$transaction([
      // Supersede anything still outstanding for this user.
      this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash,
          requestedIp: ip,
          expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
        },
      }),
    ]);

    await this.mail.sendPasswordReset({
      to: user.email,
      name: user.name,
      resetUrl: `${this.appUrl}/reset-password?token=${encodeURIComponent(token)}`,
    });
  }

  /** Consumes a reset token and installs the new password. Returns the user id. */
  async resetPassword(token: string, password: string, ip?: string): Promise<string> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: CredentialsService.hash(token) },
      select: {
        id: true,
        usedAt: true,
        expiresAt: true,
        user: { select: { id: true, email: true, name: true } },
      },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException({
        error: 'RESET_TOKEN_INVALID',
        message: 'That reset link has expired or has already been used. Request a new one.',
      });
    }

    const passwordHash = await this.auth.hashPassword(password);

    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: record.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException({
          error: 'RESET_TOKEN_INVALID',
          message: 'That reset link has expired or has already been used. Request a new one.',
        });
      }

      await tx.user.update({
        where: { id: record.user.id },
        data: {
          passwordHash,
          emailVerified: true,
          sessionVersion: { increment: 1 },
        },
      });
      await tx.refreshToken.updateMany({
        where: { userId: record.user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    this.disconnectSockets(record.user.id);

    await this.mail.sendPasswordChanged({
      to: record.user.email,
      name: record.user.name,
      ip,
    });

    return record.user.id;
  }

  /* ---------------------------- change password ---------------------------- */

  /**
   * Changing a password from inside the app. Requires the current one — an
   * access token alone is not enough, because a token borrowed from an unlocked
   * laptop should not be able to lock the owner out of their own account.
   *
   * The exception is an account created through Google, which has no current
   * password to supply. There, the access token *is* the proof, and the account
   * gains password sign-in for the first time.
   */
  async changePassword(params: {
    userId: string;
    currentPassword?: string;
    newPassword: string;
    ip?: string;
  }): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: params.userId },
      select: { id: true, email: true, name: true, passwordHash: true },
    });

    if (!user) {
      throw new UnauthorizedException({ error: 'USER_NOT_FOUND', message: 'Sign in again.' });
    }

    if (user.passwordHash) {
      if (!params.currentPassword) {
        throw new BadRequestException({
          error: 'CURRENT_PASSWORD_REQUIRED',
          message: 'Enter your current password.',
          fields: { currentPassword: 'Enter your current password.' },
        });
      }

      const valid = await argon2
        .verify(user.passwordHash, params.currentPassword)
        .catch(() => false);

      if (!valid) {
        throw new BadRequestException({
          error: 'CURRENT_PASSWORD_WRONG',
          message: 'That is not your current password.',
          fields: { currentPassword: 'That is not your current password.' },
        });
      }
    }

    const passwordHash = await this.auth.hashPassword(params.newPassword);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, sessionVersion: { increment: 1 } },
    });

    // Every session, including this one. The caller issues a fresh cookie
    // immediately afterwards so the person who just did this is not logged out.
    await this.tokens.revokeAllForUser(user.id);
    this.disconnectSockets(user.id);

    await this.mail.sendPasswordChanged({ to: user.email, name: user.name, ip: params.ip });
  }

  /* --------------------------- email verification --------------------------- */

  async sendVerification(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true, emailVerified: true },
    });

    if (!user || user.emailVerified) return;

    const { token, tokenHash } = CredentialsService.mint();
    const ttlHours = this.config.EMAIL_VERIFICATION_TTL_HOURS;

    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.emailVerificationToken.create({
        data: {
          userId: user.id,
          email: user.email,
          tokenHash,
          expiresAt: new Date(Date.now() + ttlHours * 3_600_000),
        },
      }),
    ]);

    await this.mail.sendEmailVerification({
      to: user.email,
      name: user.name,
      verifyUrl: this.verifyUrl(token),
    });
  }

  /**
   * Mints a verification token and returns the link instead of sending it, so a
   * fresh signup can carry it inside the welcome email rather than arriving as a
   * second message a second later.
   */
  async issueVerificationUrl(userId: string, email: string): Promise<string> {
    const { token, tokenHash } = CredentialsService.mint();
    const ttlHours = this.config.EMAIL_VERIFICATION_TTL_HOURS;

    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        email,
        tokenHash,
        expiresAt: new Date(Date.now() + ttlHours * 3_600_000),
      },
    });

    return this.verifyUrl(token);
  }

  /**
   * Consumes a verification link.
   *
   * Serves two flows, distinguished by whether the address on the token is the
   * one already on the account:
   *
   *  - **Confirmation** — same address. Marks it verified.
   *  - **Change of address** — different address, issued by `requestEmailChange`.
   *    The new address is applied *here*, on proof that mail reaches it, and
   *    never at request time. Applying it earlier would let a typo or a borrowed
   *    session move the account somewhere its owner cannot receive a reset.
   */
  async verifyEmail(token: string): Promise<void> {
    const record = await this.prisma.emailVerificationToken.findUnique({
      where: { tokenHash: CredentialsService.hash(token) },
      select: {
        id: true,
        usedAt: true,
        expiresAt: true,
        email: true,
        userId: true,
        user: { select: { email: true, name: true } },
      },
    });

    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw new BadRequestException({
        error: 'VERIFICATION_TOKEN_INVALID',
        message: 'That confirmation link has expired or has already been used.',
      });
    }

    const isChange = record.email !== record.user.email;

    if (isChange) {
      // Someone else may have claimed the address in the days since the link was
      // sent. The unique constraint would reject the update anyway; catching it
      // here turns a 500 into an explanation.
      const taken = await this.prisma.user.findUnique({
        where: { email: record.email },
        select: { id: true },
      });

      if (taken && taken.id !== record.userId) {
        throw new BadRequestException({
          error: 'EMAIL_TAKEN',
          message: 'That address now belongs to another account. Start the change again.',
        });
      }
    }

    const previousEmail = record.user.email;

    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      // Scoped by the address the token was issued against, so a link superseded
      // by a later change cannot reapply a stale address.
      this.prisma.user.updateMany({
        where: { id: record.userId, email: previousEmail },
        data: { email: record.email, emailVerified: true },
      }),
    ]);

    if (isChange) {
      // The old mailbox is told last, and unconditionally. It is the only channel
      // that still reaches the original owner if this change was not theirs.
      await this.mail.sendEmailChanged({
        to: previousEmail,
        name: record.user.name,
        newEmail: record.email,
      });
    }
  }

  /**
   * Starts a change of address. Nothing is applied until the link is opened.
   *
   * Requires the current password when the account has one — an access token
   * alone must not be able to move an account to an attacker's mailbox, which
   * would otherwise be a complete takeover via the reset flow.
   */
  async requestEmailChange(params: {
    userId: string;
    newEmail: string;
    currentPassword?: string;
  }): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: params.userId },
      select: { id: true, email: true, name: true, passwordHash: true },
    });

    if (!user) {
      throw new UnauthorizedException({ error: 'USER_NOT_FOUND', message: 'Sign in again.' });
    }

    if (user.passwordHash) {
      const valid = params.currentPassword
        ? await argon2.verify(user.passwordHash, params.currentPassword).catch(() => false)
        : false;

      if (!valid) {
        throw new BadRequestException({
          error: 'CURRENT_PASSWORD_WRONG',
          message: 'Enter your current password to change your address.',
          fields: { currentPassword: 'That is not your current password.' },
        });
      }
    }

    if (user.email === params.newEmail) {
      throw new BadRequestException({
        error: 'EMAIL_UNCHANGED',
        message: 'That is already your address.',
        fields: { newEmail: 'That is already your address.' },
      });
    }

    // Reported plainly rather than hidden. This is an authenticated action, so it
    // is a far weaker enumeration oracle than the signed-out routes guard against
    // — and silently accepting a change that can never complete is worse.
    const taken = await this.prisma.user.findUnique({
      where: { email: params.newEmail },
      select: { id: true },
    });

    if (taken) {
      throw new BadRequestException({
        error: 'EMAIL_TAKEN',
        message: 'An account already uses that address.',
        fields: { newEmail: 'An account already uses that address.' },
      });
    }

    const { token, tokenHash } = CredentialsService.mint();
    const ttlHours = this.config.EMAIL_VERIFICATION_TTL_HOURS;

    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.emailVerificationToken.create({
        data: {
          userId: user.id,
          email: params.newEmail,
          tokenHash,
          expiresAt: new Date(Date.now() + ttlHours * 3_600_000),
        },
      }),
    ]);

    // Confirmation goes to the new address — it is what has to be proven. The
    // heads-up goes to the old one, because that is where an owner who did not
    // ask for this will see it.
    await this.mail.sendEmailVerification({
      to: params.newEmail,
      name: user.name,
      verifyUrl: this.verifyUrl(token),
    });

    await this.mail.sendEmailChangeRequested({
      to: user.email,
      name: user.name,
      newEmail: params.newEmail,
    });
  }

  private verifyUrl(token: string): string {
    return `${this.appUrl}/verify-email?token=${encodeURIComponent(token)}`;
  }
}

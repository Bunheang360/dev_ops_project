import { createHash, randomUUID } from 'node:crypto';
import type { CookieOptions, Response } from 'express';
import jwt, { type SignOptions } from 'jsonwebtoken';
import {
  Logger,
  UnauthorizedException,
  type AccessTokenPayload,
  type MailClient,
  type RequestUser,
} from '@worksync/service-kit';
import type { Prisma, PrismaClient } from './db';
import type { Env } from './env';

/**
 * Turns a user-agent string into something a person can recognise in a session
 * list. Deliberately coarse: UA strings lie, and "Chrome on Windows" is all the
 * signal anyone needs to answer "is that me?".
 */
export function describeUserAgent(userAgent?: string | null): string {
  if (!userAgent) return 'Unknown device';

  const browser = /\bEdg\//.test(userAgent)
    ? 'Edge'
    : /\bOPR\/|\bOpera\b/.test(userAgent)
      ? 'Opera'
      : /\bFirefox\//.test(userAgent)
        ? 'Firefox'
        : /\bChrome\//.test(userAgent)
          ? 'Chrome'
          : /\bSafari\//.test(userAgent)
            ? 'Safari'
            : null;

  const platform = /\bAndroid\b/.test(userAgent)
    ? 'Android'
    : /\biPhone\b|\biPad\b|\biOS\b/.test(userAgent)
      ? 'iOS'
      : /\bWindows\b/.test(userAgent)
        ? 'Windows'
        : /\bMac OS X\b|\bMacintosh\b/.test(userAgent)
          ? 'macOS'
          : /\bLinux\b/.test(userAgent)
            ? 'Linux'
            : null;

  if (browser && platform) return `${browser} on ${platform}`;
  return browser ?? platform ?? 'Unknown device';
}

export const REFRESH_COOKIE = 'worksync_rt';

/**
 * How long after a refresh token is spent a second presentation is still treated
 * as an honest race (two tabs, a retry) rather than theft.
 */
const REFRESH_GRACE_MS = 15_000;

interface RefreshTokenPayload {
  sub: string;
  fid: string;
  jti: string;
}

type RefreshTokenStore = Pick<Prisma.TransactionClient, 'refreshToken'>;

type RotationDecision =
  | { kind: 'rotated'; userId: string; refreshToken: string }
  | { kind: 'invalid' }
  | { kind: 'race' }
  | { kind: 'reused'; userId: string; familyId: string; sinceUse: number };

export interface IssuedTokens {
  accessToken: string;
  expiresIn: number;
}

export type TokenConfig = Pick<
  Env,
  | 'JWT_ACCESS_SECRET'
  | 'JWT_ACCESS_TTL'
  | 'JWT_REFRESH_SECRET'
  | 'REFRESH_TTL_DAYS'
  | 'COOKIE_DOMAIN'
  | 'NODE_ENV'
> & { COOKIE_SECURE?: 'true' | 'false' };

/** Secure cookies need HTTPS; production defaults to on, `COOKIE_SECURE` overrides. */
export function cookieSecure(config: { NODE_ENV: string; COOKIE_SECURE?: 'true' | 'false' }) {
  return config.COOKIE_SECURE ? config.COOKIE_SECURE === 'true' : config.NODE_ENV === 'production';
}

/**
 * Access + refresh token lifecycle.
 *
 * Access tokens are short-lived (15 min) and travel in the Authorization header;
 * every service verifies them with the shared JWT_ACCESS_SECRET. Refresh tokens
 * are long-lived, stored only as a SHA-256 hash, and travel in an httpOnly cookie
 * scoped to /api/auth — so only this service ever sees them.
 *
 * Every refresh rotates. If a token that was already used comes back outside the
 * grace window, two parties hold it, so the whole family is revoked.
 */
export class TokenService {
  private readonly logger = new Logger('TokenService');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly config: TokenConfig,
    private readonly mail: MailClient,
  ) {}

  private hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private get refreshTtlMs(): number {
    return this.config.REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000;
  }

  async issueAccessToken(user: RequestUser): Promise<IssuedTokens> {
    const ttl = this.config.JWT_ACCESS_TTL;
    const stored = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: { sessionVersion: true },
    });
    if (!stored) {
      throw new UnauthorizedException({ error: 'USER_NOT_FOUND', message: 'Sign in again.' });
    }
    const payload: AccessTokenPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      sv: stored.sessionVersion,
    };

    const accessToken = jwt.sign(payload, this.config.JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      expiresIn: ttl as SignOptions['expiresIn'],
    });

    return { accessToken, expiresIn: this.parseTtlSeconds(ttl) };
  }

  /** Creates a refresh token row and returns the signed token to set as a cookie. */
  async issueRefreshToken(
    userId: string,
    familyId: string | null,
    context: { userAgent?: string; ip?: string },
  ): Promise<string> {
    return this.issueRefreshTokenWithStore(this.prisma, userId, familyId, context);
  }

  private async issueRefreshTokenWithStore(
    store: RefreshTokenStore,
    userId: string,
    familyId: string | null,
    context: { userAgent?: string; ip?: string },
  ): Promise<string> {
    const fid = familyId ?? randomUUID();
    // jti guarantees a distinct token even when two are issued in the same second.
    const payload: RefreshTokenPayload = { sub: userId, fid, jti: randomUUID() };

    const token = jwt.sign(payload, this.config.JWT_REFRESH_SECRET, {
      algorithm: 'HS256',
      expiresIn: `${this.config.REFRESH_TTL_DAYS}d` as SignOptions['expiresIn'],
    });

    await store.refreshToken.create({
      data: {
        userId,
        familyId: fid,
        tokenHash: this.hash(token),
        expiresAt: new Date(Date.now() + this.refreshTtlMs),
        userAgent: context.userAgent?.slice(0, 255),
        ip: context.ip,
      },
    });

    return token;
  }

  /**
   * Verifies and rotates a refresh token. Returns the user id and the new token,
   * or throws if the token is invalid, expired, revoked, or already used.
   */
  async rotate(
    presented: string,
    context: { userAgent?: string; ip?: string },
  ): Promise<{ userId: string; refreshToken: string }> {
    // Signature and expiry only — everything the rotation needs comes from the
    // stored row, which a forged-but-unexpired token cannot influence.
    try {
      jwt.verify(presented, this.config.JWT_REFRESH_SECRET, { algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException({
        error: 'REFRESH_INVALID',
        message: 'Your session has expired. Sign in again.',
      });
    }

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(presented) },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException({
        error: 'REFRESH_INVALID',
        message: 'Your session has expired. Sign in again.',
      });
    }

    const decision: RotationDecision = await this.prisma.$transaction(
      async (tx): Promise<RotationDecision> => {
        const now = new Date();

        // Compare-and-set is the concurrency boundary: exactly one caller may
        // move usedAt from null; every loser is classified from the committed row.
        const claimed = await tx.refreshToken.updateMany({
          where: {
            id: stored.id,
            usedAt: null,
            revokedAt: null,
            expiresAt: { gt: now },
          },
          data: { usedAt: now },
        });

        if (claimed.count === 1) {
          const refreshToken = await this.issueRefreshTokenWithStore(
            tx,
            stored.userId,
            stored.familyId,
            context,
          );
          return { kind: 'rotated', userId: stored.userId, refreshToken };
        }

        const current = await tx.refreshToken.findUnique({ where: { id: stored.id } });
        if (!current || current.revokedAt || current.expiresAt <= now || !current.usedAt) {
          return { kind: 'invalid' };
        }

        const sinceUse = now.getTime() - current.usedAt.getTime();
        if (sinceUse <= REFRESH_GRACE_MS) return { kind: 'race' };

        await tx.refreshToken.updateMany({
          where: { familyId: current.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return {
          kind: 'reused',
          userId: current.userId,
          familyId: current.familyId,
          sinceUse,
        };
      },
    );

    if (decision.kind === 'rotated') {
      return { userId: decision.userId, refreshToken: decision.refreshToken };
    }

    if (decision.kind === 'race') {
      throw new UnauthorizedException({ error: 'REFRESH_RACE', message: 'Please retry.' });
    }

    if (decision.kind === 'reused') {
      this.logger.warn(
        `Refresh token reuse detected for user ${decision.userId} ${decision.sinceUse}ms after use; revoking family ${decision.familyId}`,
      );
      void this.notifyOfSuspiciousActivity(decision.userId, context);

      throw new UnauthorizedException({
        error: 'REFRESH_REUSED',
        message: 'For your security we ended this session. Sign in again.',
      });
    }

    throw new UnauthorizedException({
      error: 'REFRESH_INVALID',
      message: 'Your session has expired. Sign in again.',
    });
  }

  private async notifyOfSuspiciousActivity(
    userId: string,
    context: { userAgent?: string; ip?: string },
  ): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });
    if (!user) return;

    await this.mail.sendSuspiciousActivity({
      to: user.email,
      name: user.name,
      device: describeUserAgent(context.userAgent),
      ip: context.ip,
    });
  }

  /** Every active session, one row per family (device) rather than one per token. */
  async listSessions(userId: string, currentToken?: string) {
    const currentFamily = currentToken
      ? (
          await this.prisma.refreshToken.findUnique({
            where: { tokenHash: this.hash(currentToken) },
            select: { familyId: true },
          })
        )?.familyId
      : undefined;

    const rows = await this.prisma.refreshToken.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { familyId: true, userAgent: true, ip: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const families = new Map<
      string,
      { first: Date; last: Date; userAgent: string | null; ip: string | null }
    >();

    for (const row of rows) {
      const existing = families.get(row.familyId);
      if (existing) {
        existing.last = row.createdAt;
        existing.userAgent = row.userAgent ?? existing.userAgent;
        existing.ip = row.ip ?? existing.ip;
      } else {
        families.set(row.familyId, {
          first: row.createdAt,
          last: row.createdAt,
          userAgent: row.userAgent,
          ip: row.ip,
        });
      }
    }

    return [...families.entries()]
      .map(([familyId, info]) => ({
        familyId,
        device: describeUserAgent(info.userAgent ?? undefined),
        ip: info.ip,
        signedInAt: info.first,
        lastActiveAt: info.last,
        current: familyId === currentFamily,
      }))
      .sort((a, b) => b.lastActiveAt.getTime() - a.lastActiveAt.getTime());
  }

  /** Scoped by user as well as family: an endpoint that revokes any id it is handed is a DoS primitive. */
  async revokeFamilyForUser(userId: string, familyId: string): Promise<boolean> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { userId, familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count > 0;
  }

  /** Signs the user out everywhere — after a password change or reset. */
  async revokeAllForUser(userId: string): Promise<number> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return count;
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Sign-out: revoke just the presented token's family, not every device. */
  async revokeByToken(presented: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hash(presented) },
      select: { familyId: true },
    });
    if (stored) await this.revokeFamily(stored.familyId);
  }

  setRefreshCookie(res: Response, token: string): void {
    res.cookie(REFRESH_COOKIE, token, this.cookieOptions());
  }

  clearRefreshCookie(res: Response): void {
    const { maxAge: _maxAge, ...options } = this.cookieOptions();
    res.clearCookie(REFRESH_COOKIE, options);
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: cookieSecure(this.config),
      sameSite: 'lax',
      domain: this.config.COOKIE_DOMAIN || undefined,
      // Scoped to /api/auth so no other service ever receives the refresh token.
      // Must include the /api prefix or the browser never sends it to /api/auth/refresh.
      path: '/api/auth',
      maxAge: this.refreshTtlMs,
    };
  }

  private parseTtlSeconds(ttl: string): number {
    const match = /^(\d+)([smhd])$/.exec(ttl);
    if (!match) return 900;
    const value = Number(match[1]);
    const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
    return value * (multipliers[match[2] ?? 'm'] ?? 60);
  }
}

import { UnauthorizedException } from '@worksync/service-kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// jsonwebtoken is replaced so signatures are deterministic and a test can make
// verification fail on demand.
const jwt = vi.hoisted(() => ({
  sign: vi.fn(() => 'new.signed.token'),
  verify: vi.fn(() => ({ sub: 'user-1', fid: 'family-1', jti: 'j' })),
}));
vi.mock('jsonwebtoken', () => ({ default: jwt, ...jwt }));

import { TokenService, describeUserAgent } from './token.service';

/**
 * Refresh-token rotation.
 *
 * These are the decisions that keep a stolen cookie from being useful, and they
 * are all timing-dependent — the difference between "two tabs raced" and "someone
 * copied this session" is fifteen seconds and nothing else. A regression here is
 * silent: either honest users get logged out at random, or replayed tokens keep
 * working. Neither shows up in a typecheck.
 *
 * Prisma is faked rather than mocked with a library, and the service is
 * constructed directly, so nothing here needs a database. The point is to test
 * the decisions, not to re-test Prisma's query builder.
 */

const NOW = new Date('2026-08-05T12:00:00.000Z');

interface StoredToken {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
  userAgent: string | null;
  ip: string | null;
  createdAt: Date;
}

function makeStored(overrides: Partial<StoredToken> = {}): StoredToken {
  return {
    id: 'row-1',
    userId: 'user-1',
    familyId: 'family-1',
    tokenHash: 'hash',
    expiresAt: new Date(NOW.getTime() + 86_400_000),
    usedAt: null,
    revokedAt: null,
    userAgent: 'Mozilla/5.0 (Windows NT 10.0) Chrome/120',
    ip: '203.0.113.1',
    createdAt: NOW,
    ...overrides,
  };
}

function build(stored: StoredToken | null) {
  let claimAvailable = Boolean(stored && !stored.usedAt && !stored.revokedAt);
  const refreshToken = {
    findUnique: vi.fn().mockResolvedValue(stored),
    findMany: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn(
      async (args: {
        where: { id?: string; usedAt?: Date | null; familyId?: string };
        data: { usedAt?: Date; revokedAt?: Date };
      }) => {
        if (args.where.id && Object.prototype.hasOwnProperty.call(args.where, 'usedAt')) {
          if (!claimAvailable || !stored) return { count: 0 };
          claimAvailable = false;
          stored.usedAt = args.data.usedAt ?? stored.usedAt;
          return { count: 1 };
        }
        return { count: 1 };
      },
    ),
  };

  const prisma = {
    refreshToken,
    user: {
      findUnique: vi.fn().mockResolvedValue({ email: 'a@example.com', name: 'Ada' }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ sessionVersion: 0 }),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) =>
    callback(prisma),
  );

  const config = {
    JWT_ACCESS_SECRET: 'access-secret',
    JWT_REFRESH_SECRET: 'refresh-secret',
    JWT_ACCESS_TTL: '15m',
    REFRESH_TTL_DAYS: 30,
    COOKIE_DOMAIN: undefined,
    NODE_ENV: 'test' as const,
  };

  const mail = { sendSuspiciousActivity: vi.fn().mockResolvedValue(undefined) };

  // Constructed by hand: the constructor signature is the contract.
  const service = new TokenService(prisma as never, config, mail as never);

  return { service, prisma, jwt, mail, refreshToken };
}

/**
 * Drains the microtask queue so a fire-and-forget `void this.…()` call has run.
 *
 * Deliberately microtasks only, not `setImmediate`: `vi.useFakeTimers()` replaces
 * the macrotask queue too, so a timer-based flush never resolves under the fake
 * clock these tests need in order to pin the grace window.
 */
const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('TokenService.rotate', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  // Restored so the fake clock cannot leak into any other suite in this file.
  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects a token whose signature does not verify', async () => {
    const { service } = build(makeStored());
    jwt.verify.mockImplementationOnce(() => {
      throw new Error('bad signature');
    });

    await expect(service.rotate('forged', {})).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a token with no stored row', async () => {
    const { service } = build(null);
    await expect(service.rotate('unknown', {})).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a revoked token', async () => {
    const { service } = build(makeStored({ revokedAt: NOW }));
    await expect(service.rotate('revoked', {})).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const { service } = build(makeStored({ expiresAt: new Date(NOW.getTime() - 1000) }));
    await expect(service.rotate('stale', {})).rejects.toThrow(UnauthorizedException);
  });

  it('rotates a fresh token and keeps it in the same family', async () => {
    const { service, refreshToken } = build(makeStored());

    const result = await service.rotate('good', { userAgent: 'UA', ip: '::1' });

    expect(result.userId).toBe('user-1');
    // The presented token is claimed only if it is still unused...
    expect(refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'row-1', usedAt: null, revokedAt: null }),
        data: { usedAt: NOW },
      }),
    );
    // ...and the replacement joins the same family, so the device keeps one row
    // in the session list rather than gaining one every fifteen minutes.
    expect(refreshToken.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ familyId: 'family-1' }) }),
    );
  });

  it('allows only one winner when two callers rotate the same token', async () => {
    const { service, refreshToken } = build(makeStored());

    const results = await Promise.allSettled([
      service.rotate('shared-cookie', {}),
      service.rotate('shared-cookie', {}),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toEqual([
      expect.objectContaining({
        reason: expect.objectContaining({
          response: expect.objectContaining({ error: 'REFRESH_RACE' }),
        }),
      }),
    ]);
    expect(refreshToken.create).toHaveBeenCalledTimes(1);
  });

  describe('when the token was already used', () => {
    it('treats a re-presentation inside the grace window as an honest race', async () => {
      // Two tabs, or a retried request. The family must survive: killing it here
      // would log people out for using the product in more than one tab.
      const { service, mail, refreshToken } = build(
        makeStored({ usedAt: new Date(NOW.getTime() - 14_000) }),
      );

      await expect(service.rotate('raced', {})).rejects.toMatchObject({
        response: expect.objectContaining({ error: 'REFRESH_RACE' }),
      });

      expect(refreshToken.updateMany).not.toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ familyId: 'family-1' }),
        }),
      );
      expect(mail.sendSuspiciousActivity).not.toHaveBeenCalled();
    });

    it('treats a re-presentation past the grace window as theft', async () => {
      const { service, mail, refreshToken } = build(
        makeStored({ usedAt: new Date(NOW.getTime() - 16_000) }),
      );

      await expect(
        service.rotate('replayed', { userAgent: 'x', ip: '198.51.100.7' }),
      ).rejects.toMatchObject({ response: expect.objectContaining({ error: 'REFRESH_REUSED' }) });

      // The whole family goes, not just this token — the point is that two
      // parties hold it and we cannot tell which one is the real user.
      expect(refreshToken.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { familyId: 'family-1', revokedAt: null },
        }),
      );

      await flush();
      expect(mail.sendSuspiciousActivity).toHaveBeenCalledWith(
        expect.objectContaining({ to: 'a@example.com', ip: '198.51.100.7' }),
      );
    });

    it('draws the line exactly at the grace boundary', async () => {
      // 15_000ms is `<=`, so it is still a race. Pinned because moving this
      // boundary by a millisecond silently changes which users get logged out.
      const { service } = build(makeStored({ usedAt: new Date(NOW.getTime() - 15_000) }));

      await expect(service.rotate('edge', {})).rejects.toMatchObject({
        response: expect.objectContaining({ error: 'REFRESH_RACE' }),
      });
    });
  });
});

describe('TokenService.revokeFamilyForUser', () => {
  it('scopes the revocation by user as well as family', async () => {
    // Family ids travel in a URL. Without the userId in this where clause the
    // endpoint would end anyone's session given their family id.
    const { service, refreshToken } = build(makeStored());

    await service.revokeFamilyForUser('user-1', 'family-9');

    expect(refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', familyId: 'family-9', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('reports a miss rather than claiming success', async () => {
    const { service, refreshToken } = build(makeStored());
    refreshToken.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(service.revokeFamilyForUser('user-1', 'not-mine')).resolves.toBe(false);
  });
});

describe('TokenService.listSessions', () => {
  it('collapses a family into one row and reports its latest activity', async () => {
    const { service, refreshToken } = build(makeStored());

    const first = new Date(NOW.getTime() - 3 * 3_600_000);
    const latest = new Date(NOW.getTime() - 60_000);

    refreshToken.findMany.mockResolvedValueOnce([
      {
        familyId: 'f1',
        userAgent: 'Mozilla/5.0 (Macintosh) Safari/17',
        ip: '1.1.1.1',
        createdAt: first,
      },
      {
        familyId: 'f1',
        userAgent: 'Mozilla/5.0 (Macintosh) Safari/17',
        ip: '1.1.1.2',
        createdAt: latest,
      },
      {
        familyId: 'f2',
        userAgent: 'Mozilla/5.0 (Android) Chrome/120',
        ip: '2.2.2.2',
        createdAt: first,
      },
    ]);
    // Marks which family the caller's own cookie belongs to.
    refreshToken.findUnique.mockResolvedValueOnce({ familyId: 'f2' });

    const sessions = await service.listSessions('user-1', 'current-cookie');

    // Three tokens, two devices.
    expect(sessions).toHaveLength(2);

    const f1 = sessions.find((s) => s.familyId === 'f1')!;
    expect(f1.signedInAt).toEqual(first);
    expect(f1.lastActiveAt).toEqual(latest);
    expect(f1.ip).toBe('1.1.1.2');
    expect(f1.current).toBe(false);

    expect(sessions.find((s) => s.familyId === 'f2')!.current).toBe(true);
    // Most recently active first — the list is read top-down.
    expect(sessions[0].familyId).toBe('f1');
  });
});

describe('describeUserAgent', () => {
  it.each([
    ['Mozilla/5.0 (Windows NT 10.0) AppleWebKit Chrome/120 Safari/537', 'Chrome on Windows'],
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15) Safari/605', 'Safari on macOS'],
    ['Mozilla/5.0 (X11; Linux x86_64) Firefox/121', 'Firefox on Linux'],
    ['Mozilla/5.0 (Linux; Android 14) Chrome/120 Mobile', 'Chrome on Android'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604', 'Safari on iOS'],
  ])('describes %s', (ua, expected) => {
    expect(describeUserAgent(ua)).toBe(expected);
  });

  it('picks the impostor over the browser it imitates', () => {
    // Edge and Opera both ship "Chrome/" in their UA, and Chrome ships "Safari/".
    // Testing the specific-first ordering, because getting it wrong mislabels
    // every Edge session as Chrome and nobody would notice.
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537 Edg/120')).toBe(
      'Edge on Windows',
    );
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537 OPR/106')).toBe(
      'Opera on Windows',
    );
  });

  it('says unknown rather than guessing', () => {
    expect(describeUserAgent(undefined)).toBe('Unknown device');
    expect(describeUserAgent('')).toBe('Unknown device');
    expect(describeUserAgent('curl/8.4.0')).toBe('Unknown device');
  });
});

import jwt from 'jsonwebtoken';
import request, { type Response } from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createServiceApp, finalizeApp, requireAuth } from '@worksync/service-kit';
import { authRoutes } from './routes/auth.routes';
import { REFRESH_COOKIE, TokenService } from './token.service';

/**
 * The refresh-cookie contract, over real HTTP.
 *
 * Drives the real Express router and the real TokenService through supertest,
 * against an in-memory stand-in for the RefreshToken table — no database needed.
 * What it pins: the cookie's attributes (HttpOnly, Path=/api/auth, SameSite=Lax),
 * rotation on every refresh, the replay answer inside the grace window, and that
 * logout revokes the family.
 */

const ACCESS_SECRET = 'access-secret-for-http-integration-tests';
const REFRESH_SECRET = 'refresh-secret-for-http-integration-tests';

interface RefreshRow {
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

function createRefreshStore() {
  const rows: RefreshRow[] = [];
  let nextId = 1;

  const refreshToken = {
    create: vi.fn(
      async ({ data }: { data: Omit<RefreshRow, 'id' | 'createdAt' | 'usedAt' | 'revokedAt'> }) => {
        const row: RefreshRow = {
          ...data,
          id: `refresh-${nextId++}`,
          usedAt: null,
          revokedAt: null,
          createdAt: new Date(),
        };
        rows.push(row);
        return row;
      },
    ),
    findUnique: vi.fn(
      async ({
        where,
        select,
      }: {
        where: { id?: string; tokenHash?: string };
        select?: { familyId?: boolean };
      }) => {
        const row = rows.find(
          (candidate) =>
            (where.id === undefined || candidate.id === where.id) &&
            (where.tokenHash === undefined || candidate.tokenHash === where.tokenHash),
        );
        if (!row) return null;
        return select?.familyId ? { familyId: row.familyId } : row;
      },
    ),
    findMany: vi.fn(async () => []),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: {
          id?: string;
          userId?: string;
          familyId?: string;
          usedAt?: Date | null;
          revokedAt?: Date | null;
          expiresAt?: { gt: Date };
        };
        data: { usedAt?: Date; revokedAt?: Date };
      }) => {
        const matches = rows.filter((row) => {
          if (where.id !== undefined && row.id !== where.id) return false;
          if (where.userId !== undefined && row.userId !== where.userId) return false;
          if (where.familyId !== undefined && row.familyId !== where.familyId) return false;
          if ('usedAt' in where && row.usedAt !== where.usedAt) return false;
          if ('revokedAt' in where && row.revokedAt !== where.revokedAt) return false;
          if (where.expiresAt?.gt && row.expiresAt <= where.expiresAt.gt) return false;
          return true;
        });

        for (const row of matches) {
          if (data.usedAt !== undefined) row.usedAt = data.usedAt;
          if (data.revokedAt !== undefined) row.revokedAt = data.revokedAt;
        }
        return { count: matches.length };
      },
    ),
  };

  const prisma = {
    refreshToken,
    user: {
      findUnique: vi.fn().mockResolvedValue({
        email: 'ada@example.com',
        name: 'Ada',
        sessionVersion: 0,
      }),
    },
    $transaction: vi.fn(),
  };
  prisma.$transaction.mockImplementation(async (callback: (tx: typeof prisma) => unknown) =>
    callback(prisma),
  );

  return { prisma, rows };
}

function extractRefreshCookie(response: Response): string {
  const header = response.headers['set-cookie'];
  const values = Array.isArray(header) ? header : [header];
  const cookie = values.find((value) => value?.startsWith(`${REFRESH_COOKIE}=`));
  if (!cookie) throw new Error('Response did not set a refresh cookie');
  return cookie.split(';', 1)[0]!;
}

describe('authentication refresh HTTP contract', () => {
  let app: ReturnType<typeof createServiceApp>;
  let refreshRows: RefreshRow[];

  const user = { id: 'user-1', email: 'ada@example.com', name: 'Ada' };
  const organizations = [{ id: 'org-1', name: 'WorkSync', slug: 'worksync', role: 'OWNER' }];
  const auth = {
    validateCredentials: vi.fn().mockResolvedValue(user),
    findUserById: vi.fn().mockResolvedValue(user),
    listMemberships: vi.fn().mockResolvedValue(organizations),
  };

  beforeAll(() => {
    const { prisma, rows } = createRefreshStore();
    refreshRows = rows;

    const mail = {
      configured: vi.fn().mockResolvedValue(false),
      sendWelcome: vi.fn(),
      sendSuspiciousActivity: vi.fn(),
    };

    const tokens = new TokenService(
      prisma as never,
      {
        JWT_ACCESS_SECRET: ACCESS_SECRET,
        JWT_REFRESH_SECRET: REFRESH_SECRET,
        JWT_ACCESS_TTL: '15m',
        REFRESH_TTL_DAYS: 30,
        NODE_ENV: 'test',
        COOKIE_DOMAIN: undefined,
      },
      mail as never,
    );

    app = createServiceApp({ service: 'auth-service-test', corsOrigins: [] });
    app.use(
      '/api/auth',
      authRoutes({
        auth: auth as never,
        tokens,
        credentials: {} as never,
        google: { configured: false } as never,
        mail: mail as never,
        requireAuth: requireAuth({ secret: ACCESS_SECRET }),
      }),
    );
    finalizeApp(app);
  });

  it('rejects refresh when the httpOnly cookie is absent', async () => {
    const response = await request(app).post('/api/auth/refresh').expect(401);
    expect(response.body).toMatchObject({ error: 'NO_REFRESH_TOKEN' });
  });

  it('logs in, rotates the cookie, rejects replay, and revokes it on logout', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .set('User-Agent', 'WorkSync integration test')
      .send({ email: user.email, password: 'CorrectHorse1' })
      .expect(200);

    const loginSetCookie = login.headers['set-cookie'] as unknown as string[];
    expect(loginSetCookie[0]).toContain('HttpOnly');
    expect(loginSetCookie[0]).toContain('Path=/api/auth');
    expect(loginSetCookie[0]).toContain('SameSite=Lax');
    expect(loginSetCookie[0]).not.toContain('Secure');

    const loginCookie = extractRefreshCookie(login);
    // Any service can verify this token with the shared secret — that is the
    // whole basis of authentication in the other four services.
    const loginPayload = jwt.verify(login.body.accessToken, ACCESS_SECRET);
    expect(loginPayload).toMatchObject({ sub: user.id, email: user.email, name: user.name });
    expect(refreshRows).toHaveLength(1);
    expect(refreshRows[0]!.tokenHash).not.toContain(loginCookie.split('=', 2)[1]!);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', loginCookie)
      .expect(200);
    const rotatedCookie = extractRefreshCookie(refreshed);

    expect(rotatedCookie).not.toBe(loginCookie);
    expect(refreshed.body).toMatchObject({ user, organizations, expiresIn: 900 });
    expect(refreshRows).toHaveLength(2);
    expect(refreshRows[0]!.usedAt).toBeInstanceOf(Date);
    expect(refreshRows[1]!.familyId).toBe(refreshRows[0]!.familyId);

    const replay = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', loginCookie)
      .expect(401);
    expect(replay.body).toMatchObject({ error: 'REFRESH_RACE' });

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', rotatedCookie)
      .expect(204);
    const logoutCookie = (logout.headers['set-cookie'] as unknown as string[])[0]!;
    expect(logoutCookie).toContain(`${REFRESH_COOKIE}=`);
    expect(logoutCookie).toContain('Path=/api/auth');
    expect(refreshRows.every((row) => row.revokedAt instanceof Date)).toBe(true);

    const afterLogout = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', rotatedCookie)
      .expect(401);
    expect(afterLogout.body).toMatchObject({ error: 'REFRESH_INVALID' });
  });
});

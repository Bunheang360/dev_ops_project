import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createServiceApp, finalizeApp } from './app';
import { requireAuth } from './auth';
import { HttpException } from './errors';
import { requireFeature, requireOrg, requireRole } from './guards';
import { InternalClient, requireInternal } from './internal';
import type { RequestMembership } from './types';

/**
 * The middleware chain every service relies on for security: authentication,
 * tenancy, role and plan checks, and the internal-token wall. These were the
 * NestJS guards in the monolith and had no tests there.
 */

const SECRET = 'a-test-secret-that-is-at-least-32-chars';
const token = (sub = 'user-1') =>
  jwt.sign({ sub, email: 'ada@example.com', name: 'Ada', sv: 0 }, SECRET, { expiresIn: '5m' });

const membership = (overrides: Partial<RequestMembership> = {}): RequestMembership => ({
  organizationId: 'org-1',
  organizationSlug: 'acme',
  role: 'MEMBER',
  plan: 'FREE',
  memberId: 'member-1',
  ...overrides,
});

function buildApp(resolve: Parameters<typeof requireOrg>[0]) {
  const app = createServiceApp({ service: 'test', corsOrigins: [] });
  const router = express.Router({ mergeParams: true });
  router.use(requireAuth({ secret: SECRET }), requireOrg(resolve));
  router.get('/', (req, res) => {
    res.json(req.membership);
  });
  router.delete('/', requireRole('ADMIN'), (_req, res) => {
    res.status(204).end();
  });
  router.get('/docs', requireFeature('docs'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use('/api/organizations/:orgSlug', router);
  return finalizeApp(app);
}

describe('requireAuth → requireOrg → requireRole → requireFeature', () => {
  it('rejects a request with no bearer token as 401 UNAUTHENTICATED', async () => {
    const app = buildApp(async () => membership());
    const response = await request(app).get('/api/organizations/acme').expect(401);
    expect(response.body).toEqual({ error: 'UNAUTHENTICATED', message: 'Sign in to continue.' });
  });

  it('rejects a token signed with another secret as 401 TOKEN_INVALID', async () => {
    const app = buildApp(async () => membership());
    const forged = jwt.sign({ sub: 'user-1', email: 'x', name: 'x', sv: 0 }, 'another-secret');
    const response = await request(app)
      .get('/api/organizations/acme')
      .set('Authorization', `Bearer ${forged}`)
      .expect(401);
    expect(response.body.error).toBe('TOKEN_INVALID');
  });

  it('answers 403 NOT_A_MEMBER when the organization does not know the caller', async () => {
    const resolve = vi.fn().mockResolvedValue(null);
    const app = buildApp(resolve);
    const response = await request(app)
      .get('/api/organizations/acme')
      .set('Authorization', `Bearer ${token()}`)
      .expect(403);
    expect(response.body.error).toBe('NOT_A_MEMBER');
    // The slug from the URL and the user from the token — never from the body.
    expect(resolve).toHaveBeenCalledWith('acme', 'user-1');
  });

  it('attaches the membership for a member', async () => {
    const app = buildApp(async () => membership());
    const response = await request(app)
      .get('/api/organizations/acme')
      .set('Authorization', `Bearer ${token()}`)
      .expect(200);
    expect(response.body).toMatchObject({ organizationId: 'org-1', role: 'MEMBER' });
  });

  it('blocks a member from an admin route with 403 INSUFFICIENT_ROLE', async () => {
    const app = buildApp(async () => membership({ role: 'MEMBER' }));
    const response = await request(app)
      .delete('/api/organizations/acme')
      .set('Authorization', `Bearer ${token()}`)
      .expect(403);
    expect(response.body).toMatchObject({ error: 'INSUFFICIENT_ROLE', requiredRole: 'ADMIN' });
  });

  it('lets an owner through an admin route', async () => {
    const app = buildApp(async () => membership({ role: 'OWNER' }));
    await request(app)
      .delete('/api/organizations/acme')
      .set('Authorization', `Bearer ${token()}`)
      .expect(204);
  });

  it('answers 402 FEATURE_LOCKED for docs on the Free plan, and allows it on Pro', async () => {
    const free = buildApp(async () => membership({ plan: 'FREE' }));
    const locked = await request(free)
      .get('/api/organizations/acme/docs')
      .set('Authorization', `Bearer ${token()}`)
      .expect(402);
    expect(locked.body).toMatchObject({ error: 'FEATURE_LOCKED', feature: 'docs' });

    const pro = buildApp(async () => membership({ plan: 'PRO' }));
    await request(pro)
      .get('/api/organizations/acme/docs')
      .set('Authorization', `Bearer ${token()}`)
      .expect(200);
  });

  it('stamps every response with a request id, reusing one sent by the gateway', async () => {
    const app = buildApp(async () => membership());
    const response = await request(app)
      .get('/api/organizations/acme')
      .set('Authorization', `Bearer ${token()}`)
      .set('X-Request-Id', 'gateway-request-0001');
    expect(response.headers['x-request-id']).toBe('gateway-request-0001');
  });
});

describe('requireInternal', () => {
  const app = createServiceApp({ service: 'test', corsOrigins: [] });
  app.get('/internal/ping', requireInternal('internal-token-123456'), (_req, res) => {
    res.json({ pong: true });
  });
  finalizeApp(app);

  it('rejects calls without the shared token', async () => {
    const response = await request(app).get('/internal/ping').expect(401);
    expect(response.body.error).toBe('INTERNAL_ONLY');
  });

  it('rejects a wrong token', async () => {
    await request(app).get('/internal/ping').set('x-internal-token', 'nope').expect(401);
  });

  it('accepts the right token', async () => {
    await request(app)
      .get('/internal/ping')
      .set('x-internal-token', 'internal-token-123456')
      .expect(200);
  });
});

describe('InternalClient', () => {
  let server: Server;
  let baseUrl: string;
  const seen: { token?: string; requestId?: string } = {};

  beforeAll(async () => {
    server = createServer((req, res) => {
      seen.token = req.headers['x-internal-token'] as string;
      seen.requestId = req.headers['x-request-id'] as string;
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/missing') {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'PROJECT_NOT_FOUND', message: 'Project not found.' }));
      } else if (req.url === '/crash') {
        res.statusCode = 500;
        res.end(JSON.stringify({ message: 'boom' }));
      } else {
        res.end(JSON.stringify({ ok: true }));
      }
    });
    await new Promise<void>((resolve) => server.listen(0, resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const client = () =>
    new InternalClient({ target: 'project-service', baseUrl, token: 'internal-token-123456' });

  it('sends the internal token and a request id', async () => {
    await expect(client().get('/ok')).resolves.toEqual({ ok: true });
    expect(seen.token).toBe('internal-token-123456');
    expect(seen.requestId).toBeTruthy();
  });

  it('passes a 404 from the dependency through unchanged, and `find` turns it into null', async () => {
    await expect(client().get('/missing')).rejects.toMatchObject({
      status: 404,
      body: { error: 'PROJECT_NOT_FOUND' },
    });
    await expect(client().find('/missing')).resolves.toBeNull();
  });

  it('turns a crash in the dependency into 503 UPSTREAM_UNAVAILABLE naming it', async () => {
    const failure = await client()
      .get('/crash')
      .catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(HttpException);
    expect(failure).toMatchObject({
      status: 503,
      body: { error: 'UPSTREAM_UNAVAILABLE', upstream: 'project-service' },
    });
  });

  it('turns a refused connection into 503 as well', async () => {
    const dead = new InternalClient({
      target: 'notification-service',
      baseUrl: 'http://127.0.0.1:1',
      token: 'x',
      timeoutMs: 500,
    });
    await expect(dead.get('/anything')).rejects.toMatchObject({ status: 503 });
  });
});

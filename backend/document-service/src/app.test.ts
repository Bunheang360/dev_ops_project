import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from './app';
import type { Env } from './env';

/**
 * document-service cannot answer a single request on its own: every route asks
 * organization-service "is this user a member?" and project-service "does this
 * project exist in that organization?" before touching its own database. These
 * tests pin that both questions are asked, and what happens with each answer.
 */

const SECRET = 'a-test-secret-that-is-at-least-32-chars';
const USER_ID = '00000000-0000-4000-8000-000000000001';
const PROJECT_ID = '00000000-0000-4000-8000-0000000000aa';

const env: Env = {
  NODE_ENV: 'test',
  PORT: 4004,
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgresql://unused',
  JWT_ACCESS_SECRET: SECRET,
  INTERNAL_API_TOKEN: 'internal-token-123456',
  CORS_ORIGINS: '',
  ORGANIZATION_SERVICE_URL: 'http://organization-service',
  PROJECT_SERVICE_URL: 'http://project-service',
};

const bearer = `Bearer ${jwt.sign({ sub: USER_ID, email: 'ada@example.com', name: 'Ada', sv: 0 }, SECRET)}`;

function build(options: { plan?: 'FREE' | 'PRO'; projectExists?: boolean } = {}) {
  const organizations = {
    find: vi.fn().mockResolvedValue({
      organizationId: 'org-1',
      organizationSlug: 'acme',
      role: 'MEMBER',
      plan: options.plan ?? 'PRO',
      memberId: 'member-1',
    }),
  };
  const projects = {
    find: vi
      .fn()
      .mockResolvedValue(
        options.projectExists === false ? null : { id: PROJECT_ID, organizationId: 'org-1' },
      ),
  };
  const prisma = {
    document: {
      upsert: vi.fn().mockResolvedValue({ id: 'doc-1', projectId: PROJECT_ID, blocks: [] }),
      deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
  };

  const app = createApp({
    env,
    prisma: prisma as never,
    clients: { organizations: organizations as never, projects: projects as never },
  });
  return { app, organizations, projects, prisma };
}

const url = `/api/organizations/acme/projects/${PROJECT_ID}/document`;

describe('document-service request chain', () => {
  it('asks organization-service and project-service, then serves the document', async () => {
    const { app, organizations, projects, prisma } = build();

    const response = await request(app).get(url).set('Authorization', bearer).expect(200);

    expect(response.body).toMatchObject({ id: 'doc-1', projectId: PROJECT_ID });
    expect(organizations.find).toHaveBeenCalledWith(
      `/internal/memberships/resolve?orgSlug=acme&userId=${USER_ID}`,
    );
    expect(projects.find).toHaveBeenCalledWith(
      `/internal/projects/${PROJECT_ID}?organizationId=org-1`,
    );
    expect(prisma.document.upsert).toHaveBeenCalledOnce();
  });

  it('answers 404 when project-service does not know the project in that organization', async () => {
    const { app, prisma } = build({ projectExists: false });

    const response = await request(app).get(url).set('Authorization', bearer).expect(404);

    expect(response.body.error).toBe('PROJECT_NOT_FOUND');
    expect(prisma.document.upsert).not.toHaveBeenCalled();
  });

  it('answers 402 when the workspace plan does not include docs', async () => {
    const { app } = build({ plan: 'FREE' });

    const response = await request(app).get(url).set('Authorization', bearer).expect(402);

    expect(response.body).toMatchObject({ error: 'FEATURE_LOCKED', feature: 'docs' });
  });

  it('deletes a project’s document when project-service reports the project deleted', async () => {
    const { app, prisma } = build();

    await request(app)
      .delete(`/internal/projects/${PROJECT_ID}`)
      .set('x-internal-token', env.INTERNAL_API_TOKEN)
      .expect(200);

    expect(prisma.document.deleteMany).toHaveBeenCalledWith({ where: { projectId: PROJECT_ID } });
  });
});

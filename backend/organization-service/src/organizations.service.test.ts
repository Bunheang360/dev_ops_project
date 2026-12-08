import { describe, expect, it, vi } from 'vitest';
import type { RequestMembership } from '@worksync/service-kit';
import { OrganizationsService } from './organizations.service';

/**
 * organization-service answers the question every other service asks on every
 * request — "is this user a member, and with which role and plan?" — and owns
 * the seat limits. These tests pin both.
 */

function build() {
  const tx = {
    organizationMember: { findFirst: vi.fn().mockResolvedValue(null), count: vi.fn() },
    invitation: {
      findUnique: vi.fn().mockResolvedValue(null),
      count: vi.fn().mockResolvedValue(0),
      upsert: vi.fn().mockResolvedValue({ id: 'inv-1' }),
    },
  };
  const prisma = {
    organizationMember: { findFirst: vi.fn() },
    organization: {
      findUnique: vi.fn().mockResolvedValue(null),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ name: 'Acme' }),
      create: vi
        .fn()
        .mockImplementation(({ data }) =>
          Promise.resolve({ id: 'org-new', name: data.name, slug: data.slug, plan: data.plan }),
        ),
    },
    $transaction: vi.fn().mockImplementation((callback: (t: typeof tx) => unknown) => callback(tx)),
  };
  const people = { findByEmail: vi.fn().mockResolvedValue(null), byId: vi.fn() };
  const mail = { sendInvitation: vi.fn().mockResolvedValue(undefined) };
  const projects = { notify: vi.fn() };

  const service = new OrganizationsService(
    prisma as never,
    { APP_URL: 'http://localhost:8080', INVITE_TTL_DAYS: 7, DEFAULT_ORG_PLAN: 'PRO' },
    people as never,
    mail as never,
    projects as never,
  );
  return { service, prisma, tx, mail };
}

const membership: RequestMembership = {
  organizationId: 'org-1',
  organizationSlug: 'acme',
  role: 'ADMIN',
  plan: 'FREE',
  memberId: 'member-1',
};
const inviter = { id: 'user-1', email: 'ada@example.com', name: 'Ada' };

describe('resolveMembership', () => {
  it('returns the role, plan and member id other services rely on', async () => {
    const { service, prisma } = build();
    prisma.organizationMember.findFirst.mockResolvedValueOnce({
      id: 'member-9',
      role: 'ADMIN',
      organization: { id: 'org-1', slug: 'acme', plan: 'PRO' },
    });

    await expect(service.resolveMembership('acme', 'user-1')).resolves.toEqual({
      organizationId: 'org-1',
      organizationSlug: 'acme',
      role: 'ADMIN',
      plan: 'PRO',
      memberId: 'member-9',
    });
    expect(prisma.organizationMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-1', organization: { slug: 'acme' } } }),
    );
  });

  it('returns null for a non-member', async () => {
    const { service, prisma } = build();
    prisma.organizationMember.findFirst.mockResolvedValueOnce(null);
    await expect(service.resolveMembership('acme', 'stranger')).resolves.toBeNull();
  });
});

describe('createOrganization', () => {
  it('makes the creator OWNER and applies DEFAULT_ORG_PLAN', async () => {
    const { service, prisma } = build();

    await service.createOrganization('Acme Inc', 'user-1');

    expect(prisma.organization.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          name: 'Acme Inc',
          slug: 'acme-inc',
          plan: 'PRO',
          members: { create: { userId: 'user-1', role: 'OWNER' } },
        },
      }),
    );
  });
});

describe('invite', () => {
  it('blocks with 402 LIMIT_EXCEEDED when the Free plan has no member seats left', async () => {
    const { service, tx, mail } = build();
    // 4 members + 1 pending invitation = 5, the Free plan's member limit.
    tx.organizationMember.count.mockResolvedValueOnce(4);
    tx.invitation.count.mockResolvedValueOnce(1);

    await expect(
      service.invite(membership, inviter, { email: 'new@example.com', role: 'MEMBER' }),
    ).rejects.toMatchObject({ status: 402, body: { error: 'LIMIT_EXCEEDED', limit: 'members' } });
    expect(tx.invitation.upsert).not.toHaveBeenCalled();
    expect(mail.sendInvitation).not.toHaveBeenCalled();
  });

  it('creates the invitation and emails it when a seat is free', async () => {
    const { service, tx, mail } = build();
    tx.organizationMember.count.mockResolvedValueOnce(1);

    await service.invite(membership, inviter, { email: 'new@example.com', role: 'MEMBER' });

    expect(tx.invitation.upsert).toHaveBeenCalledOnce();
    expect(mail.sendInvitation).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'new@example.com',
        inviterName: 'Ada',
        organizationName: 'Acme',
      }),
    );
  });

  it('returns the same accept link it emails, so an admin can share it without mail', async () => {
    const { service, tx, mail } = build();
    tx.organizationMember.count.mockResolvedValueOnce(1);

    const result = await service.invite(membership, inviter, {
      email: 'new@example.com',
      role: 'MEMBER',
    });

    const emailed = mail.sendInvitation.mock.calls[0][0].acceptUrl as string;
    expect(emailed).toMatch(/\/invite\/[A-Za-z0-9_-]{43}$/);
    expect(result.acceptUrl).toBe(emailed);
  });
});

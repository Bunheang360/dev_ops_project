import { ConflictException, NotFoundException } from '@worksync/service-kit';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';

/**
 * Account-level rules that a type cannot express.
 *
 * `unlinkProvider` is the dangerous one: get it wrong and a Google-created user
 * removes their only credential and is locked out of a workspace they own, with
 * no recovery path — password reset has nothing to set, because that account
 * never had a password field populated.
 */

function build() {
  const prisma = {
    user: { findUnique: vi.fn() },
    oAuthAccount: { deleteMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };

  return { service: new AuthService(prisma as never, {} as never), prisma };
}

describe('unlinkProvider', () => {
  it('refuses when the provider is the only way in', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValueOnce({
      passwordHash: null,
      oauthAccounts: [{ id: 'o1', provider: 'GOOGLE' }],
    });

    await expect(service.unlinkProvider('user-1', 'GOOGLE')).rejects.toThrow(ConflictException);
    expect(prisma.oAuthAccount.deleteMany).not.toHaveBeenCalled();
  });

  it('allows it when a password remains', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValueOnce({
      passwordHash: 'argon2-hash',
      oauthAccounts: [{ id: 'o1', provider: 'GOOGLE' }],
    });

    await service.unlinkProvider('user-1', 'GOOGLE');

    expect(prisma.oAuthAccount.deleteMany).toHaveBeenCalledWith({
      // Scoped by user: an account id alone must not be enough to unlink someone
      // else's identity.
      where: { userId: 'user-1', provider: 'GOOGLE' },
    });
  });

  it('reports a provider that was never linked', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValueOnce({
      passwordHash: 'argon2-hash',
      oauthAccounts: [],
    });

    await expect(service.unlinkProvider('user-1', 'GOOGLE')).rejects.toThrow(NotFoundException);
  });
});

describe('describeSecurity', () => {
  it('reports password presence without leaking the hash', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValueOnce({
      emailVerified: true,
      passwordHash: 'argon2id$very$secret',
      oauthAccounts: [{ provider: 'GOOGLE', email: 'a@example.com', createdAt: new Date(0) }],
    });

    const result = await service.describeSecurity('user-1');

    expect(result.hasPassword).toBe(true);
    // The hash must never reach a response body; this endpoint feeds a settings
    // screen, and a boolean is all it needs.
    expect(JSON.stringify(result)).not.toContain('argon2id');
  });
});

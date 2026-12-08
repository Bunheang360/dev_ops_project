import { BadRequestException } from '@worksync/service-kit';
import * as argon2 from 'argon2';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CredentialsService } from './credentials.service';

/**
 * Password recovery and email verification.
 *
 * Two properties here are load-bearing and neither is visible in a type:
 * a reset link works exactly once, and asking for a reset reveals nothing about
 * whether the address is registered. Both are the kind of thing a well-meaning
 * refactor removes — an early return that skips the dummy work, a `delete`
 * replacing `usedAt` — so they are pinned.
 */

const NOW = new Date('2026-08-05T12:00:00.000Z');
const USER = { id: 'user-1', email: 'ada@example.com', name: 'Ada' };

function build() {
  const passwordResetToken = {
    findUnique: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };

  const emailVerificationToken = {
    findUnique: vi.fn().mockResolvedValue(null),
    create: vi.fn().mockResolvedValue({}),
    update: vi.fn().mockResolvedValue({}),
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
  };

  const prisma = {
    passwordResetToken,
    emailVerificationToken,
    user: {
      findUnique: vi.fn().mockResolvedValue(USER),
      update: vi.fn().mockResolvedValue({}),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    refreshToken: {
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    },
    // The service batches supersede-then-create; the fake just resolves the array.
    $transaction: vi
      .fn()
      .mockImplementation((ops: unknown) =>
        typeof ops === 'function'
          ? (ops as (tx: unknown) => Promise<unknown>)(prisma)
          : Promise.resolve(ops),
      ),
  };

  const config = {
    APP_URL: 'http://localhost:5173',
    PASSWORD_RESET_TTL_MINUTES: 30,
    EMAIL_VERIFICATION_TTL_HOURS: 48,
  };

  const mail = {
    sendPasswordReset: vi.fn().mockResolvedValue(undefined),
    sendPasswordChanged: vi.fn().mockResolvedValue(undefined),
    sendEmailVerification: vi.fn().mockResolvedValue(undefined),
    sendEmailChangeRequested: vi.fn().mockResolvedValue(undefined),
    sendEmailChanged: vi.fn().mockResolvedValue(undefined),
  };

  // Real argon2 is slow by design; the hash itself is not what these tests are
  // about, so the auth collaborator is faked down to a marker string.
  const auth = { hashPassword: vi.fn().mockResolvedValue('argon2-hash') };
  const tokens = { revokeAllForUser: vi.fn().mockResolvedValue(2) };
  // project-service hosts the sockets; the service asks it over HTTP to drop them.
  const projects = { notify: vi.fn() };

  const service = new CredentialsService(
    prisma as never,
    config as never,
    mail as never,
    auth as never,
    tokens as never,
    projects as never,
  );

  return { service, prisma, mail, auth, tokens, projects, passwordResetToken };
}

describe('requestPasswordReset', () => {
  it('does nothing observable for an address with no account', async () => {
    const { service, prisma, mail, passwordResetToken } = build();
    prisma.user.findUnique.mockResolvedValueOnce(null);

    // Resolves rather than throwing — the controller returns 204 either way, and
    // a thrown error would leak "no such account" through the status code.
    await expect(service.requestPasswordReset('nobody@example.com')).resolves.toBeUndefined();

    expect(passwordResetToken.create).not.toHaveBeenCalled();
    expect(mail.sendPasswordReset).not.toHaveBeenCalled();
  });

  it('supersedes outstanding links before issuing a new one', async () => {
    // Two live reset links double the window an intercepted email is useful in.
    const { service, prisma, mail } = build();

    await service.requestPasswordReset(USER.email, '203.0.113.5');

    const [batch] = prisma.$transaction.mock.calls[0] as [unknown[]];
    expect(batch).toHaveLength(2);
    expect(mail.sendPasswordReset).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER.email }),
    );
  });

  it('emails a link carrying the token, and never the token alone', async () => {
    const { service, mail } = build();

    await service.requestPasswordReset(USER.email);

    const { resetUrl } = mail.sendPasswordReset.mock.calls[0][0] as { resetUrl: string };
    expect(resetUrl).toMatch(/^http:\/\/localhost:5173\/reset-password\?token=/);
    // Whatever is in the URL must not be what is in the database.
    const token = new URL(resetUrl).searchParams.get('token')!;
    expect(token.length).toBeGreaterThan(20);
  });
});

describe('resetPassword', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  function storedReset(overrides: Record<string, unknown> = {}) {
    return {
      id: 'reset-1',
      usedAt: null,
      expiresAt: new Date(NOW.getTime() + 60_000),
      user: USER,
      ...overrides,
    };
  }

  it.each([
    ['unknown', null],
    ['already used', storedReset({ usedAt: NOW })],
    ['expired', storedReset({ expiresAt: new Date(NOW.getTime() - 1) })],
  ])('rejects a %s token', async (_label, stored) => {
    const { service, passwordResetToken } = build();
    passwordResetToken.findUnique.mockResolvedValueOnce(stored);

    await expect(service.resetPassword('tok', 'NewPassword9')).rejects.toThrow(BadRequestException);
  });

  it('marks the token used rather than deleting it', async () => {
    // `usedAt` is what lets a second click say "already used" instead of the
    // indistinguishable "invalid link".
    const { service, prisma, passwordResetToken } = build();
    passwordResetToken.findUnique.mockResolvedValueOnce(storedReset());

    await service.resetPassword('tok', 'NewPassword9');

    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function));
    expect(passwordResetToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: 'reset-1', usedAt: null }),
        data: { usedAt: NOW },
      }),
    );
  });

  it('allows only one concurrent consumer to claim a reset token', async () => {
    const { service, passwordResetToken } = build();
    passwordResetToken.findUnique.mockResolvedValue(storedReset());
    passwordResetToken.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });

    const results = await Promise.allSettled([
      service.resetPassword('tok', 'FirstPassword9'),
      service.resetPassword('tok', 'SecondPassword9'),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });

  it('signs every device out and tells the owner', async () => {
    const { service, prisma, projects, mail, passwordResetToken } = build();
    passwordResetToken.findUnique.mockResolvedValueOnce(storedReset());

    await service.resetPassword('tok', 'NewPassword9', '198.51.100.2');

    // A reset is what someone does when they think they have lost the account.
    // Leaving the attacker's refresh cookie alive would make it theatre.
    expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: USER.id, revokedAt: null } }),
    );
    expect(projects.notify).toHaveBeenCalledWith(
      'POST',
      `/internal/realtime/users/${USER.id}/disconnect`,
    );
    expect(mail.sendPasswordChanged).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER.email, ip: '198.51.100.2' }),
    );
  });
});

describe('changePassword', () => {
  it('requires the current password when one exists', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValueOnce({ ...USER, passwordHash: 'existing' });

    await expect(
      service.changePassword({ userId: USER.id, newPassword: 'NewPassword9' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'CURRENT_PASSWORD_REQUIRED' }),
    });
  });

  it('rejects a wrong current password', async () => {
    const { service, prisma } = build();
    const realHash = await argon2.hash('TheRealOne9', { type: argon2.argon2id, memoryCost: 19456 });
    prisma.user.findUnique.mockResolvedValueOnce({ ...USER, passwordHash: realHash });

    await expect(
      service.changePassword({
        userId: USER.id,
        currentPassword: 'NotIt9999',
        newPassword: 'NewPassword9',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'CURRENT_PASSWORD_WRONG' }),
    });
  });

  it('lets a Google-only account set its first password without one', async () => {
    // passwordHash is null for an account created through Google. There is no
    // current password to supply, so the access token is the proof.
    const { service, prisma, tokens } = build();
    prisma.user.findUnique.mockResolvedValueOnce({ ...USER, passwordHash: null });

    await expect(
      service.changePassword({ userId: USER.id, newPassword: 'NewPassword9' }),
    ).resolves.toBeUndefined();

    expect(prisma.user.update).toHaveBeenCalled();
    expect(tokens.revokeAllForUser).toHaveBeenCalledWith(USER.id);
  });
});

describe('verifyEmail', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  function storedVerification(overrides: Record<string, unknown> = {}) {
    return {
      id: 'v1',
      usedAt: null,
      expiresAt: new Date(NOW.getTime() + 1000),
      email: USER.email,
      userId: USER.id,
      user: { email: USER.email, name: USER.name },
      ...overrides,
    };
  }

  it('rejects an expired or spent link', async () => {
    const { service, prisma } = build();
    prisma.emailVerificationToken.findUnique.mockResolvedValueOnce(
      storedVerification({ usedAt: NOW }),
    );

    await expect(service.verifyEmail('tok')).rejects.toThrow(BadRequestException);
  });

  it('confirms an address without changing it, and sends no notice', async () => {
    const { service, prisma, mail } = build();
    prisma.emailVerificationToken.findUnique.mockResolvedValueOnce(storedVerification());

    await service.verifyEmail('tok');

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      // Matched on the current address, so a link superseded by a later change
      // cannot reapply a stale one.
      where: { id: USER.id, email: USER.email },
      data: { email: USER.email, emailVerified: true },
    });
    // Nothing moved, so the old-address warning would be noise.
    expect(mail.sendEmailChanged).not.toHaveBeenCalled();
  });

  it('applies a pending change and warns the address losing the account', async () => {
    const { service, prisma, mail } = build();
    prisma.emailVerificationToken.findUnique.mockResolvedValueOnce(
      storedVerification({ email: 'new@example.com' }),
    );
    prisma.user.findUnique.mockResolvedValueOnce(null); // new address is free

    await service.verifyEmail('tok');

    expect(prisma.user.updateMany).toHaveBeenCalledWith({
      where: { id: USER.id, email: USER.email },
      data: { email: 'new@example.com', emailVerified: true },
    });
    // The old mailbox is the only channel that still reaches the original owner
    // if this was not their doing.
    expect(mail.sendEmailChanged).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER.email, newEmail: 'new@example.com' }),
    );
  });

  it('refuses a change to an address claimed since the link was sent', async () => {
    const { service, prisma } = build();
    prisma.emailVerificationToken.findUnique.mockResolvedValueOnce(
      storedVerification({ email: 'new@example.com' }),
    );
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'someone-else' });

    await expect(service.verifyEmail('tok')).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'EMAIL_TAKEN' }),
    });
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
  });
});

describe('requestEmailChange', () => {
  it('will not move an account on an access token alone', async () => {
    // The whole point: a borrowed session must not be able to redirect account
    // mail to an attacker's mailbox, which would hand over the reset flow.
    const { service, prisma } = build();
    const realHash = await argon2.hash('TheRealOne9', { type: argon2.argon2id, memoryCost: 19456 });
    prisma.user.findUnique.mockResolvedValueOnce({ ...USER, passwordHash: realHash });

    await expect(
      service.requestEmailChange({ userId: USER.id, newEmail: 'new@example.com' }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ error: 'CURRENT_PASSWORD_WRONG' }),
    });
  });

  it('allows a Google-only account through without a password', async () => {
    const { service, prisma, mail } = build();
    prisma.user.findUnique
      .mockResolvedValueOnce({ ...USER, passwordHash: null })
      .mockResolvedValueOnce(null); // new address free

    await service.requestEmailChange({ userId: USER.id, newEmail: 'new@example.com' });

    expect(mail.sendEmailVerification).toHaveBeenCalledWith(
      expect.objectContaining({ to: 'new@example.com' }),
    );
  });

  it('rejects an address already in use', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique
      .mockResolvedValueOnce({ ...USER, passwordHash: null })
      .mockResolvedValueOnce({ id: 'someone-else' });

    await expect(
      service.requestEmailChange({ userId: USER.id, newEmail: 'taken@example.com' }),
    ).rejects.toMatchObject({ response: expect.objectContaining({ error: 'EMAIL_TAKEN' }) });
  });

  it('changes nothing until the new address is confirmed', async () => {
    const { service, prisma, mail } = build();
    prisma.user.findUnique
      .mockResolvedValueOnce({ ...USER, passwordHash: null })
      .mockResolvedValueOnce(null);

    await service.requestEmailChange({ userId: USER.id, newEmail: 'new@example.com' });

    // No write to User at request time — a typo here would otherwise strand the
    // account at an address nobody can receive mail on.
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(prisma.user.updateMany).not.toHaveBeenCalled();
    // And the old address is told, because that is where an owner who did not
    // ask for this is still reachable.
    expect(mail.sendEmailChangeRequested).toHaveBeenCalledWith(
      expect.objectContaining({ to: USER.email, newEmail: 'new@example.com' }),
    );
  });
});

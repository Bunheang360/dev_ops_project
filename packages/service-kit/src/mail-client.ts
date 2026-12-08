import { InternalClient } from './internal';
import { Logger } from './logger';

/**
 * Sends transactional email through notification-service, which owns the
 * templates and the Resend integration.
 *
 * Every method resolves, never rejects — exactly like the monolith's MailService.
 * A signup must not fail because mail is down, and `forgot-password` must not
 * reveal whether an address exists through a propagated error.
 */
export class MailClient {
  private readonly logger = new Logger('MailClient');
  private status: { value: boolean; at: number } | null = null;

  constructor(private readonly notifications: InternalClient) {}

  private async send(template: string, params: Record<string, unknown>): Promise<void> {
    try {
      await this.notifications.post(`/internal/mail/${template}`, params);
    } catch (error) {
      this.logger.warn(`Mail "${template}" was not sent: ${(error as Error).message}`);
    }
  }

  /** Whether a mail provider is configured. Cached for a minute — it changes only on redeploy. */
  async configured(): Promise<boolean> {
    if (this.status && Date.now() - this.status.at < 60_000) return this.status.value;
    try {
      const result = await this.notifications.get<{ configured: boolean }>('/internal/mail/status');
      this.status = { value: Boolean(result?.configured), at: Date.now() };
    } catch {
      this.status = { value: false, at: Date.now() };
    }
    return this.status.value;
  }

  sendWelcome(params: { to: string; name: string; organizationName: string; verifyUrl?: string }) {
    return this.send('welcome', params);
  }

  sendEmailVerification(params: { to: string; name: string; verifyUrl: string }) {
    return this.send('email-verification', params);
  }

  sendPasswordReset(params: { to: string; name: string; resetUrl: string }) {
    return this.send('password-reset', params);
  }

  sendPasswordChanged(params: { to: string; name: string; ip?: string | null }) {
    return this.send('password-changed', params);
  }

  sendEmailChangeRequested(params: { to: string; name: string; newEmail: string }) {
    return this.send('email-change-requested', params);
  }

  sendEmailChanged(params: { to: string; name: string; newEmail: string }) {
    return this.send('email-changed', params);
  }

  sendSuspiciousActivity(params: { to: string; name: string; device: string; ip?: string | null }) {
    return this.send('suspicious-activity', params);
  }

  sendOauthLinked(params: { to: string; name: string; provider: string }) {
    return this.send('oauth-linked', params);
  }

  sendInvitation(params: {
    to: string;
    organizationName: string;
    inviterName: string;
    acceptUrl: string;
  }) {
    return this.send('invitation', params);
  }
}

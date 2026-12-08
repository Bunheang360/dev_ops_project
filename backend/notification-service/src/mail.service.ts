import { Logger } from '@worksync/service-kit';
import type { Env } from './env';
import {
  emailChangeRequestedEmail,
  emailChangedEmail,
  invitationEmail,
  oauthLinkedEmail,
  passwordChangedEmail,
  passwordResetEmail,
  suspiciousActivityEmail,
  verifyEmail,
  welcomeEmail,
  type RenderedEmail,
} from './mail-templates';

/**
 * Transactional email.
 *
 * Delivery goes through Resend's HTTP API directly rather than the `resend`
 * SDK — the whole surface used here is one POST, and a dependency that wraps
 * one POST is a dependency to keep updated for no benefit.
 *
 * Three behaviours worth knowing:
 *
 *  - **Optional.** Without `RESEND_API_KEY` the service
 *    logs the rendered message — including every link — at debug level, so the
 *    invite, reset and verification flows are fully exercisable in development
 *    with no provider account. In production an unconfigured provider warns on
 *    every send rather than failing silently.
 *  - **Never on the request's critical path.** `send` resolves rather than
 *    rejects on provider failure. A signup must not fail because a mail relay is
 *    slow, and a password reset must not tell the caller whether the address
 *    existed — which a propagated send error would.
 *  - **No address is ever logged with its token in production.** The debug
 *    dump is development-only.
 */
export type MailConfig = Pick<
  Env,
  | 'NODE_ENV'
  | 'APP_URL'
  | 'RESEND_API_KEY'
  | 'MAIL_FROM'
  | 'MAIL_REPLY_TO'
  | 'INVITE_TTL_DAYS'
  | 'PASSWORD_RESET_TTL_MINUTES'
  | 'EMAIL_VERIFICATION_TTL_HOURS'
>;

export class MailService {
  private readonly logger = new Logger('MailService');

  constructor(private readonly config: MailConfig) {}

  private get apiKey(): string | undefined {
    return this.config.RESEND_API_KEY;
  }

  /** True when a provider is configured; the health endpoint reports this. */
  get configured(): boolean {
    return Boolean(this.apiKey);
  }

  private async send(to: string, message: RenderedEmail): Promise<void> {
    const key = this.apiKey;

    if (!key) {
      if (this.config.NODE_ENV === 'production') {
        this.logger.warn(
          `RESEND_API_KEY is not set — "${message.subject}" to ${to} was not delivered.`,
        );
        return;
      }

      // Development: the whole point is that the link is reachable from the
      // terminal, so print the text part verbatim.
      this.logger.log(`Email to ${to} — ${message.subject}\n${indent(message.text)}`);
      return;
    }

    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: this.config.MAIL_FROM,
          to: [to],
          subject: message.subject,
          html: message.html,
          text: message.text,
          reply_to: this.config.MAIL_REPLY_TO || undefined,
        }),
      });

      if (!response.ok) {
        // Resend returns a JSON body describing the rejection — an unverified
        // sending domain being by far the most common cause in a new setup.
        const detail = await response.text().catch(() => '');
        this.logger.error(
          `Resend rejected "${message.subject}" to ${to}: ${response.status} ${detail.slice(0, 400)}`,
        );
      }
    } catch (error) {
      // Swallowed on purpose — see the class comment. The caller's flow
      // succeeded; only the notification did not.
      this.logger.error(
        `Could not deliver "${message.subject}" to ${to}: ${(error as Error).message}`,
      );
    }
  }

  async sendInvitation(params: {
    to: string;
    organizationName: string;
    inviterName: string;
    acceptUrl: string;
  }): Promise<void> {
    await this.send(
      params.to,
      invitationEmail({
        organizationName: params.organizationName,
        inviterName: params.inviterName,
        acceptUrl: params.acceptUrl,
        expiresInDays: this.config.INVITE_TTL_DAYS,
      }),
    );
  }

  async sendWelcome(params: {
    to: string;
    name: string;
    organizationName: string;
    verifyUrl?: string;
  }): Promise<void> {
    await this.send(
      params.to,
      welcomeEmail({
        name: params.name,
        organizationName: params.organizationName,
        verifyUrl: params.verifyUrl,
      }),
    );
  }

  async sendEmailVerification(params: {
    to: string;
    name: string;
    verifyUrl: string;
  }): Promise<void> {
    await this.send(
      params.to,
      verifyEmail({
        name: params.name,
        verifyUrl: params.verifyUrl,
        expiresInHours: this.config.EMAIL_VERIFICATION_TTL_HOURS,
      }),
    );
  }

  async sendPasswordReset(params: { to: string; name: string; resetUrl: string }): Promise<void> {
    await this.send(
      params.to,
      passwordResetEmail({
        name: params.name,
        resetUrl: params.resetUrl,
        expiresInMinutes: this.config.PASSWORD_RESET_TTL_MINUTES,
      }),
    );
  }

  async sendPasswordChanged(params: {
    to: string;
    name: string;
    ip?: string | null;
  }): Promise<void> {
    await this.send(
      params.to,
      passwordChangedEmail({
        name: params.name,
        when: new Date(),
        ip: params.ip,
        supportUrl: `${this.config.APP_URL}/forgot-password`,
      }),
    );
  }

  async sendEmailChangeRequested(params: {
    to: string;
    name: string;
    newEmail: string;
  }): Promise<void> {
    await this.send(
      params.to,
      emailChangeRequestedEmail({
        name: params.name,
        newEmail: params.newEmail,
        resetUrl: `${this.config.APP_URL}/forgot-password`,
      }),
    );
  }

  async sendEmailChanged(params: { to: string; name: string; newEmail: string }): Promise<void> {
    await this.send(
      params.to,
      emailChangedEmail({
        name: params.name,
        newEmail: params.newEmail,
        resetUrl: `${this.config.APP_URL}/forgot-password`,
      }),
    );
  }

  async sendSuspiciousActivity(params: {
    to: string;
    name: string;
    device: string;
    ip?: string | null;
  }): Promise<void> {
    await this.send(
      params.to,
      suspiciousActivityEmail({
        name: params.name,
        when: new Date(),
        device: params.device,
        ip: params.ip,
        resetUrl: `${this.config.APP_URL}/forgot-password`,
      }),
    );
  }

  async sendOauthLinked(params: { to: string; name: string; provider: string }): Promise<void> {
    await this.send(
      params.to,
      oauthLinkedEmail({ name: params.name, provider: params.provider, when: new Date() }),
    );
  }
}

function indent(value: string): string {
  return value
    .split('\n')
    .map((line) => `  ${line}`)
    .join('\n');
}

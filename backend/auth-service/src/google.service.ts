import { createHash, randomBytes } from 'node:crypto';
import { BadRequestException, Logger, UnauthorizedException } from '@worksync/service-kit';
import type { Env } from './env';

const AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
/** Both are legitimate `iss` values for a Google-issued ID token. */
const ISSUERS = new Set(['https://accounts.google.com', 'accounts.google.com']);

export interface GoogleIdentity {
  /** Google's immutable subject id. The account key — never the email. */
  subject: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}

/**
 * Google sign-in, authorization-code flow with PKCE.
 *
 * Hand-rolled rather than Passport: the whole exchange is two HTTPS calls and a
 * claims check, while `passport` + `passport-google-oauth20` bring a session
 * abstraction this codebase deliberately does not have (it is stateless JWT with
 * a rotating refresh cookie — see token.service.ts) plus a strategy registry
 * that would sit between the request and the middleware chain.
 *
 * Optional by the same rule as transactional email: no client id means the routes
 * report the method unavailable, not that the API refuses to start.
 */
export type GoogleConfig = Pick<
  Env,
  'GOOGLE_CLIENT_ID' | 'GOOGLE_CLIENT_SECRET' | 'GOOGLE_REDIRECT_URI'
>;

export class GoogleService {
  private readonly logger = new Logger('GoogleService');

  constructor(private readonly config: GoogleConfig) {}

  get configured(): boolean {
    return Boolean(this.config.GOOGLE_CLIENT_ID && this.config.GOOGLE_CLIENT_SECRET);
  }

  private requireConfig(): { clientId: string; clientSecret: string; redirectUri: string } {
    const clientId = this.config.GOOGLE_CLIENT_ID;
    const clientSecret = this.config.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      throw new BadRequestException({
        error: 'GOOGLE_UNAVAILABLE',
        message: 'Google sign-in is not configured on this server.',
      });
    }

    return {
      clientId,
      clientSecret,
      redirectUri: this.config.GOOGLE_REDIRECT_URI,
    };
  }

  /**
   * One-time values for a sign-in attempt. `state` defeats CSRF on the callback;
   * `codeVerifier` (PKCE) means an intercepted authorization code is useless
   * without the secret this server kept, which matters because the code arrives
   * as a URL query parameter and therefore lands in browser history and logs.
   */
  createChallenge(): { state: string; codeVerifier: string; codeChallenge: string } {
    const state = randomBytes(24).toString('base64url');
    const codeVerifier = randomBytes(48).toString('base64url');
    const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url');
    return { state, codeVerifier, codeChallenge };
  }

  buildAuthorizationUrl(params: { state: string; codeChallenge: string }): string {
    const { clientId, redirectUri } = this.requireConfig();

    const query = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state: params.state,
      code_challenge: params.codeChallenge,
      code_challenge_method: 'S256',
      // Ask for an account choice every time. Silently reusing whichever Google
      // account the browser happens to be signed into is how people end up
      // creating a second workspace under their personal address by accident.
      prompt: 'select_account',
    });

    return `${AUTH_ENDPOINT}?${query.toString()}`;
  }

  /** Exchanges the authorization code for an ID token and reads the identity out of it. */
  async exchangeCode(params: { code: string; codeVerifier: string }): Promise<GoogleIdentity> {
    const { clientId, clientSecret, redirectUri } = this.requireConfig();

    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code: params.code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code_verifier: params.codeVerifier,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      this.logger.warn(`Google token exchange failed: ${response.status} ${detail.slice(0, 300)}`);
      throw new UnauthorizedException({
        error: 'GOOGLE_EXCHANGE_FAILED',
        message: 'Google sign-in could not be completed. Try again.',
      });
    }

    const payload = (await response.json()) as { id_token?: string };
    if (!payload.id_token) {
      throw new UnauthorizedException({
        error: 'GOOGLE_NO_ID_TOKEN',
        message: 'Google sign-in did not return an identity. Try again.',
      });
    }

    return this.readIdToken(payload.id_token, clientId);
  }

  /**
   * Reads the claims out of an ID token that this server just received from
   * Google's token endpoint over TLS, on a connection authenticated with our
   * client secret.
   *
   * The signature is deliberately not re-verified. Google's own guidance for the
   * server-side code flow is that a token fetched directly from the token
   * endpoint needs no signature check, because the TLS channel already
   * establishes who sent it — and fetching and caching JWKS to re-derive that
   * would add a second failure mode for no additional guarantee. The claims that
   * are *not* implied by the channel — issuer, audience, expiry — are checked
   * here, because a valid Google token issued for a different application would
   * otherwise be accepted.
   */
  private readIdToken(idToken: string, clientId: string): GoogleIdentity {
    const segments = idToken.split('.');
    if (segments.length !== 3) {
      throw new UnauthorizedException({
        error: 'GOOGLE_BAD_TOKEN',
        message: 'Google sign-in returned something unreadable. Try again.',
      });
    }

    let claims: Record<string, unknown>;
    try {
      claims = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8')) as Record<
        string,
        unknown
      >;
    } catch {
      throw new UnauthorizedException({
        error: 'GOOGLE_BAD_TOKEN',
        message: 'Google sign-in returned something unreadable. Try again.',
      });
    }

    const issuer = String(claims.iss ?? '');
    const audience = String(claims.aud ?? '');
    const expiry = Number(claims.exp ?? 0);
    const subject = String(claims.sub ?? '');
    const email = String(claims.email ?? '').toLowerCase();

    if (!ISSUERS.has(issuer) || audience !== clientId) {
      // A well-formed token minted for someone else's OAuth client.
      throw new UnauthorizedException({
        error: 'GOOGLE_BAD_AUDIENCE',
        message: 'That Google sign-in was not issued for WorkSync.',
      });
    }

    if (!Number.isFinite(expiry) || expiry * 1000 <= Date.now()) {
      throw new UnauthorizedException({
        error: 'GOOGLE_TOKEN_EXPIRED',
        message: 'That Google sign-in took too long. Try again.',
      });
    }

    if (!subject || !email) {
      throw new UnauthorizedException({
        error: 'GOOGLE_NO_EMAIL',
        message: 'Google did not share an email address. Grant the email permission and try again.',
      });
    }

    return {
      subject,
      email,
      // Google sends this as a boolean or the string "true" depending on flow.
      emailVerified: claims.email_verified === true || claims.email_verified === 'true',
      name: String(claims.name || email.split('@')[0]),
      picture: typeof claims.picture === 'string' ? claims.picture : undefined,
    };
  }
}

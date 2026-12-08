import { Router, type CookieOptions } from 'express';
import { Logger, throttle, type MailClient } from '@worksync/service-kit';
import type { AuthService } from '../auth.service';
import type { Env } from '../env';
import type { GoogleService } from '../google.service';
import { cookieSecure, type TokenService } from '../token.service';

const STATE_COOKIE = 'worksync_oauth_state';
const VERIFIER_COOKIE = 'worksync_oauth_verifier';
/** Long enough to pick an account and type a password, short enough to be useless later. */
const CHALLENGE_TTL_MS = 10 * 60 * 1000;

export interface GoogleRouteDeps {
  google: GoogleService;
  auth: AuthService;
  tokens: TokenService;
  mail: MailClient;
  config: Pick<Env, 'APP_URL' | 'NODE_ENV' | 'COOKIE_DOMAIN' | 'COOKIE_SECURE'>;
}

/**
 * Google sign-in, browser half: two top-level navigations, never JSON. Failures
 * redirect to the app's login screen with a reason code. `state` and the PKCE
 * verifier travel in short-lived httpOnly cookies scoped to /api/auth/google,
 * because there is no server-side session to keep them in.
 */
export function googleRoutes(deps: GoogleRouteDeps): Router {
  const { google, auth, tokens, mail, config } = deps;
  const logger = new Logger('GoogleRoutes');
  const router = Router();
  const appUrl = config.APP_URL;

  const challengeCookie = (): CookieOptions => ({
    httpOnly: true,
    secure: cookieSecure(config),
    sameSite: 'lax',
    domain: config.COOKIE_DOMAIN || undefined,
    path: '/api/auth/google',
    maxAge: CHALLENGE_TTL_MS,
  });

  const clearChallenge = (res: import('express').Response) => {
    const { maxAge: _maxAge, ...options } = challengeCookie();
    res.clearCookie(STATE_COOKIE, options);
    res.clearCookie(VERIFIER_COOKIE, options);
  };

  router.get('/', throttle(15, 60_000), (_req, res) => {
    if (!google.configured) {
      res.redirect(`${appUrl}/login?error=google_unavailable`);
      return;
    }

    const { state, codeVerifier, codeChallenge } = google.createChallenge();
    res.cookie(STATE_COOKIE, state, challengeCookie());
    res.cookie(VERIFIER_COOKIE, codeVerifier, challengeCookie());
    res.redirect(google.buildAuthorizationUrl({ state, codeChallenge }));
  });

  router.get('/callback', throttle(15, 60_000), async (req, res) => {
    const code = typeof req.query.code === 'string' ? req.query.code : undefined;
    const state = typeof req.query.state === 'string' ? req.query.state : undefined;
    const error = typeof req.query.error === 'string' ? req.query.error : undefined;
    const expectedState = req.cookies?.[STATE_COOKIE] as string | undefined;
    const codeVerifier = req.cookies?.[VERIFIER_COOKIE] as string | undefined;

    // One-time values, cleared whether this attempt succeeds or fails.
    clearChallenge(res);

    if (error) {
      res.redirect(`${appUrl}/login?error=google_cancelled`);
      return;
    }

    if (!code || !state || !expectedState || !codeVerifier || state !== expectedState) {
      logger.warn('Google callback rejected: state or PKCE verifier missing or mismatched.');
      res.redirect(`${appUrl}/login?error=google_failed`);
      return;
    }

    try {
      const identity = await google.exchangeCode({ code, codeVerifier });

      // An address Google has not itself verified proves nothing, and account
      // linking treats a matching address as proof of ownership.
      if (!identity.emailVerified) {
        res.redirect(`${appUrl}/login?error=google_unverified`);
        return;
      }

      const { user, outcome, organizationName } = await auth.resolveGoogleUser(identity);

      if (outcome === 'linked') {
        void mail.sendOauthLinked({ to: user.email, name: user.name, provider: 'Google' });
      } else if (outcome === 'created') {
        void mail.sendWelcome({
          to: user.email,
          name: user.name,
          organizationName: organizationName ?? 'your workspace',
        });
      }

      const refreshToken = await tokens.issueRefreshToken(user.id, null, {
        userAgent: req.headers['user-agent'],
        ip: req.ip,
      });
      tokens.setRefreshCookie(res, refreshToken);

      // No access token in the URL: the app calls /auth/refresh on load and gets
      // one from the cookie just set. A token in a query string lands in history.
      res.redirect(`${appUrl}/auth/callback?welcome=${outcome === 'created' ? '1' : '0'}`);
    } catch (caught) {
      logger.warn(`Google sign-in failed: ${(caught as Error).message}`);
      res.redirect(`${appUrl}/login?error=google_failed`);
    }
  });

  return router;
}

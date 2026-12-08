import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthorizedException } from './errors';
import type { AccessTokenPayload, RequestUser } from './types';

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof decoded === 'string' || typeof decoded.sub !== 'string') {
    throw new Error('Malformed access token');
  }
  return decoded as unknown as AccessTokenPayload;
}

export interface RequireAuthOptions {
  secret: string;
  /**
   * Optional server-side session check. auth-service owns the User table, so it
   * passes a function that compares the token's `sv` claim with
   * `User.sessionVersion` — a password change then revokes access tokens at once.
   * Other services have no User table and trust the signature alone, which means
   * a revoked token keeps working there until it expires (at most 15 minutes).
   */
  verifySession?: (payload: AccessTokenPayload) => Promise<RequestUser | null>;
}

/**
 * Verifies the bearer access token and attaches `req.user`. Mount it on every
 * router that is not explicitly public — an unmounted check fails closed because
 * `currentUser(req)` throws.
 */
export function requireAuth(options: RequireAuthOptions): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization;

    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        error: 'UNAUTHENTICATED',
        message: 'Sign in to continue.',
      });
    }

    let user: RequestUser | null;
    try {
      const payload = verifyAccessToken(header.slice(7), options.secret);
      user = options.verifySession
        ? await options.verifySession(payload)
        : { id: payload.sub, email: payload.email, name: payload.name };
    } catch {
      user = null;
    }

    // Expired vs malformed vs revoked is deliberately not distinguished: the
    // client's response is identical (try the refresh endpoint), and saying
    // which one it was tells an attacker whether they hold a real token.
    if (!user) {
      throw new UnauthorizedException({
        error: 'TOKEN_INVALID',
        message: 'Your session has expired. Sign in again.',
      });
    }

    req.user = user;
    next();
  };
}

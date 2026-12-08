import { Router, type Request, type Response } from 'express';
import {
  changeEmailSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  inviteSignupSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  type ChangeEmailInput,
  type ChangePasswordInput,
  type ForgotPasswordInput,
  type InviteSignupInput,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
  type VerifyEmailInput,
} from '@worksync/shared';
import {
  NotFoundException,
  UnauthorizedException,
  currentUser,
  param,
  throttle,
  validate,
  type MailClient,
  type RequestUser,
} from '@worksync/service-kit';
import type { RequestHandler } from 'express';
import type { AuthService } from '../auth.service';
import type { CredentialsService } from '../credentials.service';
import type { GoogleService } from '../google.service';
import { REFRESH_COOKIE, type TokenService } from '../token.service';

export interface AuthRouteDeps {
  auth: AuthService;
  tokens: TokenService;
  credentials: CredentialsService;
  google: GoogleService;
  mail: MailClient;
  requireAuth: RequestHandler;
}

const MINUTE = 60_000;

/**
 * `/api/auth/*`. Public routes are registered before `requireAuth`; everything
 * after it needs a valid access token.
 */
export function authRoutes(deps: AuthRouteDeps): Router {
  const { auth, tokens, credentials, google, mail, requireAuth } = deps;
  const router = Router();

  /** Same shape for login, register, refresh — the frontend bootstraps from whichever fired. */
  async function completeSignIn(user: RequestUser, req: Request, res: Response) {
    const refreshToken = await tokens.issueRefreshToken(user.id, null, {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });
    tokens.setRefreshCookie(res, refreshToken);

    const { accessToken, expiresIn } = await tokens.issueAccessToken(user);
    const organizations = await auth.listMemberships(user.id);

    return { user, organizations, accessToken, expiresIn };
  }

  /* -------------------------------- public -------------------------------- */

  /** Which sign-in methods this deployment offers; the UI hides what is not configured. */
  router.get('/providers', async (_req, res) => {
    res.json({ google: google.configured, email: await mail.configured() });
  });

  // Argon2 is expensive and signup is a spam target: 10/min per IP.
  router.post('/register', throttle(10, MINUTE), validate(registerSchema), async (req, res) => {
    const body = req.body as RegisterInput;
    const user = await auth.register(body);

    // Welcome and confirm-your-address are one message, not two.
    const verifyUrl = await credentials.issueVerificationUrl(user.id, user.email);
    void mail.sendWelcome({
      to: user.email,
      name: user.name,
      organizationName: body.organizationName,
      verifyUrl,
    });

    res.status(201).json(await completeSignIn(user, req, res));
  });

  /**
   * Always 204, for every address — a different status, body or timing for a
   * registered address would make this an account-enumeration oracle.
   */
  router.post(
    '/forgot-password',
    throttle(5, 15 * MINUTE),
    validate(forgotPasswordSchema),
    async (req, res) => {
      await credentials.requestPasswordReset((req.body as ForgotPasswordInput).email, req.ip);
      res.status(204).end();
    },
  );

  /** Consumes the reset link and signs the user straight in on the new password. */
  router.post(
    '/reset-password',
    throttle(10, 15 * MINUTE),
    validate(resetPasswordSchema),
    async (req, res) => {
      const body = req.body as ResetPasswordInput;
      const userId = await credentials.resetPassword(body.token, body.password, req.ip);
      const user = await auth.findUserById(userId);
      res.status(200).json(await completeSignIn(user, req, res));
    },
  );

  router.post(
    '/verify-email',
    throttle(20, 15 * MINUTE),
    validate(verifyEmailSchema),
    async (req, res) => {
      await credentials.verifyEmail((req.body as VerifyEmailInput).token);
      res.status(204).end();
    },
  );

  router.post('/login', throttle(10, MINUTE), validate(loginSchema), async (req, res) => {
    const user = await auth.validateCredentials(req.body as LoginInput);
    res.status(200).json(await completeSignIn(user, req, res));
  });

  /**
   * Signup from an invitation link. The invitation supplies the email, so
   * accepting cannot be redirected to a different address.
   */
  router.post(
    '/register-from-invite',
    throttle(5, MINUTE),
    validate(inviteSignupSchema),
    async (req, res) => {
      const body = req.body as InviteSignupInput;
      const { user } = await auth.registerFromInvitation(body.token, body.name, body.password);
      res.status(201).json(await completeSignIn(user, req, res));
    },
  );

  /** Exchanges the refresh cookie for a new access token, rotating the refresh token. */
  router.post('/refresh', async (req, res) => {
    const presented = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!presented) {
      throw new UnauthorizedException({
        error: 'NO_REFRESH_TOKEN',
        message: 'Sign in to continue.',
      });
    }

    const { userId, refreshToken } = await tokens.rotate(presented, {
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });

    const user = await auth.findUserById(userId);
    tokens.setRefreshCookie(res, refreshToken);

    const { accessToken, expiresIn } = await tokens.issueAccessToken(user);
    const organizations = await auth.listMemberships(user.id);

    res.status(200).json({ user, organizations, accessToken, expiresIn });
  });

  router.post('/logout', async (req, res) => {
    const presented = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (presented) await tokens.revokeByToken(presented);
    tokens.clearRefreshCookie(res);
    res.status(204).end();
  });

  /* ----------------------------- authenticated ----------------------------- */

  router.use(requireAuth);

  router.post(
    '/change-password',
    throttle(5, 15 * MINUTE),
    validate(changePasswordSchema),
    async (req, res) => {
      const body = req.body as ChangePasswordInput;
      const user = currentUser(req);
      await credentials.changePassword({
        userId: user.id,
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
        ip: req.ip,
      });
      // Every other device was signed out; this one gets a fresh cookie.
      res.status(200).json(await completeSignIn(user, req, res));
    },
  );

  router.post('/resend-verification', throttle(3, 15 * MINUTE), async (req, res) => {
    await credentials.sendVerification(currentUser(req).id);
    res.status(204).end();
  });

  /** 202: nothing changes until the link sent to the new address is opened. */
  router.post(
    '/change-email',
    throttle(3, 15 * MINUTE),
    validate(changeEmailSchema),
    async (req, res) => {
      const body = req.body as ChangeEmailInput;
      await credentials.requestEmailChange({
        userId: currentUser(req).id,
        newEmail: body.newEmail,
        currentPassword: body.currentPassword,
      });
      res.status(202).end();
    },
  );

  router.delete('/providers/:provider', async (req, res) => {
    const normalized = param(req, 'provider').toUpperCase();
    if (normalized !== 'GOOGLE') {
      throw new NotFoundException({
        error: 'PROVIDER_UNKNOWN',
        message: 'That sign-in method does not exist.',
      });
    }
    await auth.unlinkProvider(currentUser(req).id, normalized);
    res.status(204).end();
  });

  /** Current user plus every workspace they belong to — the app's bootstrap call. */
  router.get('/me', async (req, res) => {
    const user = currentUser(req);
    res.json({ user, organizations: await auth.listMemberships(user.id) });
  });

  router.get('/security', async (req, res) => {
    res.json(await auth.describeSecurity(currentUser(req).id));
  });

  router.get('/sessions', async (req, res) => {
    res.json(
      await tokens.listSessions(
        currentUser(req).id,
        req.cookies?.[REFRESH_COOKIE] as string | undefined,
      ),
    );
  });

  /** Revoking the current session also clears the cookie. */
  router.delete('/sessions/:familyId', async (req, res) => {
    const user = currentUser(req);
    const revoked = await tokens.revokeFamilyForUser(user.id, param(req, 'familyId'));

    if (!revoked) {
      throw new NotFoundException({
        error: 'SESSION_NOT_FOUND',
        message: 'That session has already ended.',
      });
    }

    const presented = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (presented) {
      const stillValid = await tokens.listSessions(user.id, presented);
      if (!stillValid.some((session) => session.current)) tokens.clearRefreshCookie(res);
    }
    res.status(204).end();
  });

  return router;
}

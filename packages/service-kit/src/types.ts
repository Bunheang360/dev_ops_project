import type { Request } from 'express';
import type { PlanId, Role } from '@worksync/shared';
import { HttpException } from './errors';

export interface RequestUser {
  id: string;
  email: string;
  name: string;
}

/**
 * The caller's membership in the organization named by `:orgSlug`, as resolved
 * by organization-service. `memberId` is the OrganizationMember row id, which is
 * what task assignment references.
 */
export interface RequestMembership {
  organizationId: string;
  organizationSlug: string;
  role: Role;
  plan: PlanId;
  memberId: string;
}

export interface RequestProject {
  id: string;
  organizationId: string;
}

/** Claims carried in the access token. Deliberately small — it is not a session store. */
export interface AccessTokenPayload {
  sub: string;
  email: string;
  name: string;
  /** Must match User.sessionVersion or the access token has been revoked (auth-service only). */
  sv: number;
}

declare global {
  // Express's own extension point for request properties added by middleware.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: RequestUser;
      membership?: RequestMembership;
      project?: RequestProject;
    }
  }
}

/**
 * Accessors for values the middleware chain attached. A route mounted without
 * the middleware it needs is a programming error, so it fails as a 500 rather
 * than silently treating the caller as anonymous.
 */
export function currentUser(req: Request): RequestUser {
  if (!req.user) throw new HttpException('requireAuth did not run for this route', 500);
  return req.user;
}

export function currentMembership(req: Request): RequestMembership {
  if (!req.membership) throw new HttpException('requireOrg did not run for this route', 500);
  return req.membership;
}

export function currentProject(req: Request): RequestProject {
  if (!req.project) throw new HttpException('requireProject did not run for this route', 500);
  return req.project;
}

/** Route params are always single strings for named segments. */
export function param(req: Request, name: string): string {
  const value = (req.params as Record<string, string | undefined>)[name];
  if (typeof value !== 'string') throw new HttpException(`Missing route parameter ${name}`, 500);
  return value;
}

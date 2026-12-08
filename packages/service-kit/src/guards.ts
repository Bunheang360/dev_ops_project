import type { RequestHandler } from 'express';
import { hasRole, type FeatureKey, type Role } from '@worksync/shared';
import { ForbiddenException, HttpException, HttpStatus, NotFoundException } from './errors';
import { featureLocked } from './entitlements';
import {
  currentMembership,
  currentUser,
  type RequestMembership,
  type RequestProject,
} from './types';

/**
 * The tenancy boundary.
 *
 * Resolves the organization named by `:orgSlug` and proves the caller belongs to
 * it, then attaches the membership to the request. Handlers must scope every
 * query by `req.membership.organizationId` and never trust an organization id
 * from a body or query string.
 *
 * organization-service owns memberships, so it passes a resolver that reads its
 * own database; every other service passes one that asks organization-service
 * over HTTP (see `remoteMembershipResolver`).
 *
 * A non-member gets 403 rather than 404: the slug is in the URL the user typed,
 * so pretending it does not exist buys nothing.
 */
export type MembershipResolver = (
  orgSlug: string,
  userId: string,
) => Promise<RequestMembership | null>;

export function requireOrg(resolve: MembershipResolver): RequestHandler {
  return async (req, _res, next) => {
    const slug = (req.params as Record<string, string | undefined>).orgSlug;

    if (!slug) {
      throw new ForbiddenException({
        error: 'ORGANIZATION_REQUIRED',
        message: 'No organization was specified.',
      });
    }

    const membership = await resolve(slug, currentUser(req).id);

    if (!membership) {
      throw new ForbiddenException({
        error: 'NOT_A_MEMBER',
        message: 'You do not have access to this workspace.',
      });
    }

    req.membership = membership;
    next();
  };
}

/**
 * Resolves `:projectId` inside the organization `requireOrg` attached. A project
 * in another organization is a 404, not a 403 — confirming "it exists, just not
 * in your org" is information a non-member has no business learning.
 */
export type ProjectResolver = (
  projectId: string,
  organizationId: string,
) => Promise<RequestProject | null>;

export function requireProject(resolve: ProjectResolver): RequestHandler {
  return async (req, _res, next) => {
    const projectId = (req.params as Record<string, string | undefined>).projectId;
    const project = projectId
      ? await resolve(projectId, currentMembership(req).organizationId)
      : null;

    if (!project) {
      throw new NotFoundException({ error: 'PROJECT_NOT_FOUND', message: 'Project not found.' });
    }

    req.project = project;
    next();
  };
}

/** Minimum organization role, using the shared rank so the UI hides exactly what the API blocks. */
export function requireRole(required: Role): RequestHandler {
  return (req, _res, next) => {
    const membership = req.membership;

    if (!membership || !hasRole(membership.role, required)) {
      throw new ForbiddenException({
        error: 'INSUFFICIENT_ROLE',
        message: `This action needs the ${required.toLowerCase()} role or higher.`,
        requiredRole: required,
        yourRole: membership?.role ?? null,
      });
    }

    next();
  };
}

/** Blocks with HTTP 402 when the organization's plan does not include the feature. */
export function requireFeature(feature: FeatureKey): RequestHandler {
  return (req, _res, next) => {
    const failure = featureLocked(currentMembership(req).plan, feature);
    if (failure) throw new HttpException({ ...failure }, HttpStatus.PAYMENT_REQUIRED);
    next();
  };
}

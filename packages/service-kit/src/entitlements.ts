import {
  PLANS,
  canCreate,
  getLimit,
  hasFeature,
  isUnlimited,
  suggestPlanForFeature,
  suggestPlanForLimit,
  type FeatureKey,
  type FeatureLockedPayload,
  type LimitExceededPayload,
  type LimitKey,
  type PlanId,
} from '@worksync/shared';
import { HttpException, HttpStatus } from './errors';

/**
 * Plan enforcement, as pure functions. Each service counts its *own* rows —
 * project-service counts projects and tasks, organization-service counts members
 * and invitations — inside its own transaction, then asks this module whether one
 * more is allowed. The numbers themselves only ever come from
 * `@worksync/shared/plans.ts`, never from a service.
 */
export function limitExceeded(
  plan: PlanId,
  key: LimitKey,
  current: number,
): LimitExceededPayload | null {
  const max = getLimit(plan, key);
  if (isUnlimited(max) || canCreate(plan, key, current)) return null;

  return {
    error: 'LIMIT_EXCEEDED',
    limit: key,
    current,
    max,
    plan,
    suggestedPlan: suggestPlanForLimit(plan, key),
    message: describeLimit(key, max, plan),
  };
}

/** Throws the HTTP 402 the frontend's interceptor expects when the cap is reached. */
export function assertWithinLimit(plan: PlanId, key: LimitKey, current: number): void {
  const failure = limitExceeded(plan, key, current);
  if (failure) throw new HttpException({ ...failure }, HttpStatus.PAYMENT_REQUIRED);
}

/** True when the plan has no cap on `key` — lets callers skip the count entirely. */
export function isUnlimitedFor(plan: PlanId, key: LimitKey): boolean {
  return isUnlimited(getLimit(plan, key));
}

export function featureLocked(plan: PlanId, feature: FeatureKey): FeatureLockedPayload | null {
  if (hasFeature(plan, feature)) return null;

  const suggested = suggestPlanForFeature(feature);
  return {
    error: 'FEATURE_LOCKED',
    feature,
    plan,
    suggestedPlan: suggested,
    message: suggested
      ? `${describeFeature(feature)} is part of the ${PLANS[suggested].name} plan.`
      : `${describeFeature(feature)} is not available on your plan.`,
  };
}

function describeLimit(key: LimitKey, max: number, plan: PlanId): string {
  const planName = PLANS[plan].name;
  const nouns: Record<LimitKey, string> = {
    members: max === 1 ? 'member' : 'members',
    guests: max === 1 ? 'guest' : 'guests',
    projects: max === 1 ? 'project' : 'projects',
    tasksPerProject: 'tasks per project',
    storageBytes: 'of storage',
    activityHistoryDays: 'days of history',
  };

  return `The ${planName} plan includes ${max} ${nouns[key]}. Ask a workspace owner to raise the plan.`;
}

function describeFeature(feature: FeatureKey): string {
  const labels: Record<FeatureKey, string> = {
    docs: 'Docs and wiki',
    realtime: 'Realtime collaboration',
    advancedAnalytics: 'Full analytics',
    customReports: 'Custom reports',
    auditLog: 'The audit log',
    sso: 'SSO',
    prioritySupport: 'Priority support',
  };
  return labels[feature];
}

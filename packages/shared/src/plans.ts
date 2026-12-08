/**
 * Single source of truth for WorkSync plan limits.
 *
 * Consumers that MUST stay in agreement:
 *   1. frontend/                 — shows the plan and its limits
 *   2. packages/service-kit      — `assertWithinLimit` / `requireFeature` (HTTP 402)
 *   3. organization-service and project-service — count their own rows against these limits
 *
 * There is no billing in this deployment: a workspace's plan is set when it is
 * created (DEFAULT_ORG_PLAN in organization-service). Never hardcode a limit
 * anywhere else.
 */

/** A limit of `null` means unlimited. */
export const UNLIMITED = null;
export type Limit = number | typeof UNLIMITED;

export const PLAN_IDS = ['FREE', 'PRO', 'BUSINESS'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

/** Countable resources the EntitlementsGuard can block on. */
export type LimitKey =
  'projects' | 'members' | 'guests' | 'tasksPerProject' | 'storageBytes' | 'activityHistoryDays';

/** Boolean capabilities gated by plan. */
export type FeatureKey =
  | 'docs'
  | 'realtime'
  | 'advancedAnalytics'
  | 'customReports'
  | 'auditLog'
  | 'sso'
  | 'prioritySupport';

export interface PlanDefinition {
  id: PlanId;
  /** Display name on the pricing page. */
  name: string;
  /** One-line positioning under the plan name. */
  tagline: string;
  /** Price in USD cents, per seat, per month. 0 for Free. */
  priceMonthlyCents: number;
  /** Price in USD cents, per seat, per month, when billed annually. */
  priceYearlyCents: number;
  /** Draw the eye to this one on the pricing table. */
  highlighted: boolean;
  ctaLabel: string;
  limits: Record<LimitKey, Limit>;
  features: Record<FeatureKey, boolean>;
}

const MB = 1024 * 1024;
const GB = 1024 * MB;

export const PLANS: Record<PlanId, PlanDefinition> = {
  FREE: {
    id: 'FREE',
    name: 'Free',
    tagline: 'For trying WorkSync with a small team.',
    priceMonthlyCents: 0,
    priceYearlyCents: 0,
    highlighted: false,
    ctaLabel: 'Start free',
    limits: {
      projects: 3,
      members: 5,
      guests: 0,
      tasksPerProject: 100,
      storageBytes: 100 * MB,
      activityHistoryDays: 14,
    },
    features: {
      docs: false,
      realtime: true,
      advancedAnalytics: false,
      customReports: false,
      auditLog: false,
      sso: false,
      prioritySupport: false,
    },
  },
  PRO: {
    id: 'PRO',
    name: 'Pro',
    tagline: 'For growing teams that ship on a schedule.',
    priceMonthlyCents: 900,
    priceYearlyCents: 750,
    highlighted: true,
    ctaLabel: 'Upgrade to Pro',
    limits: {
      projects: UNLIMITED,
      members: 25,
      guests: 5,
      tasksPerProject: UNLIMITED,
      storageBytes: 10 * GB,
      activityHistoryDays: 365,
    },
    features: {
      docs: true,
      realtime: true,
      advancedAnalytics: true,
      customReports: false,
      auditLog: false,
      sso: false,
      prioritySupport: false,
    },
  },
  BUSINESS: {
    id: 'BUSINESS',
    name: 'Business',
    tagline: 'For organizations that need control and compliance.',
    priceMonthlyCents: 1900,
    priceYearlyCents: 1583,
    highlighted: false,
    ctaLabel: 'Upgrade to Business',
    limits: {
      projects: UNLIMITED,
      members: UNLIMITED,
      guests: UNLIMITED,
      tasksPerProject: UNLIMITED,
      storageBytes: 100 * GB,
      activityHistoryDays: UNLIMITED,
    },
    features: {
      docs: true,
      realtime: true,
      advancedAnalytics: true,
      customReports: true,
      auditLog: true,
      sso: true,
      prioritySupport: true,
    },
  },
};

export const PLAN_LIST: PlanDefinition[] = PLAN_IDS.map((id) => PLANS[id]);

export const DEFAULT_PLAN: PlanId = 'FREE';

/* ------------------------------------------------------------------ */
/* Entitlement helpers — used by the guard, the modal, and the table.  */
/* ------------------------------------------------------------------ */

export function getPlan(planId: PlanId): PlanDefinition {
  return PLANS[planId];
}

export function getLimit(planId: PlanId, key: LimitKey): Limit {
  return PLANS[planId].limits[key];
}

export function hasFeature(planId: PlanId, key: FeatureKey): boolean {
  return PLANS[planId].features[key];
}

export function isUnlimited(limit: Limit): limit is null {
  return limit === UNLIMITED;
}

/**
 * True when the org may create one more of `key`.
 * `current` is the count the org already has.
 */
export function canCreate(planId: PlanId, key: LimitKey, current: number): boolean {
  const max = getLimit(planId, key);
  if (isUnlimited(max)) return true;
  return current < max;
}

/** Shape of the HTTP 402 body. The frontend interceptor keys its upgrade modal off this. */
export interface LimitExceededPayload {
  error: 'LIMIT_EXCEEDED';
  limit: LimitKey;
  current: number;
  max: number;
  plan: PlanId;
  /** Cheapest plan that lifts this specific limit, or null if already on the top plan. */
  suggestedPlan: PlanId | null;
  message: string;
}

/** Shape of the HTTP 402 body when a whole feature is gated rather than a count. */
export interface FeatureLockedPayload {
  error: 'FEATURE_LOCKED';
  feature: FeatureKey;
  plan: PlanId;
  suggestedPlan: PlanId | null;
  message: string;
}

export type PaymentRequiredPayload = LimitExceededPayload | FeatureLockedPayload;

/** Lowest plan whose limit for `key` beats the current plan's. */
export function suggestPlanForLimit(currentPlan: PlanId, key: LimitKey): PlanId | null {
  const currentMax = getLimit(currentPlan, key);
  const startIndex = PLAN_IDS.indexOf(currentPlan) + 1;
  for (const candidate of PLAN_IDS.slice(startIndex)) {
    const candidateMax = getLimit(candidate, key);
    if (isUnlimited(candidateMax)) return candidate;
    if (!isUnlimited(currentMax) && candidateMax > currentMax) return candidate;
  }
  return null;
}

/** Lowest plan that unlocks `feature`. */
export function suggestPlanForFeature(feature: FeatureKey): PlanId | null {
  return PLAN_IDS.find((id) => PLANS[id].features[feature]) ?? null;
}

/* ------------------------------------------------------------------ */
/* Formatting — shared so marketing and app never drift.               */
/* ------------------------------------------------------------------ */

export function formatPrice(cents: number): string {
  if (cents === 0) return '$0';
  return `$${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

export function formatLimit(limit: Limit): string {
  return isUnlimited(limit) ? 'Unlimited' : limit.toLocaleString('en-US');
}

export function formatStorage(bytes: Limit): string {
  if (isUnlimited(bytes)) return 'Unlimited';
  if (bytes >= GB) return `${Math.round(bytes / GB)} GB`;
  return `${Math.round(bytes / MB)} MB`;
}

export function formatHistory(days: Limit): string {
  if (isUnlimited(days)) return 'Unlimited';
  if (days >= 365) return `${Math.round(days / 365)} year${days >= 730 ? 's' : ''}`;
  return `${days} days`;
}

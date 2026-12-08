/**
 * Organization-level roles. Ordered least → most privileged so comparisons are
 * a simple index lookup rather than a chain of if-statements.
 */
export const ROLES = ['VIEWER', 'MEMBER', 'ADMIN', 'OWNER'] as const;
export type Role = (typeof ROLES)[number];

const RANK: Record<Role, number> = {
  VIEWER: 0,
  MEMBER: 1,
  ADMIN: 2,
  OWNER: 3,
};

/** True when `role` is at least as privileged as `required`. */
export function hasRole(role: Role, required: Role): boolean {
  return RANK[role] >= RANK[required];
}

/** Only the owner may change the subscription or delete the organization. */
export const BILLING_ROLE: Role = 'OWNER';

/** Admins and above may invite, remove and re-role members. */
export const MEMBER_MANAGEMENT_ROLE: Role = 'ADMIN';

/** Viewers are read-only everywhere; this is the minimum to create or edit work. */
export const WRITE_ROLE: Role = 'MEMBER';

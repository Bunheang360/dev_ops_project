import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address');

export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(200, 'That password is too long')
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v), 'Mix upper and lower case letters')
  .refine((v) => /\d/.test(v), 'Include at least one number');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
  email: emailSchema,
  password: passwordSchema,
  /** Organization created alongside the first user. */
  organizationName: z.string().trim().min(2, 'Enter a workspace name').max(60),
  /** Carried from a marketing CTA such as /register?plan=pro. Purely a hint for post-signup UX. */
  intendedPlan: z.enum(['FREE', 'PRO', 'BUSINESS']).optional(),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password'),
});

/** OWNER is deliberately absent: ownership transfers through its own flow, not an invite. */
export const inviteSchema = z.object({
  email: emailSchema,
  role: z.enum(['VIEWER', 'MEMBER', 'ADMIN']).default('MEMBER'),
});

/**
 * Signup for an invitee who has no account yet.
 *
 * There is no email field on purpose: the address comes from the invitation on
 * the server, so a tampered request cannot redirect the seat to another address.
 */
export const inviteSignupSchema = z.object({
  token: z.string().min(20, 'That invitation link is not valid'),
  name: z.string().trim().min(2, 'Enter your name').max(80),
  password: passwordSchema,
});

/**
 * Password recovery.
 *
 * The request side takes only the address: no captcha field, no "are you a
 * robot" — the endpoint is rate limited and returns the same answer for every
 * address, so there is nothing to farm from it.
 */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'That reset link is not valid'),
  password: passwordSchema,
});

/**
 * `currentPassword` is optional because an account created through Google has no
 * current password to give. The server decides which case applies — a client
 * cannot skip the check by omitting the field.
 */
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).optional(),
  newPassword: passwordSchema,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(20, 'That confirmation link is not valid'),
});

/**
 * Changing the address on an account.
 *
 * `currentPassword` is optional for the same reason as `changePasswordSchema`:
 * an account created through Google has none. The new address is not applied
 * until the confirmation link sent to it is opened — otherwise a typo, or a
 * borrowed session, could move the account somewhere the owner cannot reach.
 */
export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  currentPassword: z.string().min(1).optional(),
});

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, 'Enter a workspace name').max(60),
});

export const updateMemberRoleSchema = z.object({
  role: z.enum(['VIEWER', 'MEMBER', 'ADMIN', 'OWNER']),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name').max(80),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ChangeEmailInput = z.infer<typeof changeEmailSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type InviteInput = z.infer<typeof inviteSchema>;
export type InviteSignupInput = z.infer<typeof inviteSignupSchema>;
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

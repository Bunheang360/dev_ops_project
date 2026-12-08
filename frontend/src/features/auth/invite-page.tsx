import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { inviteSignupSchema, type InviteSignupInput } from '@worksync/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Skeleton } from '@/components/ui/primitives';
import { api, ApiError, refreshSession } from '@/lib/api';
import { applyApiErrors } from '@/lib/form-errors';
import type { InvitationPreview, SessionResponse } from '@/lib/types';
import { useAuth } from '@/stores/auth';
import { AuthLayout } from './auth-layout';
import { FormAlert } from './form-alert';

export function InvitePage() {
  const { token = '' } = useParams();
  const navigate = useNavigate();
  const { user, applySession, setActiveOrg, signOut } = useAuth();
  const [formError, setFormError] = useState('');
  const [joining, setJoining] = useState(false);

  const {
    data: invitation,
    isLoading,
    error,
  } = useQuery<InvitationPreview>({
    queryKey: ['invitation', token],
    queryFn: () => api.get<InvitationPreview>(`/invitations/${token}`),
    // An invalid or expired token will not become valid on a retry.
    retry: false,
  });

  if (isLoading) {
    return (
      <AuthLayout title="Checking your invitation…">
        <div className="space-y-3">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-11 w-full" />
        </div>
      </AuthLayout>
    );
  }

  if (error || !invitation) {
    const message =
      error instanceof ApiError
        ? error.message
        : 'This invitation link is no longer valid. Ask for a new one.';

    return (
      <AuthLayout title="This invitation is not valid">
        <div className="space-y-5">
          <Alert tone="warning">{message}</Alert>
          <Button asChild variant="secondary" size="lg" className="w-full">
            <Link to="/login">Go to sign in</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  /* ---------------- signed in as the invited person: one click ---------------- */

  if (user && user.email.toLowerCase() === invitation.email.toLowerCase()) {
    async function accept() {
      setFormError('');
      setJoining(true);
      try {
        await api.post(`/invitations/${token}/accept`);
        // Refresh the session so the new workspace appears in the switcher.
        // Through refreshSession(), never a bare POST: a second concurrent
        // refresh looks like a stolen cookie to the server's reuse detector.
        const session = (await refreshSession()) as SessionResponse | null;
        if (!session) {
          throw new ApiError(401, {
            error: 'SESSION_EXPIRED',
            message: 'You joined, but your session ended. Sign in again to continue.',
          });
        }
        applySession(session);
        setActiveOrg(invitation!.organizationSlug);
        navigate('/', { replace: true });
      } catch (err) {
        setFormError(
          err instanceof ApiError ? err.message : 'Could not join right now. Try again.',
        );
      } finally {
        setJoining(false);
      }
    }

    return (
      <AuthLayout
        title={`Join ${invitation.organizationName}`}
        subtitle={`${invitation.invitedByName} invited you as ${describeRole(invitation.role)}.`}
      >
        <div className="space-y-4">
          <FormAlert message={formError} />
          <Button size="lg" className="w-full" loading={joining} onClick={accept}>
            {joining ? 'Joining…' : `Join ${invitation.organizationName}`}
          </Button>
          <p className="text-center text-xs text-muted">
            Signed in as {user.email}.{' '}
            <button
              type="button"
              onClick={() => void signOut()}
              className="underline hover:text-brand-600 cursor-pointer"
            >
              Use a different account
            </button>
          </p>
        </div>
      </AuthLayout>
    );
  }

  /* ------------- signed in as somebody else: the seat is not theirs ------------ */

  if (user) {
    return (
      <AuthLayout
        title="Wrong account"
        subtitle={`This invitation was sent to ${invitation.email}, but you are signed in as ${user.email}.`}
      >
        <Button variant="secondary" size="lg" className="w-full" onClick={() => void signOut()}>
          Sign out and switch account
        </Button>
      </AuthLayout>
    );
  }

  /* ------------------------ not signed in: sign up or in ---------------------- */

  if (!invitation.requiresSignup) {
    return (
      <AuthLayout
        title={`Join ${invitation.organizationName}`}
        subtitle={`Sign in as ${invitation.email} to accept this invitation.`}
      >
        <Button asChild size="lg" className="w-full">
          <Link to={`/login?next=/invite/${token}`}>Sign in to accept</Link>
        </Button>
      </AuthLayout>
    );
  }

  return (
    <InviteSignupForm
      token={token}
      invitation={invitation}
      formError={formError}
      setFormError={setFormError}
    />
  );
}

function InviteSignupForm({
  token,
  invitation,
  formError,
  setFormError,
}: {
  token: string;
  invitation: InvitationPreview;
  formError: string;
  setFormError: (message: string) => void;
}) {
  const navigate = useNavigate();
  const { applySession, setActiveOrg } = useAuth();

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteSignupInput>({
    resolver: zodResolver(inviteSignupSchema),
    mode: 'onTouched',
    defaultValues: { token },
  });

  async function onSubmit(values: InviteSignupInput) {
    setFormError('');
    try {
      const session = await api.post<SessionResponse>('/auth/register-from-invite', values);
      applySession(session);
      setActiveOrg(invitation.organizationSlug);
      navigate('/', { replace: true });
    } catch (error) {
      setFormError(applyApiErrors(error, setError, ['name', 'password']));
    }
  }

  return (
    <AuthLayout
      title={`Join ${invitation.organizationName}`}
      subtitle={`${invitation.invitedByName} invited you as ${describeRole(invitation.role)}. Create your account to accept.`}
      footer={
        <>
          Already have an account?{' '}
          <Link
            to={`/login?next=/invite/${token}`}
            className="font-medium text-brand-600 hover:underline dark:text-brand-400"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormAlert message={formError} />

        {/* The address is fixed by the invitation — shown, not editable, so it is
            obvious which account is being created. */}
        <div className="space-y-1.5">
          <span className="block text-[13px] font-medium">Email</span>
          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] surface-muted px-3 py-2.5 text-sm text-muted">
            {invitation.email}
          </div>
          <p className="text-xs text-muted">Set by the invitation and cannot be changed.</p>
        </div>

        <input type="hidden" {...register('token')} />

        <Field
          label="Your name"
          autoComplete="name"
          autoFocus
          required
          placeholder="Alex Morgan"
          error={errors.name?.message}
          {...register('name')}
        />

        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          hint="At least 10 characters, with upper and lower case letters and a number."
          error={errors.password?.message}
          {...register('password')}
        />

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? 'Creating your account…' : `Join ${invitation.organizationName}`}
        </Button>
      </form>
    </AuthLayout>
  );
}

function describeRole(role: string): string {
  const labels: Record<string, string> = {
    VIEWER: 'a viewer',
    MEMBER: 'a member',
    ADMIN: 'an admin',
    OWNER: 'an owner',
  };
  return labels[role] ?? 'a member';
}

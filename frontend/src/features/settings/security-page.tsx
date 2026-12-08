import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AtSign, KeyRound } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { passwordSchema } from '@worksync/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Card, CardBody, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Tooltip } from '@/components/ui/tooltip';
import { QueryError } from '@/components/query-error';
import { api, ApiError } from '@/lib/api';
import { applyApiErrors } from '@/lib/form-errors';
import type { SessionResponse } from '@/lib/types';
import { useAuth } from '@/stores/auth';
import { SessionsCard } from './sessions-card';

interface SecurityOverview {
  emailVerified: boolean;
  hasPassword: boolean;
  providers: { provider: string; email: string; linkedAt: string }[];
}

const PROVIDER_LABELS: Record<string, string> = { GOOGLE: 'Google' };

export function SecurityPage() {
  const queryClient = useQueryClient();
  const user = useAuth((s) => s.user);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery<SecurityOverview>({
    queryKey: ['auth', 'security'],
    queryFn: () => api.get<SecurityOverview>('/auth/security'),
  });

  const resend = useMutation({
    mutationFn: () => api.post('/auth/resend-verification'),
    onSuccess: () => toast.success('Confirmation link sent. Check your inbox.'),
    onError: (caught) =>
      toast.error(
        caught instanceof ApiError && caught.status === 429
          ? 'You have asked a few times already. Wait a few minutes.'
          : 'Could not send the email just now.',
      ),
  });

  return (
    <div className="mx-auto w-full max-w-2xl space-y-5">
      <header>
        <h1 className="type-display text-[44px] sm:text-[56px]">Security</h1>
        <p className="type-read mt-3 max-w-[62ch] text-body">
          How you sign in, and how we reach you about this account.
        </p>
      </header>

      {isError ? (
        <QueryError error={error} onRetry={() => void refetch()} retrying={isRefetching} />
      ) : isLoading || !data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Email address</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              <p className="text-sm">
                <span className="font-medium">{user?.email}</span>
              </p>

              {/* Alert already pairs a tone icon with its colour — a second icon
                  inside the body says nothing new and breaks the text block. */}
              {data.emailVerified ? (
                <Alert tone="success" title="Confirmed">
                  Invitations, mentions and security notices reach this address.
                </Alert>
              ) : (
                <Alert
                  tone="warning"
                  title="Not confirmed yet"
                  action={
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={resend.isPending}
                      onClick={() => resend.mutate()}
                    >
                      Resend
                    </Button>
                  }
                >
                  Until you confirm it we cannot be sure a password reset would reach you.
                </Alert>
              )}

              <ChangeEmailForm hasPassword={data.hasPassword} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Sign-in methods</CardTitle>
            </CardHeader>
            <CardBody className="space-y-3">
              <MethodRow
                label="Password"
                detail={
                  data.hasPassword
                    ? 'Set. Change it below.'
                    : 'Not set — this account signs in with Google only.'
                }
                active={data.hasPassword}
              />

              {data.providers.length ? (
                data.providers.map((provider) => (
                  <MethodRow
                    key={provider.provider}
                    label={PROVIDER_LABELS[provider.provider] ?? provider.provider}
                    detail={`Linked as ${provider.email}`}
                    active
                    action={
                      <UnlinkButton
                        provider={provider.provider}
                        label={PROVIDER_LABELS[provider.provider] ?? provider.provider}
                        // The server refuses regardless; disabling here explains
                        // why before the click rather than after it.
                        onlyMethod={!data.hasPassword && data.providers.length === 1}
                      />
                    }
                  />
                ))
              ) : (
                <MethodRow
                  label="Google"
                  detail="Not linked. Sign in with Google once to link it."
                  active={false}
                />
              )}
            </CardBody>
          </Card>

          <SessionsCard />

          <ChangePasswordCard
            hasPassword={data.hasPassword}
            onDone={() => {
              void queryClient.invalidateQueries({ queryKey: ['auth', 'security'] });
              // A password change revokes every other family server-side, so the
              // device list on screen is now stale by definition.
              void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
            }}
          />
        </>
      )}
    </div>
  );
}

function MethodRow({
  label,
  detail,
  active,
  action,
}: {
  label: string;
  detail: string;
  active: boolean;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3.5 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="mt-0.5 text-sm text-muted">{detail}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {/* Word, not a coloured dot — the state has to survive greyscale. */}
        <span className="text-xs font-medium text-body">{active ? 'Active' : 'Off'}</span>
        {action}
      </div>
    </div>
  );
}

function ChangeEmailForm({ hasPassword }: { hasPassword: boolean }) {
  const [open, setOpen] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const schema = z.object({
    newEmail: z.string().trim().toLowerCase().email('Enter a valid email address'),
    currentPassword: hasPassword
      ? z.string().min(1, 'Enter your current password')
      : z.string().optional(),
  });

  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), mode: 'onTouched' });

  async function onSubmit(values: Values) {
    setFormError('');
    try {
      await api.post('/auth/change-email', {
        newEmail: values.newEmail,
        currentPassword: values.currentPassword || undefined,
      });
      setSentTo(values.newEmail);
      setOpen(false);
      reset();
    } catch (caught) {
      setFormError(applyApiErrors(caught, setError, ['newEmail', 'currentPassword']));
    }
  }

  if (sentTo) {
    return (
      <Alert tone="info" title="Confirm the new address">
        We sent a link to <strong className="font-medium">{sentTo}</strong>. Your address changes
        only once that link is opened — until then nothing has moved.
      </Alert>
    );
  }

  if (!open) {
    return (
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <AtSign aria-hidden />
        Change email
      </Button>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {formError ? <Alert tone="danger">{formError}</Alert> : null}

      <Field
        label="New email"
        type="email"
        autoComplete="email"
        autoFocus
        required
        placeholder="you@company.com"
        hint="We send a confirmation link there. Nothing changes until you open it."
        error={errors.newEmail?.message}
        {...register('newEmail')}
      />

      {/* Required whenever one exists: an access token alone must not be able to
          redirect account mail, which would hand over the reset flow entirely. */}
      {hasPassword ? (
        <Field
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" size="sm" loading={isSubmitting}>
          Send confirmation
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setOpen(false);
            setFormError('');
            reset();
          }}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

function UnlinkButton({
  provider,
  label,
  onlyMethod,
}: {
  provider: string;
  label: string;
  onlyMethod: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  const unlink = useMutation({
    mutationFn: () => api.delete(`/auth/providers/${provider.toLowerCase()}`),
    onSuccess: () => {
      toast.success(`${label} sign-in removed.`);
      void queryClient.invalidateQueries({ queryKey: ['auth', 'security'] });
    },
    onError: (caught) =>
      toast.error(caught instanceof ApiError ? caught.message : 'Could not remove that method.'),
  });

  if (onlyMethod) {
    return (
      <Tooltip content="Set a password first — this is the only way you can sign in.">
        {/* Wrapped: a disabled button fires no pointer events, so the tooltip
            would never open on the element that needs explaining. */}
        <span className="inline-flex">
          <Button size="sm" variant="ghost" disabled>
            Remove
          </Button>
        </span>
      </Tooltip>
    );
  }

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        loading={unlink.isPending}
        onClick={() => setConfirming(true)}
      >
        Remove
      </Button>

      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Remove ${label} sign-in?`}
        description={`You will sign in with your password from now on. You can link ${label} again at any time.`}
        confirmLabel="Remove"
        onConfirm={() => {
          unlink.mutate();
          setConfirming(false);
        }}
      />
    </>
  );
}

function ChangePasswordCard({ hasPassword, onDone }: { hasPassword: boolean; onDone: () => void }) {
  const applySession = useAuth((s) => s.applySession);
  const [formError, setFormError] = useState('');

  // `currentPassword` is required only where one exists. A Google-created
  // account is setting its first password, and has nothing to confirm with
  // beyond the session it is already holding.
  const schema = z
    .object({
      currentPassword: hasPassword
        ? z.string().min(1, 'Enter your current password')
        : z.string().optional(),
      newPassword: passwordSchema,
      confirm: z.string().min(1, 'Repeat your new password'),
    })
    .refine((values) => values.newPassword === values.confirm, {
      path: ['confirm'],
      message: 'Both passwords must match',
    });

  type Values = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), mode: 'onTouched' });

  async function onSubmit(values: Values) {
    setFormError('');
    try {
      // Returns a fresh session: the server signs every device out, and this one
      // is handed a new cookie so the person making the change stays put.
      const session = await api.post<SessionResponse>('/auth/change-password', {
        currentPassword: values.currentPassword || undefined,
        newPassword: values.newPassword,
      });
      applySession(session);
      reset();
      onDone();
      toast.success('Password updated. Other devices have been signed out.');
    } catch (caught) {
      setFormError(applyApiErrors(caught, setError, ['currentPassword', 'newPassword']));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{hasPassword ? 'Change password' : 'Set a password'}</CardTitle>
      </CardHeader>
      <CardBody>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {formError ? <Alert tone="danger">{formError}</Alert> : null}

          {!hasPassword ? (
            <p className="text-sm text-muted">
              Adding one means you can still get in if you ever lose access to your Google account.
            </p>
          ) : null}

          {hasPassword ? (
            <Field
              label="Current password"
              type="password"
              autoComplete="current-password"
              required
              error={errors.currentPassword?.message}
              {...register('currentPassword')}
            />
          ) : null}

          <Field
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            hint="At least 10 characters, with upper and lower case letters and a number."
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />

          <Field
            label="Repeat new password"
            type="password"
            autoComplete="new-password"
            required
            error={errors.confirm?.message}
            {...register('confirm')}
          />

          <div className="flex items-center gap-3">
            <Button type="submit" loading={isSubmitting}>
              <KeyRound aria-hidden />
              {hasPassword ? 'Change password' : 'Set password'}
            </Button>
            <p className="text-xs text-muted">Signs out every other device.</p>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

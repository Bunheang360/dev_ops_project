import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { loginSchema, type LoginInput } from '@worksync/shared';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api } from '@/lib/api';
import { applyApiErrors } from '@/lib/form-errors';
import type { SessionResponse } from '@/lib/types';
import { useAuth } from '@/stores/auth';
import { AuthLayout } from './auth-layout';
import { FormAlert } from './form-alert';
import { AuthDivider, GoogleButton } from './providers';
import { useAuthProviders } from './use-auth-providers';

/**
 * Reasons the Google round trip can come back empty, keyed by the code the API
 * redirects with. Mapped here rather than passed as a message in the URL: an
 * attacker who can choose the query string should not be able to choose the text
 * shown on a login screen.
 */
const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled: 'Google sign-in was cancelled. Nothing was changed.',
  google_unavailable: 'Google sign-in is not configured on this server. Use your password.',
  google_unverified:
    'Google has not confirmed that address yet. Verify it with Google, or sign in with a password.',
  google_failed: 'Google sign-in could not be completed. Try again.',
};

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const applySession = useAuth((s) => s.applySession);
  const { data: providers } = useAuthProviders();
  const [formError, setFormError] = useState(() => OAUTH_ERRORS[params.get('error') ?? ''] ?? '');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    // Validate on blur, not on every keystroke — correcting a field while the
    // user is still typing in it is hostile.
    mode: 'onTouched',
  });

  async function onSubmit(values: LoginInput) {
    setFormError('');
    try {
      const session = await api.post<SessionResponse>('/auth/login', values);
      applySession(session);

      // Return the user to wherever they were headed before being bounced here.
      const next = params.get('next');
      navigate(next ?? '/', { replace: true });
    } catch (error) {
      setFormError(applyApiErrors(error, setError, ['email', 'password']));
    }
  }

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to your workspace."
      footer={
        <>
          New to WorkSync?{' '}
          <Link
            to="/register"
            className="font-medium text-[color:var(--text-strong)] underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-[var(--ink)]"
          >
            Create an account
          </Link>
        </>
      }
    >
      {/* Federated first: it is one click against four fields, and putting it
          under the form makes people type a password they did not need to. */}
      {providers?.google ? (
        <div className="mb-6 space-y-6">
          <GoogleButton />
          <AuthDivider />
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormAlert message={formError} />

        <Field
          label="Email"
          type="email"
          autoComplete="email"
          autoFocus
          required
          placeholder="you@company.com"
          error={errors.email?.message}
          {...register('email')}
        />

        <div>
          <Field
            label="Password"
            type="password"
            autoComplete="current-password"
            required
            error={errors.password?.message}
            {...register('password')}
          />
          {/* Under the field it applies to, not buried in the page footer —
              this is where someone looks the moment a password fails. */}
          <p className="mt-1.5 text-right">
            <Link
              to="/forgot-password"
              className="text-sm font-medium text-[color:var(--text-strong)] underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-[var(--ink)]"
            >
              Forgot your password?
            </Link>
          </p>
        </div>

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  );
}

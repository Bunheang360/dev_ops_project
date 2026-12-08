import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import { registerSchema, type RegisterInput } from '@worksync/shared';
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

export function RegisterPage() {
  const navigate = useNavigate();
  const applySession = useAuth((s) => s.applySession);
  const { data: providers } = useAuthProviders();
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
  });

  async function onSubmit(values: RegisterInput) {
    setFormError('');
    try {
      const session = await api.post<SessionResponse>('/auth/register', values);
      applySession(session);
      navigate('/', { replace: true });
    } catch (error) {
      setFormError(
        applyApiErrors(error, setError, ['name', 'email', 'password', 'organizationName']),
      );
    }
  }

  return (
    <AuthLayout
      title="Create your workspace"
      subtitle="Set up a workspace for your team in under a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="font-medium text-[color:var(--text-strong)] underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-[var(--ink)]"
          >
            Sign in
          </Link>
        </>
      }
    >
      {providers?.google ? (
        <div className="mb-6 space-y-6">
          <GoogleButton label="Sign up with Google" />
          {/* Named so nobody expects the two paths to ask the same things —
              Google supplies the name and address, and the workspace is created
              from their name rather than typed. */}
          <AuthDivider />
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormAlert message={formError} />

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
          label="Work email"
          type="email"
          autoComplete="email"
          required
          placeholder="you@company.com"
          error={errors.email?.message}
          {...register('email')}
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

        <Field
          label="Workspace name"
          autoComplete="organization"
          required
          placeholder="Acme Inc."
          hint="Usually your company or team name. You can change it later."
          error={errors.organizationName?.message}
          {...register('organizationName')}
        />

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? 'Creating your workspace…' : 'Create workspace'}
        </Button>
      </form>
    </AuthLayout>
  );
}

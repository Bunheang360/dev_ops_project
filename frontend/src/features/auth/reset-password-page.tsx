import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { passwordSchema } from '@worksync/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api } from '@/lib/api';
import { applyApiErrors } from '@/lib/form-errors';
import type { SessionResponse } from '@/lib/types';
import { useAuth } from '@/stores/auth';
import { AuthLayout } from './auth-layout';
import { FormAlert } from './form-alert';

/**
 * The token comes from the URL, not from the form, so the schema validated here
 * covers only what the user types. Confirmation is a client-side concern —
 * mistyping a new password you cannot see is the failure this form exists to
 * prevent, and the server has no use for the second copy.
 */
const formSchema = z
  .object({
    password: passwordSchema,
    confirm: z.string().min(1, 'Repeat your new password'),
  })
  .refine((values) => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Both passwords must match',
  });

type FormValues = z.infer<typeof formSchema>;

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const applySession = useAuth((s) => s.applySession);
  const [formError, setFormError] = useState('');

  const token = params.get('token') ?? '';

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), mode: 'onTouched' });

  async function onSubmit(values: FormValues) {
    setFormError('');
    try {
      // The server signs the user straight in — it has just revoked every
      // session, so bouncing to a login form would mean typing the brand new
      // password again immediately.
      const session = await api.post<SessionResponse>('/auth/reset-password', {
        token,
        password: values.password,
      });
      applySession(session);
      navigate('/', { replace: true });
    } catch (error) {
      setFormError(applyApiErrors(error, setError, ['password']));
    }
  }

  if (!token) {
    return (
      <AuthLayout title="That link is incomplete">
        <div className="space-y-4">
          <Alert tone="danger">
            This reset link is missing its token. Mail clients sometimes break long links across
            lines — copy the whole thing, or request a new one.
          </Alert>
          <Button asChild size="lg" className="w-full">
            <Link to="/forgot-password">Request a new link</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Everything currently signed in will be signed out."
      footer={
        <Link
          to="/login"
          className="font-medium text-[color:var(--text-strong)] underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-[var(--ink)]"
        >
          Back to sign in
        </Link>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <FormAlert message={formError} />

        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          autoFocus
          required
          hint="At least 10 characters, with upper and lower case letters and a number."
          error={errors.password?.message}
          {...register('password')}
        />

        <Field
          label="Repeat new password"
          type="password"
          autoComplete="new-password"
          required
          error={errors.confirm?.message}
          {...register('confirm')}
        />

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Set new password'}
        </Button>
      </form>
    </AuthLayout>
  );
}

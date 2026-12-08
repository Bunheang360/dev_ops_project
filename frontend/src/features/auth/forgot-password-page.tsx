import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import { forgotPasswordSchema, type ForgotPasswordInput } from '@worksync/shared';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { api, ApiError } from '@/lib/api';
import { AuthLayout } from './auth-layout';
import { FormAlert } from './form-alert';

export function ForgotPasswordPage() {
  const [sent, setSent] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
  });

  async function onSubmit(values: ForgotPasswordInput) {
    setFormError('');
    try {
      await api.post('/auth/forgot-password', values);
      setSent(values.email);
    } catch (error) {
      // The server answers identically for every address, so the only errors
      // that reach here are transport failures and the rate limit.
      setFormError(
        error instanceof ApiError && error.status === 429
          ? 'Too many attempts. Wait a few minutes and try again.'
          : 'Could not send the email just now. Try again in a moment.',
      );
    }
  }

  if (sent) {
    return (
      <AuthLayout
        title="Check your inbox"
        subtitle="If that address has an account, a reset link is on its way."
        footer={
          <Link
            to="/login"
            className="font-medium text-[color:var(--text-strong)] underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-[var(--ink)]"
          >
            Back to sign in
          </Link>
        }
      >
        <div className="space-y-4">
          <Alert tone="success" title={sent}>
            The link works once and expires in 30 minutes. If nothing arrives, check your spam
            folder before asking again.
          </Alert>

          <p className="flex items-start gap-2 text-sm text-muted">
            <MailCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
            {/* Stated plainly rather than implied, so nobody reads the success
                screen as confirmation that the address is registered. */}
            <span>
              We show this screen whether or not the address is registered — it is the only way to
              keep someone from using this form to discover who has an account.
            </span>
          </p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter the address you signed up with and we will send you a link."
      footer={
        <>
          Remembered it?{' '}
          <Link
            to="/login"
            className="font-medium text-[color:var(--text-strong)] underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-[var(--ink)]"
          >
            Back to sign in
          </Link>
        </>
      }
    >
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

        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          {isSubmitting ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>
    </AuthLayout>
  );
}

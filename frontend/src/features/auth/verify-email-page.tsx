import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/stores/auth';
import { AuthLayout } from './auth-layout';

type State = 'working' | 'done' | 'failed';

/**
 * Confirms an address from the link in the welcome email.
 *
 * Reachable signed in or out — someone may open the link on a phone that has
 * never held a session, and confirming does not require one: the token is the
 * proof, not the cookie.
 */
export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const user = useAuth((s) => s.user);
  const [state, setState] = useState<State>('working');
  const [message, setMessage] = useState('');
  // The token is single-use, so StrictMode's double mount must not spend it
  // twice — the second call would report the first one's success as a failure.
  const started = useRef(false);

  const token = params.get('token') ?? '';

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    if (!token) {
      setState('failed');
      setMessage('This confirmation link is missing its token.');
      return;
    }

    void (async () => {
      try {
        await api.post('/auth/verify-email', { token });
        setState('done');
      } catch (error) {
        setState('failed');
        setMessage(
          error instanceof ApiError
            ? error.message
            : 'Could not confirm this address. Try the link again.',
        );
      }
    })();
  }, [token]);

  return (
    <AuthLayout
      title={
        state === 'working'
          ? 'Confirming your email…'
          : state === 'done'
            ? 'Email confirmed'
            : 'That link did not work'
      }
    >
      <div className="space-y-4">
        {state === 'working' ? (
          <p className="text-sm text-muted" role="status">
            One moment.
          </p>
        ) : state === 'done' ? (
          <>
            <Alert tone="success">
              Your address is confirmed. Invitations, mentions and security notices will reach you.
            </Alert>
            <Button asChild size="lg" className="w-full">
              <Link to={user ? '/' : '/login'}>{user ? 'Go to your workspace' : 'Sign in'}</Link>
            </Button>
          </>
        ) : (
          <>
            <Alert tone="danger">{message}</Alert>
            {/* Resending needs a session — the server will not mint a
                verification token for an address supplied by an anonymous
                caller, which would make this an email-sending oracle. */}
            <Button asChild size="lg" variant="secondary" className="w-full">
              <Link to={user ? '/settings/security' : '/login'}>
                {user ? 'Send a new link' : 'Sign in to send a new link'}
              </Link>
            </Button>
          </>
        )}
      </div>
    </AuthLayout>
  );
}

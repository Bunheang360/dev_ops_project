import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Logo } from '@/components/logo';
import { useAuth } from '@/stores/auth';

/**
 * Landing pad after Google sends the browser back.
 *
 * There is no token in the URL to read — the API already set the refresh cookie
 * before redirecting here, deliberately, so that nothing sensitive is written to
 * browser history or to a proxy log on the way. All this screen does is run the
 * same bootstrap a returning visitor runs, which exchanges that cookie for an
 * access token and a workspace list.
 */
export function OauthCallbackPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const bootstrap = useAuth((s) => s.bootstrap);
  // StrictMode double-invokes mount effects, and bootstrap spends a
  // single-use refresh token. Guarding here rather than relying on the api
  // module's single-flight, because the two calls are sequential, not parallel.
  const started = useRef(false);

  const welcome = params.get('welcome') === '1';

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    void (async () => {
      await bootstrap();

      // `bootstrap` never throws — it falls through to a signed-out state. So
      // the outcome is read from the store rather than from a caught error.
      if (useAuth.getState().user) {
        if (welcome) toast.success('Welcome to WorkSync. Your workspace is ready.');
        navigate('/', { replace: true });
      } else {
        navigate('/login?error=google_failed', { replace: true });
      }
    })();
  }, [bootstrap, navigate, welcome]);

  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="flex flex-col items-center gap-3" role="status">
        <Logo />
        <p className="text-sm text-muted">Finishing sign-in…</p>
      </div>
    </div>
  );
}

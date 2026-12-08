import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import { AppShell } from '@/components/shell/app-shell';
import { Logo } from '@/components/logo';
import { NotFoundPage } from '@/components/not-found-page';
import { CommandPalette } from '@/features/command/command-palette';
import { ForgotPasswordPage } from '@/features/auth/forgot-password-page';
import { InvitePage } from '@/features/auth/invite-page';
import { LoginPage } from '@/features/auth/login-page';
import { OauthCallbackPage } from '@/features/auth/oauth-callback-page';
import { RegisterPage } from '@/features/auth/register-page';
import { ResetPasswordPage } from '@/features/auth/reset-password-page';
import { VerifyEmailPage } from '@/features/auth/verify-email-page';
import { onPaymentRequiredHandler, onSessionExpiredHandler } from '@/lib/api';
import { useAuth } from '@/stores/auth';

/*
 * Split out of the initial bundle. These are the screens a user reaches
 * occasionally — settings, reporting, the doc editor — and none of them are on
 * the path from sign-in to a board, which is what the first paint should be
 * optimised for.
 */
const MembersPage = lazy(() =>
  import('@/features/members/members-page').then((m) => ({ default: m.MembersPage })),
);
const AnalyticsPage = lazy(() =>
  import('@/features/analytics/analytics-page').then((m) => ({ default: m.AnalyticsPage })),
);
const DocsPage = lazy(() =>
  import('@/features/docs/docs-page').then((m) => ({ default: m.DocsPage })),
);
const DocPage = lazy(() =>
  import('@/features/projects/doc-page').then((m) => ({ default: m.DocPage })),
);
const SecurityPage = lazy(() =>
  import('@/features/settings/security-page').then((m) => ({ default: m.SecurityPage })),
);
const DashboardPage = lazy(() =>
  import('@/features/dashboard/dashboard-page').then((m) => ({ default: m.DashboardPage })),
);
const ProjectsPage = lazy(() =>
  import('@/features/projects/projects-page').then((m) => ({ default: m.ProjectsPage })),
);
const ProjectBoardPage = lazy(() =>
  import('@/features/projects/project-board-page').then((m) => ({ default: m.ProjectBoardPage })),
);

export function App() {
  const { ready, user, bootstrap, clear } = useAuth();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    // A failed refresh anywhere in the app drops the session; the route guard
    // below then redirects, preserving where the user was trying to go.
    onSessionExpiredHandler(() => clear());

    // Every 402 (a plan limit or a feature the plan does not include) is
    // reported from here, once, so no feature has to know what the limits are.
    // There is no billing in this deployment: the plan is set per workspace by
    // organization-service, so the message is all there is to show.
    onPaymentRequiredHandler((body) => {
      toast.error(
        typeof body?.message === 'string'
          ? body.message
          : 'Your workspace plan does not allow that.',
      );
    });
  }, [clear]);

  if (!ready) return <BootSplash />;

  return (
    <>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
        <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
        <Route
          path="/forgot-password"
          element={user ? <Navigate to="/" replace /> : <ForgotPasswordPage />}
        />
        {/*
          Reachable while signed in. Someone can hold a valid session on this
          browser and still be following a reset link because they no longer
          trust it — redirecting them to the dashboard would strand the flow.
        */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        {/* Same reasoning: the token is the proof, not the cookie. */}
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        {/* Where Google sends the browser back. Exchanges the cookie it set. */}
        <Route path="/auth/callback" element={<OauthCallbackPage />} />
        {/* Reachable signed in or out — the page decides which flow to show. */}
        <Route path="/invite/:token" element={<InvitePage />} />

        <Route
          element={
            <RequireAuth>
              <AppShell />
            </RequireAuth>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="projects" element={<ProjectsPage />} />
          <Route path="projects/:projectId" element={<ProjectBoardPage />} />
          <Route path="projects/:projectId/docs" element={<DocPage />} />
          <Route path="docs" element={<DocsPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="settings/members" element={<MembersPage />} />
          <Route path="settings/security" element={<SecurityPage />} />
          {/*
            The only catch-all. Living inside the shell means a bad link keeps
            its navigation, and RequireAuth still sends a signed-out visitor to
            /login with `next` intact rather than to a 404 they can't act on.
          */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>

      {/* Mounted once at the root — one palette, reachable from every screen. */}
      <CommandPalette />

      <Toaster
        position="bottom-right"
        // Toasts must never steal focus; sonner announces politely by default.
        toastOptions={{
          className:
            'rounded-[var(--radius-control)] border border-[var(--border-subtle)] surface-raised text-[color:var(--text-strong)] shadow-[var(--shadow-lift)]',
        }}
      />
    </>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const user = useAuth((s) => s.user);
  const location = useLocation();

  if (!user) {
    // Carry the intended destination so sign-in returns the user to it.
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }

  return <>{children}</>;
}

function BootSplash() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <Logo />
        <p className="text-sm text-muted">Loading your workspace…</p>
      </div>
    </div>
  );
}

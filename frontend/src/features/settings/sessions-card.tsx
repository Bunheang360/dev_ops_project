import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Monitor } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardBody, CardHeader, CardTitle, Skeleton } from '@/components/ui/primitives';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { QueryError } from '@/components/query-error';
import { api, ApiError } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { useAuth } from '@/stores/auth';
import { useState } from 'react';

interface Session {
  familyId: string;
  device: string;
  ip: string | null;
  signedInAt: string;
  lastActiveAt: string;
  current: boolean;
}

/**
 * Signed-in devices.
 *
 * One row per refresh-token *family*, not per token — a family is a device, and
 * every refresh appends a token to it, so listing tokens would show one entry
 * per fifteen minutes of use.
 */
export function SessionsCard() {
  const queryClient = useQueryClient();
  const clear = useAuth((s) => s.clear);
  const [pending, setPending] = useState<Session | null>(null);

  const { data, isLoading, isError, error, refetch, isRefetching } = useQuery<Session[]>({
    queryKey: ['auth', 'sessions'],
    queryFn: () => api.get<Session[]>('/auth/sessions'),
  });

  const revoke = useMutation({
    mutationFn: (familyId: string) => api.delete(`/auth/sessions/${familyId}`),
    onSuccess: (_result, familyId) => {
      const wasCurrent = data?.find((s) => s.familyId === familyId)?.current;

      if (wasCurrent) {
        // Revoking this browser's own session. The server already cleared the
        // cookie, so there is nothing left to refresh with — drop local state
        // rather than let the next request discover it the hard way.
        clear();
        return;
      }

      toast.success('That device has been signed out.');
      void queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
    },
    onError: (caught) =>
      toast.error(caught instanceof ApiError ? caught.message : 'Could not end that session.'),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Signed-in devices</CardTitle>
      </CardHeader>
      <CardBody className="space-y-3">
        {isError ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isRefetching} />
        ) : isLoading || !data ? (
          <Skeleton className="h-24 w-full" />
        ) : (
          <>
            {data.map((session) => (
              <div
                key={session.familyId}
                className="flex items-start justify-between gap-4 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-3.5 py-3"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <Monitor className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      {session.device}
                      {session.current ? <Badge tone="brand">This device</Badge> : null}
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                      {session.ip ? `${session.ip} · ` : ''}
                      active {relativeTime(session.lastActiveAt)}
                    </p>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="secondary"
                  loading={revoke.isPending && revoke.variables === session.familyId}
                  onClick={() => setPending(session)}
                >
                  {session.current ? 'Sign out' : 'End'}
                </Button>
              </div>
            ))}

            <p className="text-xs text-muted">
              Do not recognise one? End it, then change your password — ending a session alone does
              not stop whoever holds the password from starting a new one.
            </p>
          </>
        )}
      </CardBody>

      <ConfirmDialog
        open={Boolean(pending)}
        onOpenChange={(open) => !open && setPending(null)}
        title={pending?.current ? 'Sign out of this device?' : 'End this session?'}
        description={
          pending?.current
            ? 'You will be returned to the sign-in screen.'
            : `${pending?.device ?? 'That device'} will be signed out immediately.`
        }
        confirmLabel={pending?.current ? 'Sign out' : 'End session'}
        onConfirm={() => {
          if (pending) revoke.mutate(pending.familyId);
          setPending(null);
        }}
      />
    </Card>
  );
}

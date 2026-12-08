import { RotateCcw, WifiOff } from 'lucide-react';
import { ApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/primitives';

/**
 * The failed-fetch counterpart to EmptyState.
 *
 * Every query in this app previously fell through to either a permanent
 * skeleton or a blank screen when the request failed, which is
 * indistinguishable from "still loading" and gives the user nothing to act on.
 */
export function QueryError({
  error,
  onRetry,
  retrying = false,
  title,
}: {
  error: unknown;
  onRetry: () => void;
  retrying?: boolean;
  title?: string;
}) {
  return (
    <EmptyState
      icon={WifiOff}
      title={title ?? "Couldn't load this"}
      description={describe(error)}
      action={
        <Button variant="secondary" size="sm" onClick={onRetry} loading={retrying}>
          <RotateCcw aria-hidden />
          Try again
        </Button>
      }
    />
  );
}

/**
 * Server messages are written for users, so they are preferred when present.
 * Anything else gets a plain-language stand-in — a raw `TypeError: Failed to
 * fetch` tells the user nothing about what to do next.
 */
function describe(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return "You don't have access to this.";
    if (error.status === 404) return 'This no longer exists, or was moved.';
    if (error.status >= 500) return 'The server had a problem. This is usually temporary.';
    // `error.message` synthesises "Request failed with status N" when the body
    // carried none, which is worse than the generic line below.
    if (error.body.message) return error.body.message;
  }
  return 'Check your connection and try again.';
}

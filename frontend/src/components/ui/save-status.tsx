import { Check, Loader2, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Save indicator for blur-saved fields.
 *
 * Anywhere edits commit on blur rather than on a Save button, the user has no
 * way to tell a saved change from a lost one. This is the smallest honest
 * answer: in flight, done, or failed.
 *
 * The whole thing is a polite live region so a screen reader hears the outcome
 * without being interrupted mid-sentence.
 */
export function SaveStatus({
  pending,
  error,
  className,
}: {
  pending: boolean;
  error?: boolean;
  className?: string;
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn('flex items-center gap-1.5 text-xs text-muted', className)}
    >
      {error ? (
        <>
          <TriangleAlert className="size-3.5 text-[color:var(--tone-danger-text)]" aria-hidden />
          <span className="text-[color:var(--tone-danger-text)]">Not saved</span>
        </>
      ) : pending ? (
        <>
          <Loader2 className="size-3.5 animate-spin" aria-hidden />
          Saving…
        </>
      ) : (
        <>
          <Check className="size-3.5" aria-hidden />
          Saved
        </>
      )}
    </span>
  );
}

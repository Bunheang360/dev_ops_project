import * as React from 'react';
import * as AvatarPrimitive from '@radix-ui/react-avatar';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { initialsOf, tintFor } from '@/lib/avatar';

/* ----------------------------------- card ---------------------------------- */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('leaf', className)} {...props} />;
}

export function CardHeader({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('border-b border-[var(--border-subtle)] px-5 py-3.5', className)}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn('type-caps text-[13px] text-[color:var(--text-strong)]', className)}
      {...props}
    />
  );
}

export function CardBody({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-5', className)} {...props} />;
}

/* ---------------------------------- badge ---------------------------------- */

/*
 * Badge text is 11px, so it needs *more* contrast than body copy, not less.
 * These share the `--tone-*` tokens with Alert so a "past due" badge and a
 * "past due" banner cannot drift apart.
 */
const badgeTones = {
  /** No tone of its own — the caller supplies border, fill and ink. */
  plain: '',
  neutral: 'bg-[var(--surface-raised)] text-[color:var(--text-body)] border-[var(--border-subtle)]',
  /** Emphasis, not an action: solid ink. Chrome yellow belongs to the one action. */
  brand: 'bg-[var(--ink)] text-[color:var(--on-ink)] border-[var(--ink)]',
  success:
    'bg-[var(--tone-success-bg)] text-[color:var(--tone-success-text)] border-[var(--tone-success-border)]',
  warning:
    'bg-[var(--tone-warning-bg)] text-[color:var(--tone-warning-text)] border-[var(--tone-warning-border)]',
  danger:
    'bg-[var(--tone-danger-bg)] text-[color:var(--tone-danger-text)] border-[var(--tone-danger-border)]',
} as const;

export function Badge({
  tone = 'neutral',
  className,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof badgeTones }) {
  return (
    <span
      className={cn(
        // A boxed stamp, like the ACTIVE marks in a reference manual's margin.
        'type-caps inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-px text-[11.5px] leading-[1.4]',
        badgeTones[tone],
        className,
      )}
      {...props}
    />
  );
}

/* ---------------------------------- avatar --------------------------------- */

export function Avatar({
  name,
  src,
  seed,
  className,
}: {
  name: string;
  src?: string | null;
  seed?: string;
  className?: string;
}) {
  return (
    <AvatarPrimitive.Root
      className={cn('relative flex size-8 shrink-0 overflow-hidden rounded-[3px]', className)}
    >
      {src ? <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" /> : null}
      <AvatarPrimitive.Fallback
        // aria-hidden: the surrounding row already announces the person's name,
        // so reading the initials again is duplicate noise for a screen reader.
        aria-hidden
        className={cn(
          'type-caps flex size-full items-center justify-center text-[11.5px] tracking-normal',
          tintFor(seed ?? name),
        )}
      >
        {initialsOf(name)}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}

/* ---------------------------------- dialog --------------------------------- */

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  title,
  description,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  title: string;
  description?: string;
}) {
  return (
    <DialogPrimitive.Portal>
      {/* Scrim at 50% so foreground content stays clearly separated. */}
      <DialogPrimitive.Overlay className="overlay fixed inset-0 z-50 bg-[oklch(0.2_0.01_80/0.45)]" />
      <DialogPrimitive.Content
        className={cn(
          'dialog-content fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-[var(--radius-card)] border border-[var(--border-strong)] surface-raised p-5 shadow-[var(--shadow-lift)]',
          className,
        )}
        {...props}
      >
        <DialogPrimitive.Title className="type-display pr-8 text-[26px]">
          {title}
        </DialogPrimitive.Title>
        {description ? (
          <DialogPrimitive.Description className="mt-1.5 text-sm text-body">
            {description}
          </DialogPrimitive.Description>
        ) : (
          // Radix warns without a description; this keeps the a11y tree correct
          // for dialogs whose body speaks for itself.
          <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
        )}

        <div className="mt-4">{children}</div>

        <DialogPrimitive.Close
          aria-label="Close"
          className="absolute right-3 top-3 flex size-8 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-transparent text-[color:var(--text-body)] hover:border-[var(--border-strong)] hover:text-[color:var(--text-strong)]"
        >
          <X className="size-4" />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/* ------------------------------- empty state ------------------------------- */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <span className="flex size-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--ink)] bg-[var(--section)] text-[color:var(--on-section)]">
        <Icon className="size-5" />
      </span>
      <h3 className="type-caps mt-4 text-[13px]">{title}</h3>
      <p className="type-read mt-1.5 max-w-sm text-[15px] text-body">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

/* --------------------------------- skeleton -------------------------------- */

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn('animate-pulse rounded-[var(--radius-control)] surface-board', className)}
      aria-hidden
    />
  );
}

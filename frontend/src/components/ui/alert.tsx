import * as React from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Inline alert / banner.
 *
 * Three near-identical copies of this markup had grown across the auth, billing
 * and invite screens. The rules that matter are enforced here rather than left
 * to each caller: the icon always pairs with the colour (colour is never the
 * only signal), and the live-region role follows the tone — an error is
 * `alert` and interrupts, everything else is `status` and waits its turn.
 *
 * Tone colours come from `--tone-*` tokens rather than Tailwind's default
 * palette. The old pairs (`text-sky-800` on `bg-sky-500/10`) were only ever
 * contrast-checked against white, not against the tint underneath them, and the
 * result was a banner that read as disabled rather than informative.
 */

const tones = {
  info: {
    icon: Info,
    className:
      'border-[var(--tone-info-border)] bg-[var(--tone-info-bg)] text-[color:var(--tone-info-text)]',
    role: 'status' as const,
  },
  success: {
    icon: CheckCircle2,
    className:
      'border-[var(--tone-success-border)] bg-[var(--tone-success-bg)] text-[color:var(--tone-success-text)]',
    role: 'status' as const,
  },
  warning: {
    icon: TriangleAlert,
    className:
      'border-[var(--tone-warning-border)] bg-[var(--tone-warning-bg)] text-[color:var(--tone-warning-text)]',
    role: 'status' as const,
  },
  danger: {
    icon: AlertCircle,
    className:
      'border-[var(--tone-danger-border)] bg-[var(--tone-danger-bg)] text-[color:var(--tone-danger-text)]',
    role: 'alert' as const,
  },
} as const;

export type AlertTone = keyof typeof tones;

export interface AlertProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  tone?: AlertTone;
  title?: React.ReactNode;
  /** Trailing slot for a retry / dismiss control. */
  action?: React.ReactNode;
}

export function Alert({
  tone = 'danger',
  title,
  action,
  children,
  className,
  ...props
}: AlertProps) {
  const { icon: Icon, className: toneClasses, role } = tones[tone];

  return (
    <div
      role={role}
      className={cn(
        'flex items-start gap-2.5 rounded-[var(--radius-control)] border px-3.5 py-3 text-sm',
        toneClasses,
        className,
      )}
      {...props}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {title ? <p className="font-medium">{title}</p> : null}
        {children ? <div className={cn(title && 'mt-0.5')}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

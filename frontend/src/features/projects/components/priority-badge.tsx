import type { TaskPriority } from '@worksync/shared';
import { ChevronDown, ChevronsUp, ChevronUp, Equal } from 'lucide-react';
import { Badge } from '@/components/ui/primitives';

/**
 * Priority is an ink ladder, not a colour code: hairline, ink rule, ink rule on
 * board stock, solid ink. Chrome yellow stays the one action on screen,
 * vermilion stays errata-only, and the chevrons carry the level for anyone who
 * cannot tell the steps apart.
 */
const PRIORITY: Record<TaskPriority, { label: string; icon: typeof ChevronUp; className: string }> =
  {
    LOW: {
      label: 'Low',
      icon: ChevronDown,
      className: 'border-[var(--border-subtle)] text-[color:var(--text-muted)]',
    },
    MEDIUM: {
      label: 'Medium',
      icon: Equal,
      className: 'border-[var(--border-strong)] text-[color:var(--text-strong)]',
    },
    HIGH: {
      label: 'High',
      icon: ChevronUp,
      className:
        'border-[var(--border-strong)] bg-[var(--board)] text-[color:var(--text-strong)] font-[750]',
    },
    URGENT: {
      label: 'Urgent',
      icon: ChevronsUp,
      className: 'border-[var(--ink)] bg-[var(--ink)] text-[color:var(--on-ink)]',
    },
  };

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const { label, icon: Icon, className } = PRIORITY[priority];
  return (
    <Badge tone="plain" className={className}>
      <Icon className="size-3" aria-hidden />
      {label}
    </Badge>
  );
}

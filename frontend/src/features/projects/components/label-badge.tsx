import type { LabelColor } from '@worksync/shared';
import { cn } from '@/lib/cn';
import type { Label } from '@/lib/types';

const LABEL_COLOR_CLASSES: Record<LabelColor, string> = {
  red: 'bg-rose-500/10 text-rose-700 border-rose-500/20 dark:text-rose-400',
  orange: 'bg-orange-500/10 text-orange-700 border-orange-500/20 dark:text-orange-400',
  yellow: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:text-amber-400',
  green: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:text-emerald-400',
  blue: 'bg-blue-500/10 text-blue-700 border-blue-500/20 dark:text-blue-400',
  purple: 'bg-purple-500/10 text-purple-700 border-purple-500/20 dark:text-purple-400',
  pink: 'bg-pink-500/10 text-pink-700 border-pink-500/20 dark:text-pink-400',
  gray: 'surface-muted text-[color:var(--text-muted)] border-[var(--border-subtle)]',
};

export function LabelBadge({ label, className }: { label: Label; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-px text-[11px] font-medium',
        LABEL_COLOR_CLASSES[label.color],
        className,
      )}
    >
      {label.name}
    </span>
  );
}

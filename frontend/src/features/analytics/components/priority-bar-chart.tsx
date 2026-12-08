import { TASK_PRIORITIES } from '@worksync/shared';
import type { AnalyticsResponse } from '@/lib/types';

const PRIORITY_LABEL: Record<string, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};
const PRIORITY_BAR_CLASS: Record<string, string> = {
  LOW: 'bg-[var(--border-subtle)]',
  MEDIUM: 'bg-[color-mix(in_oklch,var(--ink)_45%,var(--surface))]',
  HIGH: 'bg-[color-mix(in_oklch,var(--ink)_72%,var(--surface))]',
  URGENT: 'bg-[var(--ink)]',
};

export function PriorityBarChart({ byPriority }: { byPriority: AnalyticsResponse['byPriority'] }) {
  const max = Math.max(1, ...TASK_PRIORITIES.map((p) => byPriority[p]));

  return (
    <div className="space-y-2.5">
      {TASK_PRIORITIES.map((priority) => (
        <div key={priority} className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-xs text-muted">{PRIORITY_LABEL[priority]}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] border border-[var(--border-subtle)] surface-board">
            <div
              className={`h-full ${PRIORITY_BAR_CLASS[priority]}`}
              style={{ width: `${(byPriority[priority] / max) * 100}%` }}
            />
          </div>
          <span className="w-6 shrink-0 text-right text-xs tabular text-muted">
            {byPriority[priority]}
          </span>
        </div>
      ))}
    </div>
  );
}

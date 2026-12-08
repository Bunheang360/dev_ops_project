import { Users } from 'lucide-react';
import { Avatar, EmptyState } from '@/components/ui/primitives';
import type { AnalyticsResponse } from '@/lib/types';

export function AssigneeBarChart({ byAssignee }: { byAssignee: AnalyticsResponse['byAssignee'] }) {
  if (byAssignee.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="Nothing assigned yet"
        description="Assign a task to see workload here."
      />
    );
  }

  const max = Math.max(1, ...byAssignee.map((a) => a.count));

  return (
    <div className="space-y-2.5">
      {byAssignee.map((assignee) => (
        <div key={assignee.memberId} className="flex items-center gap-3">
          <Avatar name={assignee.name} seed={assignee.memberId} className="size-6 shrink-0" />
          <span className="w-20 shrink-0 truncate text-xs text-muted">{assignee.name}</span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] border border-[var(--border-subtle)] surface-board">
            <div
              className="h-full bg-[var(--section)]"
              style={{ width: `${(assignee.count / max) * 100}%` }}
            />
          </div>
          <span className="w-6 shrink-0 text-right text-xs tabular text-muted">
            {assignee.count}
          </span>
        </div>
      ))}
    </div>
  );
}

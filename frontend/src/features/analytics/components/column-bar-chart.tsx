import { EmptyState } from '@/components/ui/primitives';
import { CheckCircle2, Columns3 } from 'lucide-react';
import type { AnalyticsResponse } from '@/lib/types';

export function ColumnBarChart({ byColumn }: { byColumn: AnalyticsResponse['byColumn'] }) {
  if (byColumn.length === 0) {
    return (
      <EmptyState
        icon={Columns3}
        title="No columns yet"
        description="Add a column to the board first."
      />
    );
  }

  const max = Math.max(1, ...byColumn.map((c) => c.count));

  return (
    <div className="space-y-2.5">
      {byColumn.map((column) => (
        <div key={column.columnId} className="flex items-center gap-3">
          {/* A terminal column is labelled, not just coloured — the same
              distinction the board header makes, so the two agree on sight. */}
          <span
            className="flex w-28 shrink-0 items-center gap-1 text-xs text-body"
            title={column.isTerminal ? `${column.name} — counts as finished` : column.name}
          >
            <span className="truncate">{column.name}</span>
            {column.isTerminal ? (
              <CheckCircle2
                className="size-3.5 shrink-0 text-[color:var(--tone-success-text)]"
                aria-label="counts as finished"
              />
            ) : null}
          </span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-[1px] border border-[var(--border-subtle)] surface-board">
            <div
              className="h-full bg-[var(--section)]"
              style={{ width: `${(column.count / max) * 100}%` }}
            />
          </div>
          <span className="w-6 shrink-0 text-right text-xs tabular text-muted">{column.count}</span>
        </div>
      ))}
    </div>
  );
}

import { Tooltip } from '@/components/ui/tooltip';
import type { AnalyticsResponse } from '@/lib/types';

/**
 * Task throughput, not burndown — there's no "done column" concept in this
 * app (columns are freeform names), so a true burndown needs a defined
 * remaining-scope/done split this data can't honestly provide. See plan.
 */
export function CreatedTrendChart({
  createdPerDay,
}: {
  createdPerDay: AnalyticsResponse['createdPerDay'];
}) {
  const max = Math.max(1, ...createdPerDay.map((d) => d.count));

  return (
    <div>
      {/* A native `title` never appeared on touch and never on keyboard focus,
          which made the exact per-day count unreadable for most people. */}
      <div className="flex h-24 items-end gap-[3px]">
        {createdPerDay.map((day) => (
          <Tooltip
            key={day.date}
            content={`${day.date}: ${day.count} task${day.count === 1 ? '' : 's'}`}
          >
            <div
              className="flex-1 rounded-t-[1px] bg-[var(--section)] hover:bg-[var(--ink)]"
              style={{ height: `${Math.max(4, (day.count / max) * 100)}%` }}
            />
          </Tooltip>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted">
        <span>{createdPerDay[0]?.date}</span>
        <span>{createdPerDay.at(-1)?.date}</span>
      </div>
    </div>
  );
}

import { CircleDot, Settings2 } from 'lucide-react';
import { Card, CardBody, CardHeader, CardTitle } from '@/components/ui/primitives';
import type { AnalyticsResponse } from '@/lib/types';

/**
 * How much of this project is finished.
 *
 * Spans both grid columns because it answers the question the page exists for,
 * and everything below it is supporting detail.
 *
 * When the board has not marked any column terminal this renders an explanation
 * of how to turn the metric on rather than a zeroed chart. A "0% complete" bar
 * on an unconfigured board is not merely unhelpful, it is wrong in a direction
 * that makes a healthy project look stalled.
 */
export function CompletionCard({ completion }: { completion: AnalyticsResponse['completion'] }) {
  const { tracksCompletion, totalTasks, doneTasks, openTasks } = completion;

  if (!tracksCompletion) {
    return (
      <Card className="sm:col-span-2">
        <CardHeader>
          <CardTitle>Completion</CardTitle>
        </CardHeader>
        <CardBody>
          <p className="flex items-start gap-2.5 text-sm text-muted">
            <Settings2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              This board has not said which column means finished, so there is nothing honest to
              report yet. Open the board, use a column&apos;s menu, and tick{' '}
              <strong className="font-medium text-[color:var(--text-body)]">
                Work here is finished
              </strong>
              .
            </span>
          </p>
        </CardBody>
      </Card>
    );
  }

  const percent = totalTasks === 0 ? 0 : Math.round((doneTasks / totalTasks) * 100);

  return (
    <Card className="sm:col-span-2">
      <CardHeader>
        <CardTitle>Completion</CardTitle>
      </CardHeader>
      <CardBody>
        {totalTasks === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <CircleDot className="size-4 shrink-0" aria-hidden />
            No tasks on this board yet.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <p className="flex items-baseline gap-2">
                <span className="text-2xl font-semibold tabular">{percent}%</span>
                <span className="text-sm text-muted">complete</span>
              </p>
              {/* The percentage alone hides scale — 50% of 4 and 50% of 400 are
                  different situations. Both counts stay on screen. */}
              <p className="text-sm text-body tabular">
                {doneTasks} done · {openTasks} open · {totalTasks} total
              </p>
            </div>

            <div
              className="mt-3 h-3 overflow-hidden rounded-[1px] border border-[var(--border-subtle)] surface-board"
              role="progressbar"
              aria-valuenow={doneTasks}
              aria-valuemin={0}
              aria-valuemax={totalTasks}
              aria-label="Tasks completed"
            >
              <div
                className="h-full bg-[var(--section)]"
                // A started-but-tiny fraction still shows a sliver, so "one task
                // done" is visibly different from "none".
                style={{ width: doneTasks === 0 ? '0%' : `${Math.max(percent, 2)}%` }}
              />
            </div>
          </>
        )}
      </CardBody>
    </Card>
  );
}

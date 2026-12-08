import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { TaskPriority } from '@worksync/shared';
import type { Task } from '@/lib/types';

export interface BoardFilters {
  q: string;
  assigneeIds: string[];
  labelIds: string[];
  priorities: TaskPriority[];
}

const EMPTY: BoardFilters = { q: '', assigneeIds: [], labelIds: [], priorities: [] };

/**
 * Board filter state, held in the URL rather than in component state.
 *
 * Same reasoning as the task modal's `?task=` param: a filtered board is a view
 * worth linking to and worth surviving a refresh. It also means the back button
 * undoes a filter, which is what people expect it to do.
 */
export function useBoardFilters() {
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<BoardFilters>(
    () => ({
      q: searchParams.get('q') ?? '',
      assigneeIds: splitParam(searchParams.get('assignee')),
      labelIds: splitParam(searchParams.get('label')),
      priorities: splitParam(searchParams.get('priority')) as TaskPriority[],
    }),
    [searchParams],
  );

  const setFilter = useCallback(
    (key: 'q' | 'assignee' | 'label' | 'priority', value: string | string[]) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          const serialised = Array.isArray(value) ? value.join(',') : value;
          if (serialised) next.set(key, serialised);
          else next.delete(key);
          return next;
        },
        // Filtering is not a navigation step — replacing keeps the back button
        // pointed at the previous *screen*, not the previous keystroke.
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const clear = useCallback(() => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const key of ['q', 'assignee', 'label', 'priority']) next.delete(key);
        return next;
      },
      { replace: true },
    );
  }, [setSearchParams]);

  const isActive =
    filters.q !== '' ||
    filters.assigneeIds.length > 0 ||
    filters.labelIds.length > 0 ||
    filters.priorities.length > 0;

  return { filters, setFilter, clear, isActive };
}

/**
 * Every active facet must match (AND across facets), and any selected value
 * within a facet counts (OR within a facet) — the behaviour people expect from
 * a filter bar, where adding a second assignee widens rather than narrows.
 */
export function filterTasks(tasks: Task[], filters: BoardFilters = EMPTY): Task[] {
  const needle = filters.q.trim().toLowerCase();

  return tasks.filter((task) => {
    if (needle && !`${task.key} ${task.title}`.toLowerCase().includes(needle)) return false;

    if (filters.priorities.length > 0 && !filters.priorities.includes(task.priority)) return false;

    if (
      filters.assigneeIds.length > 0 &&
      !task.assignees.some(({ member }) => filters.assigneeIds.includes(member.id))
    ) {
      return false;
    }

    if (
      filters.labelIds.length > 0 &&
      !task.labels.some(({ label }) => filters.labelIds.includes(label.id))
    ) {
      return false;
    }

    return true;
  });
}

function splitParam(value: string | null): string[] {
  return value ? value.split(',').filter(Boolean) : [];
}

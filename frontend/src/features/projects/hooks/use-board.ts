import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateColumnInput,
  CreateTaskInput,
  MoveColumnInput,
  MoveTaskInput,
  UpdateColumnInput,
} from '@worksync/shared';
import { api } from '@/lib/api';
import type { BoardResponse, Column, Task } from '@/lib/types';

function boardKey(orgSlug: string | undefined, projectId: string | undefined) {
  return ['board', orgSlug, projectId] as const;
}

export function useBoard(orgSlug: string | undefined, projectId: string | undefined) {
  return useQuery<BoardResponse>({
    queryKey: boardKey(orgSlug, projectId),
    queryFn: () => api.get<BoardResponse>(`/organizations/${orgSlug}/projects/${projectId}/board`),
    enabled: Boolean(orgSlug) && Boolean(projectId),
  });
}

export function useCreateColumn(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateColumnInput) =>
      api.post<Column>(`/organizations/${orgSlug}/projects/${projectId}/columns`, input),
    onSuccess: (column) => {
      queryClient.setQueryData<BoardResponse>(boardKey(orgSlug, projectId), (current) =>
        // Upsert: the column:created broadcast may already have added it.
        current
          ? {
              ...current,
              columns: current.columns.some((c) => c.id === column.id)
                ? current.columns.map((c) => (c.id === column.id ? column : c))
                : [...current.columns, column],
            }
          : current,
      );
    },
  });
}

export function useUpdateColumn(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ columnId, ...input }: UpdateColumnInput & { columnId: string }) =>
      api.patch<Column>(
        `/organizations/${orgSlug}/projects/${projectId}/columns/${columnId}`,
        input,
      ),
    onSuccess: (column) => {
      queryClient.setQueryData<BoardResponse>(boardKey(orgSlug, projectId), (current) =>
        current
          ? { ...current, columns: current.columns.map((c) => (c.id === column.id ? column : c)) }
          : current,
      );
    },
  });
}

export function useDeleteColumn(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (columnId: string) =>
      api.delete(`/organizations/${orgSlug}/projects/${projectId}/columns/${columnId}`),
    onSuccess: (_data, columnId) => {
      queryClient.setQueryData<BoardResponse>(boardKey(orgSlug, projectId), (current) =>
        current
          ? { ...current, columns: current.columns.filter((c) => c.id !== columnId) }
          : current,
      );
    },
  });
}

interface MoveColumnVars extends MoveColumnInput {
  columnId: string;
}

export function useMoveColumn(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();
  const key = boardKey(orgSlug, projectId);

  return useMutation({
    scope: { id: `board-moves:${orgSlug}:${projectId}` },
    mutationFn: ({ columnId, ...input }: MoveColumnVars) =>
      api.post<Column>(
        `/organizations/${orgSlug}/projects/${projectId}/columns/${columnId}/move`,
        input,
      ),

    // Same optimistic shape as useMoveTask below: guess the fractional index so
    // the column lands instantly, then let the server's answer replace it.
    onMutate: async (vars: MoveColumnVars) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BoardResponse>(key);

      if (previous) {
        const before = vars.beforeColumnId
          ? (previous.columns.find((c) => c.id === vars.beforeColumnId)?.position ?? null)
          : null;
        const after = vars.afterColumnId
          ? (previous.columns.find((c) => c.id === vars.afterColumnId)?.position ?? null)
          : null;
        const position = optimisticPosition(before, after);

        queryClient.setQueryData<BoardResponse>(key, {
          ...previous,
          columns: previous.columns.map((c) => (c.id === vars.columnId ? { ...c, position } : c)),
        });
      }
    },

    onError: () => void queryClient.invalidateQueries({ queryKey: key }),

    onSuccess: (serverColumn) => {
      queryClient.setQueryData<BoardResponse>(key, (current) =>
        current
          ? {
              ...current,
              columns: current.columns.map((c) => (c.id === serverColumn.id ? serverColumn : c)),
            }
          : current,
      );
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}

export function useCreateTask(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTaskInput) =>
      api.post<Task>(`/organizations/${orgSlug}/projects/${projectId}/tasks`, input),
    // Upsert, never append: the realtime broadcast for this same task often
    // lands before the HTTP response does, and has already added it. Appending
    // here put the task on the board twice under one id, which also broke
    // dragging (dnd-kit cannot tell two cards with the same id apart).
    onSuccess: (task) => {
      queryClient.setQueryData<BoardResponse>(boardKey(orgSlug, projectId), (current) =>
        current
          ? {
              ...current,
              tasks: current.tasks.some((t) => t.id === task.id)
                ? current.tasks.map((t) => (t.id === task.id ? task : t))
                : [...current.tasks, task],
            }
          : current,
      );
    },
  });
}

export function useDeleteTask(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (taskId: string) =>
      api.delete(`/organizations/${orgSlug}/projects/${projectId}/tasks/${taskId}`),
    onSuccess: (_data, taskId) => {
      queryClient.setQueryData<BoardResponse>(boardKey(orgSlug, projectId), (current) =>
        current ? { ...current, tasks: current.tasks.filter((t) => t.id !== taskId) } : current,
      );
    },
  });
}

/**
 * Fractional index, mirroring backend/src/projects/position.util.ts — used only
 * to make the drag feel instant. The server recomputes the real value from the
 * same before/after ids; onSuccess below replaces this guess with its answer.
 */
function optimisticPosition(before: number | null, after: number | null): number {
  if (before === null && after === null) return 1024;
  if (before === null) return after! / 2;
  if (after === null) return before + 1024;
  return (before + after) / 2;
}

interface MoveTaskVars extends MoveTaskInput {
  taskId: string;
}

export function useMoveTask(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();
  const key = boardKey(orgSlug, projectId);

  return useMutation({
    scope: { id: `board-moves:${orgSlug}:${projectId}` },
    mutationFn: ({ taskId, ...input }: MoveTaskVars) =>
      api.post<Task>(`/organizations/${orgSlug}/projects/${projectId}/tasks/${taskId}/move`, input),

    onMutate: async (vars: MoveTaskVars) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<BoardResponse>(key);

      if (previous) {
        const before = vars.beforeTaskId
          ? (previous.tasks.find((t) => t.id === vars.beforeTaskId)?.position ?? null)
          : null;
        const after = vars.afterTaskId
          ? (previous.tasks.find((t) => t.id === vars.afterTaskId)?.position ?? null)
          : null;
        const position = optimisticPosition(before, after);

        queryClient.setQueryData<BoardResponse>(key, {
          ...previous,
          tasks: previous.tasks.map((t) =>
            t.id === vars.taskId ? { ...t, columnId: vars.columnId, position } : t,
          ),
        });
      }
    },

    onError: () => void queryClient.invalidateQueries({ queryKey: key }),

    onSuccess: (serverTask) => {
      queryClient.setQueryData<BoardResponse>(key, (current) =>
        current
          ? {
              ...current,
              tasks: current.tasks.map((t) => (t.id === serverTask.id ? serverTask : t)),
            }
          : current,
      );
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: key }),
  });
}

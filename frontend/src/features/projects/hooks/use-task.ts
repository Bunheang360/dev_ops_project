import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateCommentInput, UpdateTaskInput } from '@worksync/shared';
import { api } from '@/lib/api';
import type { BoardResponse, Comment, Task } from '@/lib/types';
import { toast } from 'sonner';

function taskKey(
  orgSlug: string | undefined,
  projectId: string | undefined,
  taskId: string | undefined,
) {
  return ['task', orgSlug, projectId, taskId] as const;
}

function boardKey(orgSlug: string | undefined, projectId: string | undefined) {
  return ['board', orgSlug, projectId] as const;
}

export function useTask(
  orgSlug: string | undefined,
  projectId: string | undefined,
  taskId: string | undefined,
) {
  return useQuery<Task>({
    queryKey: taskKey(orgSlug, projectId, taskId),
    queryFn: () => api.get<Task>(`/organizations/${orgSlug}/projects/${projectId}/tasks/${taskId}`),
    enabled: Boolean(orgSlug) && Boolean(projectId) && Boolean(taskId),
  });
}

export function useUpdateTask(
  orgSlug: string | undefined,
  projectId: string | undefined,
  taskId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateTaskInput) =>
      api.patch<Task>(`/organizations/${orgSlug}/projects/${projectId}/tasks/${taskId}`, input),
    onSuccess: (task) => {
      queryClient.setQueryData(taskKey(orgSlug, projectId, taskId), task);
      // Keep the board's card (title, priority, assignees) in sync without a refetch.
      queryClient.setQueryData<BoardResponse>(boardKey(orgSlug, projectId), (current) =>
        current
          ? { ...current, tasks: current.tasks.map((t) => (t.id === task.id ? task : t)) }
          : current,
      );
    },
    onError: () => toast.error('Could not save that task change.'),
  });
}

export function useAddComment(
  orgSlug: string | undefined,
  projectId: string | undefined,
  taskId: string | undefined,
) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCommentInput) =>
      api.post<Comment>(
        `/organizations/${orgSlug}/projects/${projectId}/tasks/${taskId}/comments`,
        input,
      ),
    onSuccess: (comment) => {
      queryClient.setQueryData<Task>(taskKey(orgSlug, projectId, taskId), (current) =>
        current
          ? {
              ...current,
              comments: [
                ...(current.comments ?? []).filter((existing) => existing.id !== comment.id),
                comment,
              ],
            }
          : current,
      );
    },
  });
}

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateLabelInput, UpdateLabelInput } from '@worksync/shared';
import { api } from '@/lib/api';
import type { Label } from '@/lib/types';

function labelsKey(orgSlug: string | undefined, projectId: string | undefined) {
  return ['labels', orgSlug, projectId] as const;
}

export function useLabels(orgSlug: string | undefined, projectId: string | undefined) {
  return useQuery<Label[]>({
    queryKey: labelsKey(orgSlug, projectId),
    queryFn: () => api.get<Label[]>(`/organizations/${orgSlug}/projects/${projectId}/labels`),
    enabled: Boolean(orgSlug) && Boolean(projectId),
  });
}

export function useCreateLabel(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateLabelInput) =>
      api.post<Label>(`/organizations/${orgSlug}/projects/${projectId}/labels`, input),
    onSuccess: (label) => {
      queryClient.setQueryData<Label[]>(labelsKey(orgSlug, projectId), (current) =>
        current ? [...current, label] : [label],
      );
    },
  });
}

export function useUpdateLabel(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ labelId, ...input }: UpdateLabelInput & { labelId: string }) =>
      api.patch<Label>(`/organizations/${orgSlug}/projects/${projectId}/labels/${labelId}`, input),
    onSuccess: (label) => {
      queryClient.setQueryData<Label[]>(labelsKey(orgSlug, projectId), (current) =>
        current?.map((l) => (l.id === label.id ? label : l)),
      );
    },
  });
}

export function useDeleteLabel(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (labelId: string) =>
      api.delete(`/organizations/${orgSlug}/projects/${projectId}/labels/${labelId}`),
    onSuccess: (_data, labelId) => {
      queryClient.setQueryData<Label[]>(labelsKey(orgSlug, projectId), (current) =>
        current?.filter((l) => l.id !== labelId),
      );
      // A deleted label cascades off every task server-side; invalidate the
      // board and any open task so their label chips catch up.
      void queryClient.invalidateQueries({ queryKey: ['board', orgSlug, projectId] });
      void queryClient.invalidateQueries({ queryKey: ['task', orgSlug, projectId] });
    },
  });
}

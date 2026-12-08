import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateProjectInput } from '@worksync/shared';
import { api } from '@/lib/api';
import type { ProjectSummary } from '@/lib/types';

export function useProjects(orgSlug: string | undefined) {
  return useQuery<ProjectSummary[]>({
    queryKey: ['projects', orgSlug],
    queryFn: () => api.get<ProjectSummary[]>(`/organizations/${orgSlug}/projects`),
    enabled: Boolean(orgSlug),
  });
}

export function useCreateProject(orgSlug: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProjectInput) =>
      api.post<ProjectSummary>(`/organizations/${orgSlug}/projects`, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['projects', orgSlug] });
    },
  });
}

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { AnalyticsResponse } from '@/lib/types';

export function useAnalytics(orgSlug: string | undefined, projectId: string | undefined) {
  return useQuery<AnalyticsResponse>({
    queryKey: ['analytics', orgSlug, projectId],
    queryFn: () =>
      api.get<AnalyticsResponse>(`/organizations/${orgSlug}/projects/${projectId}/analytics`),
    enabled: Boolean(orgSlug) && Boolean(projectId),
  });
}

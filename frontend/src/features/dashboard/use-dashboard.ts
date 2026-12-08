import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { DashboardResponse } from '@/lib/types';

export function useDashboard(orgSlug: string | undefined) {
  return useQuery<DashboardResponse>({
    queryKey: ['dashboard', orgSlug],
    queryFn: () => api.get<DashboardResponse>(`/organizations/${orgSlug}/dashboard`),
    enabled: Boolean(orgSlug),
  });
}

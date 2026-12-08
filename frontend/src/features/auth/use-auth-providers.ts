import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface AuthProviders {
  google: boolean;
  email: boolean;
}

/**
 * Which sign-in methods this deployment offers.
 *
 * Asked of the server rather than inferred from a build-time flag, because the
 * frontend is a static bundle that does not know which secrets the API was
 * started with — and a "Continue with Google" button that 400s on click is worse
 * than no button at all.
 *
 * Cached for the session: a server does not gain OAuth credentials while someone
 * is looking at the login form. `retry: false` because the auth screens render
 * fine without an answer — they simply fall back to email and password.
 */
export function useAuthProviders() {
  return useQuery<AuthProviders>({
    queryKey: ['auth', 'providers'],
    queryFn: () => api.get<AuthProviders>('/auth/providers'),
    staleTime: Infinity,
    retry: false,
  });
}

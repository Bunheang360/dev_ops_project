import { create } from 'zustand';
import { api, refreshSession, setAccessToken } from '@/lib/api';
import type { AuthUser, OrganizationSummary, SessionResponse } from '@/lib/types';
import { resetSocket } from '@/lib/socket';
import { queryClient } from '@/lib/query-client';

/**
 * Session state. Deliberately small: the access token lives in the api module's
 * closure (not here, and not in localStorage), and everything else in the app is
 * server state owned by TanStack Query.
 */
interface AuthState {
  user: AuthUser | null;
  organizations: OrganizationSummary[];
  /** Slug of the workspace currently being viewed. */
  activeOrgSlug: string | null;
  /** False until the initial silent refresh has settled — routes wait on this. */
  ready: boolean;

  applySession: (session: SessionResponse) => void;
  setOrganizations: (organizations: OrganizationSummary[]) => void;
  setActiveOrg: (slug: string) => void;
  bootstrap: () => Promise<void>;
  signOut: () => Promise<void>;
  clear: () => void;
}

const ACTIVE_ORG_KEY = 'worksync-active-org';

export const useAuth = create<AuthState>((set, get) => ({
  user: null,
  organizations: [],
  activeOrgSlug: localStorage.getItem(ACTIVE_ORG_KEY),
  ready: false,

  applySession: (session) => {
    if (get().user?.id && get().user?.id !== session.user.id) {
      resetSocket();
      queryClient.clear();
    }
    setAccessToken(session.accessToken);

    const remembered = localStorage.getItem(ACTIVE_ORG_KEY);
    // Keep the remembered workspace only if the user is still a member of it.
    const active =
      session.organizations.find((org) => org.slug === remembered)?.slug ??
      session.organizations[0]?.slug ??
      null;

    if (active) localStorage.setItem(ACTIVE_ORG_KEY, active);

    set({
      user: session.user,
      organizations: session.organizations,
      activeOrgSlug: active,
      ready: true,
    });
  },

  setOrganizations: (organizations) => set({ organizations }),

  setActiveOrg: (slug) => {
    localStorage.setItem(ACTIVE_ORG_KEY, slug);
    set({ activeOrgSlug: slug });
  },

  /**
   * Runs once at startup. A returning visitor still holds the httpOnly refresh
   * cookie, so this silently restores their session without a login screen.
   */
  bootstrap: async () => {
    // Goes through the api module's single-flight refresh, never a bare POST:
    // StrictMode invokes this effect twice, and two parallel refreshes would
    // present the same token twice and trip the server's theft detection.
    try {
      const session = (await refreshSession()) as SessionResponse | null;

      if (session?.user && Array.isArray(session.organizations)) {
        get().applySession(session);
        return;
      }
    } catch (error) {
      // Whatever went wrong, the app must not be left on the loading splash
      // forever. Fall through to the signed-out state and let the user retry.
      console.error('Session bootstrap failed', error);
    }

    // No valid cookie — an anonymous visitor, which is not an error.
    set({ user: null, organizations: [], ready: true });
  },

  signOut: async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      // Clear local state even if the network call failed; the user asked to leave.
      get().clear();
    }
  },

  clear: () => {
    resetSocket();
    queryClient.clear();
    setAccessToken(null);
    localStorage.removeItem(ACTIVE_ORG_KEY);
    set({ user: null, organizations: [], activeOrgSlug: null, ready: true });
  },
}));

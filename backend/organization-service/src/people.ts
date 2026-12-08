import type { InternalClient } from '@worksync/service-kit';

export interface Profile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

/**
 * Names, emails and avatars live in auth-service. This turns a list of user ids
 * into a lookup map with one batched call, and substitutes a placeholder for any
 * id auth-service no longer knows, so a deleted account renders as "Unknown user"
 * instead of failing the whole member list.
 */
export class People {
  constructor(private readonly auth: InternalClient) {}

  async byId(ids: string[]): Promise<Map<string, Profile>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const profiles = await this.auth.post<Profile[]>('/internal/users/batch', { ids: unique });
    return new Map(profiles.map((profile) => [profile.id, profile]));
  }

  async findByEmail(email: string): Promise<Profile | null> {
    return this.auth.find<Profile>(`/internal/users/by-email?email=${encodeURIComponent(email)}`);
  }

  static placeholder(id: string): Profile {
    return { id, name: 'Unknown user', email: '', avatarUrl: null };
  }

  static pick(map: Map<string, Profile>, id: string): Profile {
    return map.get(id) ?? People.placeholder(id);
  }
}

import { BadRequestException, Logger, type InternalClient } from '@worksync/service-kit';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export interface MemberProfile {
  id: string;
  userId: string;
  role: string;
  user: UserProfile;
}

/**
 * Who people are. project-service stores only ids; names and avatars come from
 * auth-service (users) and organization-service (members), one batched call each.
 *
 * Display lookups degrade instead of failing: if auth-service is down the board
 * still loads, with "Unknown user" where a name would be — and the failed call
 * is logged and counted, so it shows up in Loki and Grafana. Anything that
 * *decides* something (is this assignee really in the workspace?) fails closed.
 */
export class Directory {
  private readonly logger = new Logger('Directory');

  constructor(
    private readonly auth: InternalClient,
    private readonly organizations: InternalClient,
  ) {}

  async users(ids: Iterable<string>): Promise<Map<string, UserProfile>> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    try {
      const profiles = await this.auth.post<UserProfile[]>('/internal/users/batch', {
        ids: unique,
      });
      return new Map(profiles.map((profile) => [profile.id, profile]));
    } catch (error) {
      this.logger.warn(`User lookup failed, showing placeholders: ${(error as Error).message}`);
      return new Map();
    }
  }

  async members(organizationId: string, memberIds: Iterable<string>) {
    const unique = [...new Set(memberIds)];
    if (unique.length === 0) return new Map<string, MemberProfile>();
    try {
      return await this.fetchMembers(organizationId, unique);
    } catch (error) {
      this.logger.warn(`Member lookup failed, showing placeholders: ${(error as Error).message}`);
      return new Map<string, MemberProfile>();
    }
  }

  /** Throws unless every id is a member of the organization. Used before assigning. */
  async assertMembers(
    organizationId: string,
    memberIds: string[],
  ): Promise<Map<string, MemberProfile>> {
    const unique = [...new Set(memberIds)];
    if (unique.length === 0) return new Map();

    const found = await this.fetchMembers(organizationId, unique);
    if (found.size !== unique.length) {
      throw new BadRequestException({
        error: 'INVALID_ASSIGNEE',
        message: 'One or more assignees are not members of this workspace.',
        fields: { assigneeIds: 'Invalid assignee.' },
      });
    }
    return found;
  }

  private async fetchMembers(organizationId: string, memberIds: string[]) {
    const members = await this.organizations.post<MemberProfile[]>('/internal/members/batch', {
      organizationId,
      memberIds,
    });
    return new Map(members.map((member) => [member.id, member]));
  }

  static unknownUser(id: string): UserProfile {
    return { id, name: 'Unknown user', email: '', avatarUrl: null };
  }

  /** The `{ id, name, avatarUrl }` shape the frontend renders for authors and actors. */
  static brief(map: Map<string, UserProfile>, id: string) {
    const profile = map.get(id) ?? Directory.unknownUser(id);
    return { id: profile.id, name: profile.name, avatarUrl: profile.avatarUrl };
  }

  static briefMember(map: Map<string, MemberProfile>, memberId: string) {
    const member = map.get(memberId);
    const user = member?.user ?? Directory.unknownUser(memberId);
    return { id: memberId, user: { id: user.id, name: user.name, avatarUrl: user.avatarUrl } };
  }
}

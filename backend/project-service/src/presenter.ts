import { Directory } from './directory';
import type { Prisma } from './db';

/**
 * What a task row includes when read from project_db. Compared with the
 * monolith, the user/member joins are gone — those rows are in other databases —
 * and `Presenter` puts the same nested objects back before responding, so the
 * frontend receives exactly the shape it always has.
 */
export const TASK_INCLUDE = {
  assignees: { select: { memberId: true } },
  comments: { orderBy: { createdAt: 'asc' as const } },
  labels: { select: { label: true } },
  subtasks: { select: { id: true, key: true, title: true, priority: true } },
  parentTask: { select: { id: true, key: true, title: true } },
  activities: { orderBy: { createdAt: 'asc' as const } },
} satisfies Prisma.TaskInclude;

export const BOARD_TASK_INCLUDE = {
  assignees: { select: { memberId: true } },
  labels: { select: { label: true } },
  _count: { select: { comments: true, subtasks: true } },
} satisfies Prisma.TaskInclude;

interface WithAssignees {
  assignees: { memberId: string }[];
}
interface WithAuthor {
  authorId: string;
}
interface WithActor {
  actorId: string;
}

export class Presenter {
  constructor(private readonly directory: Directory) {}

  /**
   * Re-attaches people to tasks: `assignees[].member.user`, `comments[].author`,
   * `activities[].actor`. Two batched lookups however many tasks there are.
   */
  async tasks<T extends WithAssignees & { comments?: WithAuthor[]; activities?: WithActor[] }>(
    organizationId: string,
    tasks: T[],
  ) {
    const memberIds = tasks.flatMap((task) => task.assignees.map((a) => a.memberId));
    const userIds = tasks.flatMap((task) => [
      ...(task.comments ?? []).map((comment) => comment.authorId),
      ...(task.activities ?? []).map((activity) => activity.actorId),
    ]);

    const [members, users] = await Promise.all([
      this.directory.members(organizationId, memberIds),
      this.directory.users(userIds),
    ]);

    return tasks.map((task) => ({
      ...task,
      assignees: task.assignees.map((a) => ({
        member: Directory.briefMember(members, a.memberId),
      })),
      ...(task.comments
        ? {
            comments: task.comments.map((comment) => ({
              ...comment,
              author: Directory.brief(users, comment.authorId),
            })),
          }
        : {}),
      ...(task.activities
        ? {
            activities: task.activities.map((activity) => ({
              ...activity,
              actor: Directory.brief(users, activity.actorId),
            })),
          }
        : {}),
    }));
  }

  async task<T extends WithAssignees & { comments?: WithAuthor[]; activities?: WithActor[] }>(
    organizationId: string,
    task: T,
  ) {
    const [presented] = await this.tasks(organizationId, [task]);
    return presented!;
  }

  async comments<T extends WithAuthor>(comments: T[]) {
    const users = await this.directory.users(comments.map((comment) => comment.authorId));
    return comments.map((comment) => ({
      ...comment,
      author: Directory.brief(users, comment.authorId),
    }));
  }
}

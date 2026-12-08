import { Logger, type InternalClient, type RequestUser } from '@worksync/service-kit';
import type { PrismaClient } from './db';
import type { Directory } from './directory';

export interface TaskEvent {
  organizationId: string;
  projectId: string;
  taskId: string;
  actor: RequestUser;
  type: 'TASK_ASSIGNED' | 'COMMENT_ADDED';
  /** Who to tell. Omitted → every current assignee of the task. */
  memberIds?: string[];
}

/**
 * Builds the payload notification-service needs and sends it.
 *
 * Resolving recipients happens here, because this service knows who is assigned
 * to a task; organization-service turns member ids into user ids. The display
 * fields (actor name, project name, task title) are included so
 * notification-service can store a snapshot and never call back.
 *
 * Callers fire-and-forget (`void notifier.taskEvent(...)`): a notification
 * failure must never fail the task change the user just made.
 */
export class Notifier {
  private readonly logger = new Logger('Notifier');

  constructor(
    private readonly prisma: PrismaClient,
    private readonly directory: Directory,
    private readonly notifications: InternalClient,
  ) {}

  async taskEvent(event: TaskEvent): Promise<void> {
    try {
      const memberIds =
        event.memberIds ??
        (
          await this.prisma.taskAssignee.findMany({
            where: { taskId: event.taskId },
            select: { memberId: true },
          })
        ).map((row) => row.memberId);
      if (memberIds.length === 0) return;

      const members = await this.directory.members(event.organizationId, memberIds);
      const recipientIds = [
        ...new Set([...members.values()].map((member) => member.userId)),
      ].filter((userId) => userId !== event.actor.id);
      if (recipientIds.length === 0) return;

      const [task, actors] = await Promise.all([
        this.prisma.task.findUnique({
          where: { id: event.taskId },
          select: {
            id: true,
            key: true,
            title: true,
            project: { select: { id: true, name: true } },
          },
        }),
        this.directory.users([event.actor.id]),
      ]);
      if (!task) return;

      await this.notifications.post('/internal/notifications', {
        organizationId: event.organizationId,
        projectId: event.projectId,
        taskId: event.taskId,
        type: event.type,
        recipientIds,
        actor: {
          id: event.actor.id,
          name: event.actor.name,
          avatarUrl: actors.get(event.actor.id)?.avatarUrl ?? null,
        },
        project: task.project,
        task: { id: task.id, key: task.key, title: task.title },
      });
    } catch (error) {
      this.logger.error(
        `Could not send ${event.type} notification for task ${event.taskId}: ${(error as Error).message}`,
      );
    }
  }
}

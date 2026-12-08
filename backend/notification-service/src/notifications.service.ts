import { ServerEvent } from '@worksync/shared';
import { NotFoundException, type InternalClient } from '@worksync/service-kit';
import type { PrismaClient } from './db';

type NotificationRow = Awaited<ReturnType<PrismaClient['notification']['create']>>;

/**
 * What project-service sends when something worth telling people about happens.
 * It resolves the recipients itself (it knows who is assigned to the task) and
 * includes the display fields, so this service never has to call back for them.
 */
export interface NotifyInput {
  organizationId: string;
  projectId: string;
  taskId: string;
  type: 'TASK_ASSIGNED' | 'COMMENT_ADDED';
  recipientIds: string[];
  actor: { id: string; name: string; avatarUrl: string | null };
  project: { id: string; name: string };
  task: { id: string; key: string; title: string };
}

/**
 * Rebuilds the response shape the frontend has always received
 * (`actor`, `project`, `task` sub-objects) from the snapshot columns.
 */
export function present(row: NotificationRow) {
  return {
    id: row.id,
    organizationId: row.organizationId,
    recipientId: row.recipientId,
    actorId: row.actorId,
    projectId: row.projectId,
    taskId: row.taskId,
    type: row.type,
    readAt: row.readAt,
    createdAt: row.createdAt,
    actor: { id: row.actorId, name: row.actorName, avatarUrl: row.actorAvatarUrl },
    project: { id: row.projectId, name: row.projectName },
    task: { id: row.taskId, key: row.taskKey, title: row.taskTitle },
  };
}

export class NotificationsService {
  constructor(
    private readonly prisma: PrismaClient,
    /** project-service hosts the Socket.IO server that delivers the live push. */
    private readonly projects: InternalClient,
  ) {}

  async list(organizationId: string, recipientId: string) {
    const where = { organizationId, recipientId };
    const [items, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: 40 }),
      this.prisma.notification.count({ where: { ...where, readAt: null } }),
    ]);

    return { items: items.map(present), unreadCount };
  }

  async markRead(organizationId: string, recipientId: string, notificationId: string) {
    await this.prisma.notification.updateMany({
      where: { id: notificationId, organizationId, recipientId, readAt: null },
      data: { readAt: new Date() },
    });

    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, organizationId, recipientId },
    });
    if (!notification) {
      throw new NotFoundException({
        error: 'NOTIFICATION_NOT_FOUND',
        message: 'That notification no longer exists.',
      });
    }
    return present(notification);
  }

  async markAllRead(organizationId: string, recipientId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { organizationId, recipientId, readAt: null },
      data: { readAt: new Date() },
    });
    return { count: result.count };
  }

  /**
   * One durable row per recipient, then a live push to each recipient's private
   * socket room. The actor never notifies themselves.
   */
  async notify(input: NotifyInput) {
    const recipientIds = [...new Set(input.recipientIds)].filter((id) => id !== input.actor.id);
    if (recipientIds.length === 0) return [];

    const created = await this.prisma.$transaction(
      recipientIds.map((recipientId) =>
        this.prisma.notification.create({
          data: {
            organizationId: input.organizationId,
            recipientId,
            actorId: input.actor.id,
            projectId: input.projectId,
            taskId: input.taskId,
            type: input.type,
            actorName: input.actor.name,
            actorAvatarUrl: input.actor.avatarUrl,
            projectName: input.project.name,
            taskKey: input.task.key,
            taskTitle: input.task.title,
          },
        }),
      ),
    );

    const presented = created.map(present);
    for (const notification of presented) {
      this.projects.notify(
        'POST',
        `/internal/realtime/users/${encodeURIComponent(notification.recipientId)}`,
        { event: ServerEvent.NotificationCreated, payload: notification, actorId: input.actor.id },
      );
    }
    return presented;
  }

  /** A deleted project takes its notifications with it. There is no cross-database foreign key, so project-service calls this to clean up. */
  async deleteForProject(projectId: string) {
    const { count } = await this.prisma.notification.deleteMany({ where: { projectId } });
    return { count };
  }
}

import { describe, expect, it, vi } from 'vitest';
import { Directory } from './directory';
import { Notifier } from './notifier';

/**
 * The project-service → notification-service hand-off. project-service decides
 * who hears about a task change; organization-service turns member ids into user
 * ids; notification-service stores and pushes. A mistake here either spams the
 * person who made the change or silently tells nobody.
 */

const ACTOR = { id: 'user-actor', email: 'ada@example.com', name: 'Ada' };

function build(members: { id: string; userId: string }[]) {
  const prisma = {
    taskAssignee: {
      findMany: vi.fn().mockResolvedValue(members.map((m) => ({ memberId: m.id }))),
    },
    task: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'task-1',
        key: 'WEB-7',
        title: 'Fix login',
        project: { id: 'project-1', name: 'Website' },
      }),
    },
  };
  const auth = {
    post: vi
      .fn()
      .mockResolvedValue([
        { id: ACTOR.id, name: 'Ada', email: ACTOR.email, avatarUrl: 'https://img/ada.png' },
      ]),
  };
  const organizations = {
    post: vi.fn().mockResolvedValue(
      members.map((m) => ({
        id: m.id,
        userId: m.userId,
        role: 'MEMBER',
        user: { id: m.userId, name: m.userId, email: '', avatarUrl: null },
      })),
    ),
  };
  const notifications = { post: vi.fn().mockResolvedValue([]) };

  const notifier = new Notifier(
    prisma as never,
    new Directory(auth as never, organizations as never),
    notifications as never,
  );
  return { notifier, notifications, organizations, prisma };
}

describe('Notifier.taskEvent', () => {
  it('sends assignees as user ids with the display snapshot notification-service stores', async () => {
    const { notifier, notifications, organizations } = build([
      { id: 'member-1', userId: 'user-1' },
      { id: 'member-2', userId: 'user-2' },
    ]);

    await notifier.taskEvent({
      organizationId: 'org-1',
      projectId: 'project-1',
      taskId: 'task-1',
      actor: ACTOR,
      type: 'TASK_ASSIGNED',
      memberIds: ['member-1', 'member-2'],
    });

    expect(organizations.post).toHaveBeenCalledWith('/internal/members/batch', {
      organizationId: 'org-1',
      memberIds: ['member-1', 'member-2'],
    });
    expect(notifications.post).toHaveBeenCalledWith('/internal/notifications', {
      organizationId: 'org-1',
      projectId: 'project-1',
      taskId: 'task-1',
      type: 'TASK_ASSIGNED',
      recipientIds: ['user-1', 'user-2'],
      actor: { id: ACTOR.id, name: 'Ada', avatarUrl: 'https://img/ada.png' },
      project: { id: 'project-1', name: 'Website' },
      task: { id: 'task-1', key: 'WEB-7', title: 'Fix login' },
    });
  });

  it('does not notify someone who assigned the task to themselves', async () => {
    const { notifier, notifications } = build([{ id: 'member-self', userId: ACTOR.id }]);

    await notifier.taskEvent({
      organizationId: 'org-1',
      projectId: 'project-1',
      taskId: 'task-1',
      actor: ACTOR,
      type: 'TASK_ASSIGNED',
      memberIds: ['member-self'],
    });

    expect(notifications.post).not.toHaveBeenCalled();
  });

  it('notifies every current assignee about a comment when no members are named', async () => {
    const { notifier, notifications, prisma } = build([{ id: 'member-1', userId: 'user-1' }]);

    await notifier.taskEvent({
      organizationId: 'org-1',
      projectId: 'project-1',
      taskId: 'task-1',
      actor: ACTOR,
      type: 'COMMENT_ADDED',
    });

    expect(prisma.taskAssignee.findMany).toHaveBeenCalledWith({
      where: { taskId: 'task-1' },
      select: { memberId: true },
    });
    expect(notifications.post).toHaveBeenCalledWith(
      '/internal/notifications',
      expect.objectContaining({ type: 'COMMENT_ADDED', recipientIds: ['user-1'] }),
    );
  });

  it('never throws when notification-service is down — the task change already succeeded', async () => {
    const { notifier, notifications } = build([{ id: 'member-1', userId: 'user-1' }]);
    notifications.post.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));

    await expect(
      notifier.taskEvent({
        organizationId: 'org-1',
        projectId: 'project-1',
        taskId: 'task-1',
        actor: ACTOR,
        type: 'TASK_ASSIGNED',
        memberIds: ['member-1'],
      }),
    ).resolves.toBeUndefined();
  });
});

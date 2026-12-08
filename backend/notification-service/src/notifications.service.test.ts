import { describe, expect, it, vi } from 'vitest';
import { NotificationsService, type NotifyInput } from './notifications.service';

function build() {
  let sequence = 0;
  const notification = {
    findMany: vi.fn().mockResolvedValue([]),
    count: vi.fn().mockResolvedValue(0),
    findFirst: vi.fn().mockResolvedValue(null),
    updateMany: vi.fn().mockResolvedValue({ count: 0 }),
    deleteMany: vi.fn().mockResolvedValue({ count: 3 }),
    create: vi.fn().mockImplementation(({ data }) =>
      Promise.resolve({
        ...data,
        id: `notification-${++sequence}`,
        readAt: null,
        createdAt: new Date('2026-08-06T00:00:00.000Z'),
      }),
    ),
  };
  const prisma = {
    notification,
    $transaction: vi
      .fn()
      .mockImplementation((operations: Promise<unknown>[]) => Promise.all(operations)),
  };
  // project-service hosts the socket server; pushes go to it over HTTP.
  const projects = { notify: vi.fn() };
  const service = new NotificationsService(prisma as never, projects as never);
  return { service, projects, notification };
}

const ACTOR = '00000000-0000-4000-8000-000000000001';
const RECIPIENT = '00000000-0000-4000-8000-000000000002';

function input(overrides: Partial<NotifyInput> = {}): NotifyInput {
  return {
    organizationId: 'org-1',
    projectId: 'project-1',
    taskId: 'task-1',
    type: 'TASK_ASSIGNED',
    recipientIds: [RECIPIENT],
    actor: { id: ACTOR, name: 'Ada', avatarUrl: null },
    project: { id: 'project-1', name: 'Launch' },
    task: { id: 'task-1', key: 'WS-12', title: 'Ship inbox' },
    ...overrides,
  };
}

describe('NotificationsService', () => {
  it('scopes list and unread count to one recipient and organization', async () => {
    const { service, notification } = build();

    await service.list('org-1', 'user-1');

    expect(notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: 'org-1', recipientId: 'user-1' } }),
    );
    expect(notification.count).toHaveBeenCalledWith({
      where: { organizationId: 'org-1', recipientId: 'user-1', readAt: null },
    });
  });

  it('stores a snapshot and returns the nested shape the frontend reads', async () => {
    const { service, notification } = build();

    const [created] = await service.notify(input());

    expect(notification.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        recipientId: RECIPIENT,
        actorName: 'Ada',
        projectName: 'Launch',
        taskKey: 'WS-12',
        taskTitle: 'Ship inbox',
      }),
    });
    expect(created).toMatchObject({
      actor: { id: ACTOR, name: 'Ada' },
      project: { id: 'project-1', name: 'Launch' },
      task: { id: 'task-1', key: 'WS-12', title: 'Ship inbox' },
    });
  });

  it('pushes each notification to its recipient through project-service', async () => {
    const { service, projects } = build();

    await service.notify(input());

    expect(projects.notify).toHaveBeenCalledWith(
      'POST',
      `/internal/realtime/users/${RECIPIENT}`,
      expect.objectContaining({ event: 'notification:created', actorId: ACTOR }),
    );
  });

  it('never notifies the actor about their own action', async () => {
    const { service, notification, projects } = build();

    const created = await service.notify(input({ recipientIds: [ACTOR] }));

    expect(created).toEqual([]);
    expect(notification.create).not.toHaveBeenCalled();
    expect(projects.notify).not.toHaveBeenCalled();
  });

  it('deletes a project’s notifications when the project is deleted', async () => {
    const { service, notification } = build();

    await expect(service.deleteForProject('project-1')).resolves.toEqual({ count: 3 });
    expect(notification.deleteMany).toHaveBeenCalledWith({ where: { projectId: 'project-1' } });
  });
});

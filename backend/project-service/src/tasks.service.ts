import {
  ServerEvent,
  type CreateTaskInput,
  type MoveTaskInput,
  type UpdateTaskInput,
} from '@worksync/shared';
import {
  BadRequestException,
  NotFoundException,
  assertWithinLimit,
  isUnlimitedFor,
  type RequestMembership,
  type RequestProject,
  type RequestUser,
} from '@worksync/service-kit';
import type { Prisma, PrismaClient } from './db';
import type { Directory } from './directory';
import type { Notifier } from './notifier';
import { nextPosition, positionBetween } from './position.util';
import { TASK_INCLUDE, type Presenter } from './presenter';
import type { Realtime } from './realtime';

type Store = PrismaClient | Prisma.TransactionClient;
type ActivityType = Prisma.TaskActivityCreateInput['type'];

const TASK_NOT_FOUND = { error: 'TASK_NOT_FOUND', message: 'That task no longer exists.' };

export class TasksService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly directory: Directory,
    private readonly presenter: Presenter,
    private readonly realtime: Realtime,
    private readonly notifier: Notifier,
  ) {}

  async get(project: RequestProject, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, projectId: project.id },
      include: TASK_INCLUDE,
    });
    if (!task) throw new NotFoundException(TASK_NOT_FOUND);

    return this.presenter.task(project.organizationId, task);
  }

  async create(
    membership: RequestMembership,
    project: RequestProject,
    user: RequestUser,
    input: CreateTaskInput,
  ) {
    await this.assertTaskQuota(this.prisma, membership, project.id);

    const column = await this.prisma.column.findFirst({
      where: { id: input.columnId, projectId: project.id },
      select: { id: true },
    });
    if (!column) {
      throw new BadRequestException({
        error: 'INVALID_COLUMN',
        message: 'That column is not part of this project.',
        fields: { columnId: 'Invalid column.' },
      });
    }

    // Asks organization-service — the assignee ids are OrganizationMember ids.
    await this.directory.assertMembers(membership.organizationId, input.assigneeIds);
    await this.assertLabelsBelongToProject(project.id, input.labelIds);
    if (input.parentTaskId) await this.assertValidParent(project.id, input.parentTaskId);

    const last = await this.prisma.task.findFirst({
      where: { columnId: input.columnId },
      orderBy: { position: 'desc' },
      select: { position: true },
    });
    const position = nextPosition(last?.position ?? null);

    const created = await this.prisma.$transaction(async (tx) => {
      // The row lock from this update serialises concurrent creates in one
      // project, so two people never collide on @@unique([projectId, key]).
      const updatedProject = await tx.project.update({
        where: { id: project.id },
        data: { taskKeySeq: { increment: 1 } },
        select: { key: true, taskKeySeq: true },
      });

      // Re-checked under the lock: the earlier check was only a fast path.
      await this.assertTaskQuota(tx, membership, project.id);

      const task = await tx.task.create({
        data: {
          projectId: project.id,
          columnId: input.columnId,
          key: `${updatedProject.key}-${updatedProject.taskKeySeq}`,
          title: input.title,
          description: input.description,
          priority: input.priority,
          position,
          dueDate: input.dueDate,
          estimateHours: input.estimateHours,
          parentTaskId: input.parentTaskId,
          createdById: user.id,
          assignees: { create: input.assigneeIds.map((memberId) => ({ memberId })) },
          labels: { create: input.labelIds.map((labelId) => ({ labelId })) },
        },
      });

      await this.logActivity(tx, task.id, user.id, 'CREATED');
      return tx.task.findUniqueOrThrow({ where: { id: task.id }, include: TASK_INCLUDE });
    });

    const presented = await this.presenter.task(membership.organizationId, created);
    this.realtime.broadcastToProject(project.id, ServerEvent.TaskCreated, presented, user.id);
    void this.notifier.taskEvent({
      organizationId: membership.organizationId,
      projectId: project.id,
      taskId: created.id,
      actor: user,
      type: 'TASK_ASSIGNED',
      memberIds: input.assigneeIds,
    });
    return presented;
  }

  async update(
    membership: RequestMembership,
    project: RequestProject,
    actor: RequestUser,
    taskId: string,
    input: UpdateTaskInput,
  ) {
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, projectId: project.id },
      select: {
        id: true,
        priority: true,
        assignees: { select: { memberId: true } },
        labels: { select: { labelId: true } },
      },
    });
    if (!existing) throw new NotFoundException(TASK_NOT_FOUND);

    if (input.labelIds) await this.assertLabelsBelongToProject(project.id, input.labelIds);

    // labelIds/assigneeIds are join-table replacements, not columns. Moving
    // between columns goes through /move, which also recomputes position.
    const { assigneeIds, labelIds, ...rest } = input;
    const assigneeDiff = assigneeIds
      ? diffIds(
          existing.assignees.map((a) => a.memberId),
          assigneeIds,
        )
      : { added: [], removed: [] };
    const labelDiff = labelIds
      ? diffIds(
          existing.labels.map((l) => l.labelId),
          labelIds,
        )
      : { added: [], removed: [] };

    // Validates new assignees and fetches names for the activity log in one
    // call — before the transaction, so no network call holds it open.
    const names = new Map<string, string>();
    if (assigneeIds) {
      const valid = await this.directory.assertMembers(membership.organizationId, assigneeIds);
      for (const [id, member] of valid) names.set(id, member.user.name);
    }
    if (assigneeDiff.removed.length > 0) {
      const removed = await this.directory.members(membership.organizationId, assigneeDiff.removed);
      for (const [id, member] of removed) names.set(id, member.user.name);
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (input.parentTaskId) {
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${project.id}))`;
        await this.assertValidParent(project.id, input.parentTaskId, taskId, tx);
      }

      if (assigneeIds) {
        await tx.taskAssignee.deleteMany({ where: { taskId } });
        if (assigneeIds.length > 0) {
          await tx.taskAssignee.createMany({
            data: assigneeIds.map((memberId) => ({ taskId, memberId })),
          });
        }
      }

      if (labelIds) {
        await tx.taskLabel.deleteMany({ where: { taskId } });
        if (labelIds.length > 0) {
          await tx.taskLabel.createMany({ data: labelIds.map((labelId) => ({ taskId, labelId })) });
        }
      }

      await tx.task.update({ where: { id: taskId }, data: rest });

      if (rest.priority && rest.priority !== existing.priority) {
        await this.logActivity(tx, taskId, actor.id, 'PRIORITY_CHANGED', {
          from: existing.priority,
          to: rest.priority,
        });
      }

      for (const memberId of assigneeDiff.added) {
        await this.logActivity(tx, taskId, actor.id, 'ASSIGNEE_ADDED', {
          memberId,
          memberName: names.get(memberId) ?? null,
        });
      }
      for (const memberId of assigneeDiff.removed) {
        await this.logActivity(tx, taskId, actor.id, 'ASSIGNEE_REMOVED', {
          memberId,
          memberName: names.get(memberId) ?? null,
        });
      }

      if (labelDiff.added.length > 0 || labelDiff.removed.length > 0) {
        const labels = await this.labelInfo(tx, [...labelDiff.added, ...labelDiff.removed]);
        for (const labelId of labelDiff.added) {
          const label = labels.get(labelId);
          await this.logActivity(tx, taskId, actor.id, 'LABEL_ADDED', {
            labelId,
            labelName: label?.name ?? null,
            color: label?.color ?? null,
          });
        }
        for (const labelId of labelDiff.removed) {
          const label = labels.get(labelId);
          await this.logActivity(tx, taskId, actor.id, 'LABEL_REMOVED', {
            labelId,
            labelName: label?.name ?? null,
            color: label?.color ?? null,
          });
        }
      }

      // Read last, after every activity row above, so the response includes them.
      return tx.task.findUniqueOrThrow({ where: { id: taskId }, include: TASK_INCLUDE });
    });

    const presented = await this.presenter.task(membership.organizationId, updated);
    this.realtime.broadcastToProject(project.id, ServerEvent.TaskUpdated, presented, actor.id);
    if (assigneeDiff.added.length > 0) {
      void this.notifier.taskEvent({
        organizationId: membership.organizationId,
        projectId: project.id,
        taskId,
        actor,
        type: 'TASK_ASSIGNED',
        memberIds: assigneeDiff.added,
      });
    }
    return presented;
  }

  async move(project: RequestProject, actorId: string, taskId: string, input: MoveTaskInput) {
    const [task, targetColumn] = await Promise.all([
      this.prisma.task.findFirst({
        where: { id: taskId, projectId: project.id },
        select: { id: true, columnId: true, column: { select: { name: true } } },
      }),
      this.prisma.column.findFirst({
        where: { id: input.columnId, projectId: project.id },
        select: { id: true, name: true },
      }),
    ]);

    if (!task) throw new NotFoundException(TASK_NOT_FOUND);
    if (!targetColumn) {
      throw new BadRequestException({
        error: 'INVALID_COLUMN',
        message: 'That column is not part of this project.',
        fields: { columnId: 'Invalid column.' },
      });
    }

    const [before, after] = await Promise.all([
      input.beforeTaskId
        ? this.prisma.task.findFirst({
            where: { id: input.beforeTaskId, columnId: input.columnId },
            select: { position: true },
          })
        : null,
      input.afterTaskId
        ? this.prisma.task.findFirst({
            where: { id: input.afterTaskId, columnId: input.columnId },
            select: { position: true },
          })
        : null,
    ]);

    const position = positionBetween(before?.position ?? null, after?.position ?? null);
    const movedToNewColumn = task.columnId !== input.columnId;

    const moved = await this.prisma.$transaction(async (tx) => {
      await tx.task.update({ where: { id: taskId }, data: { columnId: input.columnId, position } });

      // Reordering inside a column is not a status change worth logging.
      if (movedToNewColumn) {
        await this.logActivity(tx, taskId, actorId, 'MOVED', {
          fromColumn: task.column.name,
          toColumn: targetColumn.name,
        });
      }

      // Full shape: the frontend replaces its copy of the task with this response.
      return tx.task.findUniqueOrThrow({ where: { id: taskId }, include: TASK_INCLUDE });
    });

    const presented = await this.presenter.task(project.organizationId, moved);
    this.realtime.broadcastToProject(project.id, ServerEvent.TaskMoved, presented, actorId);
    return presented;
  }

  async remove(project: RequestProject, actorId: string, taskId: string) {
    const result = await this.prisma.task.deleteMany({
      where: { id: taskId, projectId: project.id },
    });
    if (result.count === 0) throw new NotFoundException(TASK_NOT_FOUND);
    this.realtime.broadcastToProject(project.id, ServerEvent.TaskDeleted, { id: taskId }, actorId);
  }

  /** tasksPerProject is scoped to one project, so it is checked here, not by middleware. */
  private async assertTaskQuota(store: Store, membership: RequestMembership, projectId: string) {
    if (isUnlimitedFor(membership.plan, 'tasksPerProject')) return;
    const current = await store.task.count({ where: { projectId } });
    assertWithinLimit(membership.plan, 'tasksPerProject', current);
  }

  private async assertLabelsBelongToProject(projectId: string, labelIds: string[]) {
    if (labelIds.length === 0) return;

    const count = await this.prisma.label.count({ where: { id: { in: labelIds }, projectId } });
    if (count !== labelIds.length) {
      throw new BadRequestException({
        error: 'INVALID_LABEL',
        message: 'One or more labels are not part of this project.',
        fields: { labelIds: 'Invalid label.' },
      });
    }
  }

  /**
   * A parent must be in the same project, cannot be the task itself, and must
   * not already have the task in its own ancestor chain (that would be a loop).
   */
  private async assertValidParent(
    projectId: string,
    parentTaskId: string,
    currentTaskId?: string,
    store: Store = this.prisma,
  ) {
    const invalid = (message: string) =>
      new BadRequestException({
        error: 'INVALID_PARENT',
        message,
        fields: { parentTaskId: 'Invalid parent.' },
      });

    if (parentTaskId === currentTaskId) throw invalid('A task cannot be its own parent.');

    const parent = await store.task.findUnique({
      where: { id: parentTaskId },
      select: { projectId: true },
    });
    if (!parent || parent.projectId !== projectId) {
      throw invalid('That task is not part of this project.');
    }

    if (!currentTaskId) return;

    let cursor: string | null = parentTaskId;
    const visited = new Set<string>();
    while (cursor) {
      if (cursor === currentTaskId) {
        throw invalid('That would create a loop between parent and subtask.');
      }
      if (visited.has(cursor)) {
        throw invalid('The selected parent already belongs to an invalid task loop.');
      }
      visited.add(cursor);
      const node: { parentTaskId: string | null } | null = await store.task.findUnique({
        where: { id: cursor },
        select: { parentTaskId: true },
      });
      cursor = node?.parentTaskId ?? null;
    }
  }

  private async labelInfo(tx: Prisma.TransactionClient, labelIds: string[]) {
    if (labelIds.length === 0) return new Map<string, { name: string; color: string }>();
    const rows = await tx.label.findMany({
      where: { id: { in: labelIds } },
      select: { id: true, name: true, color: true },
    });
    return new Map(rows.map((row) => [row.id, { name: row.name, color: row.color }]));
  }

  private async logActivity(
    tx: Prisma.TransactionClient,
    taskId: string,
    actorId: string,
    type: ActivityType,
    metadata?: Prisma.InputJsonObject,
  ) {
    await tx.taskActivity.create({ data: { taskId, actorId, type, metadata } });
  }
}

function diffIds(prior: string[], next: string[]): { added: string[]; removed: string[] } {
  const priorSet = new Set(prior);
  const nextSet = new Set(next);
  return {
    added: next.filter((id) => !priorSet.has(id)),
    removed: prior.filter((id) => !nextSet.has(id)),
  };
}

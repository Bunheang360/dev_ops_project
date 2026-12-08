import { TASK_PRIORITIES, type TaskPriority } from '@worksync/shared';
import type { RequestProject } from '@worksync/service-kit';
import type { PrismaClient } from './db';
import type { Directory } from './directory';

const DAYS = 30;

/**
 * Per-project charts. History comes from the TaskActivity table; there is no
 * separate history store. "Tasks created per day" is a throughput trend, not
 * burndown (burndown needs a daily snapshot of remaining work, which nothing records).
 */
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly directory: Directory,
  ) {}

  async get(project: RequestProject) {
    const [byPriorityRows, byColumnRows, columns, byAssigneeRows, recentTasks] = await Promise.all([
      this.prisma.task.groupBy({
        by: ['priority'],
        where: { projectId: project.id },
        _count: true,
      }),
      this.prisma.task.groupBy({
        by: ['columnId'],
        where: { projectId: project.id },
        _count: true,
      }),
      this.prisma.column.findMany({
        where: { projectId: project.id },
        select: { id: true, name: true, isTerminal: true },
      }),
      this.prisma.taskAssignee.groupBy({
        by: ['memberId'],
        where: { task: { projectId: project.id } },
        _count: true,
      }),
      this.prisma.task.findMany({
        where: {
          projectId: project.id,
          createdAt: { gte: new Date(Date.now() - DAYS * 24 * 60 * 60 * 1000) },
        },
        select: { createdAt: true },
      }),
    ]);

    const byPriority = Object.fromEntries(TASK_PRIORITIES.map((p) => [p, 0])) as Record<
      TaskPriority,
      number
    >;
    for (const row of byPriorityRows) byPriority[row.priority] = row._count;

    const columnNames = new Map(columns.map((c) => [c.id, c.name]));
    const terminalColumnIds = new Set(columns.filter((c) => c.isTerminal).map((c) => c.id));
    const byColumn = byColumnRows
      .map((row) => ({
        columnId: row.columnId,
        name: columnNames.get(row.columnId) ?? 'Unknown',
        isTerminal: terminalColumnIds.has(row.columnId),
        count: row._count,
      }))
      .sort((a, b) => b.count - a.count);

    // Completion is reported only once the board says what "done" means
    // (a terminal column). Otherwise "0% done" would be a lie.
    const totalTasks = byColumnRows.reduce((sum, row) => sum + row._count, 0);
    const doneTasks = byColumnRows
      .filter((row) => terminalColumnIds.has(row.columnId))
      .reduce((sum, row) => sum + row._count, 0);

    const members = await this.directory.members(
      project.organizationId,
      byAssigneeRows.map((row) => row.memberId),
    );
    const byAssignee = byAssigneeRows
      .map((row) => ({
        memberId: row.memberId,
        name: members.get(row.memberId)?.user.name ?? 'Unknown',
        count: row._count,
      }))
      .sort((a, b) => b.count - a.count);

    // Zero-filled so the trend has no gaps.
    const buckets = new Map<string, number>();
    for (let i = DAYS - 1; i >= 0; i--) {
      const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      buckets.set(date, 0);
    }
    for (const task of recentTasks) {
      const date = task.createdAt.toISOString().slice(0, 10);
      buckets.set(date, (buckets.get(date) ?? 0) + 1);
    }
    const createdPerDay = Array.from(buckets.entries()).map(([date, count]) => ({ date, count }));

    return {
      byPriority,
      byColumn,
      byAssignee,
      createdPerDay,
      completion: {
        tracksCompletion: terminalColumnIds.size > 0,
        totalTasks,
        doneTasks,
        openTasks: totalTasks - doneTasks,
      },
    };
  }
}

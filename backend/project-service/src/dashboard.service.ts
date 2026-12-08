import type { RequestMembership } from '@worksync/service-kit';
import type { PrismaClient } from './db';
import type { Directory } from './directory';

const RECENT_PROJECTS = 5;
const MY_TASKS = 8;
const RECENT_ACTIVITY = 8;

/**
 * The signed-in landing screen for one workspace. Lives here rather than in
 * organization-service because nearly everything it shows is project data.
 *
 * Open/done counts are reported only when some board has declared a terminal
 * column; `tracksCompletion` tells the client which story it may tell.
 */
export class DashboardService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly directory: Directory,
  ) {}

  async get(membership: RequestMembership) {
    const organizationId = membership.organizationId;
    const inOrg = { project: { organizationId } };

    const [
      projectCount,
      taskCount,
      terminalColumnCount,
      doneTaskCount,
      recentProjects,
      myTasks,
      recentActivity,
    ] = await Promise.all([
      this.prisma.project.count({ where: { organizationId } }),
      this.prisma.task.count({ where: inOrg }),
      this.prisma.column.count({ where: { isTerminal: true, ...inOrg } }),
      this.prisma.task.count({ where: { ...inOrg, column: { isTerminal: true } } }),
      this.prisma.project.findMany({
        where: { organizationId },
        orderBy: { updatedAt: 'desc' },
        take: RECENT_PROJECTS,
        select: {
          id: true,
          key: true,
          name: true,
          status: true,
          updatedAt: true,
          _count: { select: { tasks: true } },
        },
      }),
      // Assignment is keyed by member id — the caller's comes from the membership check.
      this.prisma.task.findMany({
        where: {
          ...inOrg,
          assignees: { some: { memberId: membership.memberId } },
          column: { isTerminal: false },
        },
        orderBy: [{ dueDate: { sort: 'asc', nulls: 'last' } }, { updatedAt: 'desc' }],
        take: MY_TASKS,
        select: {
          id: true,
          key: true,
          title: true,
          priority: true,
          dueDate: true,
          project: { select: { id: true, name: true } },
          column: { select: { name: true } },
        },
      }),
      this.prisma.taskActivity.findMany({
        where: { task: inOrg },
        orderBy: { createdAt: 'desc' },
        take: RECENT_ACTIVITY,
        select: {
          id: true,
          type: true,
          createdAt: true,
          actorId: true,
          task: {
            select: { id: true, key: true, title: true, project: { select: { id: true } } },
          },
        },
      }),
    ]);

    const actors = await this.directory.users(recentActivity.map((activity) => activity.actorId));

    return {
      projectCount,
      taskCount,
      tracksCompletion: terminalColumnCount > 0,
      doneTaskCount,
      openTaskCount: taskCount - doneTaskCount,
      myTaskCount: myTasks.length,
      recentProjects: recentProjects.map((project) => ({
        id: project.id,
        key: project.key,
        name: project.name,
        status: project.status,
        updatedAt: project.updatedAt,
        taskCount: project._count.tasks,
      })),
      myTasks: myTasks.map((task) => ({
        id: task.id,
        key: task.key,
        title: task.title,
        priority: task.priority,
        dueDate: task.dueDate,
        projectId: task.project.id,
        projectName: task.project.name,
        columnName: task.column.name,
      })),
      recentActivity: recentActivity.map((activity) => {
        const actor = actors.get(activity.actorId);
        return {
          id: activity.id,
          type: activity.type,
          createdAt: activity.createdAt,
          actor: {
            id: activity.actorId,
            name: actor?.name ?? 'Unknown user',
            email: actor?.email ?? '',
            avatarUrl: actor?.avatarUrl ?? null,
          },
          task: {
            id: activity.task.id,
            key: activity.task.key,
            title: activity.task.title,
            projectId: activity.task.project.id,
          },
        };
      }),
    };
  }
}

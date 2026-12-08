import type { CreateProjectInput, UpdateProjectInput } from '@worksync/shared';
import {
  ConflictException,
  assertWithinLimit,
  isUnlimitedFor,
  type InternalClient,
  type RequestMembership,
  type RequestProject,
} from '@worksync/service-kit';
import { Prisma, type PrismaClient } from './db';
import { nextPosition } from './position.util';
import { BOARD_TASK_INCLUDE, type Presenter } from './presenter';

const DEFAULT_COLUMNS = ['To Do', 'In Progress', 'Done'];

export class ProjectsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly presenter: Presenter,
    private readonly documents: InternalClient,
    private readonly notifications: InternalClient,
  ) {}

  async list(membership: RequestMembership) {
    return this.prisma.project.findMany({
      where: { organizationId: membership.organizationId },
      select: {
        id: true,
        key: true,
        name: true,
        status: true,
        dueDate: true,
        createdAt: true,
        _count: { select: { tasks: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(membership: RequestMembership, userId: string, input: CreateProjectInput) {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          if (!isUnlimitedFor(membership.plan, 'projects')) {
            const current = await tx.project.count({
              where: { organizationId: membership.organizationId },
            });
            assertWithinLimit(membership.plan, 'projects', current);
          }

          const project = await tx.project.create({
            data: {
              organizationId: membership.organizationId,
              key: input.key,
              name: input.name,
              description: input.description,
              status: input.status,
              startDate: input.startDate,
              dueDate: input.dueDate,
              createdById: userId,
            },
          });

          let position: number | null = null;
          for (const name of DEFAULT_COLUMNS) {
            position = nextPosition(position);
            await tx.column.create({ data: { projectId: project.id, name, position } });
          }

          return project;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          error: 'PROJECT_KEY_TAKEN',
          message: `A project already uses the key "${input.key}".`,
          fields: { key: 'Already used by another project in this workspace.' },
        });
      }
      throw error;
    }
  }

  async get(project: RequestProject) {
    return this.prisma.project.findUniqueOrThrow({
      where: { id: project.id },
      select: {
        id: true,
        key: true,
        name: true,
        description: true,
        status: true,
        startDate: true,
        dueDate: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  async board(project: RequestProject) {
    const [projectRow, columns, tasks] = await Promise.all([
      this.prisma.project.findUniqueOrThrow({
        where: { id: project.id },
        select: { id: true, key: true, name: true, status: true },
      }),
      this.prisma.column.findMany({
        where: { projectId: project.id },
        orderBy: { position: 'asc' },
      }),
      this.prisma.task.findMany({
        where: { projectId: project.id },
        orderBy: { position: 'asc' },
        include: BOARD_TASK_INCLUDE,
      }),
    ]);

    return {
      project: projectRow,
      columns,
      tasks: await this.presenter.tasks(project.organizationId, tasks),
    };
  }

  async update(project: RequestProject, input: UpdateProjectInput) {
    return this.prisma.project.update({ where: { id: project.id }, data: input });
  }

  /**
   * Deletes the project and everything in project_db under it (cascade), then
   * tells document-service and notification-service to drop their rows for it.
   * In the monolith a foreign-key cascade did all of this; across databases it
   * is an event. Fire-and-forget: if a service is down its rows become orphans
   * that no route can reach, because every route checks the project exists here.
   */
  async remove(project: RequestProject) {
    await this.prisma.project.delete({ where: { id: project.id } });
    this.documents.notify('DELETE', `/internal/projects/${project.id}`);
    this.notifications.notify('DELETE', `/internal/projects/${project.id}`);
  }

  /** For document-service's project check. */
  async findInOrganization(projectId: string, organizationId: string) {
    return this.prisma.project.findFirst({
      where: { id: projectId, organizationId },
      select: { id: true, organizationId: true, name: true },
    });
  }
}

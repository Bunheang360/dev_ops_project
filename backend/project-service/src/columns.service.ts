import { ConflictException, NotFoundException, type RequestProject } from '@worksync/service-kit';
import { Prisma, type PrismaClient } from './db';
import {
  ServerEvent,
  type CreateColumnInput,
  type MoveColumnInput,
  type UpdateColumnInput,
} from '@worksync/shared';
import type { Realtime } from './realtime';
import { nextPosition, positionBetween } from './position.util';

export class ColumnsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly realtime: Realtime,
  ) {}

  async create(project: RequestProject, actorId: string, input: CreateColumnInput) {
    const last = await this.prisma.column.findFirst({
      where: { projectId: project.id },
      orderBy: { position: 'desc' },
      select: { position: true },
    });

    const column = await this.prisma.column.create({
      data: {
        projectId: project.id,
        name: input.name,
        isTerminal: input.isTerminal ?? false,
        position: nextPosition(last?.position ?? null),
      },
    });

    this.realtime.broadcastToProject(project.id, ServerEvent.ColumnCreated, column, actorId);
    return column;
  }

  async update(
    project: RequestProject,
    actorId: string,
    columnId: string,
    input: UpdateColumnInput,
  ) {
    const result = await this.prisma.column.updateMany({
      where: { id: columnId, projectId: project.id },
      data: input,
    });

    if (result.count === 0) {
      throw new NotFoundException({
        error: 'COLUMN_NOT_FOUND',
        message: 'That column no longer exists.',
      });
    }

    const column = await this.prisma.column.findUniqueOrThrow({ where: { id: columnId } });
    this.realtime.broadcastToProject(project.id, ServerEvent.ColumnUpdated, column, actorId);
    return column;
  }

  async move(project: RequestProject, actorId: string, columnId: string, input: MoveColumnInput) {
    const column = await this.prisma.column.findFirst({
      where: { id: columnId, projectId: project.id },
      select: { id: true },
    });
    if (!column) {
      throw new NotFoundException({
        error: 'COLUMN_NOT_FOUND',
        message: 'That column no longer exists.',
      });
    }

    const [before, after] = await Promise.all([
      input.beforeColumnId
        ? this.prisma.column.findFirst({
            where: { id: input.beforeColumnId, projectId: project.id },
            select: { position: true },
          })
        : null,
      input.afterColumnId
        ? this.prisma.column.findFirst({
            where: { id: input.afterColumnId, projectId: project.id },
            select: { position: true },
          })
        : null,
    ]);

    const position = positionBetween(before?.position ?? null, after?.position ?? null);
    const moved = await this.prisma.column.update({ where: { id: columnId }, data: { position } });

    // ColumnUpdated rather than a new event: the payload is a whole Column and
    // the board's handler is an upsert-by-id, so a reorder and a rename land
    // through exactly the same path.
    this.realtime.broadcastToProject(project.id, ServerEvent.ColumnUpdated, moved, actorId);
    return moved;
  }

  async remove(project: RequestProject, actorId: string, columnId: string) {
    const column = await this.prisma.column.findFirst({
      where: { id: columnId, projectId: project.id },
      select: { id: true, _count: { select: { tasks: true } } },
    });

    if (!column) {
      throw new NotFoundException({
        error: 'COLUMN_NOT_FOUND',
        message: 'That column no longer exists.',
      });
    }

    if (column._count.tasks > 0) {
      throw new ConflictException({
        error: 'COLUMN_NOT_EMPTY',
        message: 'Move or delete every task in this column first.',
      });
    }

    try {
      await this.prisma.column.delete({ where: { id: columnId } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException({
          error: 'COLUMN_NOT_EMPTY',
          message: 'Move or delete every task in this column first.',
        });
      }
      throw error;
    }
    this.realtime.broadcastToProject(
      project.id,
      ServerEvent.ColumnDeleted,
      { id: columnId },
      actorId,
    );
  }
}

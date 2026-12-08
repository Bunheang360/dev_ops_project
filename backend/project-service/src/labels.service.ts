import type { CreateLabelInput, UpdateLabelInput } from '@worksync/shared';
import { ConflictException, NotFoundException, type RequestProject } from '@worksync/service-kit';
import { Prisma, type PrismaClient } from './db';

export class LabelsService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(project: RequestProject) {
    return this.prisma.label.findMany({
      where: { projectId: project.id },
      orderBy: { createdAt: 'asc' },
    });
  }

  async create(project: RequestProject, input: CreateLabelInput) {
    try {
      return await this.prisma.label.create({
        data: { projectId: project.id, name: input.name, color: input.color },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException({
          error: 'LABEL_NAME_TAKEN',
          message: `A label already uses the name "${input.name}".`,
          fields: { name: 'Already used by another label in this project.' },
        });
      }
      throw error;
    }
  }

  async update(project: RequestProject, labelId: string, input: UpdateLabelInput) {
    const result = await this.prisma.label.updateMany({
      where: { id: labelId, projectId: project.id },
      data: input,
    });

    if (result.count === 0) {
      throw new NotFoundException({
        error: 'LABEL_NOT_FOUND',
        message: 'That label no longer exists.',
      });
    }

    return this.prisma.label.findUniqueOrThrow({ where: { id: labelId } });
  }

  async remove(project: RequestProject, labelId: string) {
    const result = await this.prisma.label.deleteMany({
      where: { id: labelId, projectId: project.id },
    });
    if (result.count === 0) {
      throw new NotFoundException({
        error: 'LABEL_NOT_FOUND',
        message: 'That label no longer exists.',
      });
    }
  }
}

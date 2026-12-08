import type { CreateBlockInput, UpdateBlockInput, UpdateDocumentInput } from '@worksync/shared';
import { NotFoundException, type RequestProject } from '@worksync/service-kit';
import type { PrismaClient } from './db';
import { nextPosition } from './position.util';

/**
 * One document per project, plain HEADING/PARAGRAPH/BULLET blocks in append
 * order. The project itself lives in project-service; by the time a method here
 * runs, `requireProject` has already confirmed it exists in the caller's
 * organization.
 */
export class DocumentsService {
  constructor(private readonly prisma: PrismaClient) {}

  /** Get-or-create: a project's document is lazily provisioned on first visit. */
  async get(project: RequestProject) {
    return this.prisma.document.upsert({
      where: { projectId: project.id },
      create: { projectId: project.id },
      update: {},
      include: { blocks: { orderBy: { position: 'asc' } } },
    });
  }

  async update(project: RequestProject, input: UpdateDocumentInput) {
    await this.get(project);
    return this.prisma.document.update({ where: { projectId: project.id }, data: input });
  }

  async createBlock(project: RequestProject, input: CreateBlockInput) {
    const document = await this.get(project);
    const last = document.blocks.at(-1);

    return this.prisma.documentBlock.create({
      data: {
        documentId: document.id,
        type: input.type,
        content: input.content,
        position: nextPosition(last?.position ?? null),
      },
    });
  }

  async updateBlock(project: RequestProject, blockId: string, input: UpdateBlockInput) {
    const documentId = await this.documentIdFor(project);
    const result = await this.prisma.documentBlock.updateMany({
      where: { id: blockId, documentId },
      data: input,
    });

    if (result.count === 0) {
      throw new NotFoundException({
        error: 'BLOCK_NOT_FOUND',
        message: 'That block no longer exists.',
      });
    }

    return this.prisma.documentBlock.findUniqueOrThrow({ where: { id: blockId } });
  }

  async removeBlock(project: RequestProject, blockId: string) {
    const documentId = await this.documentIdFor(project);
    const result = await this.prisma.documentBlock.deleteMany({
      where: { id: blockId, documentId },
    });

    if (result.count === 0) {
      throw new NotFoundException({
        error: 'BLOCK_NOT_FOUND',
        message: 'That block no longer exists.',
      });
    }
  }

  private async documentIdFor(project: RequestProject): Promise<string> {
    const document = await this.prisma.document.findUnique({
      where: { projectId: project.id },
      select: { id: true },
    });
    if (!document) {
      throw new NotFoundException({
        error: 'DOCUMENT_NOT_FOUND',
        message: 'This project has no document yet.',
      });
    }
    return document.id;
  }

  /** project-service deleted the project — drop its document (blocks cascade). */
  async removeForProject(projectId: string): Promise<{ deleted: number }> {
    const { count } = await this.prisma.document.deleteMany({ where: { projectId } });
    return { deleted: count };
  }
}

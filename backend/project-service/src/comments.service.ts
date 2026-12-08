import { ServerEvent, hasRole, type CreateCommentInput } from '@worksync/shared';
import {
  ForbiddenException,
  NotFoundException,
  type RequestMembership,
  type RequestProject,
  type RequestUser,
} from '@worksync/service-kit';
import type { PrismaClient } from './db';
import type { Notifier } from './notifier';
import type { Presenter } from './presenter';
import type { Realtime } from './realtime';

export class CommentsService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly presenter: Presenter,
    private readonly realtime: Realtime,
    private readonly notifier: Notifier,
  ) {}

  async list(project: RequestProject, taskId: string) {
    await this.assertTaskInProject(project, taskId);
    const comments = await this.prisma.comment.findMany({
      where: { taskId },
      orderBy: { createdAt: 'asc' },
    });
    return this.presenter.comments(comments);
  }

  async create(
    project: RequestProject,
    taskId: string,
    author: RequestUser,
    input: CreateCommentInput,
  ) {
    await this.assertTaskInProject(project, taskId);

    const comment = await this.prisma.$transaction(async (tx) => {
      const created = await tx.comment.create({
        data: { taskId, authorId: author.id, body: input.body },
      });
      // The comment row is the record; the activity entry places it on the timeline.
      await tx.taskActivity.create({
        data: { taskId, actorId: author.id, type: 'COMMENT_ADDED' },
      });
      return created;
    });

    const [presented] = await this.presenter.comments([comment]);
    this.realtime.broadcastToProject(project.id, ServerEvent.CommentCreated, presented, author.id);
    void this.notifier.taskEvent({
      organizationId: project.organizationId,
      projectId: project.id,
      taskId,
      actor: author,
      type: 'COMMENT_ADDED',
    });
    return presented;
  }

  async remove(
    project: RequestProject,
    membership: RequestMembership,
    actingUserId: string,
    taskId: string,
    commentId: string,
  ) {
    await this.assertTaskInProject(project, taskId);

    const comment = await this.prisma.comment.findFirst({
      where: { id: commentId, taskId },
      select: { authorId: true },
    });
    if (!comment) {
      throw new NotFoundException({
        error: 'COMMENT_NOT_FOUND',
        message: 'That comment no longer exists.',
      });
    }

    // Anyone can post a comment; only its author or an admin can remove it.
    if (comment.authorId !== actingUserId && !hasRole(membership.role, 'ADMIN')) {
      throw new ForbiddenException({
        error: 'NOT_COMMENT_AUTHOR',
        message: 'Only the comment author or a workspace admin can delete this.',
      });
    }

    await this.prisma.comment.delete({ where: { id: commentId } });
    this.realtime.broadcastToProject(
      project.id,
      ServerEvent.CommentDeleted,
      { id: commentId, taskId },
      actingUserId,
    );
  }

  private async assertTaskInProject(project: RequestProject, taskId: string) {
    const task = await this.prisma.task.findFirst({
      where: { id: taskId, projectId: project.id },
      select: { id: true },
    });
    if (!task) {
      throw new NotFoundException({
        error: 'TASK_NOT_FOUND',
        message: 'That task no longer exists.',
      });
    }
  }
}

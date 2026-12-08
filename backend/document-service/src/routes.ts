import { Router, type RequestHandler } from 'express';
import {
  createBlockSchema,
  updateBlockSchema,
  updateDocumentSchema,
  type CreateBlockInput,
  type UpdateBlockInput,
  type UpdateDocumentInput,
} from '@worksync/shared';
import {
  currentProject,
  param,
  requireFeature,
  requireOrg,
  requireProject,
  requireRole,
  validate,
  type MembershipResolver,
  type ProjectResolver,
} from '@worksync/service-kit';
import type { DocumentsService } from './documents.service';

/**
 * `/api/organizations/:orgSlug/projects/:projectId/document`.
 *
 * Chain: requireAuth → requireOrg (asks organization-service) → requireProject
 * (asks project-service) → requireFeature('docs') (plan check, HTTP 402) →
 * requireRole for writes. Two service-to-service calls guard every request.
 */
export function documentRoutes(
  documents: DocumentsService,
  requireAuth: RequestHandler,
  resolveMembership: MembershipResolver,
  resolveProject: ProjectResolver,
): Router {
  const router = Router({ mergeParams: true });
  router.use(
    requireAuth,
    requireOrg(resolveMembership),
    requireProject(resolveProject),
    requireFeature('docs'),
  );

  /** Get-or-create: a project's document is provisioned on first visit. */
  router.get('/', async (req, res) => {
    res.json(await documents.get(currentProject(req)));
  });

  router.patch('/', requireRole('MEMBER'), validate(updateDocumentSchema), async (req, res) => {
    res.json(await documents.update(currentProject(req), req.body as UpdateDocumentInput));
  });

  router.post('/blocks', requireRole('MEMBER'), validate(createBlockSchema), async (req, res) => {
    res
      .status(201)
      .json(await documents.createBlock(currentProject(req), req.body as CreateBlockInput));
  });

  router.patch(
    '/blocks/:blockId',
    requireRole('MEMBER'),
    validate(updateBlockSchema),
    async (req, res) => {
      res.json(
        await documents.updateBlock(
          currentProject(req),
          param(req, 'blockId'),
          req.body as UpdateBlockInput,
        ),
      );
    },
  );

  router.delete('/blocks/:blockId', requireRole('MEMBER'), async (req, res) => {
    await documents.removeBlock(currentProject(req), param(req, 'blockId'));
    res.status(204).end();
  });

  return router;
}

/** `/internal/*` — project-service tells this service when a project is deleted. */
export function internalRoutes(documents: DocumentsService): Router {
  const router = Router();

  router.delete('/projects/:projectId', async (req, res) => {
    res.json(await documents.removeForProject(param(req, 'projectId')));
  });

  return router;
}

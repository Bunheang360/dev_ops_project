import { Router } from 'express';
import { z } from 'zod';
import { NotFoundException, validate } from '@worksync/service-kit';
import type { AuthService } from '../auth.service';

const batchSchema = z.object({ ids: z.array(z.string().uuid()).max(500) });

/**
 * `/internal/*` — called by other services, never by a browser (the gateway does
 * not route it, and `requireInternal` checks the shared token).
 *
 *  - organization-service: names/emails for member lists and invitations.
 *  - project-service: names/avatars for comments, activity and assignees.
 */
export function internalRoutes(auth: AuthService): Router {
  const router = Router();

  router.post('/users/batch', validate(batchSchema), async (req, res) => {
    res.json(await auth.profiles((req.body as z.infer<typeof batchSchema>).ids));
  });

  router.get('/users/by-email', async (req, res) => {
    const email = typeof req.query.email === 'string' ? req.query.email : '';
    const user = email ? await auth.findByEmail(email) : null;
    if (!user) throw new NotFoundException({ error: 'USER_NOT_FOUND', message: 'No such user.' });
    res.json(user);
  });

  return router;
}

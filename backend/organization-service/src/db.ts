/**
 * This service's own Prisma client, generated from prisma/schema.prisma into
 * ../generated/prisma. Every service generates its own client to its own folder —
 * with one shared `@prisma/client`, whichever service ran `prisma generate` last
 * would overwrite the others' models.
 */
import { PrismaClient } from '../generated/prisma';

export { Prisma, PrismaClient } from '../generated/prisma';

export function createPrisma(): PrismaClient {
  return new PrismaClient();
}

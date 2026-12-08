import { createServer } from 'node:http';
import { initLogger, initMetrics, startServer } from '@worksync/service-kit';
import { createApp, SERVICE_NAME } from './app';
import { createPrisma } from './db';
import { loadEnv } from './env';

initLogger(SERVICE_NAME);
initMetrics(SERVICE_NAME);

const env = loadEnv();
const prisma = createPrisma();
const app = createApp({ env, prisma });

startServer(createServer(app), {
  service: SERVICE_NAME,
  port: env.PORT,
  onShutdown: () => prisma.$disconnect(),
});

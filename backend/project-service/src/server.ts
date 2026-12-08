import { createServer } from 'node:http';
import { initLogger, initMetrics, splitOrigins, startServer } from '@worksync/service-kit';
import { createApp, createClients, projectRoomAccess, SERVICE_NAME } from './app';
import { createPrisma } from './db';
import { loadEnv } from './env';
import { Realtime } from './realtime';

initLogger(SERVICE_NAME);
initMetrics(SERVICE_NAME);

const env = loadEnv();
const prisma = createPrisma();
const clients = createClients(env);
const realtime = new Realtime();
const app = createApp({ env, prisma, clients, realtime });

// HTTP and Socket.IO share one port; the gateway forwards /socket.io here.
const server = createServer(app);
realtime.attach(server, {
  corsOrigins: splitOrigins(env.CORS_ORIGINS),
  jwtSecret: env.JWT_ACCESS_SECRET,
  canJoinProject: projectRoomAccess(prisma, clients.organizations),
});

startServer(server, {
  service: SERVICE_NAME,
  port: env.PORT,
  onShutdown: () => prisma.$disconnect(),
});

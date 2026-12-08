import type { Server } from 'node:http';
import { Logger } from './logger';

/**
 * Listens on `port` and shuts down cleanly on SIGTERM/SIGINT — which is what
 * `docker stop` sends. In-flight requests finish, then `onShutdown` closes the
 * database pool, then the process exits. Without this Docker waits 10 seconds and
 * kills the process mid-request.
 */
export function startServer(
  server: Server,
  options: { service: string; port: number; onShutdown?: () => Promise<void> },
): void {
  const logger = new Logger('Server');

  server.listen(options.port, () => {
    logger.log(`${options.service} listening on :${options.port}`);
  });

  let stopping = false;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.log(`${signal} received, shutting down`);

    const force = setTimeout(() => process.exit(1), 10_000);
    force.unref();

    server.close(async () => {
      try {
        await options.onShutdown?.();
      } finally {
        process.exit(0);
      }
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

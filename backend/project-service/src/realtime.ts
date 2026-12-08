import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import {
  ClientEvent,
  ServerEvent,
  room,
  type BroadcastEnvelope,
  type ServerEventName,
} from '@worksync/shared';
import { Logger, verifyAccessToken } from '@worksync/service-kit';

interface PresenceEntry {
  userId: string;
  name: string;
  avatarUrl: string | null;
  cursor?: { x: number; y: number };
}

export interface RealtimeOptions {
  corsOrigins: string[];
  jwtSecret: string;
  /** Tenancy check for joining a project room — a socket has no HTTP middleware chain. */
  canJoinProject: (userId: string, projectId: string) => Promise<boolean>;
}

/**
 * The Socket.IO server for live board updates, presence and notification pushes.
 *
 * It lives in project-service because almost every broadcast starts here (task,
 * column and comment changes). The two that start elsewhere arrive over HTTP:
 * notification-service asks it to push to a user, auth-service asks it to drop a
 * user's sockets after a password change.
 *
 * Presence is an in-memory map, so this service must run as one instance (or
 * gain a Redis adapter) — written down in docs/ARCHITECTURE.md.
 *
 * Every method is a no-op until `attach` runs, which keeps unit tests free of a
 * real socket server.
 */
export class Realtime {
  private server?: Server;
  private readonly logger = new Logger('Realtime');
  private readonly presence = new Map<string, Map<string, PresenceEntry>>();
  private readonly socketProjects = new Map<string, Set<string>>();
  private readonly expiryTimers = new Map<string, ReturnType<typeof setTimeout>>();

  attach(httpServer: HttpServer, options: RealtimeOptions): void {
    const io = new Server(httpServer, {
      path: '/socket.io',
      cors: { origin: options.corsOrigins, credentials: true },
    });
    this.server = io;

    io.on('connection', (socket) => {
      this.onConnection(socket, options);
      socket.on('disconnect', () => this.onDisconnect(socket));
      socket.on(
        ClientEvent.JoinProject,
        (body: { projectId?: string }) => void this.onJoinProject(socket, body, options),
      );
      socket.on(ClientEvent.LeaveProject, (body: { projectId?: string }) =>
        this.onLeaveProject(socket, body),
      );
      socket.on(ClientEvent.PresenceHeartbeat, (body: { projectId?: string }) => {
        if (body?.projectId && this.presence.get(body.projectId)?.has(socket.id)) {
          this.broadcastPresence(body.projectId);
        }
      });
      socket.on(ClientEvent.CursorMove, (body: { projectId?: string; x: number; y: number }) => {
        const entry = body?.projectId
          ? this.presence.get(body.projectId)?.get(socket.id)
          : undefined;
        if (!entry || !body.projectId) return;
        entry.cursor = { x: body.x, y: body.y };
        this.broadcastPresence(body.projectId);
      });
    });
  }

  private onConnection(socket: Socket, options: RealtimeOptions): void {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      socket.disconnect();
      return;
    }

    try {
      const payload = verifyAccessToken(token, options.jwtSecret) as ReturnType<
        typeof verifyAccessToken
      > & { exp?: number };
      socket.data.userId = payload.sub;
      socket.data.name = payload.name;
      void socket.join(room.user(payload.sub));

      // A socket must not outlive the access token that opened it.
      if (payload.exp) {
        const delay = Math.max(0, payload.exp * 1000 - Date.now());
        this.expiryTimers.set(
          socket.id,
          setTimeout(() => socket.disconnect(true), delay),
        );
      }
    } catch {
      socket.disconnect();
    }
  }

  private onDisconnect(socket: Socket): void {
    const timer = this.expiryTimers.get(socket.id);
    if (timer) clearTimeout(timer);
    this.expiryTimers.delete(socket.id);

    const projectIds = this.socketProjects.get(socket.id);
    if (!projectIds) return;
    for (const projectId of projectIds) {
      this.presence.get(projectId)?.delete(socket.id);
      this.broadcastPresence(projectId);
    }
    this.socketProjects.delete(socket.id);
  }

  private async onJoinProject(
    socket: Socket,
    body: { projectId?: string },
    options: RealtimeOptions,
  ): Promise<void> {
    const userId = socket.data.userId as string | undefined;
    const projectId = body?.projectId;
    if (!userId || !projectId) return;

    let allowed = false;
    try {
      allowed = await options.canJoinProject(userId, projectId);
    } catch (error) {
      this.logger.warn(`Join check failed for project ${projectId}: ${(error as Error).message}`);
    }
    if (!allowed) return;

    await socket.join(room.project(projectId));

    if (!this.presence.has(projectId)) this.presence.set(projectId, new Map());
    this.presence.get(projectId)!.set(socket.id, {
      userId,
      name: (socket.data.name as string) ?? 'Someone',
      avatarUrl: null,
    });

    if (!this.socketProjects.has(socket.id)) this.socketProjects.set(socket.id, new Set());
    this.socketProjects.get(socket.id)!.add(projectId);

    this.broadcastPresence(projectId);
  }

  private onLeaveProject(socket: Socket, body: { projectId?: string }): void {
    if (!body?.projectId) return;
    void socket.leave(room.project(body.projectId));
    this.presence.get(body.projectId)?.delete(socket.id);
    this.socketProjects.get(socket.id)?.delete(body.projectId);
    this.broadcastPresence(body.projectId);
  }

  private envelope<T>(payload: T, actorId: string): BroadcastEnvelope<T> {
    // All mutations are REST, so there is no originating socket to suppress an
    // echo against. Every client applies broadcasts idempotently (upsert by id).
    return { originSocketId: null, actorId, at: new Date().toISOString(), payload };
  }

  /** Called after a task, column or comment change commits. */
  broadcastToProject<T>(projectId: string, event: ServerEventName, payload: T, actorId: string) {
    this.server?.to(room.project(projectId)).emit(event, this.envelope(payload, actorId));
  }

  /** Pushes a private event to every open tab of one user. */
  broadcastToUser<T>(userId: string, event: ServerEventName, payload: T, actorId: string) {
    this.server?.to(room.user(userId)).emit(event, this.envelope(payload, actorId));
  }

  /** Ends every live socket of a user — after a password change or reset. */
  disconnectUser(userId: string): number {
    let count = 0;
    for (const socket of this.server?.sockets.sockets.values() ?? []) {
      if (socket.data.userId === userId) {
        socket.disconnect(true);
        count += 1;
      }
    }
    return count;
  }

  /** Removes a former member from the rooms of every project in their old organization. */
  async revokeAccess(userId: string, projectIds: string[]): Promise<void> {
    for (const socket of this.server?.sockets.sockets.values() ?? []) {
      if (socket.data.userId !== userId) continue;
      for (const projectId of projectIds) {
        await socket.leave(room.project(projectId));
        this.presence.get(projectId)?.delete(socket.id);
        this.socketProjects.get(socket.id)?.delete(projectId);
        this.broadcastPresence(projectId);
      }
    }
  }

  private broadcastPresence(projectId: string): void {
    const entries = Array.from(this.presence.get(projectId)?.values() ?? []);
    this.server?.to(room.project(projectId)).emit(ServerEvent.PresenceState, entries);
  }
}

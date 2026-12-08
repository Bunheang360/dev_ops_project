/**
 * Socket.IO event names, shared by project-service's socket server and the React client so a
 * rename breaks the build instead of silently breaking realtime in production.
 */

/** Room naming. One room per project keeps broadcast scoped to people who may see it. */
export const room = {
  project: (projectId: string) => `project:${projectId}`,
  organization: (orgId: string) => `org:${orgId}`,
  user: (userId: string) => `user:${userId}`,
} as const;

/** Client → server. */
export const ClientEvent = {
  JoinProject: 'project:join',
  LeaveProject: 'project:leave',
  PresenceHeartbeat: 'presence:heartbeat',
  CursorMove: 'presence:cursor',
} as const;

/** Server → client. */
export const ServerEvent = {
  TaskCreated: 'task:created',
  TaskUpdated: 'task:updated',
  TaskMoved: 'task:moved',
  TaskDeleted: 'task:deleted',
  ColumnCreated: 'column:created',
  ColumnUpdated: 'column:updated',
  ColumnDeleted: 'column:deleted',
  CommentCreated: 'comment:created',
  CommentDeleted: 'comment:deleted',
  PresenceState: 'presence:state',
  NotificationCreated: 'notification:created',
} as const;

export type ClientEventName = (typeof ClientEvent)[keyof typeof ClientEvent];
export type ServerEventName = (typeof ServerEvent)[keyof typeof ServerEvent];

/**
 * Every server broadcast carries the originating socket id so the client that
 * caused the change can ignore its own echo and keep its optimistic update.
 */
export interface BroadcastEnvelope<T> {
  originSocketId: string | null;
  actorId: string;
  at: string;
  payload: T;
}

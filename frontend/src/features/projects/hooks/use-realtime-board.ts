import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ClientEvent, ServerEvent, type BroadcastEnvelope } from '@worksync/shared';
import { getSocket } from '@/lib/socket';
import type { BoardResponse, Column, Comment, Task } from '@/lib/types';

function upsertById<T extends { id: string }>(list: T[], item: T): T[] {
  const index = list.findIndex((existing) => existing.id === item.id);
  if (index === -1) return [...list, item];
  const next = list.slice();
  next[index] = item;
  return next;
}

/**
 * Joins the project's realtime room while the board is open and applies every
 * broadcast straight into the `['board', ...]` cache — the same `setQueryData`
 * mechanism the optimistic drag update already uses.
 *
 * No origin-echo suppression (see Phase 6 plan): the acting client's own REST
 * mutation already updated this same cache via its `onSuccess`, and this
 * broadcast arrives moments later for the same change. Every handler below is
 * therefore written to be idempotent — upsert-by-id, not blind-append — so
 * applying the same change twice is a no-op, not a duplicate.
 */
export function useRealtimeBoard(orgSlug: string | undefined, projectId: string | undefined) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!orgSlug || !projectId) return;

    const socket = getSocket();
    if (!socket.connected) socket.connect();

    const boardKey = ['board', orgSlug, projectId] as const;

    function updateBoard(updater: (board: BoardResponse) => BoardResponse) {
      queryClient.setQueryData<BoardResponse>(boardKey, (current) =>
        current ? updater(current) : current,
      );
    }

    function onTaskCreated(envelope: BroadcastEnvelope<Task>) {
      updateBoard((b) => ({ ...b, tasks: upsertById(b.tasks, envelope.payload) }));
    }
    function onTaskUpdated(envelope: BroadcastEnvelope<Task>) {
      updateBoard((b) => ({ ...b, tasks: upsertById(b.tasks, envelope.payload) }));
      queryClient.setQueryData<Task>(
        ['task', orgSlug, projectId, envelope.payload.id],
        envelope.payload,
      );
    }
    function onTaskMoved(envelope: BroadcastEnvelope<Task>) {
      updateBoard((b) => ({ ...b, tasks: upsertById(b.tasks, envelope.payload) }));
      queryClient.setQueryData<Task>(
        ['task', orgSlug, projectId, envelope.payload.id],
        envelope.payload,
      );
    }
    function onTaskDeleted(envelope: BroadcastEnvelope<{ id: string }>) {
      updateBoard((b) => ({ ...b, tasks: b.tasks.filter((t) => t.id !== envelope.payload.id) }));
      void queryClient.removeQueries({
        queryKey: ['task', orgSlug, projectId, envelope.payload.id],
      });
    }
    function onColumnCreated(envelope: BroadcastEnvelope<Column>) {
      updateBoard((b) => ({ ...b, columns: upsertById(b.columns, envelope.payload) }));
    }
    function onColumnUpdated(envelope: BroadcastEnvelope<Column>) {
      updateBoard((b) => ({ ...b, columns: upsertById(b.columns, envelope.payload) }));
    }
    function onColumnDeleted(envelope: BroadcastEnvelope<{ id: string }>) {
      updateBoard((b) => ({
        ...b,
        columns: b.columns.filter((c) => c.id !== envelope.payload.id),
      }));
    }
    /*
     * Board cards carry `_count.comments`, a bare number with no id to
     * de-duplicate against, so incrementing it on every broadcast would
     * double-count the echo of the acting client's own post. These two sets
     * make the adjustment idempotent instead: a comment id is only ever
     * counted once and only ever discounted once, however many times its
     * broadcast arrives.
     *
     * Scoped to this effect, so they are discarded when the board unmounts —
     * at which point the next mount refetches the true counts anyway.
     */
    const counted = new Set<string>();
    const discounted = new Set<string>();

    function bumpCommentCount(taskId: string, delta: number) {
      updateBoard((b) => ({
        ...b,
        tasks: b.tasks.map((task) =>
          task.id === taskId
            ? {
                ...task,
                _count: {
                  subtasks: task._count?.subtasks ?? 0,
                  comments: Math.max(0, (task._count?.comments ?? 0) + delta),
                },
              }
            : task,
        ),
      }));
    }

    function onCommentCreated(envelope: BroadcastEnvelope<Comment>) {
      queryClient.setQueryData<Task>(
        ['task', orgSlug, projectId, envelope.payload.taskId],
        (current) =>
          current
            ? { ...current, comments: upsertById(current.comments ?? [], envelope.payload) }
            : current,
      );

      if (!counted.has(envelope.payload.id)) {
        counted.add(envelope.payload.id);
        bumpCommentCount(envelope.payload.taskId, 1);
      }
    }
    function onCommentDeleted(envelope: BroadcastEnvelope<{ id: string; taskId: string }>) {
      queryClient.setQueryData<Task>(
        ['task', orgSlug, projectId, envelope.payload.taskId],
        (current) =>
          current
            ? {
                ...current,
                comments: (current.comments ?? []).filter((c) => c.id !== envelope.payload.id),
              }
            : current,
      );

      if (!discounted.has(envelope.payload.id)) {
        discounted.add(envelope.payload.id);
        bumpCommentCount(envelope.payload.taskId, -1);
      }
    }

    socket.on(ServerEvent.TaskCreated, onTaskCreated);
    socket.on(ServerEvent.TaskUpdated, onTaskUpdated);
    socket.on(ServerEvent.TaskMoved, onTaskMoved);
    socket.on(ServerEvent.TaskDeleted, onTaskDeleted);
    socket.on(ServerEvent.ColumnCreated, onColumnCreated);
    socket.on(ServerEvent.ColumnUpdated, onColumnUpdated);
    socket.on(ServerEvent.ColumnDeleted, onColumnDeleted);
    socket.on(ServerEvent.CommentCreated, onCommentCreated);
    socket.on(ServerEvent.CommentDeleted, onCommentDeleted);

    socket.emit(ClientEvent.JoinProject, { projectId });

    return () => {
      socket.emit(ClientEvent.LeaveProject, { projectId });
      socket.off(ServerEvent.TaskCreated, onTaskCreated);
      socket.off(ServerEvent.TaskUpdated, onTaskUpdated);
      socket.off(ServerEvent.TaskMoved, onTaskMoved);
      socket.off(ServerEvent.TaskDeleted, onTaskDeleted);
      socket.off(ServerEvent.ColumnCreated, onColumnCreated);
      socket.off(ServerEvent.ColumnUpdated, onColumnUpdated);
      socket.off(ServerEvent.ColumnDeleted, onColumnDeleted);
      socket.off(ServerEvent.CommentCreated, onCommentCreated);
      socket.off(ServerEvent.CommentDeleted, onCommentDeleted);
    };
  }, [orgSlug, projectId, queryClient]);
}

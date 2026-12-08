import { useEffect, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, CornerDownRight, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { TASK_PRIORITIES, type TaskPriority } from '@worksync/shared';
import { Avatar, Dialog, DialogContent, Skeleton } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Label, inputClasses, textareaClasses } from '@/components/ui/field';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip } from '@/components/ui/tooltip';
import { ApiError } from '@/lib/api';
import { relativeTime } from '@/lib/format';
import { isTypingTarget } from '@/lib/use-hotkeys';
import type { Task } from '@/lib/types';
import { useAddComment, useTask, useUpdateTask } from '../hooks/use-task';
import { useCreateTask, useDeleteTask } from '../hooks/use-board';
import { ActivityItem } from './activity-item';
import { AssigneePicker } from './assignee-picker';
import { LabelPicker } from './label-picker';
import { PriorityBadge } from './priority-badge';
import { QueryError } from '@/components/query-error';

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

export function TaskDetailDrawer({
  orgSlug,
  projectId,
  /** Board order, already filtered — drives J/K stepping between tasks. */
  tasks = [],
  canEdit = true,
}: {
  orgSlug: string;
  projectId: string;
  tasks?: Task[];
  canEdit?: boolean;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const taskId = searchParams.get('task') ?? undefined;
  const open = Boolean(taskId);
  const queryClient = useQueryClient();

  const {
    data: task,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useTask(orgSlug, projectId, taskId);
  const updateTask = useUpdateTask(orgSlug, projectId, taskId);
  const deleteTask = useDeleteTask(orgSlug, projectId);
  const addComment = useAddComment(orgSlug, projectId, taskId);
  const createSubtask = useCreateTask(orgSlug, projectId);
  const [commentBody, setCommentBody] = useState('');
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [subtaskTitle, setSubtaskTitle] = useState('');

  useEffect(() => {
    setCommentBody('');
    setAddingSubtask(false);
    setSubtaskTitle('');
  }, [taskId]);

  // The card that opened this modal. Radix restores focus to whatever was
  // focused on open, but the board re-renders underneath (realtime, optimistic
  // moves) and that element is frequently gone by the time it closes — so the
  // card is re-found by id instead of held as a node reference.
  const openerId = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (taskId) openerId.current = taskId;
  }, [taskId]);

  function openTask(id: string) {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('task', id);
      return next;
    });
  }

  function close() {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('task');
      return next;
    });

    // Deferred a frame: the board has to finish rendering before the card
    // exists to receive focus.
    const id = openerId.current;
    requestAnimationFrame(() => {
      const card = document.querySelector<HTMLElement>(`[data-task-card="${id}"] button`);
      card?.focus();
    });
  }

  // J / K step through the board order without closing the modal.
  const ordered = useMemo(() => tasks.map((t) => t.id), [tasks]);
  useEffect(() => {
    if (!open || !taskId) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'j' && event.key !== 'k') return;
      // Never while composing a comment or a title.
      if (isTypingTarget(event.target)) return;

      const index = ordered.indexOf(taskId!);
      if (index === -1) return;

      const nextIndex = event.key === 'j' ? index + 1 : index - 1;
      const nextId = ordered[nextIndex];
      if (!nextId) return;

      event.preventDefault();
      openTask(nextId);
    }

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
    // openTask is stable enough for this handler's lifetime; re-binding on every
    // searchParams change would be churn for no behaviour difference.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, taskId, ordered]);

  function submitComment() {
    const body = commentBody.trim();
    if (!body) return;
    addComment.mutate(
      { body },
      {
        onSuccess: () => setCommentBody(''),
        onError: () => toast.error('Could not post that comment.'),
      },
    );
  }

  function submitSubtask() {
    const trimmed = subtaskTitle.trim();
    setAddingSubtask(false);
    if (!trimmed || !task) return;

    createSubtask.mutate(
      {
        title: trimmed,
        columnId: task.columnId,
        parentTaskId: task.id,
        priority: 'MEDIUM',
        assigneeIds: [],
        labelIds: [],
      },
      {
        onSuccess: (newTask) => {
          queryClient.setQueryData<Task>(['task', orgSlug, projectId, taskId], (current) =>
            current
              ? {
                  ...current,
                  subtasks: [
                    ...current.subtasks,
                    {
                      id: newTask.id,
                      key: newTask.key,
                      title: newTask.title,
                      priority: newTask.priority,
                    },
                  ],
                }
              : current,
          );
          setSubtaskTitle('');
        },
        onError: () => toast.error('Could not create that subtask.'),
      },
    );
  }

  /**
   * Deleted straight away with an undo toast rather than behind a confirmation.
   * The common case is that the user meant it, and a modal taxes every one of
   * those to protect the rare mistake — which the undo covers anyway.
   */
  function submitDelete() {
    if (!taskId || !task) return;

    const snapshot = task;
    deleteTask.mutate(taskId, {
      onSuccess: () => {
        void queryClient.removeQueries({ queryKey: ['task', orgSlug, projectId, taskId] });
        close();
        toast(`Deleted ${snapshot.key}`, {
          action: {
            label: 'Undo',
            // Recreated rather than restored — there is no un-delete endpoint,
            // so the new task gets a new key. Said plainly in the toast below.
            onClick: () => {
              createSubtask.mutate(
                {
                  title: snapshot.title,
                  columnId: snapshot.columnId,
                  priority: snapshot.priority,
                  assigneeIds: snapshot.assignees.map((a) => a.member.id),
                  labelIds: snapshot.labels.map((l) => l.label.id),
                  ...(snapshot.description ? { description: snapshot.description } : {}),
                },
                {
                  onSuccess: (restored) => toast.success(`Restored as ${restored.key}`),
                  onError: () => toast.error('Could not restore that task.'),
                },
              );
            },
          },
          description: 'Restoring creates a new task — comments and history stay deleted.',
        });
      },
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : 'Could not delete that task.'),
    });
  }

  const comments = task?.comments ?? [];
  // COMMENT_ADDED is dropped: the comment itself already appears on the other
  // tab, so keeping it here would be the same event listed twice.
  const activities = (task?.activities ?? []).filter((a) => a.type !== 'COMMENT_ADDED');

  const position = taskId ? ordered.indexOf(taskId) : -1;
  const hasSiblings = ordered.length > 1 && position !== -1;

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        title={task?.key ?? 'Task'}
        description={task ? undefined : 'Loading task details.'}
        className="max-w-2xl"
      >
        {isError ? (
          <QueryError
            error={error}
            title="Couldn't load this task"
            onRetry={() => void refetch()}
            retrying={isRefetching}
          />
        ) : isLoading || !task ? (
          <div className="space-y-3">
            <Skeleton className="h-6 w-2/3" />
            <Skeleton className="h-20 w-full" />
          </div>
        ) : (
          <div key={task.id} className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              {task.parentTask ? (
                <button
                  type="button"
                  onClick={() => openTask(task.parentTask!.id)}
                  className="flex min-w-0 items-center gap-1 text-xs text-muted transition-colors hover:text-[color:var(--text-strong)]"
                >
                  <CornerDownRight className="size-3.5 shrink-0" aria-hidden />
                  <span className="truncate">
                    Part of {task.parentTask.key} · {task.parentTask.title}
                  </span>
                </button>
              ) : (
                <span />
              )}

              {hasSiblings ? (
                <div className="flex shrink-0 items-center gap-1">
                  <Tooltip
                    content={
                      <span className="flex items-center gap-1.5">
                        Previous task <Kbd>K</Kbd>
                      </span>
                    }
                  >
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label="Previous task"
                      disabled={position <= 0}
                      onClick={() => openTask(ordered[position - 1])}
                    >
                      <ChevronUp className="size-4" aria-hidden />
                    </Button>
                  </Tooltip>
                  <Tooltip
                    content={
                      <span className="flex items-center gap-1.5">
                        Next task <Kbd>J</Kbd>
                      </span>
                    }
                  >
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      aria-label="Next task"
                      disabled={position >= ordered.length - 1}
                      onClick={() => openTask(ordered[position + 1])}
                    >
                      <ChevronDown className="size-4" aria-hidden />
                    </Button>
                  </Tooltip>
                </div>
              ) : null}
            </div>

            <div className="flex items-start justify-between gap-3">
              <textarea
                defaultValue={task.title}
                readOnly={!canEdit}
                aria-label="Task title"
                onBlur={(e) => {
                  const value = e.target.value.trim();
                  if (value && value !== task.title) updateTask.mutate({ title: value });
                }}
                rows={2}
                className={`${inputClasses} resize-none text-base font-medium`}
              />
              {canEdit ? (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete task"
                  loading={deleteTask.isPending}
                  onClick={submitDelete}
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="task-priority">Priority</Label>
                <Select
                  value={task.priority}
                  disabled={!canEdit}
                  onValueChange={(value) => updateTask.mutate({ priority: value as TaskPriority })}
                >
                  <SelectTrigger id="task-priority">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TASK_PRIORITIES.map((priority) => (
                      <SelectItem key={priority} value={priority}>
                        {PRIORITY_LABEL[priority]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="task-due-date">Due date</Label>
                <input
                  id="task-due-date"
                  type="date"
                  className={inputClasses}
                  disabled={!canEdit}
                  defaultValue={task.dueDate?.slice(0, 10) ?? ''}
                  onChange={(e) =>
                    updateTask.mutate({
                      dueDate: e.target.value ? new Date(e.target.value) : null,
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Assignees</Label>
                <AssigneePicker
                  orgSlug={orgSlug}
                  selectedMemberIds={task.assignees.map((a) => a.member.id)}
                  disabled={!canEdit}
                  onChange={(assigneeIds) => updateTask.mutate({ assigneeIds })}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Labels</Label>
                <LabelPicker
                  orgSlug={orgSlug}
                  projectId={projectId}
                  selectedLabelIds={task.labels.map((l) => l.label.id)}
                  disabled={!canEdit}
                  onChange={(labelIds) => updateTask.mutate({ labelIds })}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="task-description">Description</Label>
              <textarea
                id="task-description"
                defaultValue={task.description ?? ''}
                readOnly={!canEdit}
                placeholder="Add more detail…"
                rows={3}
                onBlur={(e) => {
                  const value = e.target.value.trim();
                  if (value !== (task.description ?? ''))
                    updateTask.mutate({ description: value || null });
                }}
                className={`${textareaClasses} min-h-20`}
              />
            </div>

            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4">
              <Label>Subtasks{task.subtasks.length ? ` (${task.subtasks.length})` : ''}</Label>

              {task.subtasks.length > 0 ? (
                <ul className="space-y-1.5">
                  {task.subtasks.map((subtask) => (
                    <li key={subtask.id}>
                      <button
                        type="button"
                        onClick={() => openTask(subtask.id)}
                        className="flex w-full items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-left text-sm transition-colors hover:surface-muted"
                      >
                        <span className="text-[11px] font-medium tabular text-muted">
                          {subtask.key}
                        </span>
                        <span className="min-w-0 flex-1 truncate">{subtask.title}</span>
                        <PriorityBadge priority={subtask.priority} />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {!canEdit ? null : addingSubtask ? (
                <input
                  autoFocus
                  value={subtaskTitle}
                  placeholder="Subtask title"
                  aria-label="Subtask title"
                  onChange={(e) => setSubtaskTitle(e.target.value)}
                  onBlur={submitSubtask}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitSubtask();
                    if (e.key === 'Escape') {
                      setSubtaskTitle('');
                      setAddingSubtask(false);
                    }
                  }}
                  className={`${inputClasses} h-9 text-sm`}
                />
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => setAddingSubtask(true)}
                >
                  <Plus aria-hidden />
                  Add subtask
                </Button>
              )}
            </div>

            {/*
              Comments and history used to be interleaved in one list, so a
              conversation was broken up by "moved this to In progress" lines.
              Separating them lets each be read for what it is.
            */}
            <div className="border-t border-[var(--border-subtle)] pt-4">
              <Tabs defaultValue="comments">
                <TabsList>
                  <TabsTrigger value="comments">
                    Comments{comments.length ? ` (${comments.length})` : ''}
                  </TabsTrigger>
                  <TabsTrigger value="activity">
                    History{activities.length ? ` (${activities.length})` : ''}
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="comments" className="space-y-3 pt-3">
                  {comments.length ? (
                    <ul className="space-y-3">
                      {comments.map((comment) => (
                        <li key={comment.id} className="flex gap-2.5">
                          <Avatar
                            name={comment.author.name}
                            src={comment.author.avatarUrl}
                            seed={comment.author.id}
                            className="size-7"
                          />
                          <div className="min-w-0 flex-1 rounded-[var(--radius-control)] surface-muted px-3 py-2">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium">{comment.author.name}</span>
                              <span
                                className="text-[11px] text-muted"
                                title={new Date(comment.createdAt).toLocaleString()}
                              >
                                {relativeTime(comment.createdAt)}
                              </span>
                            </div>
                            <p className="mt-0.5 whitespace-pre-wrap text-sm">{comment.body}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">No comments yet.</p>
                  )}

                  {canEdit ? (
                    <div className="space-y-1.5">
                      {/*
                      A single-line <input> submitting on bare Enter made a
                      multi-paragraph comment impossible to write. Enter still
                      sends — that is the fast path — but Shift+Enter now does
                      what it does everywhere else.
                    */}
                      <textarea
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            submitComment();
                          }
                        }}
                        rows={2}
                        placeholder="Write a comment…"
                        aria-label="Write a comment"
                        className={`${textareaClasses} min-h-16`}
                      />
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[11px] text-muted">
                          <Kbd>↵</Kbd> to send · <Kbd>Shift</Kbd>
                          <Kbd>↵</Kbd> for a new line
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          loading={addComment.isPending}
                          disabled={!commentBody.trim()}
                          onClick={submitComment}
                        >
                          Post
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </TabsContent>

                <TabsContent value="activity" className="pt-3">
                  {activities.length ? (
                    <ul className="space-y-1">
                      {activities.map((activity) => (
                        <ActivityItem key={activity.id} activity={activity} />
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted">Nothing has happened to this task yet.</p>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

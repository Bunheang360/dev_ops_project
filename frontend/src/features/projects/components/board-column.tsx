import { useState } from 'react';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CheckCircle2, GripVertical, MoreHorizontal, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import type { Column, Task } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { inputClasses } from '@/components/ui/field';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@/components/ui/menu';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useCreateTask, useDeleteColumn, useUpdateColumn } from '../hooks/use-board';
import { TaskCard } from './task-card';

export function BoardColumn({
  orgSlug,
  projectId,
  column,
  tasks,
  totalTasks,
  canEdit,
  filtering = false,
}: {
  orgSlug: string;
  projectId: string;
  column: Column;
  /** Already filtered by the board toolbar. */
  tasks: Task[];
  /** Unfiltered size, so the count can read "3 of 12" while a filter is on. */
  totalTasks: number;
  canEdit: boolean;
  filtering?: boolean;
}) {
  // One sortable serves both roles: the column is draggable by its grip, and is
  // itself the drop target for tasks. `data.type` is what the page's drag
  // handler reads to tell a column drag from a task drag.
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: column.id, data: { type: 'column' } });

  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(column.name);
  const [addingTask, setAddingTask] = useState(false);
  const [title, setTitle] = useState('');
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const updateColumn = useUpdateColumn(orgSlug, projectId);
  const deleteColumn = useDeleteColumn(orgSlug, projectId);
  const createTask = useCreateTask(orgSlug, projectId);

  function submitRename() {
    const trimmed = name.trim();
    setRenaming(false);
    if (!trimmed || trimmed === column.name) {
      setName(column.name);
      return;
    }
    updateColumn.mutate({ columnId: column.id, name: trimmed });
  }

  function submitDelete() {
    deleteColumn.mutate(column.id, {
      onSuccess: () => setConfirmingDelete(false),
      onError: (error) => {
        setConfirmingDelete(false);
        toast.error(
          error instanceof ApiError && error.code === 'COLUMN_NOT_EMPTY'
            ? error.message
            : 'Could not delete that column.',
        );
      },
    });
  }

  function submitNewTask() {
    const trimmed = title.trim();
    if (!trimmed) {
      setAddingTask(false);
      return;
    }
    // Clear synchronously, not in onSuccess: the mutation is async, and leaving
    // the just-submitted title in a controlled input that's about to be clicked
    // again (rapid multi-add) puts the cursor inside stale text — the next
    // keystrokes splice into it instead of starting a fresh task.
    setTitle('');
    createTask.mutate(
      { title: trimmed, columnId: column.id, priority: 'MEDIUM', assigneeIds: [], labelIds: [] },
      { onError: () => toast.error('Could not create that task.') },
    );
  }

  return (
    <section
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      aria-label={column.name}
      className={cn(
        // A divider well: board stock with a ruled head, leaves stacked inside.
        'flex w-72 shrink-0 flex-col rounded-[var(--radius-card)] border border-[var(--border-subtle)] surface-board',
        isDragging && 'opacity-50',
        isOver && 'border-[var(--border-strong)] ring-1 ring-[var(--ink)]',
      )}
    >
      <div
        className={cn(
          'flex items-center gap-1.5 rounded-t-[var(--radius-card)] border-b border-[var(--border-strong)] px-3 py-2.5',
          column.isTerminal ? 'bg-[var(--tone-success-bg)]' : 'bg-[var(--board-section)]',
        )}
      >
        {canEdit ? (
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Reorder ${column.name} column`}
            className="flex size-5 shrink-0 cursor-grab items-center justify-center rounded-[3px] text-[color:var(--text-muted)] hover:text-[color:var(--text-strong)] active:cursor-grabbing"
          >
            <GripVertical className="size-3.5" aria-hidden />
          </button>
        ) : null}

        {renaming ? (
          <input
            autoFocus
            value={name}
            aria-label="Column name"
            onChange={(e) => setName(e.target.value)}
            onBlur={submitRename}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitRename();
              if (e.key === 'Escape') {
                setName(column.name);
                setRenaming(false);
              }
            }}
            className={`${inputClasses} h-8 py-1 text-sm font-semibold`}
          />
        ) : (
          <button
            type="button"
            onClick={() => canEdit && setRenaming(true)}
            disabled={!canEdit}
            className="type-caps min-w-0 flex-1 truncate text-left text-[13px] disabled:cursor-default"
          >
            {column.name}
          </button>
        )}

        {/* The flag changes what every chart in the product reports, so it has to
            be visible from the board itself, not only from inside the menu. */}
        {column.isTerminal ? (
          <span
            className="type-caps flex shrink-0 items-center gap-1 text-[11.5px] text-[color:var(--tone-success-text)]"
            title="Tasks here count as finished"
          >
            <CheckCircle2 className="size-3.5" aria-hidden />
            Done
          </span>
        ) : null}

        <span className="type-data rounded-[2px] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-1.5 text-[11px] text-[color:var(--text-body)]">
          {filtering ? `${tasks.length}/${totalTasks}` : totalTasks}
        </span>

        {canEdit ? (
          <Menu>
            <MenuTrigger
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-transparent text-[color:var(--text-body)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-raised)]"
              aria-label={`Manage ${column.name}`}
            >
              <MoreHorizontal className="size-4" />
            </MenuTrigger>
            <MenuContent className="w-60">
              {/*
                The one setting that turns a board into a report. Phrased as what
                it means rather than what it is called internally — "terminal
                column" is a data-model word, "work here is finished" is not.
              */}
              <MenuCheckboxItem
                checked={column.isTerminal}
                onCheckedChange={(checked) =>
                  updateColumn.mutate({ columnId: column.id, isTerminal: checked })
                }
              >
                Work here is finished
              </MenuCheckboxItem>
              <MenuSeparator />
              <MenuItem tone="danger" onSelect={() => setConfirmingDelete(true)}>
                <Trash2 className="size-4" aria-hidden />
                Delete column
              </MenuItem>
            </MenuContent>
          </Menu>
        ) : null}
      </div>

      <div
        className={cn(
          'flex-1 space-y-2 overflow-y-auto rounded-b-[var(--radius-card)] p-2',
          isOver && 'bg-brand-50 dark:bg-brand-400/10',
        )}
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard key={task.id} task={task} canEdit={canEdit} />
          ))}
        </SortableContext>

        {tasks.length === 0 ? (
          <p className="rounded-[var(--radius-control)] border border-dashed border-[var(--border-subtle)] px-3 py-4 text-center text-[12.5px] text-body">
            {filtering && totalTasks > 0 ? 'Nothing matches the filter' : 'No tasks yet'}
          </p>
        ) : null}

        {canEdit ? (
          addingTask ? (
            <input
              autoFocus
              value={title}
              placeholder="Task title"
              aria-label={`New task in ${column.name}`}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={submitNewTask}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitNewTask();
                if (e.key === 'Escape') {
                  setTitle('');
                  setAddingTask(false);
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
              onClick={() => setAddingTask(true)}
            >
              <Plus aria-hidden />
              Add task
            </Button>
          )
        ) : null}
      </div>

      {/*
        Column deletion is refused server-side while tasks remain, so the only
        way to reach it is on an empty column — but it is still the one board
        action with no undo, which is what earns a confirmation here.
      */}
      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title={`Delete "${column.name}"?`}
        description="This cannot be undone. Columns holding tasks cannot be deleted — move or delete those first."
        confirmLabel="Delete column"
        loading={deleteColumn.isPending}
        onConfirm={submitDelete}
      />
    </section>
  );
}

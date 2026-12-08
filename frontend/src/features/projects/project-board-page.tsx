import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  closestCorners,
  pointerWithin,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { Columns3, Plus, UserPlus, WifiOff } from 'lucide-react';
import { hasRole } from '@worksync/shared';
import { QueryError } from '@/components/query-error';
import { Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';
import { inputClasses } from '@/components/ui/field';
import { useAuth } from '@/stores/auth';
import { InviteDialog } from '@/features/members/invite-dialog';
import { useBoard, useCreateColumn, useMoveColumn, useMoveTask } from './hooks/use-board';
import { filterTasks, useBoardFilters } from './hooks/use-board-filters';
import { useRealtimeBoard } from './hooks/use-realtime-board';
import { useSocketStatus } from './hooks/use-socket-status';
import { BoardColumn } from './components/board-column';
import { BoardToolbar } from './components/board-toolbar';
import { PresenceBar } from './components/presence-bar';
import { TaskCard } from './components/task-card';
import { TaskDetailDrawer } from './components/task-detail-drawer';
import type { Task } from '@/lib/types';

export function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { organizations, activeOrgSlug } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];
  const canEdit = org ? hasRole(org.role, 'MEMBER') : false;
  const canInvite = org ? hasRole(org.role, 'ADMIN') : false;
  const [inviteOpen, setInviteOpen] = useState(false);

  const {
    data: board,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useBoard(org?.slug, projectId);
  const moveTask = useMoveTask(org?.slug, projectId);
  const moveColumn = useMoveColumn(org?.slug, projectId);
  const createColumn = useCreateColumn(org?.slug, projectId);
  useRealtimeBoard(org?.slug, projectId);
  const socketStatus = useSocketStatus();

  const { filters, setFilter, clear, isActive } = useBoardFilters();

  const [addingColumn, setAddingColumn] = useState(false);
  const [columnName, setColumnName] = useState('');
  const [dragging, setDragging] = useState<{ type: 'task' | 'column'; id: string } | null>(null);
  // Narrated to assistive tech; dnd-kit's own announcements only cover the drag
  // itself, not the realtime changes other people make to the same board.
  const [announcement, setAnnouncement] = useState('');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Without this, drag was pointer-only: reachable by nobody using a keyboard.
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const sortedColumns = useMemo(
    () => (board ? board.columns.slice().sort((a, b) => a.position - b.position) : []),
    [board],
  );
  const visibleTasks = useMemo(
    () => (board ? filterTasks(board.tasks, filters) : []),
    [board, filters],
  );

  function handleDragStart(event: DragStartEvent) {
    const type = event.active.data.current?.type === 'column' ? 'column' : 'task';
    setDragging({ type, id: event.active.id as string });
  }

  function handleDragEnd(event: DragEndEvent) {
    setDragging(null);

    const { active, over } = event;
    if (!over || !board || active.id === over.id) return;

    if (active.data.current?.type === 'column') {
      moveColumnTo(active.id as string, over.id as string);
      return;
    }

    moveTaskTo(active.id as string, over.id as string);
  }

  function moveColumnTo(columnId: string, overId: string) {
    // A column can be dropped onto another column or onto a task inside one;
    // either way the target is the column that now owns that position.
    const overColumnId = sortedColumns.some((c) => c.id === overId)
      ? overId
      : board?.tasks.find((t) => t.id === overId)?.columnId;
    if (!overColumnId || overColumnId === columnId) return;

    const others = sortedColumns.filter((c) => c.id !== columnId);
    const targetIndex = others.findIndex((c) => c.id === overColumnId);
    if (targetIndex === -1) return;

    const from = sortedColumns.findIndex((c) => c.id === columnId);
    const to = sortedColumns.findIndex((c) => c.id === overColumnId);

    // Dragging rightwards lands *after* the column under the pointer; leftwards
    // lands before it. Without this the column always inserts on one side and
    // rightward drags appear to do nothing.
    const beforeColumnId =
      from < to ? others[targetIndex].id : (others[targetIndex - 1]?.id ?? null);
    const afterColumnId =
      from < to ? (others[targetIndex + 1]?.id ?? null) : others[targetIndex].id;

    moveColumn.mutate({ columnId, beforeColumnId, afterColumnId });
  }

  function moveTaskTo(taskId: string, overId: string) {
    if (!board) return;

    const draggedTask = board.tasks.find((t) => t.id === taskId);
    if (!draggedTask) return;

    const overIsColumn = board.columns.some((c) => c.id === overId);
    const targetColumnId = overIsColumn
      ? overId
      : (board.tasks.find((t) => t.id === overId)?.columnId ?? draggedTask.columnId);

    // Positions are computed against the *visible* order, so dropping between
    // two filtered-in cards puts the task where the user actually saw the gap.
    const columnTasks = visibleTasks
      .filter((t) => t.columnId === targetColumnId && t.id !== taskId)
      .sort((a, b) => a.position - b.position);

    let beforeTaskId: string | null = null;
    let afterTaskId: string | null = null;

    if (overIsColumn) {
      beforeTaskId = columnTasks.at(-1)?.id ?? null;
    } else {
      const overIndex = columnTasks.findIndex((t) => t.id === overId);
      const originalTasks = visibleTasks
        .filter((t) => t.columnId === targetColumnId)
        .sort((a, b) => a.position - b.position);
      const fromIndex = originalTasks.findIndex((t) => t.id === taskId);
      const originalOverIndex = originalTasks.findIndex((t) => t.id === overId);
      const movingDown =
        targetColumnId === draggedTask.columnId &&
        fromIndex !== -1 &&
        fromIndex < originalOverIndex;

      if (movingDown) {
        beforeTaskId = columnTasks[overIndex]?.id ?? null;
        afterTaskId = columnTasks[overIndex + 1]?.id ?? null;
      } else {
        afterTaskId = columnTasks[overIndex]?.id ?? null;
        beforeTaskId = overIndex > 0 ? columnTasks[overIndex - 1].id : null;
      }
    }

    if (
      targetColumnId === draggedTask.columnId &&
      beforeTaskId === null &&
      afterTaskId === null &&
      columnTasks.length === 0
    ) {
      return; // only item in its column, dropped back in place
    }

    const columnName = board.columns.find((c) => c.id === targetColumnId)?.name;
    setAnnouncement(`${draggedTask.key} moved to ${columnName ?? 'another column'}`);

    moveTask.mutate({ taskId, columnId: targetColumnId, beforeTaskId, afterTaskId });
  }

  function submitNewColumn() {
    const trimmed = columnName.trim();
    setAddingColumn(false);
    if (!trimmed) return;
    createColumn.mutate({ name: trimmed }, { onSuccess: () => setColumnName('') });
  }

  if (!org || !projectId) return null;

  if (isError) {
    return (
      <Card className="mx-auto max-w-lg">
        <QueryError
          error={error}
          onRetry={() => void refetch()}
          retrying={isRefetching}
          title="Couldn't load this board"
        />
      </Card>
    );
  }

  if (isLoading || !board) {
    return (
      <div className="flex gap-4">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-96 w-72 shrink-0" />
        ))}
      </div>
    );
  }

  const draggedTask =
    dragging?.type === 'task' ? board.tasks.find((t) => t.id === dragging.id) : undefined;
  const draggedColumn =
    dragging?.type === 'column' ? sortedColumns.find((c) => c.id === dragging.id) : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="mb-3 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="type-data shrink-0 rounded-[2px] border border-[var(--border-strong)] bg-tab-orange px-1.5 py-px text-[12px] font-semibold text-[oklch(0.18_0.01_80)]">
              {board.project.key}
            </span>
            <h1 className="type-display truncate text-[34px] sm:text-[42px]">
              {board.project.name}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            {socketStatus === 'reconnecting' ? (
              <span
                className="flex items-center gap-1.5 text-xs text-[color:var(--tone-warning-text)]"
                role="status"
              >
                <WifiOff className="size-3.5" aria-hidden />
                Reconnecting — this board may be out of date
              </span>
            ) : null}
            <PresenceBar />
            {canInvite ? (
              <Button variant="secondary" size="sm" onClick={() => setInviteOpen(true)}>
                <UserPlus aria-hidden />
                Invite
              </Button>
            ) : null}
          </div>
        </div>

        <BoardToolbar
          orgSlug={org.slug}
          projectId={projectId}
          filters={filters}
          setFilter={setFilter}
          clear={clear}
          isActive={isActive}
          matchCount={visibleTasks.length}
          totalCount={board.tasks.length}
        />
      </header>

      {/* Realtime and drag results are announced here rather than left silent. */}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {sortedColumns.length === 0 ? (
        <Card>
          <EmptyState
            icon={Columns3}
            title="This board has no columns yet"
            description="Columns are the stages work moves through — To do, In progress, Done. Add the first one to start tracking tasks."
            action={
              canEdit ? (
                <Button onClick={() => setAddingColumn(true)}>
                  <Plus aria-hidden />
                  Add column
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : null}

      <DndContext
        sensors={sensors}
        collisionDetection={boardCollision}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="flex flex-1 gap-3 overflow-x-auto pb-4">
          <SortableContext
            items={sortedColumns.map((c) => c.id)}
            strategy={horizontalListSortingStrategy}
          >
            {sortedColumns.map((column) => (
              <BoardColumn
                key={column.id}
                orgSlug={org.slug}
                projectId={projectId}
                column={column}
                canEdit={canEdit}
                filtering={isActive}
                tasks={sortByPosition(visibleTasks.filter((t) => t.columnId === column.id))}
                totalTasks={board.tasks.filter((t) => t.columnId === column.id).length}
              />
            ))}
          </SortableContext>

          {canEdit && sortedColumns.length > 0 ? (
            <div className="w-72 shrink-0">
              {addingColumn ? (
                <input
                  autoFocus
                  value={columnName}
                  placeholder="Column name"
                  aria-label="New column name"
                  onChange={(e) => setColumnName(e.target.value)}
                  onBlur={submitNewColumn}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') submitNewColumn();
                    if (e.key === 'Escape') {
                      setColumnName('');
                      setAddingColumn(false);
                    }
                  }}
                  className={`${inputClasses} h-9 text-sm`}
                />
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setAddingColumn(true)}>
                  <Plus aria-hidden />
                  Add column
                </Button>
              )}
            </div>
          ) : null}
        </div>

        {/*
          The dragged item used to just fade in place, with nothing following the
          pointer — so a cross-column drag gave no feedback about where it would
          land until it was already dropped.
        */}
        <DragOverlay dropAnimation={null}>
          {draggedTask ? <TaskCard task={draggedTask} isOverlay canEdit={canEdit} /> : null}
          {draggedColumn ? (
            <div className="w-72 rounded-[var(--radius-card)] surface-muted px-3 py-2.5 shadow-[var(--shadow-lift)]">
              <span className="text-sm font-semibold">{draggedColumn.name}</span>
            </div>
          ) : null}
        </DragOverlay>
      </DndContext>

      <TaskDetailDrawer
        orgSlug={org.slug}
        projectId={projectId}
        tasks={visibleTasks}
        canEdit={canEdit}
      />

      {canInvite ? (
        <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} orgSlug={org.slug} />
      ) : null}
    </div>
  );
}

/**
 * Which droppable a drag is over.
 *
 * Plain closestCenter compared the dragged card's centre with every column's
 * centre — and an empty column is a tall box whose centre sits far below the
 * pointer. A card held over the top of an empty "Done" was therefore nearer
 * to a card in the column it came from, and dropped back there: tasks looked
 * stuck in whichever column they had reached.
 *
 * So: columns only ever collide with columns. A task goes to the column under
 * the pointer, then to the nearest card inside that column, or to the column
 * itself when it is empty. Keyboard drags have no pointer and fall back to
 * closestCorners, which the sortable keyboard coordinates are built for.
 */
const boardCollision: CollisionDetection = (args) => {
  const columns = args.droppableContainers.filter((c) => c.data.current?.type === 'column');

  if (args.active.data.current?.type === 'column') {
    return closestCenter({ ...args, droppableContainers: columns });
  }

  const columnUnderPointer = pointerWithin({ ...args, droppableContainers: columns })[0];
  if (!columnUnderPointer) return closestCorners(args);

  const cardsInColumn = args.droppableContainers.filter(
    (c) =>
      c.data.current?.type === 'task' &&
      c.data.current.columnId === columnUnderPointer.id &&
      c.id !== args.active.id,
  );
  if (cardsInColumn.length === 0) return [columnUnderPointer];

  return closestCenter({ ...args, droppableContainers: cardsInColumn });
};

function sortByPosition(tasks: Task[]): Task[] {
  return tasks.slice().sort((a, b) => a.position - b.position);
}

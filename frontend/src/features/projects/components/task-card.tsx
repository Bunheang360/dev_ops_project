import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Layers, MessageSquare } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import type { Task } from '@/lib/types';
import { Avatar } from '@/components/ui/primitives';
import { cn } from '@/lib/cn';
import { formatDueDate } from '@/lib/format';
import { LabelBadge } from './label-badge';
import { PriorityBadge } from './priority-badge';

/**
 * A board card.
 *
 * Drag and activation are on separate elements. They used to share one: the
 * card carried both the dnd-kit listeners and the click handler, and was a
 * `<div role="button" tabIndex={0}>` with no key handler at all — so it
 * advertised itself to assistive tech as a button and then ignored Enter and
 * Space. The card is now a real `<button>`, and dragging is a dedicated grip.
 */
export function TaskCard({
  task,
  isOverlay = false,
  canEdit = true,
}: {
  task: Task;
  isOverlay?: boolean;
  canEdit?: boolean;
}) {
  const [, setSearchParams] = useSearchParams();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: { type: 'task', columnId: task.columnId },
  });

  const commentCount = task._count?.comments ?? task.comments?.length ?? 0;
  const subtaskCount = task._count?.subtasks ?? task.subtasks?.length ?? 0;
  const due = task.dueDate ? formatDueDate(task.dueDate) : null;

  function open() {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('task', task.id);
      return next;
    });
  }

  return (
    <div
      ref={isOverlay ? undefined : setNodeRef}
      style={isOverlay ? undefined : { transform: CSS.Transform.toString(transform), transition }}
      data-task-card={task.id}
      className={cn(
        // A leaf: white stock, one hairline, a short shadow; the rule darkens
        // to ink on hover so the card reads as picked out of the stack.
        'leaf group relative hover:border-[var(--border-strong)]',
        // The original stays in place at reduced opacity as a drop hint while
        // the DragOverlay copy follows the pointer.
        isDragging && !isOverlay && 'opacity-40',
        isOverlay && 'rotate-1 border-[var(--border-strong)] shadow-[var(--shadow-lift)]',
      )}
    >
      <button
        type="button"
        onClick={open}
        className="w-full space-y-2 rounded-[var(--radius-control)] p-3 pr-8 text-left"
      >
        <div className="flex items-start justify-between gap-2">
          <span className="type-data text-[11.5px] font-medium text-[color:var(--text-body)]">
            {task.key}
          </span>
          <PriorityBadge priority={task.priority} />
        </div>

        <p className="text-[14px] font-semibold leading-snug">{task.title}</p>

        {task.labels.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {task.labels.slice(0, 3).map(({ label }) => (
              <LabelBadge key={label.id} label={label} />
            ))}
          </div>
        ) : null}

        <div className="flex items-center justify-between pt-1">
          <div className="flex -space-x-1.5">
            {task.assignees.slice(0, 3).map(({ member }) => (
              <Avatar
                key={member.id}
                name={member.user.name}
                src={member.user.avatarUrl}
                seed={member.user.id}
                className="size-6 ring-2 ring-[var(--surface-raised)]"
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {due ? (
              <span
                className={cn(
                  'type-data text-[11px]',
                  due.tone === 'overdue' &&
                    'font-bold text-[color:var(--text-strong)] underline decoration-2 underline-offset-2',
                  due.tone === 'soon' && 'text-[color:var(--tone-warning-text)]',
                  due.tone === 'normal' && 'text-muted',
                )}
              >
                {due.label}
              </span>
            ) : null}

            {/* Count only — there's no "done column" concept yet, so a completion
                fraction would be a guess. Revisit if a column-is-terminal flag
                ever exists. */}
            {subtaskCount > 0 ? (
              <span className="type-data flex items-center gap-1 text-[11px] text-[color:var(--text-muted)]">
                <Layers className="size-3" aria-hidden />
                {subtaskCount}
              </span>
            ) : null}

            {commentCount > 0 ? (
              <span className="type-data flex items-center gap-1 text-[11px] text-[color:var(--text-muted)]">
                <MessageSquare className="size-3" aria-hidden />
                {commentCount}
              </span>
            ) : null}
          </div>
        </div>
      </button>

      {isOverlay || !canEdit ? null : (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          // Named for the task, because a board full of "Drag handle" buttons
          // tells a screen-reader user nothing about which one they are on.
          aria-label={`Reorder ${task.key}: ${task.title}`}
          className="absolute right-1 top-1 flex size-6 cursor-grab items-center justify-center rounded-[3px] text-[color:var(--text-muted)] opacity-0 hover:bg-[var(--surface-muted)] hover:text-[color:var(--text-strong)] focus-visible:opacity-100 group-hover:opacity-100 active:cursor-grabbing"
        >
          <GripVertical className="size-3.5" aria-hidden />
        </button>
      )}
    </div>
  );
}

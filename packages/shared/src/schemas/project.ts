import { z } from 'zod';

export const TASK_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'] as const;
export const PROJECT_STATUSES = ['PLANNING', 'ACTIVE', 'ON_HOLD', 'COMPLETED', 'ARCHIVED'] as const;

export const createProjectSchema = z.object({
  name: z.string().trim().min(2, 'Name your project').max(80),
  /** Short uppercase prefix used in task keys, e.g. WS-102. */
  key: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(6)
    .regex(/^[A-Z][A-Z0-9]*$/, 'Use 2-6 letters or digits, starting with a letter'),
  description: z.string().trim().max(2000).optional(),
  status: z.enum(PROJECT_STATUSES).default('PLANNING'),
  startDate: z.coerce.date().optional(),
  dueDate: z.coerce.date().optional(),
});

export const updateProjectSchema = createProjectSchema
  .partial()
  .omit({ key: true, description: true, startDate: true, dueDate: true })
  .extend({
    description: z.string().trim().max(2000).nullable().optional(),
    startDate: z.coerce.date().nullable().optional(),
    dueDate: z.coerce.date().nullable().optional(),
  });

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Give the task a title').max(200),
  description: z.string().max(20000).optional(),
  columnId: z.string().uuid(),
  priority: z.enum(TASK_PRIORITIES).default('MEDIUM'),
  assigneeIds: z.array(z.string().uuid()).max(20).default([]),
  labelIds: z.array(z.string().uuid()).max(20).default([]),
  dueDate: z.coerce.date().optional(),
  estimateHours: z.number().min(0).max(1000).optional(),
  parentTaskId: z.string().uuid().optional(),
});

export const updateTaskSchema = createTaskSchema
  .partial()
  .omit({
    columnId: true,
    description: true,
    dueDate: true,
    estimateHours: true,
    parentTaskId: true,
  })
  .extend({
    description: z.string().max(20000).nullable().optional(),
    dueDate: z.coerce.date().nullable().optional(),
    estimateHours: z.number().min(0).max(1000).nullable().optional(),
    parentTaskId: z.string().uuid().nullable().optional(),
  });

/**
 * Move payload for drag-and-drop. The client sends the neighbours it dropped
 * between; the server derives the fractional index. Sending a computed position
 * from the client would let two concurrent drags collide.
 */
export const moveTaskSchema = z.object({
  columnId: z.string().uuid(),
  beforeTaskId: z.string().uuid().nullable(),
  afterTaskId: z.string().uuid().nullable(),
});

export const createColumnSchema = z.object({
  name: z.string().trim().min(1, 'Name this column').max(60),
  /**
   * Marks the column as meaning "finished". Optional rather than `.default(false)`
   * because zod's default lands in the *output* type, which would force every
   * caller — including the "add column" form, which has no such control — to
   * send a field it does not care about. The service applies the false.
   *
   * Absent means absent: a board that declares nothing terminal simply reports
   * no completion, which is honest. Guessing (say, the rightmost column) would
   * mislabel every board ending in "Archived" or "Won't do".
   */
  isTerminal: z.boolean().optional(),
});

export const updateColumnSchema = createColumnSchema.partial();

/** Mirrors moveTaskSchema, but reordering columns instead of tasks within one. */
export const moveColumnSchema = z.object({
  beforeColumnId: z.string().uuid().nullable(),
  afterColumnId: z.string().uuid().nullable(),
});

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;
export type CreateColumnInput = z.infer<typeof createColumnSchema>;
export type UpdateColumnInput = z.infer<typeof updateColumnSchema>;
export type MoveColumnInput = z.infer<typeof moveColumnSchema>;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

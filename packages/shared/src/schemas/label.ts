import { z } from 'zod';

export const LABEL_COLORS = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
  'pink',
  'gray',
] as const;

export const createLabelSchema = z.object({
  name: z.string().trim().min(2, 'Name this label').max(30),
  color: z.enum(LABEL_COLORS).default('gray'),
});

export const updateLabelSchema = createLabelSchema.partial();

export type LabelColor = (typeof LABEL_COLORS)[number];
export type CreateLabelInput = z.infer<typeof createLabelSchema>;
export type UpdateLabelInput = z.infer<typeof updateLabelSchema>;

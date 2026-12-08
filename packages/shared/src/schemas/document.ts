import { z } from 'zod';

export const DOCUMENT_BLOCK_TYPES = ['HEADING', 'PARAGRAPH', 'BULLET'] as const;

export const createBlockSchema = z.object({
  type: z.enum(DOCUMENT_BLOCK_TYPES).default('PARAGRAPH'),
  content: z.string().max(10000).default(''),
});

export const updateBlockSchema = createBlockSchema.partial();

export const updateDocumentSchema = z.object({
  title: z.string().trim().min(1, 'Give this document a title').max(120),
});

export type DocumentBlockType = (typeof DOCUMENT_BLOCK_TYPES)[number];
export type CreateBlockInput = z.infer<typeof createBlockSchema>;
export type UpdateBlockInput = z.infer<typeof updateBlockSchema>;
export type UpdateDocumentInput = z.infer<typeof updateDocumentSchema>;

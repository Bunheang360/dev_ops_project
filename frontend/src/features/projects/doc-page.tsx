import { useParams } from 'react-router-dom';
import { Heading1, List, Trash2, Type } from 'lucide-react';
import { toast } from 'sonner';
import { hasRole, type DocumentBlockType } from '@worksync/shared';
import { Card, Skeleton } from '@/components/ui/primitives';
import { QueryError } from '@/components/query-error';
import { Button } from '@/components/ui/button';
import { SaveStatus } from '@/components/ui/save-status';
import { inputClasses } from '@/components/ui/field';
import { cn } from '@/lib/cn';
import { useAuth } from '@/stores/auth';
import {
  useCreateBlock,
  useDeleteBlock,
  useDocument,
  useUpdateBlock,
  useUpdateDocument,
} from './hooks/use-document';

const BLOCK_STYLES: Record<DocumentBlockType, string> = {
  // Docs are for reading: heads in condensed caps, prose set in Garamond.
  HEADING: 'type-caps pt-3 text-[16px]',
  PARAGRAPH: 'type-read',
  BULLET: 'type-read',
};

/**
 * One document per project, plain blocks, no inline marks, append-only order
 * (delete + re-add covers reordering for v1), no live cursors — explicit
 * Phase 7 scope cuts, see plan.
 */
export function DocPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const { organizations, activeOrgSlug } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];
  const canEdit = org ? hasRole(org.role, 'MEMBER') : false;

  const {
    data: doc,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useDocument(org?.slug, projectId);
  const updateDocument = useUpdateDocument(org?.slug, projectId);
  const createBlock = useCreateBlock(org?.slug, projectId);
  const updateBlock = useUpdateBlock(org?.slug, projectId);
  const deleteBlock = useDeleteBlock(org?.slug, projectId);

  // One indicator for the document as a whole rather than one per block: edits
  // here are sequential (you leave a field to save it), so a single line is
  // accurate and far less noisy than a badge beside every textarea.
  const saving = updateDocument.isPending || updateBlock.isPending || createBlock.isPending;
  const saveFailed = updateDocument.isError || updateBlock.isError || createBlock.isError;

  if (!org || !projectId) return null;

  if (isError) {
    return (
      <Card className="mx-auto max-w-lg">
        <QueryError
          error={error}
          onRetry={() => void refetch()}
          retrying={isRefetching}
          title="Couldn't load this document"
        />
      </Card>
    );
  }

  if (isLoading || !doc) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-3">
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  return (
    <div className="leaf mx-auto w-full max-w-3xl space-y-4 px-6 py-7 sm:px-10">
      <div className="flex items-start gap-3 border-b border-[var(--border-strong)] pb-4">
        <textarea
          defaultValue={doc.title}
          aria-label="Document title"
          onBlur={(e) => {
            const value = e.target.value.trim();
            if (value && value !== doc.title) updateDocument.mutate({ title: value });
          }}
          rows={1}
          disabled={!canEdit}
          className={`${inputClasses} type-display resize-none border-none bg-transparent px-0 text-[40px] focus:bg-transparent focus:shadow-none sm:text-[48px]`}
        />
        {canEdit ? (
          <SaveStatus pending={saving} error={saveFailed} className="mt-3 shrink-0" />
        ) : null}
      </div>

      <div className="space-y-1">
        {doc.blocks.map((block) => (
          <div key={block.id} className="group flex items-start gap-2">
            {block.type === 'BULLET' ? (
              <span className="mt-[1.3rem] size-1.5 shrink-0 bg-[var(--ink)]" aria-hidden />
            ) : null}
            <textarea
              defaultValue={block.content}
              aria-label={`${block.type.toLowerCase()} block`}
              placeholder={block.type === 'HEADING' ? 'Heading' : 'Write something…'}
              disabled={!canEdit}
              onBlur={(e) => {
                const value = e.target.value;
                if (value !== block.content)
                  updateBlock.mutate({ blockId: block.id, content: value });
              }}
              rows={block.type === 'HEADING' ? 1 : 2}
              className={cn(
                inputClasses,
                'flex-1 resize-none border-none bg-transparent px-0 focus:bg-brand-50/60 focus:shadow-none dark:focus:bg-transparent',
                BLOCK_STYLES[block.type],
              )}
            />
            {canEdit ? (
              <button
                type="button"
                aria-label="Delete block"
                onClick={(event) => {
                  // Undo rather than a confirmation: a block is a sentence or
                  // two, and stopping to confirm every deletion while writing
                  // would be worse than the occasional mistake.
                  const currentContent =
                    event.currentTarget.parentElement?.querySelector('textarea')?.value ??
                    block.content;
                  const snapshot = { type: block.type, content: currentContent };
                  deleteBlock.mutate(block.id, {
                    onSuccess: () =>
                      toast('Block deleted', {
                        action: {
                          label: 'Undo',
                          // Re-added at the end — ordering is append-only in
                          // this editor, so the block cannot go back in place.
                          onClick: () => createBlock.mutate(snapshot),
                        },
                      }),
                    onError: () => toast.error('Could not delete that block.'),
                  });
                }}
                className="flex size-11 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted opacity-60 transition-colors hover:surface-muted hover:text-vermilion focus-visible:opacity-100 group-hover:opacity-100"
              >
                <Trash2 className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>
        ))}
      </div>

      {canEdit ? (
        <div className="flex gap-2 border-t border-[var(--border-subtle)] pt-3">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => createBlock.mutate({ type: 'PARAGRAPH', content: '' })}
          >
            <Type aria-hidden />
            Text
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => createBlock.mutate({ type: 'HEADING', content: '' })}
          >
            <Heading1 aria-hidden />
            Heading
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => createBlock.mutate({ type: 'BULLET', content: '' })}
          >
            <List aria-hidden />
            Bullet
          </Button>
        </div>
      ) : null}
    </div>
  );
}

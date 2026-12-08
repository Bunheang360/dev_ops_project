import { useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, Plus, Tag, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { LABEL_COLORS, type LabelColor } from '@worksync/shared';
import { Button } from '@/components/ui/button';
import { inputClasses } from '@/components/ui/field';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { useCreateLabel, useDeleteLabel, useLabels } from '../hooks/use-labels';
import { LabelBadge } from './label-badge';

const SWATCH_CLASSES: Record<LabelColor, string> = {
  red: 'bg-rose-500',
  orange: 'bg-orange-500',
  yellow: 'bg-amber-500',
  green: 'bg-emerald-500',
  blue: 'bg-blue-500',
  purple: 'bg-purple-500',
  pink: 'bg-pink-500',
  gray: 'bg-gray-400',
};

export function LabelPicker({
  orgSlug,
  projectId,
  selectedLabelIds,
  onChange,
  disabled = false,
}: {
  orgSlug: string;
  projectId: string;
  selectedLabelIds: string[];
  onChange: (labelIds: string[]) => void;
  disabled?: boolean;
}) {
  const { data: labels } = useLabels(orgSlug, projectId);
  const createLabel = useCreateLabel(orgSlug, projectId);
  const deleteLabel = useDeleteLabel(orgSlug, projectId);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState<LabelColor>('gray');

  function submitDelete(labelId: string) {
    deleteLabel.mutate(labelId, {
      onSuccess: () => onChange(selectedLabelIds.filter((id) => id !== labelId)),
      onError: (error) =>
        toast.error(error instanceof ApiError ? error.message : 'Could not delete that label.'),
    });
  }

  function toggle(labelId: string) {
    onChange(
      selectedLabelIds.includes(labelId)
        ? selectedLabelIds.filter((id) => id !== labelId)
        : [...selectedLabelIds, labelId],
    );
  }

  function submitCreate() {
    const trimmed = name.trim();
    if (!trimmed) {
      setCreating(false);
      return;
    }
    createLabel.mutate(
      { name: trimmed, color },
      {
        onSuccess: (label) => {
          onChange([...selectedLabelIds, label.id]);
          setName('');
          setColor('gray');
          setCreating(false);
        },
      },
    );
  }

  const selected = labels?.filter((l) => selectedLabelIds.includes(l.id)) ?? [];

  return (
    <DropdownMenu.Root
      onOpenChange={(open) => {
        if (!open) setCreating(false);
      }}
    >
      <DropdownMenu.Trigger asChild>
        <Button type="button" variant="secondary" size="sm" disabled={disabled}>
          <Tag aria-hidden />
          {selected.length > 0
            ? `${selected.length} label${selected.length === 1 ? '' : 's'}`
            : 'Labels'}
        </Button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="popover-content z-50 w-64 rounded-[var(--radius-card)] border border-[var(--border-subtle)] surface-raised p-1.5 shadow-[var(--shadow-lift)]"
        >
          {labels?.map((label) => (
            <DropdownMenu.CheckboxItem
              key={label.id}
              checked={selectedLabelIds.includes(label.id)}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => toggle(label.id)}
              className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-sm outline-none transition-colors data-[highlighted]:bg-black/[0.05] dark:data-[highlighted]:bg-white/[0.06]"
            >
              <LabelBadge label={label} />
              <span className="ml-auto flex items-center gap-1.5">
                {selectedLabelIds.includes(label.id) ? (
                  <Check
                    className="size-3.5 shrink-0 text-[color:var(--text-strong)]"
                    aria-hidden
                  />
                ) : null}
                <button
                  type="button"
                  aria-label={`Delete ${label.name} label`}
                  onClick={(event) => {
                    // Keep this from also toggling the checkbox item it sits inside.
                    event.stopPropagation();
                    event.preventDefault();
                    submitDelete(label.id);
                  }}
                  className="flex size-5 shrink-0 items-center justify-center rounded text-muted transition-colors hover:text-rose-600 dark:hover:text-rose-400"
                >
                  <Trash2 className="size-3" aria-hidden />
                </button>
              </span>
            </DropdownMenu.CheckboxItem>
          ))}

          {labels && labels.length > 0 ? (
            <DropdownMenu.Separator className="my-1.5 h-px bg-[var(--border-subtle)]" />
          ) : null}

          {creating ? (
            // Stop propagation so typing doesn't trigger Radix's built-in typeahead search.
            <div className="space-y-2 px-2 py-1.5" onKeyDown={(event) => event.stopPropagation()}>
              <input
                autoFocus
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Label name"
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submitCreate();
                  if (event.key === 'Escape') setCreating(false);
                }}
                className={`${inputClasses} h-8 text-sm`}
              />
              <div className="flex items-center gap-1.5">
                {LABEL_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-label={swatch}
                    aria-pressed={color === swatch}
                    onClick={() => setColor(swatch)}
                    className={cn(
                      'size-5 rounded-full transition-shadow',
                      SWATCH_CLASSES[swatch],
                      color === swatch &&
                        'ring-2 ring-[var(--focus)] ring-offset-1 ring-offset-[var(--surface)]',
                    )}
                  />
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                className="w-full"
                loading={createLabel.isPending}
                onClick={submitCreate}
              >
                Create label
              </Button>
            </div>
          ) : (
            <DropdownMenu.Item
              onSelect={(event) => {
                event.preventDefault();
                setCreating(true);
              }}
              className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] px-2 py-1.5 text-sm outline-none transition-colors data-[highlighted]:bg-black/[0.05] dark:data-[highlighted]:bg-white/[0.06]"
            >
              <Plus className="size-4" aria-hidden />
              New label
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

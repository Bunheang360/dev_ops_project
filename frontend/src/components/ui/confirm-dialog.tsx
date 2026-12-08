import * as React from 'react';
import { Button } from './button';
import { Dialog, DialogClose, DialogContent } from './primitives';

/**
 * Confirmation for a destructive action.
 *
 * Use this only when the action *cannot* be undone. If the change is
 * recoverable — deleting a task, a doc block — prefer an undo toast: it costs
 * the user nothing on the common path, where they meant to do it.
 *
 * The cancel button is focused first so a stray Enter dismisses rather than
 * destroys.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  loading = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  onConfirm: () => void;
}) {
  const cancelRef = React.useRef<HTMLButtonElement>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={title}
        description={description}
        className="max-w-sm"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          cancelRef.current?.focus();
        }}
      >
        <div className="flex justify-end gap-2">
          <DialogClose asChild>
            <Button ref={cancelRef} type="button" variant="secondary" size="sm">
              {cancelLabel}
            </Button>
          </DialogClose>
          <Button type="button" variant="danger" size="sm" loading={loading} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

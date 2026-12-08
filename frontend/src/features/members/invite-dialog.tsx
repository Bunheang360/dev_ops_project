import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Copy } from 'lucide-react';
import { inviteSchema, type InviteInput } from '@worksync/shared';
import { Button } from '@/components/ui/button';
import { Field, Label, inputClasses } from '@/components/ui/field';
import { Dialog, DialogContent } from '@/components/ui/primitives';
import { FormAlert } from '@/features/auth/form-alert';
import { api } from '@/lib/api';
import { applyApiErrors } from '@/lib/form-errors';

interface SentInvitation {
  email: string;
  acceptUrl: string;
}

/**
 * Invite someone to the workspace, then hand over the link.
 *
 * The link is shown as well as emailed because email is optional here: without
 * a mail relay (local dev, a classroom demo) notification-service only logs the
 * message, and an invitation nobody can open is no invitation. Copying the link
 * into a chat works everywhere.
 *
 * Used from the Members page and from a project board's header.
 */
export function InviteDialog({
  open,
  onOpenChange,
  orgSlug,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  orgSlug: string;
}) {
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState('');
  const [sent, setSent] = useState<SentInvitation | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<InviteInput>({
    resolver: zodResolver(inviteSchema),
    mode: 'onTouched',
    defaultValues: { role: 'MEMBER' },
  });

  function clear() {
    reset({ email: '', role: 'MEMBER' });
    setFormError('');
    setSent(null);
  }

  async function onSubmit(values: InviteInput) {
    setFormError('');
    try {
      const invitation = await api.post<SentInvitation>(
        `/organizations/${orgSlug}/invitations`,
        values,
      );
      void queryClient.invalidateQueries({ queryKey: ['invitations', orgSlug] });
      setSent({ email: values.email, acceptUrl: invitation.acceptUrl });
    } catch (error) {
      setFormError(applyApiErrors(error, setError, ['email', 'role']));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) clear();
      }}
    >
      {sent ? (
        <DialogContent
          title="Invitation ready"
          description={`Send this link to ${sent.email}. It works once and expires in 7 days.`}
        >
          <InviteLink url={sent.acceptUrl} />
          <p className="mt-3 text-xs text-muted">
            An email goes out too when the server has a mail relay configured. They join with the
            address you entered.
          </p>
          <div className="flex justify-end gap-2 pt-5">
            <Button type="button" variant="secondary" onClick={clear}>
              Invite someone else
            </Button>
            <Button type="button" onClick={() => onOpenChange(false)}>
              Done
            </Button>
          </div>
        </DialogContent>
      ) : (
        <DialogContent
          title="Invite to workspace"
          description="You will get a link to send them. Workspace members can be added to any project's tasks."
        >
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <FormAlert message={formError} />

            <Field
              label="Email address"
              type="email"
              autoComplete="off"
              autoFocus
              required
              placeholder="teammate@company.com"
              error={errors.email?.message}
              {...register('email')}
            />

            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Role</Label>
              <select id="invite-role" className={inputClasses} {...register('role')}>
                <option value="VIEWER">Viewer — read only</option>
                <option value="MEMBER">Member — can create and edit work</option>
                <option value="ADMIN">Admin — can also manage the workspace</option>
              </select>
              <p className="text-xs text-muted">You can change this at any time.</p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={isSubmitting}>
                {isSubmitting ? 'Creating…' : 'Create invitation'}
              </Button>
            </div>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

function InviteLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be refused (insecure origin, permissions). The
      // field below is selectable, so the link is still reachable by hand.
      setCopied(false);
    }
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor="invite-link">Invitation link</Label>
      <div className="flex gap-2">
        <input
          id="invite-link"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
          className={`${inputClasses} type-data min-w-0 flex-1 text-[12.5px]`}
        />
        <Button type="button" variant="secondary" onClick={() => void copy()}>
          {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p aria-live="polite" className="sr-only">
        {copied ? 'Link copied to clipboard' : ''}
      </p>
    </div>
  );
}

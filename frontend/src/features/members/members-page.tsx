import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MailPlus, MoreHorizontal, Trash2, UserPlus } from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { toast } from 'sonner';
import { hasRole, ROLES, type Role } from '@worksync/shared';
import { Button } from '@/components/ui/button';
import { QueryError } from '@/components/query-error';
import {
  Avatar,
  Badge,
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  EmptyState,
  Skeleton,
} from '@/components/ui/primitives';
import { api, ApiError } from '@/lib/api';
import type { Invitation, Member } from '@/lib/types';
import { useAuth } from '@/stores/auth';
import { InviteDialog } from './invite-dialog';

const ROLE_LABELS: Record<Role, string> = {
  VIEWER: 'Viewer',
  MEMBER: 'Member',
  ADMIN: 'Admin',
  OWNER: 'Owner',
};

const ROLE_HINTS: Record<Role, string> = {
  VIEWER: 'Can read everything, change nothing.',
  MEMBER: 'Can create and edit work.',
  ADMIN: 'Can also invite people and manage the workspace.',
  OWNER: 'Full control, including billing.',
};

export function MembersPage() {
  const { organizations, activeOrgSlug, user } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];
  const canManage = org ? hasRole(org.role, 'ADMIN') : false;

  const [inviteOpen, setInviteOpen] = useState(false);

  const {
    data: members,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery<Member[]>({
    queryKey: ['members', org?.slug],
    queryFn: () => api.get<Member[]>(`/organizations/${org!.slug}/members`),
    enabled: Boolean(org),
  });

  const { data: invitations } = useQuery<Invitation[]>({
    queryKey: ['invitations', org?.slug],
    queryFn: () => api.get<Invitation[]>(`/organizations/${org!.slug}/invitations`),
    // Only admins may list invitations; asking as a member would just 403.
    enabled: Boolean(org) && canManage,
  });

  if (!org) return null;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="type-display text-[44px] sm:text-[56px]">Members</h1>
          {/* No period after the name — plenty of companies end theirs with one
              ("Acme Inc."), and the sentence would read "Acme Inc..". */}
          <p className="type-read mt-3 max-w-[62ch] text-body">
            People with access to {org.name} — roles decide what each of them can do.
          </p>
        </div>

        {canManage ? (
          <Button onClick={() => setInviteOpen(true)}>
            <UserPlus aria-hidden />
            Invite people
          </Button>
        ) : null}
      </header>

      <Card>
        <CardHeader className="flex items-center justify-between">
          <CardTitle>
            Team
            <span className="ml-2 text-sm font-normal text-muted tabular">
              {members?.length ?? org.memberCount}
            </span>
          </CardTitle>
        </CardHeader>

        {isError ? (
          <QueryError error={error} onRetry={() => void refetch()} retrying={isRefetching} />
        ) : isLoading ? (
          <CardBody className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-8 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-40" />
                  <Skeleton className="h-3 w-56" />
                </div>
              </div>
            ))}
          </CardBody>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {members?.map((member) => (
              <MemberRow
                key={member.id}
                member={member}
                orgSlug={org.slug}
                canManage={canManage}
                viewerRole={org.role}
                isSelf={member.user.id === user?.id}
              />
            ))}
          </ul>
        )}
      </Card>

      {canManage ? (
        <Card>
          <CardHeader>
            <CardTitle>Pending invitations</CardTitle>
          </CardHeader>

          {invitations && invitations.length > 0 ? (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {invitations.map((invitation) => (
                <InvitationRow key={invitation.id} invitation={invitation} orgSlug={org.slug} />
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={MailPlus}
              title="No invitations waiting"
              description="Invite a teammate and their invitation will appear here until they accept it."
              action={
                <Button variant="secondary" onClick={() => setInviteOpen(true)}>
                  <UserPlus aria-hidden />
                  Invite people
                </Button>
              }
            />
          )}
        </Card>
      ) : null}

      <InviteDialog open={inviteOpen} onOpenChange={setInviteOpen} orgSlug={org.slug} />
    </div>
  );
}

function MemberRow({
  member,
  orgSlug,
  canManage,
  viewerRole,
  isSelf,
}: {
  member: Member;
  orgSlug: string;
  canManage: boolean;
  viewerRole: Role;
  isSelf: boolean;
}) {
  const queryClient = useQueryClient();
  const [confirmRemove, setConfirmRemove] = useState(false);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['members', orgSlug] });
  };

  const changeRole = useMutation({
    mutationFn: (role: Role) =>
      api.patch(`/organizations/${orgSlug}/members/${member.id}`, { role }),
    onSuccess: (_data, role) => {
      invalidate();
      toast.success(`${member.user.name} is now ${ROLE_LABELS[role].toLowerCase()}.`);
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  const remove = useMutation({
    mutationFn: () => api.delete(`/organizations/${orgSlug}/members/${member.id}`),
    onSuccess: () => {
      invalidate();
      setConfirmRemove(false);
      toast.success(`${member.user.name} was removed from the workspace.`);
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  // Only an owner may touch another owner, mirroring the server's rule.
  const editable = canManage && !isSelf && (member.role !== 'OWNER' || viewerRole === 'OWNER');

  return (
    <li className="flex items-center gap-3 px-5 py-3.5">
      <Avatar name={member.user.name} src={member.user.avatarUrl} seed={member.user.id} />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">
          {member.user.name}
          {isSelf ? <span className="ml-1.5 text-xs font-normal text-muted">(you)</span> : null}
        </p>
        <p className="truncate text-xs text-muted">{member.user.email}</p>
      </div>

      <Badge tone={member.role === 'OWNER' ? 'brand' : 'neutral'}>{ROLE_LABELS[member.role]}</Badge>

      {editable ? (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            className="flex size-9 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted transition-colors hover:surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus)]"
            aria-label={`Manage ${member.user.name}`}
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenu.Trigger>

          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="popover-content z-50 w-56 rounded-[var(--radius-card)] border border-[var(--border-subtle)] surface-raised p-1.5 shadow-[var(--shadow-lift)]"
            >
              <DropdownMenu.Label className="type-caps px-2 py-1.5 text-[11.5px] text-muted">
                Change role
              </DropdownMenu.Label>

              {ROLES.filter((role) => role !== 'OWNER' || viewerRole === 'OWNER').map((role) => (
                <DropdownMenu.Item
                  key={role}
                  disabled={role === member.role || changeRole.isPending}
                  onSelect={() => changeRole.mutate(role)}
                  className="cursor-pointer rounded-[var(--radius-control)] px-2 py-1.5 text-sm outline-none transition-colors data-[disabled]:cursor-default data-[highlighted]:bg-black/[0.05] data-[disabled]:opacity-45 dark:data-[highlighted]:bg-white/[0.06]"
                >
                  <span className="block font-medium">{ROLE_LABELS[role]}</span>
                  <span className="block text-[11px] text-muted">{ROLE_HINTS[role]}</span>
                </DropdownMenu.Item>
              ))}

              <DropdownMenu.Separator className="my-1.5 h-px bg-[var(--border-subtle)]" />

              <DropdownMenu.Item
                onSelect={(event) => {
                  // Keep the menu's close from racing the dialog's open.
                  event.preventDefault();
                  setConfirmRemove(true);
                }}
                className="flex cursor-pointer items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 text-sm text-[color:var(--tone-danger-text)] outline-none data-[highlighted]:bg-vermilion data-[highlighted]:text-white"
              >
                <Trash2 className="size-4" aria-hidden />
                Remove from workspace
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      ) : (
        <span className="size-9" aria-hidden />
      )}

      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent
          title={`Remove ${member.user.name}?`}
          description={`They will immediately lose access to this workspace. Their work stays where it is, and you can invite them again later.`}
        >
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmRemove(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={remove.isPending} onClick={() => remove.mutate()}>
              Remove
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </li>
  );
}

function InvitationRow({ invitation, orgSlug }: { invitation: Invitation; orgSlug: string }) {
  const queryClient = useQueryClient();

  const revoke = useMutation({
    mutationFn: () => api.delete(`/organizations/${orgSlug}/invitations/${invitation.id}`),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invitations', orgSlug] });
      toast.success(`Invitation to ${invitation.email} was revoked.`);
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  const expires = new Date(invitation.expiresAt);
  const daysLeft = Math.max(0, Math.ceil((expires.getTime() - Date.now()) / 86_400_000));

  return (
    <li className="flex items-center gap-3 px-5 py-3.5">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full surface-muted text-muted">
        <MailPlus className="size-4" aria-hidden />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{invitation.email}</p>
        <p className="truncate text-xs text-muted">
          Invited by {invitation.invitedBy.name} · expires in {daysLeft} day
          {daysLeft === 1 ? '' : 's'}
        </p>
      </div>

      <Badge>{ROLE_LABELS[invitation.role]}</Badge>

      <Button
        variant="ghost"
        size="sm"
        loading={revoke.isPending}
        onClick={() => revoke.mutate()}
        aria-label={`Revoke invitation to ${invitation.email}`}
      >
        Revoke
      </Button>
    </li>
  );
}

function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

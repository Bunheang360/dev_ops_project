import { useQuery } from '@tanstack/react-query';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { Check, UserPlus } from 'lucide-react';
import { api } from '@/lib/api';
import type { Member } from '@/lib/types';
import { Avatar } from '@/components/ui/primitives';
import { Button } from '@/components/ui/button';

export function AssigneePicker({
  orgSlug,
  selectedMemberIds,
  onChange,
  disabled = false,
}: {
  orgSlug: string;
  selectedMemberIds: string[];
  onChange: (memberIds: string[]) => void;
  disabled?: boolean;
}) {
  // Same cache entry MembersPage populates, so switching screens rarely refetches.
  const { data: members } = useQuery<Member[]>({
    queryKey: ['members', orgSlug],
    queryFn: () => api.get<Member[]>(`/organizations/${orgSlug}/members`),
  });

  function toggle(memberId: string) {
    onChange(
      selectedMemberIds.includes(memberId)
        ? selectedMemberIds.filter((id) => id !== memberId)
        : [...selectedMemberIds, memberId],
    );
  }

  const selected = members?.filter((m) => selectedMemberIds.includes(m.id)) ?? [];

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button type="button" variant="secondary" size="sm" disabled={disabled}>
          <UserPlus aria-hidden />
          {selected.length > 0 ? `${selected.length} assigned` : 'Assign'}
        </Button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="popover-content z-50 max-h-72 w-64 overflow-y-auto rounded-[var(--radius-card)] border border-[var(--border-subtle)] surface-raised p-1.5 shadow-[var(--shadow-lift)]"
        >
          {members?.length ? (
            members.map((member) => (
              <DropdownMenu.CheckboxItem
                key={member.id}
                checked={selectedMemberIds.includes(member.id)}
                onSelect={(event) => event.preventDefault()}
                onCheckedChange={() => toggle(member.id)}
                className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] px-2 py-1.5 text-sm outline-none transition-colors data-[highlighted]:bg-black/[0.05] dark:data-[highlighted]:bg-white/[0.06]"
              >
                <Avatar
                  name={member.user.name}
                  src={member.user.avatarUrl}
                  seed={member.user.id}
                  className="size-6"
                />
                <span className="min-w-0 flex-1 truncate">{member.user.name}</span>
                {selectedMemberIds.includes(member.id) ? (
                  <Check
                    className="size-3.5 shrink-0 text-[color:var(--text-strong)]"
                    aria-hidden
                  />
                ) : null}
              </DropdownMenu.CheckboxItem>
            ))
          ) : (
            <p className="px-2 py-1.5 text-xs text-muted">No members yet.</p>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

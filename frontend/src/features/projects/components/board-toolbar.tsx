import { useMemo, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ListFilter, Search, Tag, Users, X } from 'lucide-react';
import { TASK_PRIORITIES, type TaskPriority } from '@worksync/shared';
import { Button } from '@/components/ui/button';
import { inputClasses } from '@/components/ui/field';
import { Kbd } from '@/components/ui/kbd';
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuEmpty,
  MenuLabel,
  MenuTrigger,
} from '@/components/ui/menu';
import { Avatar, Badge } from '@/components/ui/primitives';
import { api } from '@/lib/api';
import { useHotkeys } from '@/lib/use-hotkeys';
import type { Member } from '@/lib/types';
import { useLabels } from '../hooks/use-labels';
import type { BoardFilters } from '../hooks/use-board-filters';
import { LabelBadge } from './label-badge';

const PRIORITY_LABEL: Record<TaskPriority, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

/**
 * Search and facet filters for the board.
 *
 * All client-side over the already-fetched board — the whole project's tasks
 * are in the cache, so there is nothing to ask the server for, and filtering
 * stays instant per keystroke.
 */
export function BoardToolbar({
  orgSlug,
  projectId,
  filters,
  setFilter,
  clear,
  isActive,
  matchCount,
  totalCount,
}: {
  orgSlug: string;
  projectId: string;
  filters: BoardFilters;
  setFilter: (key: 'q' | 'assignee' | 'label' | 'priority', value: string | string[]) => void;
  clear: () => void;
  isActive: boolean;
  matchCount: number;
  totalCount: number;
}) {
  const searchRef = useRef<HTMLInputElement>(null);

  const { data: members } = useQuery<Member[]>({
    queryKey: ['members', orgSlug],
    queryFn: () => api.get<Member[]>(`/organizations/${orgSlug}/members`),
  });
  const { data: labels } = useLabels(orgSlug, projectId);

  // "/" to search is the convention this kind of surface has had for years.
  // Memoised because useHotkeys depends on array identity, and a fresh array
  // each render would tear down and rebind the listener every time.
  useHotkeys(useMemo(() => [{ key: '/', handler: () => searchRef.current?.focus() }], []));

  function toggle(key: 'assignee' | 'label' | 'priority', current: string[], value: string) {
    setFilter(
      key,
      current.includes(value) ? current.filter((v) => v !== value) : [...current, value],
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-0 basis-full sm:max-w-xs sm:flex-1 sm:basis-auto">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
          aria-hidden
        />
        <input
          ref={searchRef}
          type="search"
          value={filters.q}
          onChange={(event) => setFilter('q', event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setFilter('q', '');
              event.currentTarget.blur();
            }
          }}
          placeholder="Filter tasks"
          aria-label="Filter tasks by title or key"
          className={`${inputClasses} h-9 py-0 pl-9 pr-12`}
        />
        <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">
          <Kbd>/</Kbd>
        </span>
      </div>

      <FacetMenu
        icon={Users}
        label="Assignee"
        count={filters.assigneeIds.length}
        empty="No members yet."
      >
        {members?.map((member) => (
          <MenuCheckboxItem
            key={member.id}
            checked={filters.assigneeIds.includes(member.id)}
            onCheckedChange={() => toggle('assignee', filters.assigneeIds, member.id)}
          >
            <span className="flex min-w-0 items-center gap-2">
              <Avatar
                name={member.user.name}
                src={member.user.avatarUrl}
                seed={member.user.id}
                className="size-5"
              />
              <span className="truncate">{member.user.name}</span>
            </span>
          </MenuCheckboxItem>
        ))}
      </FacetMenu>

      <FacetMenu icon={Tag} label="Label" count={filters.labelIds.length} empty="No labels yet.">
        {labels?.map((label) => (
          <MenuCheckboxItem
            key={label.id}
            checked={filters.labelIds.includes(label.id)}
            onCheckedChange={() => toggle('label', filters.labelIds, label.id)}
          >
            <LabelBadge label={label} />
          </MenuCheckboxItem>
        ))}
      </FacetMenu>

      <FacetMenu icon={ListFilter} label="Priority" count={filters.priorities.length}>
        {TASK_PRIORITIES.map((priority) => (
          <MenuCheckboxItem
            key={priority}
            checked={filters.priorities.includes(priority)}
            onCheckedChange={() => toggle('priority', filters.priorities, priority)}
          >
            {PRIORITY_LABEL[priority]}
          </MenuCheckboxItem>
        ))}
      </FacetMenu>

      {isActive ? (
        <>
          {/*
            The count is the only feedback that a filter is why the board looks
            empty — without it, a filtered board and a project with no tasks are
            indistinguishable.
          */}
          <span className="text-xs tabular text-muted" aria-live="polite">
            {matchCount} of {totalCount}
          </span>
          <Button variant="ghost" size="sm" onClick={clear}>
            <X aria-hidden />
            Clear
          </Button>
        </>
      ) : null}
    </div>
  );
}

function FacetMenu({
  icon: Icon,
  label,
  count,
  empty,
  children,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  label: string;
  count: number;
  empty?: string;
  children: React.ReactNode;
}) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : Boolean(children);

  return (
    <Menu>
      <MenuTrigger asChild>
        <Button variant="secondary" size="sm">
          <Icon className="size-3.5" aria-hidden />
          {label}
          {count > 0 ? (
            <Badge tone="brand" className="ml-0.5">
              {count}
            </Badge>
          ) : null}
        </Button>
      </MenuTrigger>
      <MenuContent align="start" className="max-h-72 w-56 overflow-y-auto">
        <MenuLabel>{label}</MenuLabel>
        {hasChildren ? children : <MenuEmpty>{empty ?? 'Nothing to filter by.'}</MenuEmpty>}
      </MenuContent>
    </Menu>
  );
}

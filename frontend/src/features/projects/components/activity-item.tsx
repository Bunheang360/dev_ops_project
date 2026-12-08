import { Avatar } from '@/components/ui/primitives';
import type { TaskActivity } from '@/lib/types';

const PRIORITY_LABEL: Record<string, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
  URGENT: 'Urgent',
};

function describe(activity: TaskActivity): string {
  // Written server-side into `metadata` at the moment of the change (column
  // names, label names, …) rather than resolved now, so a later rename or
  // delete can't retroactively corrupt what already happened.
  const meta = (activity.metadata ?? {}) as Record<string, string | undefined>;

  switch (activity.type) {
    case 'CREATED':
      return 'created this task';
    case 'MOVED':
      return `moved this to ${meta.toColumn ?? 'another column'}`;
    case 'ASSIGNEE_ADDED':
      return `assigned ${meta.memberName ?? 'someone'}`;
    case 'ASSIGNEE_REMOVED':
      return `unassigned ${meta.memberName ?? 'someone'}`;
    case 'LABEL_ADDED':
      return `added the ${meta.labelName ?? ''} label`;
    case 'LABEL_REMOVED':
      return `removed the ${meta.labelName ?? ''} label`;
    case 'PRIORITY_CHANGED':
      return `changed priority from ${PRIORITY_LABEL[meta.from ?? ''] ?? meta.from} to ${PRIORITY_LABEL[meta.to ?? ''] ?? meta.to}`;
    case 'COMMENT_ADDED':
      return 'commented';
  }
}

export function ActivityItem({ activity }: { activity: TaskActivity }) {
  return (
    <li className="flex items-center gap-2.5 py-1">
      <Avatar
        name={activity.actor.name}
        src={activity.actor.avatarUrl}
        seed={activity.actor.id}
        className="size-6"
      />
      <p className="text-xs text-muted">
        <span className="font-medium text-[color:var(--text-strong)]">{activity.actor.name}</span>{' '}
        {describe(activity)} · {new Date(activity.createdAt).toLocaleString()}
      </p>
    </li>
  );
}

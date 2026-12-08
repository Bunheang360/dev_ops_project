import { useState } from 'react';
import { Bell, CheckCheck, MessageSquare, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Avatar, Skeleton } from '@/components/ui/primitives';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { relativeTime } from '@/lib/format';
import type { WorkNotification } from '@/lib/types';
import { useAuth } from '@/stores/auth';
import { useNotifications } from './use-notifications';

function notificationCopy(notification: WorkNotification) {
  if (notification.type === 'TASK_ASSIGNED') {
    return {
      icon: UserPlus,
      text: `${notification.actor.name} assigned you to ${notification.task.key}`,
    };
  }
  return {
    icon: MessageSquare,
    text: `${notification.actor.name} commented on ${notification.task.key}`,
  };
}

export function NotificationCenter() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const activeOrg = useAuth((state) =>
    state.organizations.find((organization) => organization.slug === state.activeOrgSlug),
  );
  const userId = useAuth((state) => state.user?.id);
  const { data, isLoading, isError, refetch, markRead, markAllRead } = useNotifications(
    activeOrg?.slug,
    activeOrg?.id,
    userId,
  );
  const unreadCount = data?.unreadCount ?? 0;

  function openNotification(notification: WorkNotification) {
    if (!notification.readAt) markRead.mutate(notification.id);
    setOpen(false);
    navigate(`/projects/${notification.project.id}?task=${notification.task.id}`);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
          className="relative flex size-11 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-muted transition-colors hover:surface-muted hover:text-[color:var(--text-strong)] sm:size-9"
        >
          <Bell className="size-4" aria-hidden />
          {unreadCount > 0 ? (
            <span className="absolute right-0.5 top-0.5 flex min-w-4 items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] font-semibold leading-4 text-white tabular">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold">Notifications</h2>
            <p className="mt-0.5 text-xs text-muted" aria-live="polite">
              {unreadCount === 0 ? 'You’re all caught up' : `${unreadCount} unread`}
            </p>
          </div>
          {unreadCount > 0 ? (
            <button
              type="button"
              onClick={() => markAllRead.mutate()}
              disabled={markAllRead.isPending}
              aria-busy={markAllRead.isPending}
              className="flex h-11 cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] px-2 text-xs font-medium text-brand-700 transition-colors hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-60 sm:h-8 dark:text-brand-300 dark:hover:bg-brand-900/30"
            >
              <CheckCheck className="size-3.5" aria-hidden />
              Mark all read
            </button>
          ) : null}
        </div>

        <div className="max-h-[min(28rem,70vh)] overflow-y-auto">
          {isLoading ? <NotificationSkeleton /> : null}
          {isError ? (
            <div className="px-6 py-8 text-center">
              <p className="text-sm font-medium">Notifications couldn’t load</p>
              <p className="mt-1 text-xs text-muted">Check your connection and try again.</p>
              <button
                type="button"
                onClick={() => void refetch()}
                className="mt-3 h-11 cursor-pointer rounded-[var(--radius-control)] px-3 text-xs font-semibold text-brand-700 hover:bg-brand-50 sm:h-8 dark:text-brand-300 dark:hover:bg-brand-900/30"
              >
                Try again
              </button>
            </div>
          ) : null}
          {!isLoading && !isError && data?.items.length === 0 ? (
            <div className="px-6 py-10 text-center">
              <span className="mx-auto flex size-10 items-center justify-center rounded-full surface-muted text-muted">
                <Bell className="size-4" aria-hidden />
              </span>
              <p className="mt-3 text-sm font-medium">Nothing needs your attention</p>
              <p className="mt-1 text-xs text-muted">
                Assignments and task conversations will appear here.
              </p>
            </div>
          ) : null}
          {data?.items.map((notification) => {
            const copy = notificationCopy(notification);
            const Icon = copy.icon;
            return (
              <button
                type="button"
                key={notification.id}
                onClick={() => openNotification(notification)}
                aria-busy={markRead.isPending && markRead.variables === notification.id}
                className="group flex w-full cursor-pointer gap-3 border-b border-[var(--border-subtle)] px-4 py-3 text-left transition-colors last:border-b-0 hover:surface-muted"
              >
                <div className="relative mt-0.5 shrink-0">
                  <Avatar
                    name={notification.actor.name}
                    src={notification.actor.avatarUrl ?? undefined}
                    seed={notification.actor.id}
                  />
                  <span className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full border border-[var(--surface-raised)] bg-[var(--surface-raised)] text-muted">
                    <Icon className="size-3" aria-hidden />
                  </span>
                </div>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm leading-5 text-[color:var(--text-body)]">
                    {copy.text}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-muted">
                    {notification.task.title} · {notification.project.name}
                  </span>
                  <span className="mt-1 block text-[11px] text-muted">
                    {relativeTime(notification.createdAt)}
                  </span>
                </span>
                {!notification.readAt ? (
                  <span
                    className="mt-2 size-2 shrink-0 rounded-full bg-brand-600"
                    aria-label="Unread"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function NotificationSkeleton() {
  return (
    <div aria-label="Loading notifications">
      {[0, 1, 2].map((item) => (
        <div key={item} className="flex gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-4/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

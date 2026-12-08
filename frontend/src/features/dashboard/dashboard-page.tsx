import { Activity, FolderKanban, ListChecks, Plus, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PLANS, formatLimit } from '@worksync/shared';
import { QueryError } from '@/components/query-error';
import { Button } from '@/components/ui/button';
import { Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { PriorityBadge } from '@/features/projects/components/priority-badge';
import { formatDueDate, relativeTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import type { DashboardActivity, DashboardResponse, DashboardTask } from '@/lib/types';
import { useAuth } from '@/stores/auth';
import { useDashboard } from './use-dashboard';

/**
 * The workspace's table of contents.
 *
 * Answers the two questions someone opens it with — what am I on the hook for,
 * and what moved since I was last here — under a ruled status line of real
 * counts, and ends in an index of projects set like a manual's contents page.
 */
export function DashboardPage() {
  const { user, organizations, activeOrgSlug } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];

  const { data, isLoading, isError, error, refetch, isRefetching } = useDashboard(org?.slug);

  if (!org || !user) return null;

  const plan = PLANS[org.plan];
  const firstName = user.name.split(' ')[0];

  return (
    <div className="mx-auto w-full max-w-6xl">
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 border-b border-[var(--border-strong)] pb-6">
        <div className="min-w-0">
          <h1 className="type-display text-[48px] sm:text-[64px]">{org.name}</h1>
          <p className="type-read mt-3 text-body">
            Good to see you, {firstName}. Here is where the workspace stands today.
          </p>
          {/* The spec caption: counts as a line of reference data, the way a
              manual lists version, date and owner under a title. */}
          {isError ? null : (
            <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1.5">
              <Spec
                label="Projects"
                value={data?.projectCount}
                of={formatLimit(plan.limits.projects)}
                loading={isLoading}
              />
              <Spec
                label="Members"
                value={org.memberCount}
                of={formatLimit(plan.limits.members)}
                loading={false}
              />
              {/* Open work only once some board has said what "done" means;
                  before that, a total is all that can honestly be claimed. */}
              {data?.tracksCompletion ? (
                <Spec
                  label="Open tasks"
                  value={data.openTaskCount}
                  of={`${data.taskCount} total`}
                  loading={isLoading}
                />
              ) : (
                <Spec label="Tasks" value={data?.taskCount} loading={isLoading} />
              )}
              <div className="flex items-baseline gap-2">
                <dt className="type-caps text-[11.5px] text-[color:var(--text-muted)]">Plan</dt>
                <dd className="text-[14px] font-semibold">{plan.name}</dd>
              </div>
            </dl>
          )}
        </div>
        <Button asChild>
          <Link to="/projects">
            <Plus aria-hidden />
            New project
          </Link>
        </Button>
      </header>

      {isError ? (
        <Card className="mt-6">
          <QueryError error={error} onRetry={() => void refetch()} retrying={isRefetching} />
        </Card>
      ) : (
        <>
          <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <AssignedList tasks={data?.myTasks} loading={isLoading} />
            <ActivityLog activity={data?.recentActivity} loading={isLoading} />
          </div>

          <ProjectIndex projects={data?.recentProjects} loading={isLoading} />
        </>
      )}
    </div>
  );
}

function Spec({
  label,
  value,
  of,
  loading,
}: {
  label: string;
  value: number | undefined;
  of?: string;
  loading: boolean;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <dt className="type-caps text-[11.5px] text-[color:var(--text-muted)]">{label}</dt>
      <dd className="flex items-baseline gap-1 text-[14px]">
        {loading ? (
          <Skeleton className="h-4 w-10" />
        ) : (
          <>
            <span className="type-data font-semibold">{value ?? 0}</span>
            {of ? <span className="text-body">of {of}</span> : null}
          </>
        )}
      </dd>
    </div>
  );
}

function SectionHead({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--border-strong)] bg-[var(--board-section)] px-4 py-2.5">
      <h2 className="type-caps text-[13px]">{children}</h2>
      {action}
    </div>
  );
}

function AssignedList({ tasks, loading }: { tasks?: DashboardTask[]; loading: boolean }) {
  return (
    <section className="leaf min-w-0 overflow-hidden">
      <SectionHead>Assigned to you</SectionHead>
      {loading ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-11 w-full" />
        </div>
      ) : tasks?.length ? (
        <ul className="divide-y divide-[var(--border-subtle)]">
          {tasks.map((task) => (
            <li key={task.id}>
              {/* Deep-links to the task on its board — the same ?task= the board uses. */}
              <Link
                to={`/projects/${task.projectId}?task=${task.id}`}
                className="group flex items-center gap-3 px-4 py-2.5 hover:bg-[var(--surface-muted)]"
              >
                <span className="type-data w-12 shrink-0 text-[12px] text-body sm:w-16">
                  {task.key}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-[14px] font-medium group-hover:underline sm:line-clamp-1 group-hover:decoration-brand-500 group-hover:decoration-2 group-hover:underline-offset-4">
                    {task.title}
                  </span>
                  <span className="block truncate text-[12px] text-[color:var(--text-muted)]">
                    {task.projectName} · {task.columnName}
                  </span>
                </span>
                {task.dueDate ? (
                  <span className="hidden sm:inline">
                    <DueStamp dueDate={task.dueDate} />
                  </span>
                ) : null}
                <PriorityBadge priority={task.priority} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={ListChecks}
          title="Nothing assigned to you"
          description="Tasks people put your name on will collect here."
        />
      )}
    </section>
  );
}

function DueStamp({ dueDate }: { dueDate: string }) {
  const { label, tone } = formatDueDate(dueDate);

  return (
    <span
      className={cn(
        'type-data shrink-0 text-[11.5px]',
        tone === 'overdue' &&
          'font-bold text-[color:var(--text-strong)] underline decoration-2 underline-offset-2',
        tone === 'soon' && 'text-[color:var(--tone-warning-text)]',
        tone === 'normal' && 'text-[color:var(--text-muted)]',
      )}
    >
      {label}
    </span>
  );
}

function ActivityLog({ activity, loading }: { activity?: DashboardActivity[]; loading: boolean }) {
  return (
    <section className="leaf min-w-0 overflow-hidden">
      <SectionHead>Recent activity</SectionHead>
      {loading ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      ) : activity?.length ? (
        <ol className="divide-y divide-[var(--border-subtle)]">
          {activity.map((item) => (
            <li key={item.id}>
              <Link
                to={`/projects/${item.task.projectId}?task=${item.task.id}`}
                className="flex items-baseline gap-3 px-4 py-2.5 text-[13.5px] hover:bg-[var(--surface-muted)]"
              >
                <span className="line-clamp-2 min-w-0 flex-1 sm:line-clamp-1">
                  <span className="font-semibold">{item.actor.name}</span>{' '}
                  <span className="text-body">{describeActivity(item.type)}</span>{' '}
                  <span className="type-data text-[12px]">{item.task.key}</span>
                </span>
                <span className="type-data shrink-0 text-[11.5px] text-[color:var(--text-muted)]">
                  {relativeTime(item.createdAt)}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState
          icon={Activity}
          title="No activity yet"
          description="Task changes across every project in this workspace show up here."
        />
      )}
    </section>
  );
}

/** Terser than the per-task timeline: this list spans every project. */
function describeActivity(type: DashboardActivity['type']): string {
  switch (type) {
    case 'CREATED':
      return 'created';
    case 'MOVED':
      return 'moved';
    case 'ASSIGNEE_ADDED':
      return 'assigned someone to';
    case 'ASSIGNEE_REMOVED':
      return 'unassigned someone from';
    case 'LABEL_ADDED':
      return 'labelled';
    case 'LABEL_REMOVED':
      return 'removed a label from';
    case 'PRIORITY_CHANGED':
      return 'reprioritised';
    case 'COMMENT_ADDED':
      return 'commented on';
  }
}

/**
 * Projects set as a contents page: key, name, a dotted leader, and the count
 * where a page number would be.
 */
function ProjectIndex({
  projects,
  loading,
}: {
  projects?: DashboardResponse['recentProjects'];
  loading: boolean;
}) {
  return (
    <section className="leaf mt-8 overflow-hidden">
      <SectionHead
        action={
          <Button asChild variant="link" size="sm">
            <Link to="/projects">All projects</Link>
          </Button>
        }
      >
        Projects
      </SectionHead>
      {loading ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      ) : projects?.length ? (
        <ol>
          {projects.map((project) => (
            <li key={project.id} className="border-b border-[var(--border-subtle)] last:border-b-0">
              <Link
                to={`/projects/${project.id}`}
                className="group flex items-baseline gap-3 px-4 py-3 hover:bg-[var(--surface-muted)]"
              >
                <span className="type-data w-14 shrink-0 rounded-[2px] border border-[var(--border-strong)] bg-tab-orange px-1.5 py-px text-center text-[11px] font-semibold text-[oklch(0.18_0.01_80)]">
                  {project.key}
                </span>
                <span className="shrink-0 text-[16px] font-semibold group-hover:underline group-hover:decoration-brand-500 group-hover:decoration-2 group-hover:underline-offset-4">
                  {project.name}
                </span>
                <span
                  className="min-w-6 flex-1 translate-y-[-3px] border-b-2 border-dotted border-[var(--border-subtle)]"
                  aria-hidden
                />
                <span className="hidden shrink-0 text-[12px] text-[color:var(--text-muted)] sm:inline">
                  updated {relativeTime(project.updatedAt)}
                </span>
                <span className="type-data w-20 shrink-0 text-right text-[13px] font-semibold">
                  {project.taskCount} {project.taskCount === 1 ? 'task' : 'tasks'}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState
          icon={FolderKanban}
          title="No projects yet"
          description="A project holds a board, its docs and its reporting. Create one, then bring your team in."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild>
                <Link to="/projects">
                  <Plus aria-hidden />
                  New project
                </Link>
              </Button>
              <Button asChild variant="secondary">
                <Link to="/settings/members">
                  <Users aria-hidden />
                  Invite your team
                </Link>
              </Button>
            </div>
          }
        />
      )}
    </section>
  );
}

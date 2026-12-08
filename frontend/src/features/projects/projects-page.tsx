import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderKanban, Plus } from 'lucide-react';
import { hasRole } from '@worksync/shared';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { QueryError } from '@/components/query-error';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/stores/auth';
import { useProjects } from './hooks/use-projects';
import { CreateProjectDialog } from './components/create-project-dialog';

const STATUS_TONE = {
  PLANNING: 'neutral',
  ACTIVE: 'brand',
  ON_HOLD: 'warning',
  COMPLETED: 'success',
  ARCHIVED: 'neutral',
} as const;

export function ProjectsPage() {
  const { organizations, activeOrgSlug } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];
  const canCreate = org ? hasRole(org.role, 'MEMBER') : false;

  const {
    data: projects,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useProjects(org?.slug);
  const [createOpen, setCreateOpen] = useState(false);

  if (!org) return null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="type-display text-[44px] sm:text-[56px]">Projects</h1>
          {/* No period after the name — see the same note in members-page.tsx. */}
          <p className="type-read mt-3 max-w-[62ch] text-body">
            Boards for every stream of work at {org.name}
          </p>
        </div>

        {canCreate ? (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden />
            New project
          </Button>
        ) : null}
      </header>

      {isError ? (
        <Card>
          <QueryError error={error} onRetry={() => void refetch()} retrying={isRefetching} />
        </Card>
      ) : isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="mt-3 h-5 w-40" />
            </Card>
          ))}
        </div>
      ) : projects && projects.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <Link key={project.id} to={`/projects/${project.id}`}>
              <Card className="h-full p-5 transition-colors hover:border-[var(--border-strong)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium tabular text-muted">{project.key}</span>
                  <Badge tone={STATUS_TONE[project.status]}>
                    {project.status.replace('_', ' ')}
                  </Badge>
                </div>
                <h3 className="mt-2.5 truncate text-sm font-semibold">{project.name}</h3>
                <p className="mt-1 text-xs text-muted">
                  {project._count.tasks} task{project._count.tasks === 1 ? '' : 's'}
                </p>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            description="Create a project to get a kanban board for your team's work."
            action={
              canCreate ? (
                <Button onClick={() => setCreateOpen(true)}>
                  <Plus aria-hidden />
                  New project
                </Button>
              ) : undefined
            }
          />
        </Card>
      )}

      <CreateProjectDialog open={createOpen} onOpenChange={setCreateOpen} orgSlug={org.slug} />
    </div>
  );
}

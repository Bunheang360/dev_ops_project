import { Link } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { QueryError } from '@/components/query-error';
import { useAuth } from '@/stores/auth';
import { useProjects } from '@/features/projects/hooks/use-projects';

/**
 * Top-level entry point for Docs. One document per project (Phase 7 scope
 * cut — see plan), so this page is a picker: choose a project, land on its
 * doc at /projects/:projectId/docs.
 */
export function DocsPage() {
  const { organizations, activeOrgSlug } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];
  const {
    data: projects,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useProjects(org?.slug);

  if (!org) return null;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5">
      <header>
        <h1 className="type-display text-[44px] sm:text-[56px]">Docs</h1>
        <p className="type-read mt-3 max-w-[62ch] text-body">
          Each project has one shared document — pick one below.
        </p>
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
            <Link key={project.id} to={`/projects/${project.id}/docs`}>
              <Card className="flex h-full items-center gap-3 p-5 transition-colors hover:border-[var(--border-strong)]">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-brand-600/10 text-[color:var(--text-strong)]">
                  <FileText className="size-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{project.name}</p>
                  <p className="text-xs text-muted">{project.key}</p>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            icon={FileText}
            title="No projects yet"
            description="Create a project first — its doc is ready as soon as you open it."
          />
        </Card>
      )}
    </div>
  );
}

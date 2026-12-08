import { useState } from 'react';
import { BarChart3 } from 'lucide-react';
import {
  Card,
  CardBody,
  CardHeader,
  CardTitle,
  EmptyState,
  Skeleton,
} from '@/components/ui/primitives';
import { QueryError } from '@/components/query-error';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuth } from '@/stores/auth';
import { useProjects } from '@/features/projects/hooks/use-projects';
import { useAnalytics } from './hooks/use-analytics';
import { PriorityBarChart } from './components/priority-bar-chart';
import { ColumnBarChart } from './components/column-bar-chart';
import { AssigneeBarChart } from './components/assignee-bar-chart';
import { CreatedTrendChart } from './components/created-trend-chart';
import { CompletionCard } from './components/completion-card';

export function AnalyticsPage() {
  const { organizations, activeOrgSlug } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];
  const { data: projects, isLoading: projectsLoading } = useProjects(org?.slug);
  const [selectedProjectId, setSelectedProjectId] = useState<string>();

  const projectId = selectedProjectId ?? projects?.[0]?.id;
  const {
    data: analytics,
    isLoading: analyticsLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useAnalytics(org?.slug, projectId);

  if (!org) return null;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="type-display text-[44px] sm:text-[56px]">Analytics</h1>
          <p className="type-read mt-3 max-w-[62ch] text-body">
            Priority mix, workload and throughput for one project at a time.
          </p>
        </div>

        {projects && projects.length > 0 ? (
          <Select value={projectId} onValueChange={setSelectedProjectId}>
            <SelectTrigger className="w-56" aria-label="Project">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {projects.map((project) => (
                <SelectItem key={project.id} value={project.id}>
                  {project.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </header>

      {isError ? (
        <Card>
          <QueryError error={error} onRetry={() => void refetch()} retrying={isRefetching} />
        </Card>
      ) : projectsLoading || (analyticsLoading && projectId) ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="p-5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="mt-4 h-24 w-full" />
            </Card>
          ))}
        </div>
      ) : !projectId || !analytics ? (
        <Card>
          <EmptyState
            icon={BarChart3}
            title="No projects yet"
            description="Create a project to see analytics for it here."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {/*
            Full width and first: completion is the question people open this
            page to answer. Absent entirely — not zeroed — on a board that has
            not declared a terminal column, because "0% done" and "we never told
            it what done means" would otherwise look identical.
          */}
          <CompletionCard completion={analytics.completion} />

          <Card>
            <CardHeader>
              <CardTitle>Tasks by priority</CardTitle>
            </CardHeader>
            <CardBody>
              <PriorityBarChart byPriority={analytics.byPriority} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tasks by column</CardTitle>
            </CardHeader>
            <CardBody>
              <ColumnBarChart byColumn={analytics.byColumn} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Workload by assignee</CardTitle>
            </CardHeader>
            <CardBody>
              <AssigneeBarChart byAssignee={analytics.byAssignee} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Tasks created, last 30 days</CardTitle>
            </CardHeader>
            <CardBody>
              <CreatedTrendChart createdPerDay={analytics.createdPerDay} />
            </CardBody>
          </Card>
        </div>
      )}
    </div>
  );
}

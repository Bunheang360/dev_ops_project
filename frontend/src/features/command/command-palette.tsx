import { useMemo } from 'react';
import { Command } from 'cmdk';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  BarChart3,
  FileText,
  FolderKanban,
  Keyboard,
  LayoutDashboard,
  Moon,
  Search,
  Sun,
  Users,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Kbd } from '@/components/ui/kbd';
import { modKey } from '@/lib/platform';
import { PriorityBadge } from '@/features/projects/components/priority-badge';
import { useProjects } from '@/features/projects/hooks/use-projects';
import { useHotkeys } from '@/lib/use-hotkeys';
import { useAuth } from '@/stores/auth';
import type { BoardResponse } from '@/lib/types';
import { useCommandPalette } from './command-store';
import { ShortcutsDialog } from './shortcuts-dialog';
import { useTheme } from '@/stores/theme';

/**
 * Global command palette.
 *
 * The app had no way to reach anything without walking the sidebar and then a
 * list — which is fine at three projects and painful at thirty. cmdk owns the
 * filtering, the roving selection and the listbox semantics; this file owns
 * what goes in the list and what each row does.
 *
 * Task rows only appear while a board is open: the board query is already in
 * the cache there, so searching tasks costs nothing. Searching tasks across
 * every project would need an endpoint that does not exist yet.
 */
export function CommandPalette() {
  const { isOpen, close, toggle, openShortcuts } = useCommandPalette();
  const navigate = useNavigate();
  const location = useLocation();

  // The palette is mounted above the route tree so the hotkey works everywhere,
  // which means useParams() sees nothing. The path is the only source for the
  // current project id here.
  const projectId = location.pathname.match(/^\/projects\/([^/]+)$/)?.[1];
  const queryClient = useQueryClient();

  const { organizations, activeOrgSlug } = useAuth();
  const org = organizations.find((o) => o.slug === activeOrgSlug) ?? organizations[0];
  const toggleTheme = useTheme((state) => state.toggle);

  const { data: projects } = useProjects(org?.slug);

  // Read-only peek at whatever board is already loaded — never a fetch, so
  // opening the palette cannot trigger network traffic.
  const board = queryClient.getQueryData<BoardResponse>(['board', org?.slug, projectId]);

  useHotkeys(
    useMemo(
      () => [
        { key: 'k', mod: true, allowInInput: true, handler: toggle },
        // The conventional cheat-sheet key. Shift is required because "?" is a
        // shifted character on most layouts.
        { key: '?', shift: true, handler: openShortcuts },
      ],
      [toggle, openShortcuts],
    ),
  );

  function run(action: () => void) {
    close();
    action();
  }

  return (
    <>
      <ShortcutsDialog />

      <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => (open ? undefined : close())}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="overlay fixed inset-0 z-50 bg-[oklch(0.2_0.01_80/0.45)] " />
          <DialogPrimitive.Content
            aria-label="Command palette"
            className="dialog-content fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] surface-raised shadow-[var(--shadow-lift)]"
          >
            <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Search projects and tasks, or jump to a section of the app.
            </DialogPrimitive.Description>

            <Command loop className="flex max-h-[60vh] flex-col">
              <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-4">
                <Search className="size-4 shrink-0 text-muted" aria-hidden />
                <Command.Input
                  autoFocus
                  placeholder="Search projects, tasks and actions…"
                  className="h-12 w-full bg-transparent text-sm text-[color:var(--text-strong)] outline-none placeholder:text-[color:var(--text-muted)]"
                />
                <Kbd>Esc</Kbd>
              </div>

              <Command.List className="flex-1 overflow-y-auto overscroll-contain p-2">
                <Command.Empty className="px-3 py-8 text-center text-sm text-muted">
                  Nothing matches that.
                </Command.Empty>

                {projects?.length ? (
                  <Group heading="Projects">
                    {projects.map((project) => (
                      <Row
                        key={project.id}
                        // The key is part of the searchable value so "WS-" style
                        // lookups work, not just names.
                        value={`project ${project.key} ${project.name}`}
                        onSelect={() => run(() => navigate(`/projects/${project.id}`))}
                      >
                        <FolderKanban className="size-4 shrink-0 text-muted" aria-hidden />
                        <span className="truncate">{project.name}</span>
                        <span className="ml-auto shrink-0 text-xs tabular text-muted">
                          {project.key}
                        </span>
                      </Row>
                    ))}
                  </Group>
                ) : null}

                {board?.tasks.length ? (
                  <Group heading={`Tasks in ${board.project.name}`}>
                    {board.tasks.map((task) => (
                      <Row
                        key={task.id}
                        value={`task ${task.key} ${task.title}`}
                        onSelect={() =>
                          run(() => navigate(`/projects/${projectId}?task=${task.id}`))
                        }
                      >
                        <span className="shrink-0 text-[11px] tabular text-muted">{task.key}</span>
                        <span className="truncate">{task.title}</span>
                        <span className="ml-auto shrink-0">
                          <PriorityBadge priority={task.priority} />
                        </span>
                      </Row>
                    ))}
                  </Group>
                ) : null}

                <Group heading="Go to">
                  <Row value="go dashboard home" onSelect={() => run(() => navigate('/'))}>
                    <LayoutDashboard className="size-4 shrink-0 text-muted" aria-hidden />
                    Dashboard
                  </Row>
                  <Row value="go projects" onSelect={() => run(() => navigate('/projects'))}>
                    <FolderKanban className="size-4 shrink-0 text-muted" aria-hidden />
                    Projects
                  </Row>
                  <Row value="go docs documents" onSelect={() => run(() => navigate('/docs'))}>
                    <FileText className="size-4 shrink-0 text-muted" aria-hidden />
                    Docs
                  </Row>
                  <Row
                    value="go analytics reports"
                    onSelect={() => run(() => navigate('/analytics'))}
                  >
                    <BarChart3 className="size-4 shrink-0 text-muted" aria-hidden />
                    Analytics
                  </Row>
                  <Row
                    value="go members team people invite"
                    onSelect={() => run(() => navigate('/settings/members'))}
                  >
                    <Users className="size-4 shrink-0 text-muted" aria-hidden />
                    Members
                  </Row>
                </Group>

                <Group heading="Actions">
                  <Row value="toggle theme dark light" onSelect={() => run(toggleTheme)}>
                    <Sun className="size-4 shrink-0 text-muted dark:hidden" aria-hidden />
                    <Moon className="hidden size-4 shrink-0 text-muted dark:block" aria-hidden />
                    Toggle theme
                  </Row>
                  <Row value="keyboard shortcuts help" onSelect={openShortcuts}>
                    <Keyboard className="size-4 shrink-0 text-muted" aria-hidden />
                    Keyboard shortcuts
                    <span className="ml-auto">
                      <Kbd>?</Kbd>
                    </span>
                  </Row>
                </Group>
              </Command.List>

              <div className="flex items-center gap-3 border-t border-[var(--border-subtle)] px-4 py-2 text-[11px] text-muted">
                <span className="flex items-center gap-1">
                  <Kbd>↑</Kbd>
                  <Kbd>↓</Kbd> to navigate
                </span>
                <span className="flex items-center gap-1">
                  <Kbd>↵</Kbd> to select
                </span>
                <span className="ml-auto flex items-center gap-1">
                  <Kbd>{modKey}</Kbd>
                  <Kbd>K</Kbd> to toggle
                </span>
              </div>
            </Command>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </>
  );
}

function Group({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <Command.Group
      heading={heading}
      className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11.5px] [&_[cmdk-group-heading]]:font-[650] [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-[0.06em] [&_[cmdk-group-heading]]:[font-stretch:84%] [&_[cmdk-group-heading]]:text-[color:var(--text-muted)]"
    >
      {children}
    </Command.Group>
  );
}

function Row({
  value,
  onSelect,
  children,
}: {
  value: string;
  onSelect: () => void;
  children: React.ReactNode;
}) {
  return (
    <Command.Item
      value={value}
      onSelect={onSelect}
      className="flex cursor-pointer select-none items-center gap-2 rounded-[var(--radius-control)] px-2 py-2 text-sm outline-none transition-colors data-[selected=true]:surface-muted"
    >
      {children}
    </Command.Item>
  );
}

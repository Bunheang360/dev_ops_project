import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogOut, Menu as MenuIcon, Moon, Search, Sun } from 'lucide-react';
import { Suspense } from 'react';
import { Logo } from '@/components/logo';
import { ErrorBoundary } from '@/components/error-boundary';
import { Avatar, Badge, Skeleton } from '@/components/ui/primitives';
import { Kbd } from '@/components/ui/kbd';
import { modKey } from '@/lib/platform';
import { cn } from '@/lib/cn';
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import { Tooltip } from '@/components/ui/tooltip';
import { useCommandPalette } from '@/features/command/command-store';
import { NotificationCenter } from '@/features/notifications/notification-center';
import { useAuth } from '@/stores/auth';
import { useTheme } from '@/stores/theme';
import { SECTIONS, sectionFor, type SectionKey } from './sections';
import { Sidebar, SidebarLink, SidebarProvider, SidebarSection } from './sidebar';
import { useSidebar } from './sidebar-context';
import { WorkspaceSwitcher } from './workspace-switcher';

/**
 * The open manual. Left: the index (sidebar). Centre: the current leaf. Right,
 * on wide screens: the fore edge with one divider tab per section, the current
 * one pulled out and carrying the page's colour.
 */
export function AppShell() {
  const location = useLocation();
  const section = sectionFor(location.pathname);

  return (
    <SidebarProvider>
      <div className="flex min-h-dvh" data-section={section}>
        <AppSidebar />
        <div data-app-content className="flex min-w-0 flex-1 flex-col">
          {/* Skip link — first focusable element, so keyboard users skip the index. */}
          <a
            href="#main"
            className="type-caps sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-[var(--radius-control)] focus:border focus:border-[var(--ink)] focus:bg-[var(--fill-primary)] focus:px-4 focus:py-2 focus:text-[12px] focus:text-[color:var(--on-primary)]"
          >
            Skip to content
          </a>
          <AppHeader section={section} />
          <div className="flex flex-1">
            {/* The page: on wide screens it has a ruled fore edge the divider
                tabs step out from behind. */}
            <main
              id="main"
              className="min-w-0 flex-1 px-4 pb-10 pt-6 sm:px-8 lg:border-r lg:border-[var(--border-strong)] lg:shadow-[3px_0_6px_-4px_oklch(0.2_0.01_80/0.3)]"
            >
              {/* Keyed on the path so leaving a crashed screen clears the error. */}
              <ErrorBoundary resetKey={location.pathname}>
                <Suspense fallback={<RouteFallback />}>
                  <Outlet />
                </Suspense>
              </ErrorBoundary>
            </main>
            <ForeEdge current={section} />
          </div>
        </div>
      </div>
    </SidebarProvider>
  );
}

/** Shown while a lazily-loaded route's chunk is in flight. */
function RouteFallback() {
  return (
    <div className="mx-auto w-full max-w-5xl space-y-4">
      <Skeleton className="h-12 w-72" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}

function AppSidebar() {
  const work = SECTIONS.slice(0, 4);
  const [members, security] = [SECTIONS[4]!, SECTIONS[5]!];

  return (
    <Sidebar>
      <div className="px-5 pb-4 pt-5">
        <Link to="/" className="inline-flex rounded-[var(--radius-control)]">
          <Logo />
        </Link>
      </div>

      <div className="px-3 pb-3">
        <WorkspaceSwitcher />
      </div>

      <nav
        className="flex-1 overflow-y-auto border-t border-[var(--border-subtle)] py-3"
        aria-label="Main"
      >
        <SidebarSection>
          {work.map((section) => (
            <SidebarLink
              key={section.key}
              section={section.key}
              to={section.to}
              end={section.end}
              icon={section.icon}
              hue={section.hue}
              onHue={section.onHue}
            >
              {section.label}
            </SidebarLink>
          ))}
        </SidebarSection>

        <SidebarSection label="Workspace">
          <SidebarLink
            section={members.key}
            to={members.to}
            icon={members.icon}
            hue={members.hue}
            onHue={members.onHue}
          >
            {members.label}
          </SidebarLink>
        </SidebarSection>

        {/* Account, not workspace: about the person signed in, reachable at every role. */}
        <SidebarSection label="Account">
          <SidebarLink
            section={security.key}
            to={security.to}
            icon={security.icon}
            hue={security.hue}
            onHue={security.onHue}
          >
            {security.label}
          </SidebarLink>
        </SidebarSection>
      </nav>
    </Sidebar>
  );
}

/**
 * The fore edge. Behind the page's ruled right edge, the manual's divider
 * boards step out: one tab per section, stacked down the full height, rounded
 * on their outer corners. The current section's board is pulled out furthest,
 * and its hue runs the full height as a band along the page edge — so the page
 * always says which part of the manual it is. Every tab is a link with a label.
 */
function ForeEdge({ current }: { current: SectionKey }) {
  return (
    <nav
      aria-label="Sections"
      className="sticky top-[var(--header-height)] hidden h-[calc(100dvh-var(--header-height))] w-[var(--tab-rail-width)] shrink-0 lg:flex"
    >
      <span
        className="w-1.5 shrink-0 border-r border-[var(--border-strong)] bg-[var(--section)]"
        aria-hidden
      />
      <div className="flex flex-1 flex-col gap-px py-3">
        {SECTIONS.map((section) => {
          const isCurrent = section.key === current;
          return (
            <NavLink
              key={section.key}
              to={section.to}
              end={section.end}
              aria-current={isCurrent ? 'page' : undefined}
              className={cn(
                'type-caps flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-r-[var(--radius-control)] border border-l-0 border-[var(--border-strong)] text-[11.5px] [writing-mode:vertical-rl] duration-[90ms] [transition-timing-function:steps(2,end)]',
                section.hue,
                section.onHue,
                isCurrent ? 'w-full' : 'w-[calc(100%-0.5rem)] hover:w-full',
              )}
            >
              <span className="rotate-180 truncate py-2">{section.label}</span>
            </NavLink>
          );
        })}
      </div>
    </nav>
  );
}

/**
 * The running head: which division of the manual this page is filed under, as
 * its tab colour and name. Present at every width, and the only place phones
 * and tablets learn the section by colour, so it also lays a band of the hue
 * under the header rule.
 */
function RunningHead({ section }: { section: SectionKey }) {
  const current = SECTIONS.find((entry) => entry.key === section) ?? SECTIONS[0]!;
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span
        className={cn(
          'size-4 shrink-0 rounded-[2px] border border-[var(--border-strong)]',
          current.hue,
        )}
        aria-hidden
      />
      <span className="type-caps text-[12px]">{current.label}</span>
    </span>
  );
}

function AppHeader({ section }: { section: SectionKey }) {
  const { toggle } = useSidebar();
  const openPalette = useCommandPalette((s) => s.open);

  return (
    <header className="sticky top-0 z-20 flex h-[var(--header-height)] items-center gap-3 border-b border-[var(--border-strong)] bg-[var(--surface)] px-4 sm:px-8">
      <span className="absolute inset-x-0 -bottom-[4px] h-[3px] bg-[var(--section)]" aria-hidden />
      <button
        type="button"
        onClick={toggle}
        aria-label="Toggle navigation"
        className="flex size-10 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] text-[color:var(--text-body)] hover:border-[var(--border-strong)] lg:hidden"
      >
        <MenuIcon className="size-4" />
      </button>

      {/* On phones the running head takes the logo's place, so the section name fits. */}
      <div className="hidden sm:block lg:hidden">
        <Logo showWordmark={false} />
      </div>

      <RunningHead section={section} />
      <span className="hidden h-6 w-px bg-[var(--border-subtle)] sm:block" aria-hidden />

      {/* The palette's visible entry point — the shortcut alone is invisible. */}
      <button
        type="button"
        onClick={openPalette}
        className="hidden h-10 w-full min-w-0 max-w-sm cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 text-sm text-[color:var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[color:var(--text-strong)] sm:flex"
      >
        <Search className="size-4 shrink-0" aria-hidden />
        <span>Search or jump to…</span>
        <span className="ml-auto flex items-center gap-0.5">
          <Kbd>{modKey}</Kbd>
          <Kbd>K</Kbd>
        </span>
      </button>

      <div className="ml-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={openPalette}
          aria-label="Search"
          className="flex size-10 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-[color:var(--text-body)] hover:bg-[var(--surface-muted)] sm:hidden"
        >
          <Search className="size-4" aria-hidden />
        </button>
        <NotificationCenter />
        <ThemeToggle />
        <span className="mx-1 h-6 w-px bg-[var(--border-subtle)]" aria-hidden />
        <UserMenu />
      </div>
    </header>
  );
}

function ThemeToggle() {
  const { dark, toggle } = useTheme();

  return (
    <Tooltip content={`Switch to ${dark ? 'light' : 'dark'} theme`}>
      <button
        type="button"
        onClick={toggle}
        aria-label={`Switch to ${dark ? 'light' : 'dark'} theme`}
        className="flex size-10 cursor-pointer items-center justify-center rounded-[var(--radius-control)] text-[color:var(--text-body)] hover:bg-[var(--surface-muted)] hover:text-[color:var(--text-strong)]"
      >
        <Sun className="size-4 dark:hidden" aria-hidden />
        <Moon className="hidden size-4 dark:block" aria-hidden />
      </button>
    </Tooltip>
  );
}

function UserMenu() {
  const navigate = useNavigate();
  const { user, organizations, activeOrgSlug, signOut } = useAuth();
  const active = organizations.find((org) => org.slug === activeOrgSlug);

  if (!user) return null;

  return (
    <Menu>
      <MenuTrigger
        className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius-control)] py-1 pl-1 pr-2 hover:bg-[var(--surface-muted)]"
        aria-label="Account menu"
      >
        <Avatar name={user.name} src={user.avatarUrl} seed={user.id} />
        <span className="hidden text-left md:block">
          <span className="block max-w-[10rem] truncate text-[13px] font-semibold leading-tight">
            {user.name}
          </span>
          {active ? (
            <span className="type-caps block text-[11.5px] leading-tight text-[color:var(--text-muted)]">
              {active.role.toLowerCase()}
            </span>
          ) : null}
        </span>
      </MenuTrigger>

      <MenuContent className="w-60">
        <div className="px-2 py-2">
          <p className="truncate text-sm font-semibold">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
          {active ? (
            <Badge tone="brand" className="mt-2">
              {active.role.toLowerCase()}
            </Badge>
          ) : null}
        </div>

        <MenuSeparator />

        <MenuItem
          tone="danger"
          onSelect={async () => {
            await signOut();
            navigate('/login', { replace: true });
          }}
        >
          <LogOut className="size-4" aria-hidden />
          Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

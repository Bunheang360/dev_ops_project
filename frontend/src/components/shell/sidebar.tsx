import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { cn } from '@/lib/cn';
import { sectionFor, type SectionKey } from './sections';
import { SidebarContext, useSidebar } from './sidebar-context';

/**
 * Sidebar state lives in a provider rather than in each screen, because the
 * header's toggle and the sidebar itself are siblings, not parent and child.
 */
/** The breakpoint at which the sidebar stops being an overlay and becomes a rail. */
const DESKTOP = '(min-width: 1024px)';

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  // Closed by default on small screens, where it is an overlay rather than a rail.
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia(DESKTOP).matches);
  const [open, setOpen] = useState(isDesktop);

  // This used to be read once from window.innerWidth and never again, so
  // resizing a window past the breakpoint — or rotating a tablet — left the
  // sidebar in whatever state the *initial* width had chosen.
  useEffect(() => {
    const query = window.matchMedia(DESKTOP);
    const onChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches);
      setOpen(event.matches);
    };
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // Escape closes the overlay — every dismissible surface needs a keyboard exit.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !window.matchMedia(DESKTOP).matches) setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <SidebarContext.Provider value={{ open, isDesktop, setOpen, toggle: () => setOpen((v) => !v) }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function Sidebar({ children }: { children: React.ReactNode }) {
  const { open, isDesktop, setOpen } = useSidebar();
  const asideRef = useRef<HTMLElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  // Only the off-canvas overlay is hidden from assistive tech; the desktop rail
  // is always present and must stay reachable.
  const hidden = !isDesktop && !open;

  useEffect(() => {
    if (isDesktop || !open) return;
    restoreFocusRef.current = document.activeElement as HTMLElement | null;
    const appContent = document.querySelector<HTMLElement>('[data-app-content]');
    if (appContent) appContent.inert = true;
    requestAnimationFrame(() => {
      asideRef.current?.querySelector<HTMLElement>('a[href], button:not([disabled])')?.focus();
    });

    return () => {
      if (appContent) appContent.inert = false;
      restoreFocusRef.current?.focus();
    };
  }, [isDesktop, open]);

  return (
    <>
      {/* Scrim, mobile only. Clicking it dismisses, matching the Escape key. */}
      {open ? (
        <div
          className="fixed inset-0 z-30 bg-[oklch(0.2_0.01_80/0.45)] lg:hidden"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      ) : null}

      <aside
        ref={asideRef}
        role={!isDesktop && open ? 'dialog' : undefined}
        aria-modal={!isDesktop && open ? true : undefined}
        aria-label={!isDesktop && open ? 'Navigation' : undefined}
        // Hidden from assistive tech while it is an off-canvas overlay, so its
        // links are not reachable by tab or virtual cursor behind the scrim.
        aria-hidden={hidden || undefined}
        inert={hidden || undefined}
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-[var(--sidebar-width)] flex-col border-r border-[var(--border-strong)] surface-board transition-transform duration-[90ms] [transition-timing-function:steps(2,end)] lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        {children}
      </aside>
    </>
  );
}

export function SidebarSection({ label, children }: { label?: string; children: React.ReactNode }) {
  return (
    <div className="py-2">
      {label ? (
        <p className="type-caps px-5 pb-1.5 text-[11.5px] text-[color:var(--text-muted)]">
          {label}
        </p>
      ) : null}
      <div className="space-y-1">{children}</div>
    </div>
  );
}

/**
 * One entry in the manual's index. Every entry carries its divider tab — a
 * small block of the section's hue — so the colour you see on a page is the
 * colour you clicked. The active entry becomes the tab itself: the whole row
 * fills with the hue and runs through the sidebar's ruled edge into the page.
 */
export function SidebarLink({
  to,
  icon: Icon,
  children,
  end,
  hue,
  onHue,
  section,
}: {
  section: SectionKey;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  end?: boolean;
  hue: string;
  onHue: string;
}) {
  const { setOpen } = useSidebar();
  const isActive = sectionFor(useLocation().pathname) === section;

  return (
    <NavLink
      to={to}
      end={end}
      // Dismiss the overlay after navigating; leaving it open would cover the
      // page the user just asked for.
      onClick={() => {
        if (!window.matchMedia(DESKTOP).matches) setOpen(false);
      }}
      aria-current={isActive ? 'page' : undefined}
      className={() =>
        cn(
          'type-caps relative ml-3 flex h-10 items-center gap-3 rounded-l-[var(--radius-control)] border border-r-0 pl-2 pr-4 text-[12.5px] duration-[90ms] [transition-timing-function:steps(2,end)]',
          isActive
            ? cn(hue, onHue, '-mr-px border-[var(--border-strong)] shadow-[var(--shadow-soft)]')
            : 'mr-3 rounded-r-[var(--radius-control)] border-r border-transparent text-[color:var(--text-body)] hover:border-[var(--border-subtle)] hover:bg-[var(--surface-raised)] hover:text-[color:var(--text-strong)]',
        )
      }
    >
      {() => (
        <>
          {/* The divider tab. Active is marked three ways — fill, the row
              breaking through the sidebar rule, and the ink border — so it
              survives greyscale and colour blindness. */}
          <span
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-[3px] border',
              isActive
                ? 'border-current bg-transparent'
                : cn(hue, onHue, 'border-[var(--border-strong)]'),
            )}
            aria-hidden
          >
            <Icon className="size-3.5" />
          </span>
          <span className="truncate">{children}</span>
          {isActive ? <span className="sr-only">(current section)</span> : null}
        </>
      )}
    </NavLink>
  );
}

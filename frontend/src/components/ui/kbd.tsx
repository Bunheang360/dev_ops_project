import { cn } from '@/lib/cn';

/**
 * A keyboard shortcut chip. `aria-hidden` because the surrounding control
 * already names the action; reading "Command K" after "Search" is noise.
 */
export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      aria-hidden
      className={cn(
        'type-data inline-flex h-5 min-w-5 items-center justify-center rounded-[3px] border border-[var(--border-subtle)] surface-muted px-1.5 text-[11.5px] leading-none text-[color:var(--text-body)]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

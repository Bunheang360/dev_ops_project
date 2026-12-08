import { cn } from '@/lib/cn';

/**
 * The WorkSync mark: three divider tabs stepping down a fore edge — the same
 * object the whole interface is built from. Drawn, not lettered, so it holds at
 * favicon size.
 */
export function Logo({
  className,
  showWordmark = true,
}: {
  className?: string;
  showWordmark?: boolean;
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg
        viewBox="0 0 28 32"
        className="h-8 w-7 shrink-0"
        role="img"
        aria-label="WorkSync"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* The leaf the tabs are bound to. */}
        <rect
          x="1"
          y="1"
          width="18"
          height="30"
          rx="1.5"
          className="fill-[var(--surface-raised)] stroke-[var(--ink)]"
          strokeWidth="1.5"
        />
        {/* Three stepped tabs on the fore edge, each a section hue. */}
        <rect
          x="18"
          y="3"
          width="8"
          height="8"
          rx="1.5"
          className="fill-tab-yellow stroke-[var(--ink)]"
          strokeWidth="1.5"
        />
        <rect
          x="18"
          y="12"
          width="8"
          height="8"
          rx="1.5"
          className="fill-tab-orange stroke-[var(--ink)]"
          strokeWidth="1.5"
        />
        <rect
          x="18"
          y="21"
          width="8"
          height="8"
          rx="1.5"
          className="fill-tab-ultramarine stroke-[var(--ink)]"
          strokeWidth="1.5"
        />
        {/* Ruled lines on the leaf. */}
        <path
          d="M5 9h9M5 13h9M5 17h6"
          className="stroke-[var(--ink)]"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </svg>
      {showWordmark ? (
        <span className="type-display text-[22px] tracking-[0.04em]">WorkSync</span>
      ) : null}
    </span>
  );
}

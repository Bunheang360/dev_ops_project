import { forwardRef } from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

const buttonVariants = cva(
  // Manual-tab controls: condensed caps, a hairline of ink, near-square corners.
  // Press is a 1px drop (the leaf meeting the board), not a scale. State changes
  // hinge in two frames rather than easing. Disabled substitutes stock and ink
  // colours instead of lowering opacity, so the label stays legible.
  'type-caps inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] border text-[12.5px] cursor-pointer select-none transition-[background-color,border-color,color,box-shadow,transform] duration-[90ms] [transition-timing-function:steps(2,end)] active:translate-y-px focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus)] data-[inactive]:pointer-events-none data-[inactive]:cursor-not-allowed data-[inactive]:shadow-none data-[inactive]:active:translate-y-0 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        // The one action. Chrome yellow with ink, never two in one region.
        primary:
          'border-[var(--ink)] bg-[var(--fill-primary)] text-[color:var(--on-primary)] hover:bg-brand-300 data-[inactive]:border-[var(--border-subtle)] data-[inactive]:bg-[var(--surface-muted)] data-[inactive]:text-[color:var(--text-muted)]',
        // White leaf with an ink rule; goes solid ink on hover, like the active tab.
        secondary:
          'border-[var(--border-strong)] bg-[var(--surface-raised)] text-[color:var(--text-strong)] hover:bg-[var(--ink)] hover:text-[color:var(--on-ink)] data-[inactive]:border-[var(--border-subtle)] data-[inactive]:bg-[var(--surface-muted)] data-[inactive]:text-[color:var(--text-muted)]',
        ghost:
          'border-transparent text-[color:var(--text-body)] hover:border-[var(--border-subtle)] hover:bg-[var(--surface-muted)] hover:text-[color:var(--text-strong)] data-[inactive]:text-[color:var(--text-muted)]',
        // Vermilion is held out of the tab set: it only ever means "destroys something".
        danger:
          'border-[var(--ink)] bg-vermilion text-white hover:brightness-95 data-[inactive]:border-[var(--border-subtle)] data-[inactive]:bg-[var(--surface-muted)] data-[inactive]:text-[color:var(--text-muted)]',
        link: 'border-transparent px-0 text-[color:var(--text-strong)] underline decoration-brand-500 decoration-2 underline-offset-4 hover:decoration-[var(--ink)] data-[inactive]:text-[color:var(--text-muted)] data-[inactive]:no-underline',
      },
      size: {
        sm: 'h-8 px-3 text-[11.5px] [&_svg]:size-3.5',
        md: 'h-11 px-4 [&_svg]:size-4',
        lg: 'h-12 px-6 text-[13.5px] [&_svg]:size-4',
        icon: 'h-11 w-11 [&_svg]:size-4',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Disables the button and swaps the leading icon for a spinner. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, variant, size, asChild = false, loading = false, children, disabled, ...props },
    ref,
  ) => {
    // asChild composes onto a child element (a router Link, say) instead of
    // wrapping it in a div that would break layout and semantics.
    const Comp = asChild ? Slot : 'button';

    // A loading button keeps its normal colours — it is mid-action, not
    // unavailable — so only a genuinely disabled one gets the substituted look.
    const inactive = disabled && !loading;

    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled || loading}
        data-inactive={inactive || undefined}
        aria-busy={loading || undefined}
        {...props}
      >
        {/* Slot accepts exactly one child, so the spinner is skipped under asChild. */}
        {loading && !asChild ? (
          <>
            <Loader2 className="animate-spin" aria-hidden />
            {children}
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);

Button.displayName = 'Button';

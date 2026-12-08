import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '@/lib/cn';

/**
 * Tooltip, wrapping Radix.
 *
 * Replaces the native `title` attribute, which cannot be styled, does not fire
 * on keyboard focus, and never appears on touch. A tooltip is a *hint*, never
 * the only place information lives — anything essential belongs in the label.
 */

export const TooltipProvider = TooltipPrimitive.Provider;

export function Tooltip({
  content,
  children,
  side = 'top',
  align = 'center',
  className,
  ...props
}: Omit<React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>, 'content'> & {
  content: React.ReactNode;
  children: React.ReactNode;
}) {
  if (!content) return <>{children}</>;

  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          align={align}
          sideOffset={6}
          className={cn(
            'popover-content z-50 max-w-xs rounded-[3px] bg-[var(--ink)] px-2.5 py-1.5 text-xs text-[color:var(--on-ink)]',
            className,
          )}
          {...props}
        >
          {content}
          <TooltipPrimitive.Arrow className="fill-[var(--ink)]" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}

import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/cn';

/** Tabs, wrapping Radix. Radix owns the roving-tabindex and arrow-key behaviour. */

export const Tabs = TabsPrimitive.Root;

export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List
    ref={ref}
    className={cn('flex items-center gap-1 border-b border-[var(--border-subtle)]', className)}
    {...props}
  />
));
TabsList.displayName = 'TabsList';

export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      // The active tab carries both a weight change and an underline, so the
      // state is never signalled by colour alone.
      'type-caps relative -mb-px cursor-pointer rounded-t-[var(--radius-control)] border border-b-0 border-transparent px-3 py-2 text-[12px] text-[color:var(--text-body)] hover:text-[color:var(--text-strong)] focus-visible:outline-2 focus-visible:outline-[var(--focus)] data-[state=active]:border-[var(--border-strong)] data-[state=active]:bg-[var(--surface-raised)] data-[state=active]:text-[color:var(--text-strong)]',
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = 'TabsTrigger';

export const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn('rounded-[var(--radius-control)]', className)}
    {...props}
  />
));
TabsContent.displayName = 'TabsContent';

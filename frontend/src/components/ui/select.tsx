import * as React from 'react';
import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { menuItemClasses, menuPanelClasses } from './menu';

/**
 * Select, wrapping Radix.
 *
 * Native <select> cannot be styled consistently across platforms and looked
 * increasingly out of place next to the rest of the surface. Radix keeps the
 * listbox semantics and type-ahead that the native control gave us for free.
 *
 * Value handling is controlled-only (`value` + `onValueChange`) — every caller
 * in this app already holds the value in state or in the URL.
 */

export const Select = SelectPrimitive.Root;
export const SelectGroup = SelectPrimitive.Group;
export const SelectValue = SelectPrimitive.Value;

export const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      'flex h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 text-sm text-[color:var(--text-strong)] hover:border-[var(--border-strong)] focus:border-[var(--ink)] focus:shadow-[inset_0_0_0_1px_var(--ink)] focus:outline-none disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[color:var(--text-muted)] data-[placeholder]:text-[color:var(--text-muted)]',
      className,
    )}
    {...props}
  >
    {children}
    <SelectPrimitive.Icon asChild>
      <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
));
SelectTrigger.displayName = 'SelectTrigger';

export const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content>
>(({ className, children, position = 'popper', ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      position={position}
      sideOffset={6}
      className={cn(
        menuPanelClasses,
        'max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden',
        className,
      )}
      {...props}
    >
      <SelectPrimitive.Viewport className="max-h-64 overflow-y-auto">
        {children}
      </SelectPrimitive.Viewport>
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
));
SelectContent.displayName = 'SelectContent';

export const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item>
>(({ className, children, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(menuItemClasses, 'justify-between', className)}
    {...props}
  >
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    <SelectPrimitive.ItemIndicator asChild>
      <Check className="size-3.5 shrink-0 text-[color:var(--text-strong)]" aria-hidden />
    </SelectPrimitive.ItemIndicator>
  </SelectPrimitive.Item>
));
SelectItem.displayName = 'SelectItem';

export function SelectLabel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <SelectPrimitive.Label
      className={cn(
        'px-2 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted',
        className,
      )}
      {...props}
    />
  );
}

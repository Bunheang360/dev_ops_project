import * as React from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Dropdown menu, wrapping Radix.
 *
 * Six files were importing @radix-ui/react-dropdown-menu directly and repeating
 * the same content/item class strings by hand, which is how the surface drifts.
 * The panel and item styling now lives here once. Root/Trigger/Portal/Sub are
 * re-exported untouched — they render nothing, so there is nothing to style.
 */

export const Menu = DropdownMenuPrimitive.Root;
export const MenuTrigger = DropdownMenuPrimitive.Trigger;
export const MenuGroup = DropdownMenuPrimitive.Group;

/** Shared panel chrome — also used by Popover and the Select listbox. */
export const menuPanelClasses =
  'popover-content z-50 rounded-[var(--radius-card)] border border-[var(--border-strong)] surface-raised p-1 shadow-[var(--shadow-lift)]';

/** Shared row chrome. `data-[highlighted]` is Radix's keyboard/pointer focus. */
export const menuItemClasses =
  'flex cursor-pointer select-none items-center gap-2 rounded-[3px] px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-[var(--ink)] data-[highlighted]:text-[color:var(--on-ink)] data-[disabled]:pointer-events-none data-[disabled]:text-[color:var(--text-muted)]';

export const menuItemDangerClasses =
  'flex cursor-pointer select-none items-center gap-2 rounded-[3px] px-2 py-1.5 text-sm text-[color:var(--tone-danger-text)] outline-none data-[highlighted]:bg-vermilion data-[highlighted]:text-white';

export const MenuContent = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>
>(({ className, sideOffset = 6, align = 'end', ...props }, ref) => (
  <DropdownMenuPrimitive.Portal>
    <DropdownMenuPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      className={cn(menuPanelClasses, 'w-56', className)}
      {...props}
    />
  </DropdownMenuPrimitive.Portal>
));
MenuContent.displayName = 'MenuContent';

export const MenuItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> & {
    tone?: 'default' | 'danger';
  }
>(({ className, tone = 'default', ...props }, ref) => (
  <DropdownMenuPrimitive.Item
    ref={ref}
    className={cn(tone === 'danger' ? menuItemDangerClasses : menuItemClasses, className)}
    {...props}
  />
));
MenuItem.displayName = 'MenuItem';

export const MenuCheckboxItem = React.forwardRef<
  React.ElementRef<typeof DropdownMenuPrimitive.CheckboxItem>,
  React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.CheckboxItem>
>(({ className, children, ...props }, ref) => (
  <DropdownMenuPrimitive.CheckboxItem
    ref={ref}
    // Staying open on select is the point of a checkbox row — you are usually
    // ticking more than one.
    onSelect={(event) => event.preventDefault()}
    className={cn(menuItemClasses, 'justify-between', className)}
    {...props}
  >
    {children}
    <DropdownMenuPrimitive.ItemIndicator asChild>
      <Check className="size-3.5 shrink-0 text-[color:var(--text-strong)]" aria-hidden />
    </DropdownMenuPrimitive.ItemIndicator>
  </DropdownMenuPrimitive.CheckboxItem>
));
MenuCheckboxItem.displayName = 'MenuCheckboxItem';

export function MenuLabel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <DropdownMenuPrimitive.Label
      className={cn(
        'type-caps px-2 py-1.5 text-[11.5px] text-[color:var(--text-muted)]',
        className,
      )}
      {...props}
    />
  );
}

export function MenuSeparator({ className }: { className?: string }) {
  return (
    <DropdownMenuPrimitive.Separator
      className={cn('my-1 h-px bg-[var(--border-subtle)]', className)}
    />
  );
}

/** Empty-list filler, so a menu never renders as a bare 6px box. */
export function MenuEmpty({ children }: { children: React.ReactNode }) {
  return <p className="px-2 py-1.5 text-xs text-muted">{children}</p>;
}

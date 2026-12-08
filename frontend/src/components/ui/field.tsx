import { forwardRef, useId, useState } from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * A labelled form field.
 *
 * Every rule the design system calls non-negotiable is built in here rather than
 * left to each form to remember:
 *  - a real <label>, never a placeholder standing in for one
 *  - the error rendered below its own field, in role="alert" so it is announced
 *  - aria-invalid and aria-describedby wired to the message
 *  - password fields get a show/hide toggle
 */

export const Label = forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & { required?: boolean }
>(({ className, children, required, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(
      'type-caps block text-[11.5px] leading-snug text-[color:var(--text-body)]',
      className,
    )}
    {...props}
  >
    {children}
    {required ? (
      <span className="ml-0.5 text-vermilion" aria-hidden>
        *
      </span>
    ) : null}
  </LabelPrimitive.Root>
));
Label.displayName = 'Label';

export const inputClasses =
  'w-full rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2.5 text-sm text-[color:var(--text-strong)] placeholder:text-[color:var(--text-muted)] focus:border-[var(--ink)] focus:bg-brand-50 focus:shadow-[inset_0_0_0_1px_var(--ink)] focus:outline-none dark:focus:bg-[var(--surface-raised)] disabled:cursor-not-allowed disabled:bg-[var(--surface-muted)] disabled:text-[color:var(--text-muted)] aria-[invalid=true]:border-vermilion aria-[invalid=true]:shadow-[inset_0_0_0_1px_var(--color-vermilion)]';

/**
 * Same chrome as `inputClasses`, minus the fixed height and with the resize
 * handle constrained to the vertical axis — a horizontally resizable textarea
 * breaks every layout it sits in.
 */
export const textareaClasses = `${inputClasses} resize-y`;

export interface FieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id'> {
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(
  ({ label, error, hint, required, className, type = 'text', ...props }, ref) => {
    const id = useId();
    const errorId = `${id}-error`;
    const hintId = `${id}-hint`;
    const [revealed, setRevealed] = useState(false);

    const isPassword = type === 'password';
    const resolvedType = isPassword && revealed ? 'text' : type;

    return (
      <div className="space-y-1.5">
        <Label htmlFor={id} required={required}>
          {label}
        </Label>

        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={resolvedType}
            aria-invalid={error ? true : undefined}
            aria-describedby={cn(error && errorId, hint && !error && hintId) || undefined}
            className={cn(inputClasses, isPassword && 'pr-11', className)}
            {...props}
          />

          {isPassword ? (
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              // aria-pressed communicates the toggle state; tabIndex -1 keeps the
              // toggle out of the tab path between fields, where it is noise.
              aria-pressed={revealed}
              aria-label={revealed ? 'Hide password' : 'Show password'}
              className="absolute right-1 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-[var(--radius-control)] text-[color:var(--text-muted)] transition-colors hover:text-[color:var(--text-strong)] cursor-pointer"
            >
              {revealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          ) : null}
        </div>

        {error ? (
          <p id={errorId} role="alert" className="text-xs text-[color:var(--tone-danger-text)]">
            {error}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-xs text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);

Field.displayName = 'Field';

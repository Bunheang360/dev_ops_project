import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from './api';

/**
 * Maps a server error onto a react-hook-form. Field-level messages from the zod
 * pipe attach to their own inputs (with `shouldFocus`, which moves focus to the
 * first invalid field as the accessibility rules require); anything else becomes
 * a form-level message shown above the submit button.
 *
 * Returns the form-level message, or null when every error landed on a field.
 */
export function applyApiErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: readonly Path<T>[],
): string {
  if (!(error instanceof ApiError)) {
    return 'Something went wrong on our end. Try again in a moment.';
  }

  const fields = error.fields;
  if (fields) {
    let focused = false;
    for (const [name, message] of Object.entries(fields)) {
      if (!knownFields.includes(name as Path<T>)) continue;
      setError(name as Path<T>, { type: 'server', message }, { shouldFocus: !focused });
      focused = true;
    }
    // Every message found a home; no need to repeat one at form level.
    if (focused) return '';
  }

  return error.message;
}

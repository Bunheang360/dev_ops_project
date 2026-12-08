import { Alert } from '@/components/ui/alert';

/**
 * Form-level error. Thin wrapper over `Alert` so auth forms keep a single,
 * obvious call site; the announcement role and the icon-with-colour rule live
 * in the primitive.
 */
export function FormAlert({ message }: { message: string }) {
  if (!message) return null;
  return <Alert tone="danger">{message}</Alert>;
}

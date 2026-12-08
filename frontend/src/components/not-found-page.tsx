import { Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, EmptyState } from '@/components/ui/primitives';

/**
 * Replaces a silent `<Navigate to="/">` on unmatched routes. Redirecting a
 * mistyped or dead link straight to the dashboard hides that anything was
 * wrong — the user assumes the link worked and the content vanished.
 */
export function NotFoundPage() {
  return (
    <div className="mx-auto w-full max-w-lg py-10">
      <Card>
        <EmptyState
          icon={Compass}
          title="Page not found"
          description="That link doesn't point anywhere in this workspace. It may have been deleted, or the address may be off by a character."
          action={
            <Button asChild variant="secondary">
              <Link to="/">Back to dashboard</Link>
            </Button>
          }
        />
      </Card>
    </div>
  );
}

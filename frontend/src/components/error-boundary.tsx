import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardBody } from '@/components/ui/primitives';

interface Props {
  children: ReactNode;
  /**
   * Changing this value resets the boundary. Pass the route key so navigating
   * away from a crashed screen clears it, instead of stranding the user on an
   * error page that outlives its cause.
   */
  resetKey?: string;
  fallback?: (error: Error, reset: () => void) => ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * Catches render-phase throws.
 *
 * Without one of these anywhere in the tree, a single bad render unmounts the
 * whole app and leaves a blank page with no way back. React has no hook
 * equivalent — an error boundary must still be a class.
 *
 * Note this does *not* catch errors in event handlers, async callbacks, or
 * outside the React render cycle; those surface as toasts from the mutation
 * layer instead.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidUpdate(prev: Props) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // No error-reporting service is wired up yet; the console is the only place
    // the component stack survives, and losing it makes these unfixable.
    console.error('Unhandled render error', error, info.componentStack);
  }

  reset = () => this.setState({ error: null });

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    if (this.props.fallback) return this.props.fallback(error, this.reset);

    return (
      <div className="mx-auto w-full max-w-lg py-10">
        <Card>
          <CardBody className="flex flex-col items-center text-center">
            <span className="flex size-12 items-center justify-center rounded-[var(--radius-card)] bg-[var(--tone-danger-bg)] text-[color:var(--tone-danger-text)]">
              <TriangleAlert className="size-5" aria-hidden />
            </span>
            <h1 className="type-caps mt-4 text-[14px]">Something broke on this screen</h1>
            <p className="mt-1.5 text-sm text-muted">
              The rest of the app is still fine. Try again, and if it keeps happening, reload the
              page.
            </p>
            {/* The message is shown but not the stack — it is the only clue the
                user can pass on when reporting this. */}
            <p
              className="mt-3 max-w-full truncate font-mono text-xs text-muted"
              title={error.message}
            >
              {error.message}
            </p>
            <div className="mt-5 flex gap-2">
              <Button variant="secondary" size="sm" onClick={this.reset}>
                <RotateCcw aria-hidden />
                Try again
              </Button>
              <Button variant="ghost" size="sm" onClick={() => window.location.reload()}>
                Reload page
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>
    );
  }
}

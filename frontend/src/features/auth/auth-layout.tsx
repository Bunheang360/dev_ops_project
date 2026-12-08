import { Logo } from '@/components/logo';
import { cn } from '@/lib/cn';

const DIVISIONS = [
  { label: 'Boards', line: 'columns, tasks, live updates', hue: 'bg-tab-orange' },
  { label: 'Docs', line: 'one document per project', hue: 'bg-tab-grass' },
  { label: 'Analytics', line: 'workload by person and priority', hue: 'bg-tab-ultramarine' },
  { label: 'Members', line: 'roles from viewer to owner', hue: 'bg-tab-violet' },
];

/**
 * Every signed-out screen: the manual's title page. The form is a white leaf on
 * the right; the left page states what the product is and lists its divisions
 * in their tab colours — the same colours the app uses once you are inside.
 *
 * The form comes first in the DOM so keyboard and screen-reader users reach the
 * task before the description; CSS order puts the description on the left.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,34rem)] lg:pr-[var(--tab-rail-width)]">
      {/* ---------------------------------------------------------------- form */}
      <div className="flex flex-col px-5 py-6 sm:px-10 lg:order-2 lg:border-x lg:border-[var(--border-strong)] lg:surface-board lg:py-10">
        <a href="/" className="inline-flex w-fit rounded-[var(--radius-control)] lg:hidden">
          <Logo />
        </a>

        <div className="flex flex-1 items-center justify-center py-8">
          <div className="leaf w-full max-w-[27rem] p-6 sm:p-8">
            <h1 className="type-display text-[38px] sm:text-[44px]">{title}</h1>
            {subtitle ? <p className="type-read mt-3 text-[16px] text-body">{subtitle}</p> : null}
            <div className="mt-7">{children}</div>
          </div>
        </div>

        {footer ? <div className="text-center text-sm text-body">{footer}</div> : null}
      </div>

      {/* ------------------------------------------------------- title page */}
      <aside className="hidden flex-col justify-between px-12 py-10 lg:order-1 lg:flex xl:px-16">
        <a href="/" className="inline-flex w-fit rounded-[var(--radius-control)]">
          <Logo />
        </a>

        <div className="max-w-[40rem] py-10">
          <p className="type-display text-[clamp(3.5rem,6.2vw,6rem)]">Plan, track and ship work.</p>
          <p className="type-read mt-6 max-w-[34rem] text-[19px] text-body">
            Boards, task assignment, project docs and reporting for a team — behind one sign-in and
            one set of permissions.
          </p>
        </div>

        {/* The contents page: each division of the product, in its tab colour. */}
        <ol className="max-w-[40rem] border-t border-[var(--border-strong)]">
          {DIVISIONS.map(({ label, line, hue }) => (
            <li
              key={label}
              className="flex items-baseline gap-3 border-b border-[var(--border-subtle)] py-3"
            >
              <span
                className={cn(
                  'size-3.5 shrink-0 translate-y-px rounded-[2px] border border-[var(--border-strong)]',
                  hue,
                )}
                aria-hidden
              />
              <span className="type-caps w-24 shrink-0 text-[13px]">{label}</span>
              <span
                className="min-w-6 flex-1 -translate-y-[3px] border-b-2 border-dotted border-[var(--border-subtle)]"
                aria-hidden
              />
              <span className="shrink-0 text-[14px] text-body">{line}</span>
            </li>
          ))}
        </ol>
      </aside>

      {/* The fore edge, as in the app: divider boards stepping out behind the
          form column's ruled edge, the first (Dashboard yellow) pulled out. */}
      <div
        className="absolute inset-y-0 right-0 hidden w-[var(--tab-rail-width)] lg:flex"
        aria-hidden
      >
        <span className="w-1.5 shrink-0 border-r border-[var(--border-strong)] bg-tab-yellow" />
        <span className="flex flex-1 flex-col gap-px py-3">
          {[
            'bg-tab-yellow',
            'bg-tab-orange',
            'bg-tab-grass',
            'bg-tab-ultramarine',
            'bg-tab-violet',
            'bg-tab-sienna',
          ].map((hue, index) => (
            <span
              key={hue}
              className={cn(
                'flex-1 rounded-r-[var(--radius-control)] border border-l-0 border-[var(--border-strong)]',
                hue,
                index === 0 ? 'w-full' : 'w-[calc(100%-0.5rem)]',
              )}
            />
          ))}
        </span>
      </div>
    </div>
  );
}

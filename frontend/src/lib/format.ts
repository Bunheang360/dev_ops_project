const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 60 * 60 * 1000],
  ['month', 30 * 24 * 60 * 60 * 1000],
  ['week', 7 * 24 * 60 * 60 * 1000],
  ['day', 24 * 60 * 60 * 1000],
  ['hour', 60 * 60 * 1000],
  ['minute', 60 * 1000],
];

/**
 * "3 hours ago" / "in 2 days". Localised through Intl rather than hand-written,
 * so it follows the browser's locale instead of assuming English.
 */
export function relativeTime(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  const diff = date.getTime() - Date.now();

  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return rtf.format(Math.round(diff / ms), unit);
  }
  return 'just now';
}

/** Calendar days between today and `input`, ignoring the time of day. */
export function daysUntil(input: string): number {
  const target = new Date(input);
  target.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

export interface DueDateDisplay {
  label: string;
  /** Overdue and due-today are the only states worth colouring. */
  tone: 'overdue' | 'soon' | 'normal';
}

export function formatDueDate(input: string): DueDateDisplay {
  const days = daysUntil(input);
  if (days < 0)
    return { label: days === -1 ? 'Yesterday' : `${Math.abs(days)} days overdue`, tone: 'overdue' };
  if (days === 0) return { label: 'Today', tone: 'soon' };
  if (days === 1) return { label: 'Tomorrow', tone: 'soon' };
  if (days <= 7) return { label: `In ${days} days`, tone: 'soon' };
  return {
    label: new Date(input).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
    tone: 'normal',
  };
}

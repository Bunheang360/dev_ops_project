/**
 * Trello-style fractional-index ordering, shared by columns and tasks. A new
 * item appended goes past the last position by a fixed gap; an item dropped
 * between two neighbours takes their midpoint. Good enough until a single
 * column sees thousands of reorders, at which point a rebalance pass
 * (renumber to even multiples of GAP) is the fix — not needed yet.
 */
const GAP = 1024;

export function positionBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return GAP;
  if (before === null) return after! / 2;
  if (after === null) return before + GAP;
  return (before + after) / 2;
}

export function nextPosition(lastPosition: number | null): number {
  return lastPosition === null ? GAP : lastPosition + GAP;
}

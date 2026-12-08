/** Deterministic tint per user, so the same person is the same colour everywhere. */
const avatarTints = [
  'bg-tab-orange text-[oklch(0.18_0.01_80)]',
  'bg-tab-ultramarine text-white',
  'bg-tab-yellow text-[oklch(0.2_0.01_80)]',
  'bg-tab-grass text-white',
  'bg-tab-violet text-white',
  'bg-tab-sienna text-white',
];

export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function tintFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return avatarTints[hash % avatarTints.length]!;
}

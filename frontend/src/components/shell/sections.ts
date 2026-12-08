import {
  BarChart3,
  FileText,
  FolderKanban,
  LayoutDashboard,
  ShieldCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';

/**
 * The manual's divisions. Each area of the product is a divider with its own
 * hue: the sidebar index, the fore-edge tab rail and the empty states all read
 * the colour from here, so a section is recognisable before its title is read.
 */
export type SectionKey = 'dashboard' | 'projects' | 'docs' | 'analytics' | 'members' | 'security';

export interface Section {
  key: SectionKey;
  label: string;
  to: string;
  icon: LucideIcon;
  /** Tailwind background class for the divider hue. */
  hue: string;
  /** Text colour that reads on that hue. */
  onHue: string;
  end?: boolean;
}

export const SECTIONS: Section[] = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    to: '/',
    icon: LayoutDashboard,
    hue: 'bg-tab-yellow',
    onHue: 'text-[oklch(0.2_0.01_80)]',
    end: true,
  },
  {
    key: 'projects',
    label: 'Projects',
    to: '/projects',
    icon: FolderKanban,
    hue: 'bg-tab-orange',
    onHue: 'text-[oklch(0.18_0.01_80)]',
  },
  {
    key: 'docs',
    label: 'Docs',
    to: '/docs',
    icon: FileText,
    hue: 'bg-tab-grass',
    onHue: 'text-white',
  },
  {
    key: 'analytics',
    label: 'Analytics',
    to: '/analytics',
    icon: BarChart3,
    hue: 'bg-tab-ultramarine',
    onHue: 'text-white',
  },
  {
    key: 'members',
    label: 'Members',
    to: '/settings/members',
    icon: Users,
    hue: 'bg-tab-violet',
    onHue: 'text-white',
  },
  {
    key: 'security',
    label: 'Security',
    to: '/settings/security',
    icon: ShieldCheck,
    hue: 'bg-tab-sienna',
    onHue: 'text-white',
  },
];

/** Which divider the current URL belongs to. A project's doc page is filed under Docs. */
export function sectionFor(pathname: string): SectionKey {
  if (/^\/projects\/[^/]+\/docs/.test(pathname) || pathname.startsWith('/docs')) return 'docs';
  if (pathname.startsWith('/projects')) return 'projects';
  if (pathname.startsWith('/analytics')) return 'analytics';
  if (pathname.startsWith('/settings/members')) return 'members';
  if (pathname.startsWith('/settings/security')) return 'security';
  return 'dashboard';
}

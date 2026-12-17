import {
  IoAddCircleOutline,
  IoAlbumsOutline,
  IoAppsOutline,
  IoBookOutline,
  IoCardOutline,
  IoColorFilterOutline,
  IoColorPaletteOutline,
  IoCompassOutline,
  IoDiamondOutline,
  IoDocumentTextOutline,
  IoFlagOutline,
  IoFolderOpenOutline,
  IoGiftOutline,
  IoHelpCircleOutline,
  IoHomeOutline,
  IoKeyOutline,
  IoLayersOutline,
  IoLibraryOutline,
  IoMegaphoneOutline,
  IoPeopleOutline,
  IoPersonCircleOutline,
  IoPulseOutline,
  IoRocketOutline,
  IoBusinessOutline,
  IoSchoolOutline,
  IoSettingsOutline,
  IoShareSocialOutline,
  IoSparklesOutline,
  IoStatsChartOutline,
  IoToggleOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import type { FeatureNavEntry } from '../../features/types';
import type { ShellNavItem, UserMenuItem } from '../../ui/layout/AppShell';

/** Always-on learner destinations; feature tools are appended from the registry. */
const LEARNER_CORE: ShellNavItem[] = [
  { label: 'Home', to: '/', icon: <IoHomeOutline /> },
  { label: 'Skills Quest', to: '/skill-quest', icon: <IoRocketOutline /> },
  { label: 'Resources', to: '/packs', icon: <IoBookOutline /> },
  { label: 'Past Papers', to: '/past-papers', icon: <IoDocumentTextOutline /> },
];

/** Where "View all tools" goes when the hub is not in the registry (its flag is off). */
const TOOLS_HUB_PATH = '/tools';

/**
 * Home · Skills Quest · Resources · Past Papers · Tools & Games, with the tools themselves in a
 * dropdown under the last of those rather than spread along the bar or hidden in the drawer.
 * The list comes from the feature registry, so a tool that ships appears here with no second
 * list to keep in step, and one whose flag is off stays visible with its "Coming soon" badge.
 */
export function buildLearnerNav(entries: FeatureNavEntry[]): ShellNavItem[] {
  const hub = entries.find((entry) => entry.featureKey === 'tools-hub');
  const tools = entries
    .filter((entry) => entry.featureKey !== 'tools-hub')
    .map((entry) => ({
      label: entry.label,
      to: entry.path,
      icon: <IoSparklesOutline />,
      comingSoon: !entry.enabled,
    }));

  return [
    ...LEARNER_CORE,
    {
      label: hub?.label ?? 'Tools & Games',
      to: hub?.path ?? TOOLS_HUB_PATH,
      icon: <IoAppsOutline />,
      children: [
        { label: 'View all tools', to: hub?.path ?? TOOLS_HUB_PATH, icon: <IoAppsOutline /> },
        ...tools,
      ],
    },
  ];
}

/** Admin console rail, mirroring the legacy sidebar order. */
const ADMIN_CORE: ShellNavItem[] = [
  // Overview
  { label: 'Metrics', to: '/admin/dashboard', icon: <IoStatsChartOutline />, end: true },
  { label: 'Users & roles', to: '/admin/users', icon: <IoPeopleOutline /> },
  { label: 'Mistake Reports', to: '/admin/mistake-reports', icon: <IoFlagOutline /> },
  // Content
  { label: 'Content Manager', to: '/admin/content', icon: <IoLibraryOutline /> },
  { label: 'Resources', to: '/admin/resources', icon: <IoFolderOpenOutline /> },
  { label: 'Flashcards', to: '/admin/flashcards', icon: <IoLayersOutline /> },
  { label: 'Skill Quest', to: '/admin/skill-quest', icon: <IoRocketOutline />, end: true },
  { label: 'Skill Quest Browser', to: '/admin/skill-quest/browse', icon: <IoCompassOutline /> },
  { label: 'Create Study Pack', to: '/admin/packs', icon: <IoAddCircleOutline />, end: true },
  { label: 'Manage Packs', to: '/admin/manage-packs', icon: <IoAlbumsOutline />, isActive: ({ pathname }) => pathname === '/admin/manage-packs' || /^\/admin\/packs\/[^/]+$/.test(pathname) },
  { label: 'Past Papers', to: '/admin/past-papers', icon: <IoDocumentTextOutline /> },
  { label: 'Worksheet templates', to: '/admin/worksheet-templates', icon: <IoColorPaletteOutline /> },
  { label: 'Promotions', to: '/admin/promos', icon: <IoMegaphoneOutline /> },
  // Platform
  { label: 'API Keys', to: '/admin/api-keys', icon: <IoKeyOutline /> },
  { label: 'Site Settings', to: '/admin/site-settings', icon: <IoSettingsOutline /> },
  { label: 'UI Gallery', to: '/admin/ui', icon: <IoColorPaletteOutline />, end: true },
  { label: 'Design Tokens', to: '/admin/ui/tokens', icon: <IoColorFilterOutline /> },
  // Sprint 2 — placeholders until schools, flags and the engine console land.
  { label: 'Schools', to: '/admin/schools', icon: <IoSchoolOutline />, comingSoon: true },
  { label: 'Feature flags', to: '/admin/feature-flags', icon: <IoToggleOutline />, comingSoon: true },
  { label: 'Engine status', to: '/admin/engine-status', icon: <IoPulseOutline />, comingSoon: true },
];

export function buildAdminNav(entries: FeatureNavEntry[]): ShellNavItem[] {
  const tools = entries.map((entry) => ({ label: entry.label, to: entry.path, icon: <IoAppsOutline />, comingSoon: !entry.enabled }));
  return [...ADMIN_CORE, ...tools];
}

/**
 * Account menu entries. Parents, teachers and school admins use their hubs — not the learner
 * profile or rewards (#426, #430, #540). Parents and teachers may open a read-only
 * authorised leaderboard — they never compete (#544).
 */
export function userMenuItemsFor(role?: string | null, emailVerified = true, hasPlan = true): UserMenuItem[] {
  let items: UserMenuItem[];
  if (role === 'parent') {
    items = [
      { id: 'family', label: 'Your children', to: '/parent', icon: <IoPeopleOutline /> },
      { id: 'leaderboard', label: "Children's leaderboard", to: '/leaderboard', icon: <IoTrophyOutline /> },
    ];
  } else if (role === 'teacher') {
    items = [
      { id: 'teacher-home', label: 'Teacher home', to: '/teacher', icon: <IoSchoolOutline /> },
      { id: 'leaderboard', label: 'Class leaderboard', to: '/leaderboard', icon: <IoTrophyOutline /> },
    ];
  } else if (role === 'school_admin') {
    items = [{ id: 'school-home', label: 'School dashboard', to: '/school', icon: <IoBusinessOutline /> }];
  } else {
    items = [
      { id: 'profile', label: 'My profile', to: '/profile', icon: <IoPersonCircleOutline /> },
      { id: 'rewards', label: 'Rewards Centre', to: '/rewards', icon: <IoGiftOutline /> },
      { id: 'leaderboard', label: 'Leaderboard', to: '/leaderboard', icon: <IoTrophyOutline /> },
    ];
  }
  if (role === 'platform_admin') {
    items.push({ id: 'admin', label: 'Admin console', to: '/admin/dashboard', icon: <IoStatsChartOutline /> });
  }
  items.push(
    /*
     * One slot, two labels, and never both at once.
     *
     * Somebody already paying has nothing to unlock, and somebody on no plan has no billing to
     * read — a parent on Family Access was being offered both, which is the screen that prompted
     * this. Billing is still here for every role, because every role can hold a plan and the one
     * whose payment just failed needs it more than anybody (#780).
     *
     * `hasPlan` defaults to true so the menu shows Billing while the answer is still in flight.
     * Guessing the other way would flash "Unlock Premium" at a paying customer on every load and
     * briefly hide the page they came to find.
     */
    hasPlan
      ? { id: 'billing', label: 'Subscription & Billing', to: '/billing', icon: <IoCardOutline /> }
      : {
          id: 'unlock-premium',
          label: 'Unlock Premium',
          // Parents choose a plan on their own hub's picker, which knows about child profiles;
          // everybody else goes to the pricing page.
          to: role === 'parent' ? '/parent/subscription' : '/pricing',
          icon: <IoDiamondOutline />,
        },
    // Every role, because every role should at least know the programme exists (#808).
    {
      id: 'affiliates',
      label: 'Affiliate programme',
      to: '/affiliates',
      icon: <IoShareSocialOutline />,
      // Marked rather than hidden or disabled (#814): an unverified account can still read the
      // programme, and the badge is what tells them why they cannot register a company yet.
      ...(emailVerified ? {} : { badge: 'Unverified' }),
    },
    { id: 'settings', label: 'Settings', to: '/settings', icon: <IoSettingsOutline /> },
    { id: 'help', label: 'Help', to: '/how-it-works', icon: <IoHelpCircleOutline /> },
  );
  return items;
}

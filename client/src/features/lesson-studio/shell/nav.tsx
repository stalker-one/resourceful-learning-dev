/**
 * The studio's navigation (design slides 12–13): Today, then Teaching, Planning and Resources.
 * Teaching comes first because teachers start from their classes and timetable (#1267).
 * A page joins the menu only once it works (slide 21: "only display features once functional").
 */

import type { ReactNode } from 'react';
import {
  IoCalendarOutline,
  IoChatbubbleEllipsesOutline,
  IoDocumentTextOutline,
  IoFileTrayFullOutline,
  IoHelpCircleOutline,
  IoHomeOutline,
  IoLayersOutline,
  IoLibraryOutline,
  IoPeopleOutline,
  IoSparklesOutline,
} from 'react-icons/io5';

export const ROOT = '/lesson-studio';

export type NavGroup = 'top' | 'planning' | 'teaching' | 'resources';

export type NavItem = {
  key: string;
  label: string;
  /** Path under `/lesson-studio`; '' is Today. */
  path: string;
  icon: ReactNode;
  group: NavGroup;
  /** Its label in the phone tab bar, when it has a place there. */
  tab?: string;
};

export const NAV_ITEMS: NavItem[] = [
  { key: 'today', label: 'Today', path: '', icon: <IoHomeOutline />, group: 'top', tab: 'Home' },
  { key: 'classes', label: 'Class Profiles', path: 'classes', icon: <IoPeopleOutline />, group: 'teaching', tab: 'Classes' },
  { key: 'timetable', label: 'My Timetable', path: 'timetable', icon: <IoCalendarOutline />, group: 'teaching', tab: 'Timetable' },
  { key: 'evaluations', label: 'Lesson Evaluations', path: 'evaluations', icon: <IoChatbubbleEllipsesOutline />, group: 'teaching' },
  { key: 'planner', label: 'Lesson Planner', path: 'plan', icon: <IoSparklesOutline />, group: 'planning', tab: 'Plan' },
  { key: 'lessons', label: 'My Lessons', path: 'lessons', icon: <IoDocumentTextOutline />, group: 'planning' },
  { key: 'schemes', label: 'Schemes of Learning', path: 'schemes', icon: <IoLibraryOutline />, group: 'planning' },
  { key: 'my-schemes', label: 'My Schemes of Learning', path: 'my-schemes', icon: <IoFileTrayFullOutline />, group: 'planning' },
  { key: 'templates', label: 'Templates', path: 'templates', icon: <IoLayersOutline />, group: 'resources' },
  { key: 'guide', label: 'Guide', path: 'guide', icon: <IoHelpCircleOutline />, group: 'resources' },
];

/** The phone tab bar keeps its own order: Home, Plan, Timetable, Classes, then More. */
export const TAB_ORDER = ['today', 'planner', 'timetable', 'classes'];

export const GROUP_LABELS: Record<NavGroup, string> = {
  top: '',
  planning: 'Planning',
  teaching: 'Teaching',
  resources: 'Resources',
};

export const studioPath = (path = ''): string => (path ? `${ROOT}/${path}` : ROOT);

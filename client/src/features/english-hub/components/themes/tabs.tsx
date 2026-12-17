import type { ReactNode } from 'react';
import { IoBookOutline, IoChatbubbleEllipsesOutline, IoSchoolOutline, IoTrendingUpOutline } from 'react-icons/io5';

export type ThemeTab = 'overview' | 'tracker' | 'evidence' | 'exam';

export const THEME_TABS: { key: ThemeTab; label: string; icon: ReactNode }[] = [
  { key: 'overview', label: 'Overview', icon: <IoBookOutline aria-hidden /> },
  { key: 'tracker', label: 'Theme Tracker', icon: <IoTrendingUpOutline aria-hidden /> },
  { key: 'evidence', label: 'Key Evidence', icon: <IoChatbubbleEllipsesOutline aria-hidden /> },
  { key: 'exam', label: 'Exam Focus', icon: <IoSchoolOutline aria-hidden /> },
];

export function isThemeTab(value: string | null): value is ThemeTab {
  return THEME_TABS.some((t) => t.key === value);
}

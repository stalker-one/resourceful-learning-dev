import type { ReactNode } from 'react';
import {
  IoChatbubbleEllipsesOutline,
  IoLayersOutline,
  IoPeopleOutline,
  IoPersonOutline,
  IoSchoolOutline,
  IoTrendingUpOutline,
} from 'react-icons/io5';

export type CharacterTab = 'overview' | 'journey' | 'quotes' | 'relationships' | 'analysis' | 'exam';

export const CHARACTER_TABS: { key: CharacterTab; label: string; icon: ReactNode }[] = [
  { key: 'overview', label: 'Overview', icon: <IoPersonOutline aria-hidden /> },
  { key: 'journey', label: 'Journey', icon: <IoTrendingUpOutline aria-hidden /> },
  { key: 'quotes', label: 'Quotes', icon: <IoChatbubbleEllipsesOutline aria-hidden /> },
  { key: 'relationships', label: 'Relationships', icon: <IoPeopleOutline aria-hidden /> },
  { key: 'analysis', label: 'Analysis', icon: <IoLayersOutline aria-hidden /> },
  { key: 'exam', label: 'Exam Practice', icon: <IoSchoolOutline aria-hidden /> },
];

export function isCharacterTab(value: string | null): value is CharacterTab {
  return CHARACTER_TABS.some((t) => t.key === value);
}

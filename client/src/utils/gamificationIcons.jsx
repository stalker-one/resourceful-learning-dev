import {
  IoStarOutline,
  IoBookOutline,
  IoFlameOutline,
  IoFlagOutline,
  IoTrophyOutline,
  IoMedalOutline,
} from 'react-icons/io5';

export const GAMIFICATION_ICONS = {
  star: IoStarOutline,
  book: IoBookOutline,
  flame: IoFlameOutline,
  flag: IoFlagOutline,
  trophy: IoTrophyOutline,
  'medal-bronze': IoMedalOutline,
  'medal-silver': IoMedalOutline,
  'medal-gold': IoMedalOutline,
};

export function GamificationIcon({ name, className = '' }) {
  const Icon = GAMIFICATION_ICONS[name];
  if (!Icon) return null;
  return <Icon className={className} aria-hidden />;
}

export function isGamificationIconKey(value) {
  return typeof value === 'string' && value in GAMIFICATION_ICONS;
}

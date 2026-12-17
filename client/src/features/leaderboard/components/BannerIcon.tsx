import {
  IoBusiness,
  IoGlobeOutline,
  IoPeople,
  IoSchool,
  IoSparkles,
  IoStar,
  IoStatsChart,
  IoSunny,
} from 'react-icons/io5';
import { SCOPE_THEMES } from '../../../utils/leaderboard.js';

function themeIconClass(theme: string) {
  return (SCOPE_THEMES as Record<string, { bannerIcon?: string }>)[theme]?.bannerIcon || 'text-violet-500';
}

export function BannerIcon({ theme, icon }: { theme: string; icon: string }) {
  const cls = themeIconClass(theme);
  if (icon === 'people') return <IoPeople className={`text-xl ${cls}`} />;
  if (icon === 'school') return <IoSchool className={`text-xl ${cls}`} />;
  if (icon === 'class') return <IoBusiness className={`text-xl ${cls}`} />;
  return <IoGlobeOutline className={`text-xl ${cls}`} />;
}

export function MeCardIcon({ theme }: { theme: string }) {
  const cls = themeIconClass(theme);
  if (theme === 'purple') return <IoSparkles className={`text-3xl ${cls}`} />;
  if (theme === 'green') return <IoStatsChart className={`text-3xl ${cls}`} />;
  if (theme === 'blue') return <IoStar className={`text-3xl ${cls}`} />;
  return <IoSunny className={`text-3xl ${cls}`} />;
}

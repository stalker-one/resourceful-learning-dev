import { GamificationIcon, isGamificationIconKey } from '../../utils/gamificationIcons.jsx';

export const DEFAULT_AVATARS = [
  { id: 'profile-1', src: '/images/profile-1.jpeg', label: 'AI Tutor', type: 'image' },
  { id: 'profile-2', src: '/images/profile-2.jpeg', label: 'Explorer', type: 'image' },
  { id: 'profile-3', src: '/images/profile-3.jpeg', label: 'Achiever', type: 'image' },
  { id: 'profile-4', src: '/images/profile-4.jpeg', label: 'Scholar', type: 'image' },
  { id: 'profile-5', src: '/images/profile-5.jpeg', label: 'Champion', type: 'image' },
];

export const isImageAvatar = (src: string) => /^(\/|https?:|data:)/i.test(String(src || ''));
export const isCharacterAvatar = (src: string) => DEFAULT_AVATARS.some((a) => a.src === src);
export { isGamificationIconKey, GamificationIcon };

export const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function londonParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || '';
  return {
    year: Number(get('year')),
    month: Number(get('month')),
    day: Number(get('day')),
    weekday: get('weekday'),
  };
}

/** Calendar date in Europe/London as YYYY-MM-DD. */
export function dateKeyLondon(now = new Date()) {
  const { year, month, day } = londonParts(now);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function startOfWeek(d: Date) {
  const { year, month, day, weekday } = londonParts(d);
  const idx = DAY_LABELS.indexOf(weekday as (typeof DAY_LABELS)[number]);
  const offset = idx >= 0 ? -idx : 0;
  return new Date(year, month - 1, day + offset, 12, 0, 0, 0);
}

export function dateKey(d: Date) {
  const { year, month, day } = londonParts(d);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function dayLabel(d: Date) {
  const weekday = londonParts(d).weekday;
  return DAY_LABELS.includes(weekday as (typeof DAY_LABELS)[number]) ? weekday : 'Mon';
}

export function dayName(d: Date) {
  const short = dayLabel(d);
  return DAY_NAMES[DAY_LABELS.indexOf(short)] || 'Monday';
}

/** Monday–Sunday range in Europe/London, so the label matches the columns. */
export function weekRangeLabel(days: Date[]) {
  const start = days[0];
  const end = days[6];
  if (!start || !end) return '';
  const a = londonParts(start);
  const b = londonParts(end);
  const month = (n: number) =>
    new Date(2000, n - 1, 1).toLocaleString('en-GB', { month: 'short' });
  if (a.month === b.month && a.year === b.year) {
    return `${a.day}–${b.day} ${month(b.month)} ${b.year}`;
  }
  return `${a.day} ${month(a.month)} – ${b.day} ${month(b.month)} ${b.year}`;
}

export function weekDaysFrom(start: Date) {
  const { year, month, day } = londonParts(start);
  return Array.from({ length: 7 }, (_, i) => new Date(year, month - 1, day + i, 12, 0, 0, 0));
}

export function compactMins(minutes: number): string {
  const n = Math.max(0, Math.round(Number(minutes) || 0));
  if (n < 60) return `${n}m`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function fmtTime(t?: string) {
  if (!t) return '';
  const [h, m] = String(t).split(':').map(Number);
  if (Number.isNaN(h)) return '';
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m || 0).padStart(2, '0')} ${ampm}`;
}

export function subjectStyle(subject?: string) {
  const s = String(subject || '').toLowerCase();
  if (s.includes('math')) return { bg: 'bg-blue-50', border: 'border-blue-100', text: 'text-blue-600' };
  if (s.includes('science') || s.includes('biology') || s.includes('chem') || s.includes('phys')) return { bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'text-emerald-600' };
  if (s.includes('english')) return { bg: 'bg-amber-50', border: 'border-amber-100', text: 'text-amber-600' };
  if (s.includes('history') || s.includes('geograph')) return { bg: 'bg-rose-50', border: 'border-rose-100', text: 'text-rose-600' };
  return { bg: 'bg-purple-50', border: 'border-purple-100', text: 'text-purple-600' };
}

export const trophyToneClasses: Record<string, { icon: string; bg: string }> = {
  gold: { icon: 'text-amber-500', bg: 'bg-gradient-to-br from-amber-100 to-amber-200' },
  silver: { icon: 'text-slate-400', bg: 'bg-gradient-to-br from-slate-100 to-slate-200' },
  bronze: { icon: 'text-orange-500', bg: 'bg-gradient-to-br from-orange-100 to-orange-200' },
  slate: { icon: 'text-slate-300', bg: 'bg-slate-100' },
};

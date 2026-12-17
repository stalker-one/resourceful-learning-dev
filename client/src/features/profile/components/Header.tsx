import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IoFlame, IoGift, IoInformationCircleOutline, IoPencil, IoRibbon, IoSparkles, IoStar, IoTrophy } from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api.js';
import type { LevelProgress } from '../../../core/xp';
import { cx } from '../../../ui/cx';
import { GamificationIcon, isCharacterAvatar, isGamificationIconKey, isImageAvatar } from '../utils';
import { YearGroupEditor } from './YearGroupEditor';
import styles from './Profile.module.css';

export function Header({
  user,
  avatarIcon,
  level,
  progress,
  summary,
  streakCount,
  rank,
  yearLabel,
  trophiesEarned,
  reward,
  weekly,
  editingName,
  nameDraft,
  nameSaving,
  nameNotice,
  onOpenAvatar,
  onStartEdit,
  onCancelEdit,
  onSaveName,
  onNameDraft,
}: {
  user: any;
  avatarIcon: string;
  level: number;
  progress: LevelProgress;
  summary: { totalPoints: number };
  streakCount: number;
  rank: number;
  yearLabel: string;
  trophiesEarned: number;
  reward: { target: number; remaining: number; reached: boolean };
  weekly: { earned: number; target: number; bonus: number; percent: number; reached: boolean };
  editingName: boolean;
  nameDraft: string;
  nameSaving: boolean;
  nameNotice: string;
  onOpenAvatar: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveName: () => void;
  onNameDraft: (value: string) => void;
}) {
  return (
    <div className={cx('lg:col-span-2 relative overflow-hidden rounded-3xl p-6 sm:p-8', styles.heroCard)}>
      <IoSparkles className="absolute top-7 right-10 text-violet-400 text-2xl" aria-hidden />
      <IoSparkles className="absolute top-14 right-20 text-violet-300 text-xs" aria-hidden />

      <div className="relative flex flex-col sm:flex-row items-center sm:items-center gap-6">
        <div className="relative shrink-0">
          <div className="absolute -top-5 -left-2 text-[11px] font-semibold text-slate-500 -rotate-6">Pick your avatar!</div>
          <svg className="absolute -top-2 left-16 w-8 h-8 text-slate-300" viewBox="0 0 24 24" fill="none">
            <path d="M20 4C14 6 8 10 6 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M6 18l-1-4M6 18l4-1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <button
            type="button"
            onClick={onOpenAvatar}
            aria-label="Change avatar"
            className="relative block w-28 h-28 sm:w-32 sm:h-32 rounded-full border-4 border-white shadow-lg bg-gradient-to-br from-amber-100 to-amber-50 hover:shadow-xl transition-all hover:scale-105 active:scale-95"
          >
            <span className="block h-full w-full overflow-hidden rounded-full">
              {avatarIcon ? (
                isImageAvatar(avatarIcon) ? (
                  <img
                    src={resolveAssetUrl(avatarIcon)}
                    alt="Avatar"
                    className={`w-full h-full ${isCharacterAvatar(avatarIcon) ? 'object-cover' : 'object-contain p-2 bg-amber-50'}`}
                  />
                ) : isGamificationIconKey(avatarIcon) ? (
                  <div className="w-full h-full flex items-center justify-center">
                    <GamificationIcon name={avatarIcon} className="text-5xl text-amber-500" />
                  </div>
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <GamificationIcon name="trophy" className="text-5xl text-amber-500" />
                  </div>
                )
              ) : (
                <img src="/images/profile-1.jpeg" alt="Default Avatar" className="w-full h-full object-cover" />
              )}
            </span>
            <span className="absolute bottom-0 right-0 z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-violet-600 text-white shadow-md">
              <IoPencil className="text-xs" aria-hidden />
            </span>
          </button>
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left">
          {editingName ? (
            <div className="space-y-3">
              <label className="block text-sm font-semibold text-slate-600">Display name</label>
              <input
                type="text"
                value={nameDraft}
                onChange={(e) => onNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') onSaveName();
                  if (e.key === 'Escape') onCancelEdit();
                }}
                maxLength={20}
                autoFocus
                className="w-full max-w-sm mx-auto sm:mx-0 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-400"
                placeholder="MathsMaster24"
              />
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <button type="button" onClick={onSaveName} disabled={nameSaving} className="px-4 py-2 rounded-full bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-60">
                  {nameSaving ? 'Saving...' : 'Save'}
                </button>
                <button type="button" onClick={onCancelEdit} disabled={nameSaving} className="px-4 py-2 rounded-full border border-slate-200 bg-white text-slate-600 text-sm font-bold hover:bg-slate-50">
                  Cancel
                </button>
              </div>
              {nameNotice && <p className="text-sm text-rose-500">{nameNotice}</p>}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center sm:justify-start gap-2">
                <h1 className="text-3xl sm:text-4xl font-black text-slate-900 flex items-center gap-2">
                  Hi, {user?.displayName || user?.name?.split(' ')[0] || 'there'}!{' '}
                  <span className={styles.wave} aria-hidden>
                    ✋
                  </span>
                </h1>
                <button type="button" onClick={onStartEdit} aria-label="Edit name" className="w-9 h-9 rounded-full bg-white border border-slate-200 text-slate-500 hover:text-blue-600 hover:border-blue-200 shadow-sm flex items-center justify-center transition-colors">
                  <IoPencil className="text-sm" />
                </button>
              </div>
              <p className="text-slate-500 font-medium mt-1">Keep learning, keep growing.</p>
              <YearGroupEditor />
            </>
          )}

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 mt-5">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white shadow-sm border border-slate-100">
              <IoStar className="text-amber-400 text-lg" aria-hidden />
              <span className="font-extrabold text-slate-800">Level {level}</span>
            </div>
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white shadow-sm border border-slate-100">
              <IoFlame className="text-orange-500 text-lg" aria-hidden />
              <span className="font-extrabold text-slate-800">{Number(summary.totalPoints || 0).toLocaleString()} XP</span>
            </div>
          </div>

          <div className="mt-5 max-w-lg mx-auto sm:mx-0">
            <div className="flex items-center justify-between text-sm font-bold text-slate-700 mb-1.5">
              <span>Progress to Level {progress.nextLevel}</span>
              <span className="text-slate-500">
                {progress.into.toLocaleString()} / {progress.need.toLocaleString()} XP
              </span>
            </div>
            <progress
              className={cx(styles.bar, styles.barViolet)}
              value={progress.percent}
              max={100}
              aria-label={`Progress to Level ${progress.nextLevel}`}
            />
          </div>
        </div>
      </div>

      <div className="relative mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatChip tone="orange" icon={<IoFlame />} label="Daily streak" value={`${streakCount} day${streakCount === 1 ? '' : 's'}`} />
        <StatChip tone="violet" icon={<IoRibbon />} label="Leaderboard" value={rank ? `#${rank} ${yearLabel || 'My Year'}` : 'Unranked'} />
        <StatChip tone="amber" icon={<IoTrophy />} label="Trophies" value={`${trophiesEarned} unlocked`} />
        <StatChip
          tone="green"
          icon={<IoGift />}
          label="Rewards"
          to="/rewards"
          value={reward.reached ? `${reward.target.toLocaleString()} XP reached` : `Next: ${reward.target.toLocaleString()} XP`}
        />
      </div>

      <div className="relative mt-4 rounded-2xl bg-white/85 border border-white shadow-sm p-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-3">
            <span className={cx(styles.iconTile, styles.toneViolet)} aria-hidden>
              <IoTargetIcon />
            </span>
            <div>
              <p className="text-base font-extrabold text-slate-900">Weekly XP goal</p>
              <p className="text-sm text-slate-500">
                {weekly.earned.toLocaleString()} / {weekly.target.toLocaleString()} XP this week
              </p>
            </div>
          </div>
          <div className="text-right">
            <span className="inline-block px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-100 text-xs font-extrabold text-emerald-600">
              +{weekly.bonus} XP bonus
            </span>
            <p className="mt-1 text-sm font-semibold text-slate-500">
              {weekly.reached ? 'Goal reached' : `${Math.max(0, weekly.target - weekly.earned)} XP to go`}
            </p>
          </div>
        </div>
        <progress
          className={cx(styles.bar, styles.barViolet)}
          value={weekly.percent}
          max={100}
          aria-label={`${weekly.earned} of ${weekly.target} XP this week`}
        />
        <p className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <IoInformationCircleOutline className="mt-px shrink-0 text-base text-slate-500" aria-hidden />
          {weekly.reached
            ? `Bonus is applied once this UK week by the server. It cannot be claimed again until Monday 00:00 UK.`
            : `Complete 2 more activities to hit your weekly goal and earn a +${weekly.bonus} XP bonus. The bonus is awarded once per week.`}
        </p>
      </div>
    </div>
  );
}

/** A target: two rings and a dot (Ionicons has no bullseye). */
function IoTargetIcon() {
  return (
    <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" strokeWidth="2.4">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="5" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
    </svg>
  );
}

type Tone = 'orange' | 'violet' | 'amber' | 'green';
const TONE_CLASS: Record<Tone, { tile: string; icon: string }> = {
  orange: { tile: styles.statOrange, icon: styles.toneOrange },
  violet: { tile: styles.statViolet, icon: styles.toneViolet },
  amber: { tile: styles.statAmber, icon: styles.toneAmber },
  green: { tile: styles.statGreen, icon: styles.toneGreen },
};

/** A tinted stat tile with a bold, coloured icon (#1069). */
function StatChip({ icon, label, value, tone, to }: { icon: ReactNode; label: string; value: string; tone: Tone; to?: string }) {
  const body = (
    <>
      <span className={cx(styles.iconTile, styles.iconTileWhite, TONE_CLASS[tone].icon)} aria-hidden>
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-semibold text-slate-500">{label}</span>
        <span className="block text-sm sm:text-base font-extrabold text-slate-900 truncate">{value}</span>
      </span>
    </>
  );
  const className = cx('flex items-center gap-3 rounded-2xl px-3 py-3 text-left', styles.statTile, TONE_CLASS[tone].tile);
  return to ? (
    <Link to={to} className={cx(className, styles.statLink)}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

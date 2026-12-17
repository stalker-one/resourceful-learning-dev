import { IoGiftOutline } from 'react-icons/io5';
import type { RewardView } from '../types';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';

export function FeaturedReward({ reward, onClaim }: { reward: RewardView; onClaim: (reward: RewardView) => void }) {
  return (
    <section className="overflow-hidden rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-amber-50 p-6 shadow-xl shadow-violet-100/40">
      <p className="text-xs font-bold uppercase tracking-wide text-violet-600">Featured reward</p>
      <div className="mt-3 flex flex-col gap-5 sm:flex-row sm:items-start">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white text-3xl text-amber-500 shadow-sm">
          <IoGiftOutline />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-2xl font-bold text-slate-800">{reward.title}</h2>
          <p className="mt-1 text-sm text-slate-500">{reward.description}</p>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate-400">Required</dt>
              <dd className="font-bold text-slate-800">{reward.requiredXp.toLocaleString()} XP</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate-400">Your XP</dt>
              <dd className="font-bold text-slate-800">{reward.earnedXp.toLocaleString()} XP</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate-400">Remaining</dt>
              <dd className="font-bold text-slate-800">{reward.remainingXp.toLocaleString()} XP</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase text-slate-400">Discount</dt>
              <dd className="font-bold text-slate-800">{reward.discountPercent ? `${reward.discountPercent}%` : '—'}</dd>
            </div>
          </dl>
          <ProgressBar className="mt-4" value={reward.percent} label={`Progress to ${reward.title}`} />
          <p className="mt-2 text-xs text-slate-500">
            Eligible for Smart Tuition. Codes are unique, single-use and cannot be stacked unless an admin allows it.
            Claiming does not deduct XP.
          </p>
          {reward.status === 'unlocked' ? (
            <button type="button" onClick={() => onClaim(reward)} className="mt-4 rounded-full bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-700">
              Claim reward
            </button>
          ) : (
            <p className="mt-4 text-sm font-semibold text-violet-700">
              {reward.status === 'claimed' ? 'Already claimed' : `Keep learning — ${reward.remainingXp.toLocaleString()} XP to unlock.`}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

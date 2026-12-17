import { Link } from 'react-router-dom';
import { grantReceivedMessage } from '../rewardGrants';
import type { RewardClaim, RewardView } from '../types';

export function ClaimDialog({
  reward,
  claim,
  claiming,
  notice,
  onConfirm,
  onClose,
}: {
  reward: RewardView;
  claim: RewardClaim | null;
  claiming: boolean;
  notice: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const copyCode = async () => {
    if (!claim?.code) return;
    await navigator.clipboard.writeText(claim.code).catch(() => undefined);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
        {!claim ? (
          <>
            <h2 className="text-lg font-bold text-slate-800">Claim {reward.title}?</h2>
            <p className="mt-2 text-sm text-slate-500">
              The server will check your XP and eligibility, then issue this reward. Your XP total stays {reward.earnedXp.toLocaleString()}.
            </p>
            {notice && <p className="mt-3 text-sm text-rose-500">{notice}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600">
                Cancel
              </button>
              <button type="button" onClick={onConfirm} disabled={claiming} className="rounded-full bg-violet-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">
                {claiming ? 'Claiming…' : 'Confirm claim'}
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="text-lg font-bold text-slate-800">Reward unlocked</h2>
            <p className="mt-2 text-sm text-slate-500">{reward.title}. XP was not deducted.</p>
            {claim.grant && (
              <p className="mt-2 text-sm font-medium text-emerald-700">{grantReceivedMessage(claim.grant)}</p>
            )}
            {claim.code && (
              <div className="mt-4 rounded-2xl bg-slate-50 px-4 py-3">
                <p className="text-[11px] font-semibold uppercase text-slate-400">Discount code</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-800">{claim.code}</p>
                <button type="button" onClick={copyCode} className="mt-2 text-sm font-bold text-violet-600">
                  Copy code
                </button>
              </div>
            )}
            {claim.expiresAt && (
              <p className="mt-2 text-xs text-slate-400">Expires {new Date(claim.expiresAt).toLocaleDateString('en-GB')}.</p>
            )}
            {notice && <p className="mt-3 text-sm text-rose-500">{notice}</p>}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Link to="/rewards" onClick={onClose} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600">
                Back to rewards
              </Link>
              {reward.servicePath && (
                <Link to={reward.servicePath} className="rounded-full bg-violet-600 px-4 py-2 text-sm font-bold text-white">
                  Go to service
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

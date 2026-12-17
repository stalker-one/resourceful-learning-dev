import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { canAccessLearnerBoards, hubPathFor } from '../../../core/session';
import { authMe, getSkillQuestSummary } from '../../../utils/api.js';
import { RewardsError, claimReward, getRewardsCentre, isRewardsApiLive, isRewardsApiUnavailable } from '../api';
import { applyClaimGrant, syncServerGrants } from '../rewardGrants';
import { DEFAULT_REWARDS } from '../catalogue';
import { buildRewardViews } from '../derive';
import type { RewardClaim, RewardView } from '../types';

export function useRewards() {
  const navigate = useNavigate();
  const [totalXp, setTotalXp] = useState(0);
  const [rewards, setRewards] = useState<RewardView[]>([]);
  const [history, setHistory] = useState<RewardClaim[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<RewardView | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claimed, setClaimed] = useState<RewardClaim | null>(null);
  const [claimNotice, setClaimNotice] = useState('');

  const load = useCallback(async () => {
    const me = await authMe().catch(() => null);
    if (!me?.loggedIn) {
      navigate('/login?next=/rewards', { replace: true });
      return;
    }
    if (!canAccessLearnerBoards(me.user?.role)) {
      navigate(hubPathFor(me.user?.role), { replace: true });
      return;
    }
    try {
      if (await isRewardsApiLive()) {
        try {
          const centre = await getRewardsCentre();
          syncServerGrants(centre.grants);
          setTotalXp(centre.totalXp);
          setRewards(centre.rewards);
          setHistory(centre.history);
          setError('');
          return;
        } catch (err) {
          if (!isRewardsApiUnavailable(err)) {
            setError(err instanceof RewardsError ? err.message : 'Showing catalogue progress until the rewards API is available.');
          } else {
            setError('');
          }
        }
      } else {
        setError('');
      }
      const summary = await getSkillQuestSummary().catch(() => null);
      const xp = Number(summary?.totalPoints || 0);
      setTotalXp(xp);
      setRewards(buildRewardViews(DEFAULT_REWARDS, xp));
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    load();
  }, [load]);

  const featured = useMemo(() => rewards.find((item) => item.featured) || rewards.find((item) => item.id === 'tuition-30') || null, [rewards]);
  const unlocked = rewards.filter((item) => item.status === 'unlocked' || item.status === 'claimed');
  const locked = rewards.filter((item) => item.status === 'locked' || item.status === 'disabled');

  const openClaim = (reward: RewardView) => {
    setSelected(reward);
    setClaimed(null);
    setClaimNotice('');
    setConfirming(true);
  };

  const closeClaim = () => {
    setConfirming(false);
    setSelected(null);
    setClaimed(null);
    setClaimNotice('');
  };

  const confirmClaim = async () => {
    if (!selected) return;
    setClaiming(true);
    setClaimNotice('');
    try {
      const result = await claimReward(selected.id);
      applyClaimGrant(result.grant ?? result.claim.grant);
      setTotalXp(result.totalXp);
      setClaimed({ ...result.claim, grant: result.grant ?? result.claim.grant });
      setRewards((current) => current.map((item) => (item.id === result.reward.id ? result.reward : item)));
      setHistory((current) => [result.claim, ...current.filter((item) => item.id !== result.claim.id)]);
    } catch (err) {
      setClaimNotice(
        isRewardsApiUnavailable(err) || !(err instanceof RewardsError)
          ? 'The server must issue this reward. XP was not changed.'
          : err.message,
      );
    } finally {
      setClaiming(false);
    }
  };

  return {
    loading,
    error,
    totalXp,
    rewards,
    featured,
    unlocked,
    locked,
    history,
    selected,
    confirming,
    claiming,
    claimed,
    claimNotice,
    openClaim,
    closeClaim,
    confirmClaim,
  };
}

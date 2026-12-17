import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRegistryNavEntries } from '../../features/registry';
import { AppShell, NotificationsButton, SearchBar, StreakPill, UserMenu, XpPill } from '../../ui/layout/AppShell';
import { getSkillQuestSummary, resolveAssetUrl } from '../../utils/api.js';
import { getProfile, getStreak } from '../../utils/profile.js';
import { useSession, type SessionUser } from '../session';
import { useViewerPlan } from '../features/viewerPlan';
import { buildLearnerNav, userMenuItemsFor } from './appNav';

const ROLE_CAPTION: Record<string, string> = {
  student: 'Student',
  parent: 'Parent',
  teacher: 'Teacher',
  school_admin: 'School / centre',
  platform_admin: 'Admin',
};

type StreakDetail = { count?: number };

function useStreak(): number {
  const [streak, setStreak] = useState(() => getStreak().count);
  useEffect(() => {
    const onStreak = (event: Event) => {
      const detail = (event as CustomEvent<StreakDetail>).detail;
      setStreak(typeof detail?.count === 'number' ? detail.count : getStreak().count);
    };
    window.addEventListener('profile:streak', onStreak);
    return () => window.removeEventListener('profile:streak', onStreak);
  }, []);
  return streak;
}

function usePoints(enabled: boolean): number {
  const [points, setPoints] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    (getSkillQuestSummary() as Promise<{ totalPoints?: number }>)
      .then((summary) => { if (!cancelled) setPoints(Number(summary?.totalPoints || 0)); })
      .catch(() => { /* points stay at 0 until the summary is reachable */ });
    return () => { cancelled = true; };
  }, [enabled]);
  return points;
}

function useAvatar(user: SessionUser | null): { src?: string; emoji?: string } {
  const [icon, setIcon] = useState<string>(() => getProfile()?.avatarIcon || '');
  useEffect(() => {
    const onAvatar = (event: Event) => setIcon((event as CustomEvent<string>).detail || '');
    window.addEventListener('profile:avatar', onAvatar);
    return () => window.removeEventListener('profile:avatar', onAvatar);
  }, []);
  const value = user?.avatarIcon || icon;
  if (!value) return {};
  return /^(\/|https?:|data:)/i.test(value) ? { src: resolveAssetUrl(value) } : { emoji: value };
}

/** Signed-in learner frame: registry-driven top nav plus search, notifications, streak, XP and the account menu. */
export function LearnerShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { user, status, signOut } = useSession();
  // Which of "Unlock Premium" and "Subscription & Billing" the account menu offers.
  const { plan, planKnown } = useViewerPlan();
  const entries = useRegistryNavEntries('public');
  const nav = useMemo(() => buildLearnerNav(entries), [entries]);
  // Only students earn XP and streaks (#426, #430, #540).
  const isLearner = user?.role === 'student';
  const streak = useStreak();
  const points = usePoints(status === 'authenticated' && isLearner);
  const avatar = useAvatar(user);
  const name = user?.name?.trim()
    || (user?.role === 'parent' ? 'Parent' : user?.role === 'teacher' ? 'Teacher' : user?.role === 'school_admin' ? 'School' : 'Learner');

  // Search API arrives in Sprint 2; until then a term lands on the resources listing.
  const onSearch = (term: string) => navigate(`/packs?q=${encodeURIComponent(term)}`);

  const handleSignOut = async () => {
    await signOut();
    navigate('/', { replace: true });
  };

  const widgets = (
    <>
      <SearchBar onSearch={onSearch} />
      {isLearner && <StreakPill count={streak} />}
      {isLearner && <XpPill points={points} />}
      <NotificationsButton />
      <UserMenu
        name={name}
        caption={ROLE_CAPTION[user?.role ?? ''] ?? user?.email}
        avatarSrc={avatar.src}
        avatarEmoji={avatar.emoji}
        items={userMenuItemsFor(user?.role, user?.emailVerified !== false, !planKnown || Boolean(plan))}
        onSignOut={handleSignOut}
      />
    </>
  );

  return (
    <AppShell variant="top" nav={nav} widgets={widgets} drawerExtra={<SearchBar onSearch={onSearch} block />}>
      {children}
    </AppShell>
  );
}

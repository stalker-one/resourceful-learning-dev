import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { canAccessLearnerBoards, landingFor, useSession } from '../../../core/session';
import { getFriendIds } from '../../../utils/friends.js';
import { getProfile } from '../../../utils/profile.js';
import { fetchBoard, saveFriends, savePrivacy } from '../api';
import { LEADERBOARD_SCOPES, type LeaderboardBoard, type LeaderboardPrivacy, type LeaderboardScope } from '../types';

function isScope(value: string | null): value is LeaderboardScope {
  return LEADERBOARD_SCOPES.includes(value as LeaderboardScope);
}

function knownYearGroup(): string {
  const profile = (getProfile() || {}) as { yearGroupName?: string; gradeName?: string; yearGroup?: string };
  return String(profile.yearGroupName || profile.gradeName || profile.yearGroup || '').trim();
}

export function useLeaderboard() {
  const navigate = useNavigate();
  const { status, user } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const [board, setBoard] = useState<LeaderboardBoard | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const scope: LeaderboardScope = isScope(searchParams.get('scope')) ? searchParams.get('scope') as LeaderboardScope : 'friends';
  const childId = searchParams.get('childId') || undefined;
  const role = user?.role;
  const prepared = useRef(false);
  const scopeRef = useRef(scope);
  const childRef = useRef(childId);
  scopeRef.current = scope;
  childRef.current = childId;

  useEffect(() => {
    if (status === 'loading') return;
    if (status === 'anonymous') {
      navigate('/login?next=/leaderboard', { replace: true });
      return;
    }
    if (role && role !== 'parent' && role !== 'teacher' && !canAccessLearnerBoards(role)) {
      navigate(landingFor(role), { replace: true });
    }
  }, [status, role, navigate]);

  const load = useCallback(async (nextScope: LeaderboardScope, nextChild?: string) => {
    setLoading(true);
    setError('');
    try {
      const next = await fetchBoard(nextScope, nextChild);
      setBoard(next);
      if (next.watchables.length && !nextChild && next.subjectId) {
        setSearchParams((prev) => {
          const params = new URLSearchParams(prev);
          params.set('childId', next.subjectId);
          return params;
        }, { replace: true });
      }
    } catch (err) {
      setBoard(null);
      setError(err instanceof Error ? err.message : 'Could not load this leaderboard.');
    } finally {
      setLoading(false);
    }
  }, [setSearchParams]);

  useEffect(() => {
    if (status !== 'authenticated') return;
    if (role && role !== 'parent' && role !== 'teacher' && !canAccessLearnerBoards(role)) return;
    let cancelled = false;
    const run = async () => {
      if (role === 'student' && !prepared.current) {
        prepared.current = true;
        const ids = getFriendIds().filter((id: string) => id && !String(id).startsWith('seed-'));
        const yearGroup = knownYearGroup();
        await Promise.all([
          ids.length ? saveFriends(ids).catch(() => null) : Promise.resolve(null),
          yearGroup ? savePrivacy({ yearGroup }).catch(() => null) : Promise.resolve(null),
        ]);
      }
      if (!cancelled) await load(scope, childId);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [status, role, scope, childId, load]);

  const setScope = (id: LeaderboardScope) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('scope', id);
      return next;
    });
  };

  const setChild = (id: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('childId', id);
      return next;
    });
  };

  const togglePrivacy = async (key: keyof LeaderboardPrivacy) => {
    if (!board || board.viewer !== 'student' || saving) return;
    const nextValue = !board.privacy[key];
    setSaving(true);
    setBoard({ ...board, privacy: { ...board.privacy, [key]: nextValue } });
    try {
      const saved = await savePrivacy({ [key]: nextValue });
      setBoard((current) => (current ? { ...current, privacy: { ...current.privacy, ...saved.privacy } } : current));
      await load(scopeRef.current, childRef.current);
    } catch {
      setBoard((current) => (current ? { ...current, privacy: board.privacy } : current));
      setError('Could not save privacy settings.');
    } finally {
      setSaving(false);
    }
  };

  return {
    user,
    role,
    scope,
    board,
    loading: status === 'loading' || loading,
    error,
    saving,
    setScope,
    setChild,
    togglePrivacy,
  };
}

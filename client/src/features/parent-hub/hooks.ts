import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { announceAuthChange, useSession } from '../../core/session';
import { getSubscriptionStatus } from '../../utils/api.js';
import {
  addChild,
  deleteChild,
  getChild,
  listChildren,
  listYearGroups,
  resetChildPassword,
  returnToParent,
  switchToChild,
  updateChild,
} from './api';
import { setAllowFriendRequests } from '../../utils/friends.js';
import { applyLinkedChildCurriculum, studentYearLandingPath } from '../../utils/learnerCurriculum';
import { parentStorageKey } from './localFamily';
import { clearParentReturn, rememberParentReturn } from './parentReturn';
import type { ChildSettingsInput, NewChildInput } from './types';

const keys = {
  children: (parentId: string) => ['parent-hub', 'children', parentId] as const,
  child: (parentId: string, id: string) => ['parent-hub', 'children', parentId, id] as const,
  yearGroups: ['parent-hub', 'year-groups'] as const,
  subscription: ['parent-hub', 'subscription'] as const,
};

export type SubscriptionStatus = {
  hasActiveSubscription?: boolean;
  plan?: string | null;
  expiresAt?: string | null;
  subscription?: {
    billing?: string;
    currentPeriodEnd?: string | null;
    status?: string;
    cancelAtPeriodEnd?: boolean;
  } | null;
};

export function useSubscriptionStatus() {
  return useQuery({
    queryKey: keys.subscription,
    queryFn: () => getSubscriptionStatus() as Promise<SubscriptionStatus>,
    staleTime: 30_000,
  });
}

function useParentId(): string {
  const { user } = useSession();
  return parentStorageKey(user);
}

export function useChildren() {
  const parentId = useParentId();
  return useQuery({
    queryKey: keys.children(parentId),
    queryFn: () => listChildren(parentId),
    select: (data) => data.children,
  });
}

export function useChild(id: string) {
  const parentId = useParentId();
  return useQuery({
    queryKey: keys.child(parentId, id),
    queryFn: () => getChild(parentId, id),
    enabled: Boolean(id),
  });
}

export function useYearGroups() {
  return useQuery({ queryKey: keys.yearGroups, queryFn: listYearGroups, staleTime: 5 * 60_000 });
}

export function useAddChild() {
  const client = useQueryClient();
  const parentId = useParentId();
  return useMutation({
    mutationFn: (input: NewChildInput) => addChild(parentId, input),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.children(parentId) }),
  });
}

export function useUpdateChild(id: string) {
  const client = useQueryClient();
  const parentId = useParentId();
  return useMutation({
    mutationFn: (input: ChildSettingsInput) => updateChild(parentId, id, input),
    // Prefix match refreshes the list and this child's detail together.
    onSuccess: () => client.invalidateQueries({ queryKey: keys.children(parentId) }),
  });
}

export function useResetChildPassword(id: string) {
  const parentId = useParentId();
  return useMutation({
    /** Pass a string to set a chosen password; omit to generate a temporary one. */
    mutationFn: (password?: string) => resetChildPassword(parentId, id, password),
  });
}

export function useDeleteChild(id: string) {
  const client = useQueryClient();
  const parentId = useParentId();
  return useMutation({
    mutationFn: () => deleteChild(parentId, id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.children(parentId) }),
  });
}

/** Indirection so tests can observe the hand-off without jsdom navigating. */
export const browser = {
  assign(url: string) {
    window.location.assign(url);
  },
};

/**
 * Hand the session to a child. A full page load, not a router push: every cached query and the
 * session context belong to the parent and must not survive into the child's account.
 */
export function useSwitchToChild() {
  const { user } = useSession();
  return useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) => switchToChild(id, password),
    onSuccess: ({ yearGroup, keyStage, allowFriendRequests }) => {
      if (typeof allowFriendRequests === 'boolean') setAllowFriendRequests(allowFriendRequests);
      if (yearGroup) applyLinkedChildCurriculum(yearGroup, keyStage);
      rememberParentReturn({ email: user?.email, name: user?.name });
      browser.assign(studentYearLandingPath() || '/skill-quest');
    },
  });
}

/** Restore the parent session that opened this child (no password — return cookie). */
export function useReturnToParent() {
  return useMutation({
    mutationFn: async () => {
      const result = await returnToParent();
      await announceAuthChange();
      return result;
    },
    onSuccess: ({ redirectTo }) => {
      clearParentReturn();
      browser.assign(redirectTo || '/parent');
    },
  });
}

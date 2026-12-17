import { applyRewardGrant, syncRewardGrantsFromServer } from '../../utils/profile.js';
import type { RewardGrant } from './types';

export function applyClaimGrant(grant?: RewardGrant | null) {
  if (!grant?.rewardId) return;
  applyRewardGrant(grant);
}

export function syncServerGrants(grants?: RewardGrant[] | null) {
  syncRewardGrantsFromServer(grants);
}

export function grantReceivedMessage(grant: RewardGrant): string {
  switch (grant.type) {
    case 'tuition_discount':
    case 'free_session':
    case 'gift_card':
    case 'free_prize':
      return 'Your discount code is ready to use at checkout.';
    case 'profile_theme':
      return 'Your exclusive profile theme is now available on your profile.';
    case 'profile_item':
      return grant.assetKey === 'exclusive-banner'
        ? 'Your exclusive profile banner is now available on your profile.'
        : 'Your profile item is now available on your profile.';
    case 'digital':
      return 'Your digital badge has been added to your profile trophies.';
    default:
      return 'This reward has been added to your account.';
  }
}

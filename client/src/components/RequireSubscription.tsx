import { Outlet } from 'react-router-dom';
import SubscriptionGuard from './SubscriptionGuard.jsx';

/**
 * A route group behind the paywall.
 *
 * Skill Quest, a topic, a quiz and a pack each wrap themselves, which left the pages *around*
 * them — the packs and resources browser, the subject page — open to an account with no plan
 * (#564). Past Papers is deliberately outside this group (#885). Wrapping paid browsers as a
 * route group means the next paid page added under it inherits the guard.
 */
export default function RequireSubscription() {
  return (
    <SubscriptionGuard>
      <Outlet />
    </SubscriptionGuard>
  );
}

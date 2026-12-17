import { useState } from 'react';
import {
  IoAddOutline,
  IoChevronForward,
  IoDiamondOutline,
  IoHelpCircleOutline,
  IoPeopleOutline,
  IoWarningOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button, ButtonLink, EmptyState, Modal, PageHeader } from '../../../ui';
import { useSession } from '../../../core/session';
import { AddChildDialog, ManageChildDrawer } from '../components/ChildDialogs';
import { ChildCard, type ChildAction } from '../components/ChildCard';
import { ManageLoginDialog } from '../components/ManageLoginDialog';
import { MembershipCard } from '../components/MembershipCard';
import { ParentGuard } from '../components/ParentGuard';
import { parentDashboardView } from '../dashboardView';
import { firstName } from '../format';
import { useChildren, useSubscriptionStatus } from '../hooks';
import { childSlotsForPlan } from '../subscriptionPlans';
import type { ChildSummary } from '../types';
import styles from '../components/ParentHub.module.css';

const FAQS: { q: string; a: string }[] = [
  {
    q: 'How does my child log in?',
    a: 'Press Open My Account on their card and enter the password you set. If you turn on Direct Student Login (⋯ → Manage login access), they can also sign in on any device with their own email and the same password.',
  },
  {
    q: 'How do I change their password?',
    a: 'Open the ⋯ menu on their card and choose Manage login access. Type a new password and press Save Changes.',
  },
  {
    q: 'How many children can I add?',
    a: 'Full Access includes one child. Family Access includes up to three. You can upgrade from Manage plan at any time.',
  },
  {
    q: 'What is the weekly study target?',
    a: 'A goal for minutes of learning each week, set from the ⋯ menu. Their card shows how much they have done this week against it.',
  },
];

function Dashboard() {
  const { user } = useSession();
  const children = useChildren();
  const subscription = useSubscriptionStatus();
  const [adding, setAdding] = useState(false);
  const [managing, setManaging] = useState<ChildSummary | null>(null);
  const [loginFor, setLoginFor] = useState<ChildSummary | null>(null);
  const [faqOpen, setFaqOpen] = useState(false);
  const onAction = (child: ChildSummary, action: ChildAction) => {
    if (action === 'login') setLoginFor(child);
    else setManaging(child);
  };
  const now = new Date();

  const view = parentDashboardView(children);
  const list = view.kind === 'ready' ? view.list : [];
  const slots = subscription.isSuccess ? childSlotsForPlan(subscription.data?.plan) : null;
  // Until the plan is known, only the first child can be added. A £10.99 plan must not
  // flash two spare places while the membership is still loading.
  const canAdd = slots === null ? list.length === 0 : list.length < slots;
  const atSingleChildCap = slots === 1 && list.length >= slots;
  const singlePlanName = subscription.data?.plan === 'full-access' ? 'Full Access' : 'This plan';
  const showUnlockPremium =
    subscription.isSuccess && !subscription.data?.hasActiveSubscription;
  const addButton = canAdd ? (
    <Button variant="secondary" size="sm" leadingIcon={<IoAddOutline aria-hidden="true" />} onClick={() => setAdding(true)}>
      Add a child
    </Button>
  ) : undefined;
  const unlockPremiumLink = showUnlockPremium ? (
    <ButtonLink to="/parent/subscription" variant="secondary" leadingIcon={<IoDiamondOutline aria-hidden />}>
      Unlock Premium
    </ButtonLink>
  ) : undefined;

  return (
    <div className={styles.page}>
      <PageHeader
        title={user?.name ? 'Welcome back,' : 'Welcome back!'}
        accent={user?.name ? `${firstName(user.name)}!` : undefined}
        subtitle="Your family’s learning journey, all in one place."
      />

      {view.kind === 'loading' && <AppLoadingScreen variant="section" />}

      {view.kind === 'error' && (
        <EmptyState
          tone="error"
          title="We couldn't load your children"
          description="Check your connection and try again."
          action={<Button onClick={() => void children.refetch()}>Try again</Button>}
        />
      )}

      {view.kind === 'empty' && (
        <>
          <EmptyState
            icon={<IoPeopleOutline aria-hidden="true" />}
            title="Add your first child"
            description="Each child gets their own account, progress and streak. You can switch into their account from here at any time."
            action={addButton}
            secondaryAction={unlockPremiumLink}
          />
          <MembershipCard childCount={0} />
        </>
      )}

      {view.kind === 'ready' && (
        <>
          {view.staleError && (
            <p className={styles.refreshBanner} role="status">
              <IoWarningOutline aria-hidden />
              <span>Couldn’t refresh just now. Showing the last loaded family.</span>
              <Button size="sm" variant="secondary" onClick={() => void children.refetch()}>
                Try again
              </Button>
            </p>
          )}

          <section aria-labelledby="learning-today" className={styles.childrenSection}>
            <div className={styles.sectionHead}>
              <h2 id="learning-today" className={styles.sectionHeading}>
                Who’s learning today?
              </h2>
              {canAdd ? <div className={styles.addSlot}>{addButton}</div> : null}
            </div>
            <div className={styles.children}>
              {list.map((child, index) => (
                <ChildCard key={child.id} child={child} now={now} toneIndex={index} onAction={onAction} />
              ))}
            </div>
            {atSingleChildCap ? (
              <p className={styles.slotCap}>
                {singlePlanName} includes one child.{' '}
                <Link to="/parent/subscription">Upgrade to Family Access</Link> to add another.
              </p>
            ) : null}
          </section>

          <div className={styles.bottomRow}>
            <MembershipCard childCount={list.length} />
            <button type="button" className={styles.faqCard} onClick={() => setFaqOpen(true)}>
              <span className={styles.faqIcon} aria-hidden>
                <IoHelpCircleOutline />
              </span>
              <span className={styles.faqCopy}>
                <strong>FAQs</strong>
                <span>Get quick answers to common questions.</span>
              </span>
              <IoChevronForward aria-hidden />
            </button>
          </div>
        </>
      )}

      <AddChildDialog open={adding} onClose={() => setAdding(false)} />
      <ManageLoginDialog child={loginFor ? list.find((c) => c.id === loginFor.id) ?? loginFor : null} onClose={() => setLoginFor(null)} />
      <Modal open={faqOpen} onClose={() => setFaqOpen(false)} title="Parent FAQs" size="md">
        <div className={styles.faqList}>
          {FAQS.map(({ q, a }) => (
            <details key={q} className={styles.faqItem}>
              <summary>{q}</summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </Modal>
      <ManageChildDrawer
        child={managing ? list.find((child) => child.id === managing.id) ?? managing : null}
        onClose={() => setManaging(null)}
      />
    </div>
  );
}

export default function ParentDashboardPage() {
  return (
    <ParentGuard>
      <Dashboard />
    </ParentGuard>
  );
}

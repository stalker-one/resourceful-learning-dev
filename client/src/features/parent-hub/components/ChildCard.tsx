import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  IoBarChart,
  IoClipboardOutline,
  IoCreateOutline,
  IoEllipsisHorizontal,
  IoFlame,
  IoLocateOutline,
  IoLockClosedOutline,
  IoTime,
  IoTrashOutline,
} from 'react-icons/io5';
import { useNavigate } from 'react-router-dom';
import { Avatar, ButtonLink, cx } from '../../../ui';
import { minutesLabel } from '../format';
import type { ChildSummary } from '../types';
import { SwitchButton } from './SwitchButton';
import styles from './ParentHub.module.css';

const TONES = ['sky', 'violet', 'mint'] as const;

export type ChildAction = 'edit' | 'target' | 'homework' | 'login' | 'remove';

/** The "⋯" menu on a child card: everything a parent does to a child, one click away. */
function ChildMenu({ child, onAction }: { child: ChildSummary; onAction: (action: ChildAction) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const item = (action: ChildAction, label: string, icon: ReactNode, danger = false) => (
    <li role="none">
      <button
        type="button"
        role="menuitem"
        className={cx(styles.menuItem, danger && styles.menuDanger)}
        onClick={() => {
          setOpen(false);
          onAction(action);
        }}
      >
        {icon}
        {label}
      </button>
    </li>
  );

  return (
    <div className={styles.menuWrap} ref={ref}>
      <button
        type="button"
        className={styles.menuButton}
        aria-label={`Manage ${child.name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <IoEllipsisHorizontal aria-hidden />
      </button>
      {open ? (
        <ul className={styles.menu} role="menu" aria-label={`${child.name} options`}>
          {item('edit', 'Edit profile', <IoCreateOutline aria-hidden />)}
          {item('target', 'Set weekly study target', <IoLocateOutline aria-hidden />)}
          {item('homework', 'Set homework', <IoClipboardOutline aria-hidden />)}
          {item('login', 'Manage login access', <IoLockClosedOutline aria-hidden />)}
          {item('remove', 'Remove child', <IoTrashOutline aria-hidden />, true)}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * A child on the parent dashboard (#119): who they are, the bright way into their account, their
 * progress, and a one-line week at a glance. Compact, so a family of three fits on one screen.
 */
export function ChildCard({
  child,
  toneIndex = 0,
  onAction,
}: {
  child: ChildSummary;
  now?: Date;
  toneIndex?: number;
  onAction: (child: ChildSummary, action: ChildAction) => void;
}) {
  const navigate = useNavigate();
  const progressPath = `/parent/children/${encodeURIComponent(child.id)}`;
  const tone = TONES[Math.abs(toneIndex) % TONES.length];

  return (
    <article className={cx(styles.card, styles[`card_${tone}`])} aria-labelledby={`child-${child.id}`}>
      <div className={styles.identity}>
        <Avatar name={child.name} src={child.avatarUrl} size="lg" className={styles[`avatar_${tone}`]} />
        <div className={styles.identityText}>
          <h3 id={`child-${child.id}`} className={styles.name}>
            {child.name}
          </h3>
          <p className={styles.meta}>
            {child.yearGroup}
            {child.keyStage ? ` (${child.keyStage})` : ''}
          </p>
        </div>
        <ChildMenu
          child={child}
          onAction={(action) => (action === 'homework' ? navigate(progressPath) : onAction(child, action))}
        />
      </div>

      <p className={styles.glance}>
        <span>
          <IoTime aria-hidden /> {minutesLabel(child.weekMinutes)} / {minutesLabel(child.weeklyGoalMinutes)}
        </span>
        <span>
          <IoFlame aria-hidden /> {child.streakDays} day{child.streakDays === 1 ? '' : 's'}
        </span>
        <span>
          <IoBarChart aria-hidden /> {child.overallProgressPct}%
        </span>
      </p>

      <div className={styles.actions}>
        {/* The child's way in is the bright button; progress is for the parent, so it stays quiet. */}
        <SwitchButton child={child} variant="primary" size="md" className={cx(styles.loginCta, styles[`loginCta_${tone}`])} />
        <ButtonLink
          to={progressPath}
          variant="secondary"
          leadingIcon={<IoBarChart aria-hidden />}
          className={cx(styles.progressCta, styles[`progressCta_${tone}`])}
        >
          View Progress
        </ButtonLink>
      </div>
    </article>
  );
}

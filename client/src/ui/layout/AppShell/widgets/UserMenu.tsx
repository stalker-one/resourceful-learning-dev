import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { IoChevronDown, IoLogOutOutline } from 'react-icons/io5';
import { Avatar } from '../../../Avatar/Avatar';
import { Badge } from '../../../Badge/Badge';
import { ProgressBar } from '../../../ProgressBar/ProgressBar';
import { cx } from '../../../cx';
import { usePopover } from './usePopover';
import styles from './widgets.module.css';

export type UserMenuItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  /** Route to navigate to; omit for action items. */
  to?: string;
  onSelect?: () => void;
  /** Shown but not actionable (e.g. a setting that is not live yet). */
  disabled?: boolean;
  badge?: string;
};

/** How far along something is, with the words that say what it is. */
export type UserMenuProgress = {
  /** How far along, 0–100. */
  percent: number;
  /** The line under the bar — "50 / 300 XP to Level 3". */
  label: string;
};

export type UserMenuProps = {
  name: string;
  /** Secondary line under the name (role, school, plan). */
  caption?: string;
  /**
   * A bar in the menu's header, for a product that has one thing worth showing there (#330).
   *
   * Kept as plain numbers and a sentence rather than as "XP": the menu does not know what a
   * level is, and should not have to.
   */
  progress?: UserMenuProgress;
  /** Image URL for the avatar; emoji avatars go through `avatarEmoji`. */
  avatarSrc?: string | null;
  avatarEmoji?: string;
  items: UserMenuItem[];
  onSignOut?: () => void | Promise<void>;
  signOutLabel?: string;
  className?: string;
};

/** Avatar trigger with a keyboard-navigable `menu` popover (arrows, Home/End, Escape, outside click). */
export function UserMenu({ name, caption, progress, avatarSrc, avatarEmoji, items, onSignOut, signOutLabel = 'Log out', className }: UserMenuProps) {
  const { open, setOpen, toggle, id, anchorRef, triggerRef } = usePopover();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const first = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])');
    first?.focus();
  }, [open]);

  const close = () => setOpen(false);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const focusable = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? []);
    if (focusable.length === 0) return;
    const index = focusable.indexOf(document.activeElement as HTMLElement);
    const focusAt = (i: number) => focusable[(i + focusable.length) % focusable.length]?.focus();
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); focusAt(index + 1); break;
      case 'ArrowUp': event.preventDefault(); focusAt(index - 1); break;
      case 'Home': event.preventDefault(); focusAt(0); break;
      case 'End': event.preventDefault(); focusAt(focusable.length - 1); break;
      case 'Tab': close(); break;
      default: break;
    }
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' && !open) {
      event.preventDefault();
      setOpen(true);
    }
  };

  const avatar = avatarEmoji
    ? <span className={styles.emoji} aria-hidden="true">{avatarEmoji}</span>
    : <Avatar name={name} src={avatarSrc} size="sm" />;

  return (
    <div ref={anchorRef} className={cx(styles.anchor, className)}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`Account menu for ${name}`}
        onClick={toggle}
        onKeyDown={onTriggerKeyDown}
      >
        {avatar}
        <span className={styles.triggerName} aria-hidden="true">{name.split(' ')[0]}</span>
        <span className={styles.chevron} aria-hidden="true"><IoChevronDown /></span>
      </button>
      {open && (
        <div id={id} ref={menuRef} role="menu" aria-label="Account" className={styles.popover} onKeyDown={onMenuKeyDown}>
          <div className={styles.menuHeader}>
            <div className={styles.menuWho}>
              <Avatar name={name} src={avatarSrc ?? undefined} size="md" />
              <span className={styles.menuWhoText}>
                <span className={styles.menuName}>{name}</span>
                {caption && <span className={styles.menuCaption}>{caption}</span>}
              </span>
            </div>
            {progress && (
              <div className={styles.menuProgress}>
                <ProgressBar value={progress.percent} size="sm" />
                <span className={styles.menuCaption}>{progress.label}</span>
              </div>
            )}
          </div>
          {items.map((item) => {
            const content = (
              <>
                {item.icon && <span className={styles.menuItemIcon} aria-hidden="true">{item.icon}</span>}
                <span className={styles.menuItemLabel}>{item.label}</span>
                {item.badge && <Badge tone="violet" className={styles.menuItemBadge}>{item.badge}</Badge>}
              </>
            );
            if (item.disabled) {
              return (
                <span key={item.id} role="menuitem" aria-disabled="true" tabIndex={-1} className={styles.menuItem}>
                  {content}
                </span>
              );
            }
            if (item.to) {
              return (
                <Link key={item.id} role="menuitem" tabIndex={-1} to={item.to} className={styles.menuItem} onClick={() => { item.onSelect?.(); close(); }}>
                  {content}
                </Link>
              );
            }
            return (
              <button key={item.id} type="button" role="menuitem" tabIndex={-1} className={styles.menuItem} onClick={() => { item.onSelect?.(); close(); }}>
                {content}
              </button>
            );
          })}
          {onSignOut && (
            <>
              <div className={styles.menuDivider} role="separator" />
              <button type="button" role="menuitem" tabIndex={-1} className={cx(styles.menuItem, styles.danger)} onClick={() => { close(); void onSignOut(); }}>
                <span className={styles.menuItemIcon} aria-hidden="true"><IoLogOutOutline /></span>
                <span className={styles.menuItemLabel}>{signOutLabel}</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

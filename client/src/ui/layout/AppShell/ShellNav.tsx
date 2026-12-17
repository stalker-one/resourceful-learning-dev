import { useEffect, useRef, useState } from 'react';
import { IoChevronDown } from 'react-icons/io5';
import { Link, useLocation } from 'react-router-dom';
import { Badge } from '../../Badge/Badge';
import { cx } from '../../cx';
import { isShellItemActive, type ShellNavItem } from './navMatch';
import styles from './AppShell.module.css';

export type ShellNavProps = {
  items: ShellNavItem[];
  orientation?: 'horizontal' | 'vertical';
  /** Icon-only rail: keep accessible names, hide visible labels via CSS. */
  compact?: boolean;
  /** Called after an item is chosen (used to close the mobile drawer). */
  onNavigate?: () => void;
  className?: string;
};

/** The link list shared by the top bar, the sidebar rail and the mobile drawer. */
export function ShellNav({ items, orientation = 'horizontal', compact = false, onNavigate, className }: ShellNavProps) {
  const location = useLocation();
  return (
    <ul className={cx(styles.navList, styles[orientation], compact && styles.navCompact, className)}>
      {items.map((item) => {
        const active = isShellItemActive(item, location);

        // A group of destinations is a dropdown in the bar and an inline list in the drawer,
        // where a menu that has to be opened only gets in the way.
        if (item.children?.length) {
          return orientation === 'horizontal' ? (
            <NavMenu key={`${item.to}-${item.label}`} item={item} active={active} onNavigate={onNavigate} />
          ) : (
            <li key={`${item.to}-${item.label}`} className={cx(item.secondary && styles.navSecondary)}>
              <NavItemLink item={item} active={active} onNavigate={onNavigate} compact={compact} />
              <ul className={styles.navSubList}>
                {item.children.map((child) => (
                  <li key={`${child.to}-${child.label}`}>
                    <NavItemLink
                      item={child}
                      active={isShellItemActive(child, location)}
                      onNavigate={onNavigate}
                      compact={compact}
                    />
                  </li>
                ))}
              </ul>
            </li>
          );
        }

        return (
          <li key={`${item.to}-${item.label}`} className={cx(item.secondary && styles.navSecondary)}>
            <NavItemLink item={item} active={active} onNavigate={onNavigate} compact={compact} />
          </li>
        );
      })}
    </ul>
  );
}

function NavItemLink({
  item,
  active,
  onNavigate,
  compact = false,
}: {
  item: ShellNavItem;
  active: boolean;
  onNavigate?: () => void;
  compact?: boolean;
}) {
  return (
    <Link
      to={item.to}
      aria-current={active ? 'page' : undefined}
      title={compact ? item.label : undefined}
      className={cx(styles.navLink, active && styles.navLinkActive, item.comingSoon && styles.navLinkSoon)}
      onClick={onNavigate}
    >
      {item.icon && <span className={styles.navIcon} aria-hidden="true">{item.icon}</span>}
      <span className={styles.navLabel}>{item.label}</span>
      {item.comingSoon && <Badge tone="violet" className={styles.navBadge}>Coming soon</Badge>}
    </Link>
  );
}

/** One entry in the bar that opens a list of destinations under it. */
function NavMenu({
  item,
  active,
  onNavigate,
}: {
  item: ShellNavItem;
  active: boolean;
  onNavigate?: () => void;
}) {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const holder = useRef<HTMLLIElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  // Arriving somewhere new closes the menu; nobody wants it hanging over the page they asked for.
  useEffect(() => setOpen(false), [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event: MouseEvent) => {
      if (!holder.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <li ref={holder} className={cx(styles.navMenu, item.secondary && styles.navSecondary)}>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-haspopup="true"
        aria-current={active ? 'page' : undefined}
        className={cx(styles.navLink, styles.navMenuTrigger, active && styles.navLinkActive)}
        onClick={() => setOpen((was) => !was)}
      >
        {item.icon && <span className={styles.navIcon} aria-hidden="true">{item.icon}</span>}
        <span className={styles.navLabel}>{item.label}</span>
        <IoChevronDown aria-hidden="true" className={cx(styles.navChevron, open && styles.navChevronOpen)} />
      </button>
      {open && (
        <ul className={styles.navMenuList} aria-label={item.label}>
          {(item.children ?? []).map((child) => (
            <li key={`${child.to}-${child.label}`}>
              <NavItemLink
                item={child}
                active={isShellItemActive(child, location)}
                onNavigate={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

import { IoNotificationsOutline } from 'react-icons/io5';
import { cx } from '../../../cx';
import { IconButton } from '../../../IconButton/IconButton';
import { usePopover } from './usePopover';
import styles from './widgets.module.css';

export type NotificationItem = {
  id: string;
  title: string;
  /** Short relative time or context line ("2h ago", "Maths · Year 9"). */
  meta?: string;
};

export type NotificationsButtonProps = {
  items?: NotificationItem[];
  /** Unread count shown on the bell; defaults to `items.length`. */
  count?: number;
  emptyText?: string;
  className?: string;
};

/** Bell with an unread badge and a simple list popover. Stub until notifications ship server-side. */
export function NotificationsButton({ items = [], count, emptyText = 'No notifications yet — new results and reminders will show up here.', className }: NotificationsButtonProps) {
  const { open, toggle, id, anchorRef, triggerRef } = usePopover();
  const unread = count ?? items.length;
  const label = unread > 0 ? `Notifications, ${unread} unread` : 'Notifications';

  return (
    <div ref={anchorRef} className={cx(styles.anchor, className)}>
      <IconButton
        ref={triggerRef}
        label={label}
        icon={<IoNotificationsOutline aria-hidden="true" />}
        variant="ghost"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={toggle}
      />
      {unread > 0 && <span className={styles.count} aria-hidden="true">{unread > 9 ? '9+' : unread}</span>}
      {open && (
        <div id={id} role="dialog" aria-label="Notifications" className={styles.popover}>
          <p className={styles.popoverTitle}>Notifications</p>
          {items.length === 0 ? (
            <p className={styles.popoverEmpty}>{emptyText}</p>
          ) : (
            <ul className={styles.noticeList}>
              {items.map((item) => (
                <li key={item.id} className={styles.notice}>
                  <span className={styles.noticeTitle}>{item.title}</span>
                  {item.meta && <span className={styles.noticeMeta}>{item.meta}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

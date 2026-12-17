import { useEffect, useRef, useState } from 'react';
import { IoEllipsisVertical } from 'react-icons/io5';
import type { ReactNode } from 'react';
import listStyles from './List.module.css';

export type RowMenuItem = {
  id: string;
  label: string;
  icon?: ReactNode;
  danger?: boolean;
  onSelect: () => void;
};

/**
 * The overflow menu on a worksheet row (#191) — rename, duplicate, delete.
 *
 * Small enough to live here rather than in the kit: nothing else in the product needs a menu yet,
 * and a shared one would have to answer questions (submenus, checkable items) this does not have.
 */
export function RowMenu({ items, label }: { items: RowMenuItem[]; label: string }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  // A menu that stays open after you click elsewhere, or press Escape, is a menu in the way.
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (event: MouseEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={listStyles.menuWrap} ref={wrap}>
      <button
        type="button"
        className={listStyles.menuButton}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <IoEllipsisVertical aria-hidden />
      </button>
      {open && (
        <div className={listStyles.menu} role="menu">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              className={item.danger ? listStyles.menuItemDanger : listStyles.menuItem}
              onClick={() => {
                setOpen(false);
                item.onSelect();
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
